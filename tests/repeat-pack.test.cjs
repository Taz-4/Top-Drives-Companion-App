const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');

// Run the real logger with synthetic controls and a local, in-memory save response.
function logger() {
    const elements = new Map(), submissions = [], alerts = [];
    function control(id) {
        const classes = new Set(['hidden']);
        return Object.assign(new EventTarget(), {
            value: '', checked: false, disabled: false, hidden: true, id,
            classList: {add: s => classes.add(s), remove: s => classes.delete(s),
                contains: s => classes.has(s), toggle(){}},
            appendChild(){}, setAttribute(){}, focus(){}, replaceChildren(){}, querySelectorAll:()=>[]
        });
    }
    function el(id) {
        if (!elements.has(id)) elements.set(id, control(id));
        return elements.get(id);
    }
    // Emptying the slots container removes the old child controls in a browser.
    Object.defineProperty(el('slots-container'),'innerHTML',{set(){
        for(const id of elements.keys()) if(id.startsWith('slot-')) elements.delete(id);
    }});
    el('card-count-select').value = '5';
    el('regular-pack').value = 'Yes';
    el('date-pulled').value = '2026-12-21';
    const document = {
        getElementById:el, createElement:control, addEventListener(){},
        querySelectorAll:()=>[], querySelector:()=>el('submit')
    };
    const db = {
        save:rows => ({data:rows.map((r,i)=>({...r,id:i+1}))}),
        from(table) {
            assert.equal(table,'pulls');
            return {
                insert(rows) { submissions.push(rows); return {select:()=>db.save(rows)}; },
                delete() {return {in:async()=>({error:null})};}
            };
        }
    };
    const ctx=vm.createContext({document, Event, console, window:{}, location:{search:''}, URLSearchParams,
        crypto:{randomUUID:()=> 'group-'+submissions.length}, alert:m=>alerts.push(m),
        supabase:{createClient:()=>db}, localStorage:{getItem:()=>null,setItem(){}}});
    const run=source=>vm.runInContext(source,ctx);
    for(const file of ['odds.js','luck-model.js','app.js']) run(read(file));
    const toggle=el('repeat-pack');
    function switchTo(on) {
        toggle.checked=on;
        toggle.dispatchEvent(new Event('change'));
    }
    function chooseCars(label) {
        for(let i=0;i<Number(el('card-count-select').value);i++)
            ctx.selectCarForSlot(i,label+i,label+i,'Rare',30);
    }
    async function saveFirst(regular=false) {
        el('pack-type').value='Ceramic Lite';
        el('obtained').value='Event';
        el('regular-pack').value=regular?'Yes':'No';
        ctx.toggleFlavourField();
        if (!regular) el('pack-subtype').value='GTI Collection';
        chooseCars('first');
        await ctx.submitPack();
    }
    return {el, run, ctx, toggle, switchTo, db, submissions, alerts, chooseCars, saveFirst};
}

test('same flavour is opt-in on every save, with fresh cars and a new group',async()=>{
    const {el,run,ctx,toggle,switchTo,submissions,alerts,chooseCars,saveFirst}=logger();
    assert.match(read('index.html'),/id="repeat-pack-row" hidden/);
    assert.equal(el('repeat-pack-row').hidden,true);
    await saveFirst();
    assert.equal(el('repeat-pack-row').hidden,false);
    assert.equal(toggle.checked,false);
    assert.equal(el('pack-type').value,'');
    assert.equal(el('obtained').value,'');
    assert.equal(el('regular-pack').value,'Yes');
    assert.equal(el('pack-subtype').value,'Regular');
    assert.match(el('repeat-pack-summary').textContent,/Ceramic Lite · Event · GTI Collection · 5 cards/);
    el('date-pulled').value='2026-12-22';
    switchTo(true);
    assert.equal(el('regular-pack').value,'No');
    assert.equal(el('pack-subtype').required,true);
    assert.equal(el('pack-subtype').value,'GTI Collection');
    assert.equal(el('flavour-container').classList.contains('hidden'),false);
    assert.equal(run('activeSlotsData.every(c=>c===null)'),true);
    await ctx.submitPack();
    assert.match(alerts[0],/Card 1/);
    assert.equal(submissions.length,1);
    assert.equal(toggle.checked,true);
    chooseCars('second');
    await ctx.submitPack();
    assert.equal(submissions.length,2);
    for (const [i,row] of submissions[1].entries()) {
        assert.equal(row.date,'2026-12-22');
        assert.equal(row.pack_type,'Ceramic Lite');
        assert.equal(row.obtained,'Event');
        assert.equal(row.pack_subtype,'GTI Collection');
        assert.equal(row.car_id,'second'+i);
        assert.notEqual(row.pack_group_id,submissions[0][0].pack_group_id);
    }
    assert.equal(toggle.checked,false);
    assert.equal(el('pack-type').value,'');
    assert.equal(run('activeSlotsData.every(c=>c===null)'),true);
    switchTo(true);
    assert.equal(el('pack-subtype').value,'GTI Collection');
});

test('off restores manual settings, including the count, and never loses entered cards',async()=>{
    const {el,ctx,run,toggle,switchTo,saveFirst}=logger();
    el('card-count-select').value='1';
    ctx.generateCardSlots();
    await saveFirst(true);
    assert.match(el('repeat-pack-summary').textContent,/Regular · 1 card$/);
    el('card-count-select').value='5';
    ctx.generateCardSlots();
    el('pack-type').value='Steel';
    switchTo(true);
    assert.equal(run('activeSlotsData.length'),1);
    assert.equal(el('pack-subtype').required,false);
    switchTo(false);
    assert.equal(el('pack-type').value,'Steel');
    assert.equal(run('activeSlotsData.length'),5);
    ctx.selectCarForSlot(0,'keep','Keep','Rare',30);
    switchTo(true);
    assert.equal(toggle.checked,false);
    assert.equal(run('activeSlotsData[0].id'),'keep');
    assert.equal(el('pack-type').value,'Steel');
    assert.match(el('repeat-pack-help').textContent,/Card count differs/);
});

test('manual dropdown edits take priority and update the next confirmed template',async()=>{
    const {el,run,ctx,toggle,switchTo,saveFirst,chooseCars}=logger();
    await saveFirst();
    switchTo(true);
    run("obtainedDropdown.chooseOption({type:'option',value:'Cash'})");
    assert.equal(toggle.checked,false);
    assert.equal(el('obtained').value,'Cash');
    assert.equal(el('pack-type').value,'Ceramic Lite');
    chooseCars('another');
    await ctx.submitPack();
    switchTo(true);
    assert.equal(el('obtained').value,'Cash');
    el('pack-type').value='Plastic';
    el('pack-type').dispatchEvent(new Event('input'));
    assert.equal(toggle.checked,false);
    assert.equal(el('pack-type').value,'Plastic');
});

test('failed or incomplete saves preserve the form and cannot provide a new template',async()=>{
    const {el,ctx,toggle,switchTo,db,saveFirst,chooseCars}=logger();
    const save=db.save;
    db.save=()=>({error:{message:'offline'}});
    await saveFirst();
    assert.equal(el('repeat-pack-row').hidden,true);
    db.save=save;
    await ctx.submitPack();
    switchTo(true);
    chooseCars('retry');
    db.save=()=>({data:[]});
    await ctx.submitPack();
    assert.equal(toggle.checked,true);
    assert.equal(toggle.disabled,false);
    assert.equal(el('pack-type').value,'Ceramic Lite');
    switchTo(false);
    el('pack-type').value='Plastic';
    el('obtained').value='Gold';
    await ctx.submitPack();
    switchTo(true);
    assert.equal(el('pack-type').value,'Ceramic Lite');
});

test('undo and session cleanup discard the previous pack settings',async()=>{
    for(const undo of [true,false]) {
        const {el,ctx,toggle,switchTo,saveFirst}=logger();
        await saveFirst();
        switchTo(true);
        if(undo) await ctx.triggerGlobalUndo();
        else ctx.clearPackReceipt();
        assert.equal(toggle.checked,false);
        assert.equal(el('repeat-pack-row').hidden,true);
        assert.equal(el('pack-type').value,'');
        assert.equal(el('repeat-pack-summary').textContent,'');
    }
});

test('switching off retains new car choices and cannot resubmit while a save is pending',async()=>{
    const {el,ctx,toggle,run,db,switchTo,saveFirst,chooseCars,submissions}=logger();
    await saveFirst();
    switchTo(true);
    chooseCars('fresh');
    switchTo(false);
    assert.equal(run('activeSlotsData[0].id'),'fresh0');
    assert.equal(el('pack-type').value,'');
    assert.equal(el('obtained').value,'');
    switchTo(true);
    const save=db.save;
    let finish;
    db.save=rows=>new Promise(resolve=>{finish=()=>resolve(save(rows));});
    const pending=ctx.submitPack();
    assert.equal(toggle.disabled,true);
    await ctx.submitPack();
    assert.equal(submissions.length,2);
    finish();
    await pending;
    assert.equal(toggle.checked,false);
    assert.equal(toggle.disabled,false);
    assert.equal(run('activeSlotsData.every(c=>c===null)'),true);
});
