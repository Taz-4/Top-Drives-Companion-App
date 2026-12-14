const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ctx=vm.createContext({});
vm.runInContext(read('odds.js')+'\n'+read('luck-model.js')+'\nObject.assign(globalThis,{PACK_ODDS_DATA,canonicalPackType,calculatePackLuck,summarizePackLuck});',ctx);
const {PACK_ODDS_DATA:odds,canonicalPackType:canonical,calculatePackLuck:calc,summarizePackLuck:summary}=ctx;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, a+' != '+b);
test('original CSV: every cell and slot matches',()=>{
 const rows=read('docs/reference/manual-pack-odds-v1.6.1.csv').trimEnd().split(/\r?\n/);
 const rarities=rows[1].split(',').slice(3);
 const seen=new Set();
 for(const row of rows.slice(2)){
  const [name,variant,slot,...values]=row.split(',');
  const key=[canonical(name),variant,slot].join('|');
  assert.ok(!seen.has(key));seen.add(key);
  assert.equal(values.length,7);
  values.forEach((v,i)=>{assert.ok(v.trim()!==''&&Number.isFinite(Number(v)));close(odds[canonical(name)][variant][slot][rarities[i]]??0,Number(v));});
 }
 assert.equal(seen.size,116);
 for(const [name,variants] of Object.entries(odds))for(const [variant,slots] of Object.entries(variants))for(const slot of Object.keys(slots)){
  if(name.startsWith('1x ')||(name==='Ceramic Lite'&&variant==='Regular'))continue;
  assert.ok(seen.has([name,variant,slot].join('|')));
 }
});
test('all distributions valid; approved additions unchanged',()=>{
 for(const variants of Object.values(odds))for(const slots of Object.values(variants))for(const distribution of Object.values(slots)){
  const values=Object.values(distribution);assert.ok(values.every(p=>Number.isFinite(p)&&p>=0&&p<=100));close(values.reduce((a,b)=>a+b,0),100);
 }
 for(const r of ['Super Rare','Ultra Rare','Epic','Legendary'])for(const v of ['Regular','Not regular'])assert.equal(JSON.stringify(odds['1x '+r][v]),JSON.stringify({'1':{[r]:100}}));
 assert.equal(JSON.stringify(odds['Ceramic Lite'].Regular),JSON.stringify(odds['Ceramic Lite']['Not regular']));
});
test('independent two-outcome luck calculation',()=>{
 const v={'1':{'Rare':50,'Ultra Rare':50}};
 const low=calc(v,['Rare']),high=calc(v,['Ultra Rare']);
 close(low.expectedValue,6750);close(low.expectedHigh,.5);close(low.weightedLuck,1000/6750*100);close(low.highRarityLuck,0);close(low.percentile,25);
 close(high.highRarityLuck,200);close(high.percentile,75);
 assert.equal(calc(v,['Unknown']),null);
});
const pack=(id,type,rarities,extra={})=>rarities.map((r,i)=>({id:id+'-'+i,pack_group_id:id,pack_type:type,pack_subtype:'Regular',slot_number:i+1,car_rarity:r,...extra}));
test('complete CF counts and exclusions',()=>{
 const valid=pack('a','Carbon Fibre',['Rare','Rare','Rare','Super Rare','Ultra Rare']);
 const invalid=[...pack('b','Ceramic',['Rare']),...pack('c','Unknown',['Rare']),...pack('d','Ceramic',Array(5).fill('Rare'),{slot_number:1}),...pack('e','1x Epic',['Epic'],{is_legacy:true})];
 const r=summary([...valid,...invalid],false);
 assert.equal(r.included,1);assert.equal(r.excluded,3);assert.equal(r.cardCount,5);assert.equal(r.eligiblePulls.length,5);
 close(r.expectedCounts.Legendary,.03);close(r.expectedCounts.Epic,.205);close(r.expectedCounts['Ultra Rare'],.8725);close(r.expectedHigh,1.1075);close(r.actualHigh,1);
 close(r.actualValue,18000);close(r.highRarityLuck,100/1.1075);
});
test('large deterministic and exact percentile',()=>{
 const p=Array.from({length:30},(_,i)=>pack(String(i),'1x Epic',['Epic'])).flat();
 const r=summary(p);close(r.percentile,50);close(r.weightedLuck,100);close(r.highRarityLuck,100);
 const small=summary(pack('x','1x Epic',['Epic']));close(small.percentile,50);
});
test('runtime scripts parse',()=>{for(const p of ['app.js','odds.js','luck-model.js','app-auth.js','car-import-preflight.js','car-import-compare.js','car-import-ui.js','car-compare-ui.js'])new vm.Script(read(p),{filename:p});});

test('large non-deterministic percentile matches independent binomial reference',()=>{
 const large=vm.runInContext('modelLargePercentile',ctx);
 for(const n of [26,30,100,1000]){
  const slots=Array.from({length:n},()=>({'Rare':50,'Ultra Rare':50}));
  for(const k of [Math.floor(n/2)-2,Math.floor(n/2),Math.floor(n/2)+2]){
   let p=2**(-n),cdf=0;
   for(let j=0;j<=k;j++){cdf+=p*(j===k?.5:1);p*= (n-j)/(j+1);}
   const result=large(slots,n*1000+k*11500);
   assert.ok(Math.abs(result.percentile-100*cdf)<0.0001,JSON.stringify({n,k,result,cdf}));
  }
 }
});
test('mixed variants and empty populations',()=>{
 const mixed=pack('mixed','Ceramic',Array(5).fill('Rare'));
 mixed[4].pack_subtype='Special';
 const r=summary(mixed);
 assert.equal(r.excluded,1);assert.equal(r.cardCount,0);assert.equal(r.percentile,null);assert.equal(r.weightedLuck,null);
 const empty=summary([]);assert.equal(empty.included,0);assert.equal(empty.highRarityLuck,null);
});
