const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const app=read('app.js');
const start=app.indexOf('let filteredRequest = 0'),end=app.indexOf('function renderTableRows(',start);
assert.ok(start>=0&&end>start);
const pulls=[...['Rare','Rare','Rare','Super Rare','Ultra Rare'].map((car_rarity,i)=>({id:i+1,pack_group_id:'a',pack_type:'Carbon Fiber',pack_subtype:'Regular',slot_number:i+1,car_rarity,car_name:i===4?'Test Ultra':'Test Rare',car_rq:i===4?60:30,obtained:'Cash',date:'2026-12-01'})),{id:6,pack_group_id:'b',pack_type:'Ceramic',pack_subtype:'Regular',slot_number:1,car_rarity:'Rare',car_name:'Incomplete',car_rq:30,obtained:'Gold',date:'2026-12-02'}];
async function run(filters={}){
 const els={};const document={getElementById(id){return els[id]??={value:filters[id]??(/rq-|date-|keyword/.test(id)?'':'ALL'),textContent:'',innerHTML:'',classList:{hidden:false,add(){this.hidden=true},remove(){this.hidden=false}}}}};
 const ctx=vm.createContext({document,catalogueCache:{get:async()=>({index:new Map()})},cachedAllPulls:pulls,filteredMatchedPulls:null,filteredMatchedPackGroups:null,getRarityClass:()=>({}),escapeHtmlText:x=>x,renderFilteredResultsList:()=>{}});
 vm.runInContext(read('odds.js')+'\n'+read('luck-model.js')+'\n'+app.slice(app.indexOf('function countCards('),app.indexOf('function getDuplicateBadge('))+'\n'+app.slice(app.indexOf('function renderCardRanking('),app.indexOf('function renderLuckTimelineCanvas('))+'\n'+app.slice(start,end),ctx);
 await vm.runInContext('loadFilteredStats()',ctx);
 const rows=Object.fromEntries([...els['filtered-table-body'].innerHTML.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m=>{const cells=[...m[1].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(x=>x[1]);return [cells[0],cells.slice(1)]}));
 return {els,rows,matched:ctx.filteredMatchedPulls.length};
}
test('mixed complete and incomplete packs use eligible denominator',async()=>{const r=await run();assert.equal(r.matched,6);assert.equal(r.rows.Rare[0],'3');assert.equal(r.rows.Rare[1],'60.00%');assert.equal(r.rows.Rare[3],'56.50%');assert.equal(r.rows.Rare[4],'+3.50');assert.match(r.els['filtered-odds-note'].textContent,/5 of 6/);});
test('pack-level filter retains expected odds',async()=>{const r=await run({'filter-obtained':'Cash'});assert.equal(r.matched,5);assert.equal(r.rows.Rare[3],'56.50%');assert.equal(r.els['filtered-odds-note'].classList.hidden,true);});
test('card-level filters omit expected odds',async()=>{for(const f of [{'filter-rarity':'Ultra Rare'},{'filter-rq-min':'60'},{'filter-keyword':'Test Ultra'}]){const r=await run(f);assert.equal(r.matched,1);assert.equal(r.rows['Ultra Rare'][1],'100.00%');assert.equal(r.rows['Ultra Rare'].slice(2).join('|'),'—|—|—');assert.equal(r.els['filtered-odds-note'].classList.hidden,false);}});
test('ineligible and empty searches',async()=>{const r=await run({'filter-obtained':'Gold'});assert.equal(r.matched,1);assert.equal(r.rows.Rare[3],'—');assert.match(r.els['filtered-odds-note'].textContent,/0 of 1/);const e=await run({'filter-obtained':'Free'});assert.equal(e.matched,0);assert.match(e.els['filtered-table-body'].innerHTML,/No pulls found/);});
