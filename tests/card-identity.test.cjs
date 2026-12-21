const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Run the actual page functions, including paginated reads, with an offline DOM and read-only DB.
function fixture(cars, pulls, aliases = []) {
    function element(id) {
        return {
            id, innerHTML:'', textContent:'', children:[],
            value: /rq-|date-|keyword/.test(id) ? '' : id === 'luck-period-select' ? 'all' : 'ALL',
            listeners:{}, addEventListener(type, fn){this.listeners[type]=fn;}, setAttribute(){},
            classList:{add(){},remove(){},toggle(){},contains(){return false;}},
            appendChild(child){this.children.push(child);},
            querySelectorAll(){return this.children;}, scrollIntoView(){}
        };
    }
    const els = {};
    const el = id => /Canvas$/.test(id) ? null : els[id] ??= element(id);
    const document = {getElementById:el, createElement:element, addEventListener(){},querySelectorAll:()=>[]};
    const db = {
        async rpc(name) {
            assert.equal(name,'car_manager_snapshot');
            return {data:{cars, count:cars.length, aliases}};
        },
        from(table) {
            assert.equal(table,'pulls');
            return {
                select(){return this;},
                or(filter){assert.equal(filter,'is_legacy.is.null,is_legacy.eq.false');return this;},
                order(column){assert.equal(column,'id');return this;},
                range(start,end) {
                    const active = pulls.filter(p=>!p.is_legacy);
                    return {data:active.slice(start,end+1),count:active.length};
                }
            };
        }
    };
    const ctx = vm.createContext({document, location:{search:''}, URLSearchParams,
        localStorage:{getItem(){return null;},setItem(){}},window:{}, supabase:{createClient:()=>db}, console, alert:assert.fail});
    for (const file of ['odds.js','luck-model.js','app.js']) vm.runInContext(read(file),ctx,{filename:file});
    return {ctx, el, run:code=>vm.runInContext(code,ctx)};
}

const car = (id, year, rq, fields={}) => ({id, name:'Example 1.0', model_year:year, rq,
    rarity:'Uncommon',is_active:true,is_prize:false,...fields});
const pull = (id,car_id,fields={}) => ({id,car_id,car_name:'Example 1.0',car_rq:25,car_rarity:'Uncommon',
    pack_type:'Racing Pack',pack_group_id:'pack'+id,pack_subtype:'Regular',slot_number:1,
    date:'2026-12-01',obtained:'Cash',...fields});
const cars = [car('a',2016,25),car('b',2022,27),car('p',2016,25,{is_prize:true}),car('i',2020,26,{is_active:false})];
const pulls = [pull(1,'a'),pull(2,'a'),pull(3,'b',{car_rq:27}),pull(4,'old',{car_rq:28}),
    pull(5,'p'),pull(6,'i'),pull(7,'unknown'),pull(8,null),pull(9,'a',{is_legacy:true})];
const aliases = [{historical_id:'old',car_id:'b'}];

test('both unfiltered Top 10 tables match, respect year, rarity, historical filters and exclusions',async()=>{
    const {ctx,el}=fixture(cars,pulls,aliases);
    await ctx.loadFilteredStats();
    await ctx.loadAnalyticsData();
    const search=el('filtered-top-cards-table-body'), analytics=el('top-cards-table-body');
    assert.equal(search.innerHTML,analytics.innerHTML);
    assert.match(search.innerHTML,/2022[\s\S]*2016/);
    assert.match(el('top-cards-note').textContent,/Prize.*1.*Inactive.*1.*Unmatched.*2/);
    assert.equal(el('stat-total-cards').textContent,8);
    el('filter-rq-min').value='28';
    await ctx.loadFilteredStats();
    assert.match(search.innerHTML,/2022/);
    assert.doesNotMatch(search.innerHTML,/2016/);
    assert.match(el('filtered-banner-avg-rq').textContent,/28.0/);
    el('filter-rq-min').value='';
    await ctx.loadFilteredStats();
    assert.equal(search.innerHTML,analytics.innerHTML);
    el('analytics-top-cards-rarity').value='Epic';
    ctx.renderAnalyticsTopCards();
    assert.match(analytics.innerHTML,/No matching Epic/);
});

test('explicit catalogue keys only, no bare name fallback or prize substitution',()=>{
    const {ctx}=fixture([],[]);
    const cat=ctx.buildCardIndex([car('Ford_Fiesta_10_2022',2022,27,{guid:'guid',rid:'rid'}),...cars]);
    const rows=['Ford_Fiesta_1.0_2022','guid','rid','Ford_Fiesta_10_2022','missing','p'].map((k,i)=>pull(i,k));
    const result=ctx.countCards(rows,cat);
    assert.equal(result.counts.get('Ford_Fiesta_10_2022'),4);
    assert.equal(result.counts.size,1);
    assert.equal(result.unmatched,1);
    assert.equal(result.prize,1);
    for(const order of [cars,[...cars].reverse()]){
        const conflict=ctx.buildCardIndex(order,[{historical_id:'a',car_id:'b'}]);
        assert.equal(ctx.countCards([pull(1,'a')],conflict).unmatched,1);
    }
});

test('logger duplicate badges include mapped history and earlier slots only for the right variant',async()=>{
    const {ctx,el,run}=fixture(cars,pulls,aliases);
    run('activeSlotsData[0] = {id:"b"}');
    el('slot-input-1').value='Example';
    await ctx.searchCarsForSlot(1);
    const rows=el('slot-suggestions-1').children;
    assert.equal(rows.length,2);
    assert.match(rows[0].innerHTML,/2022[\s\S]*DUP ×3/);
    assert.match(rows[1].innerHTML,/2016[\s\S]*DUP ×2/);
});

test('ties at the tenth position are stable across row and catalogue ordering',()=>{
    const {ctx}=fixture([],[]);
    const many=Array.from({length:12},(_,i)=>car('c'+i,2000+i,25));
    const data=many.map((c,i)=>pull(i,c.id));
    const ranked=()=>ctx.rankedCards(ctx.countCards(data,ctx.buildCardIndex(many)));
    const forward=ranked();
    many.reverse(); data.reverse();
    assert.equal(forward.length,10);
    assert.deepEqual(forward,ranked());
    assert.equal(forward[9].model_year,2009);
});

test('collection audit and app use the same exact historical identifiers',()=>{
    const {run}=fixture([],[]);
    const aliases=run('reviewedCardAliases');
    const sql=read('docs/sticker-book-collection-audit.sql').split('reviewed_aliases(historical_id, car_id) AS (')[1].split('),\nall_aliases')[0];
    const pairs=[...sql.matchAll(/\('((?:[^']|'')*)', '((?:[^']|'')*)'\)/g)].map(m=>m.slice(1).map(s=>s.replaceAll("''","'")));
    assert.ok(pairs.length>0);
    assert.equal(aliases.size,pairs.length);
    assert.deepEqual(Object.fromEntries(aliases),Object.fromEntries(pairs));
    for(const [key,target] of pairs) {
        assert.ok(!key.endsWith('_$Q'));
        assert.notEqual(key,target);
    }
});

test('a partial history or a repeated page cannot produce a ranking',async()=>{
    const {ctx}=fixture(cars,Array.from({length:1001},(_,i)=>pull(i===1000?0:i,'a')));
    await assert.rejects(ctx.readSearchPages('pulls','*',q=>q.or('is_legacy.is.null,is_legacy.eq.false')),/Duplicate or missing/);
});

test('editor distinguishes equal names and RQs by year for click and Enter without changing stored names',async()=>{
    const make=(id,year,prize=false)=>car(id,year,46,{name:'Example Type R',rarity:'Super Rare',is_prize:prize});
    const {ctx,el,run}=fixture([make('later',2003),make('earlier',1999),make('special',1999,true)],[]);
    const input=el('edit-car-search');
    input.value='Example Type R';
    await ctx.searchCarsForEdit();
    const results=el('edit-car-results').children;
    assert.equal(results.length,2);
    assert.match(results[0].innerHTML,/2003 · Example Type R/);
    assert.match(results[1].innerHTML,/1999 · Example Type R/);
    const event={preventDefault(){}};
    results[1].listeners.click(event);
    assert.equal(el('preview-car-name').textContent,'1999 · Example Type R (RQ 46)');
    assert.equal(run('pendingEditSelection.id'),'earlier');
    assert.equal(run('pendingEditSelection.name'),'Example Type R');
    input.listeners.keydown({...event,key:'Enter'});
    assert.equal(run('pendingEditSelection.id'),'later');
    assert.equal(input.value,'2003 · Example Type R (RQ 46)');
});
