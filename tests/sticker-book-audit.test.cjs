const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {DatabaseSync} = require('node:sqlite');

// Execute the portable SELECT in a local in-memory database. This is a
// logic regression, not a replacement for the Supabase/PostgreSQL audit.
const sql = readFileSync(join(__dirname,'../docs/sticker-book-collection-audit.sql'),'utf8');
function fixture(cars, pulls, aliases = [], oldPulls = []) {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`ATTACH DATABASE ':memory:' AS public;
      CREATE TABLE public.cars(id TEXT PRIMARY KEY, guid TEXT UNIQUE, rid TEXT UNIQUE, name TEXT, rq INTEGER, rarity TEXT, is_active BOOLEAN, is_prize BOOLEAN);
      CREATE TABLE public.pulls(id INTEGER PRIMARY KEY, car_id TEXT, car_name TEXT, car_rq INTEGER, car_rarity TEXT, is_legacy BOOLEAN);
      CREATE TABLE public.car_id_aliases(historical_id TEXT PRIMARY KEY, car_id TEXT);
      CREATE TABLE public.pack_pulls(id INTEGER PRIMARY KEY);`);
    for (const row of cars) db.prepare('INSERT INTO public.cars VALUES(?,?,?,?,?,?,?,?)').run(...row);
    for (const row of pulls) db.prepare('INSERT INTO public.pulls VALUES(?,?,?,?,?,?)').run(...row);
    for (const row of aliases) db.prepare('INSERT INTO public.car_id_aliases VALUES(?,?)').run(...row);
    for (const row of oldPulls) db.prepare('INSERT INTO public.pack_pulls VALUES(?)').run(...row);
    db.exec('PRAGMA query_only=ON');
    return Object.fromEntries(db.prepare(sql).all().map(({section,metric,value})=>[section+'|'+metric,value]));
  } finally { db.close(); }
}
const key = (section, metric) => section+'|'+metric;
test('collection audit keeps IDs distinct and excludes legacy, inactive, prize and unresolved pulls',()=>{
  const cars = [
    ['a','guid-a','rid-a','Ford Ranger',40,'Rare',1,0],
    ['b','guid-b','rid-b','Ford Ranger',24,'Uncommon',1,0],
    ['c','guid-c','rid-c','Ford Ranger',40,'Rare',1,0],
    ['prize','gp','rp','Prize',80,'Legendary',1,1],
    ['inactive','gi','ri','Inactive',22,'Uncommon',0,0],
    ['flag','gf','rf','Unknown prize',50,'Super Rare',1,null],
    ['d','guid-d','rid-d','Other',33,'Rare',1,0],
  ];
  const pulls = [
    [1,'a','Ford Ranger',40,'Rare',0],
    [2,'old-a','Ford Ranger',40,'Rare',null],
    [3,'rid-a','Ford Ranger',40,'Rare',0],
    [4,'guid-b','Ford Ranger',24,'Uncommon',0],
    [5,'b','Ford Ranger',24,'Uncommon',0],
    [6,'c','Ford Ranger',40,'Rare',1],
    [7,'prize','Prize',80,'Legendary',0],
    [8,'inactive','Inactive',22,'Uncommon',0],
    [9,null,'Ford Ranger',40,'Rare',0],
    [10,'unknown','Other',33,'Rare',0],
    [11,' ','No match',99,'Legendary',0],
    [12,'flag','Unknown prize',50,'Super Rare',0],
    // Direct ID points to a, but an alias points to d. No automated match.
    [13,'collision','Other',33,'Rare',0],
  ];
  cars.push(['collision','gc','rc','Collision',32,'Rare',1,0]);
  const r=fixture(cars,pulls,[['old-a','a'],['collision','d']],[[1]]);
  assert.equal(r[key('01 Catalogue','All master cars')],8);
  assert.equal(r[key('01 Catalogue','Active packable cars')],5);
  assert.equal(r[key('02 Collection','Unique collected')],2);
  assert.equal(r[key('02 Collection','Remaining (not yet confirmed collected)')],3);
  assert.equal(r[key('02 Collection','Completion %')],40);
  assert.equal(r[key('02 Collection','Confirmed duplicate pulls')],3);
  assert.equal(r[key('03 History','Legacy rows excluded')],1);
  assert.equal(r[key('03 History','Non-legacy pull rows')],12);
  assert.equal(r[key('03 History','Older pack_pulls rows (excluded)')],1);
  assert.equal(r[key('04 Identity','Confirmed eligible pulls')],5);
  assert.equal(r[key('04 Identity','Via direct master ID')],2);
  assert.equal(r[key('04 Identity','Via verified alias')],1);
  assert.equal(r[key('04 Identity','Via exact source RID')],1);
  assert.equal(r[key('04 Identity','Via exact source GUID')],1);
  assert.equal(r[key('04 Identity','Matched inactive cars')],1);
  assert.equal(r[key('04 Identity','Matched prize or unknown prize cars')],2);
  assert.equal(r[key('04 Identity','Missing car ID')],2);
  assert.equal(r[key('04 Identity','Unknown car ID')],1);
  assert.equal(r[key('04 Identity','Conflicting car ID')],1);
  assert.equal(r[key('05 Review','Unresolved rows (excluded from progress)')],4);
  assert.equal(r[key('05 Review','Unresolved with one exact name/RQ/rarity candidate')],2);
  assert.equal(r[key('05 Review','Unresolved with multiple exact candidates')],1);
  assert.equal(r[key('05 Review','Unresolved with no exact candidate')],1);
  assert.equal(r[key('06 Rarity','Rare / total')],4);
  assert.equal(r[key('06 Rarity','Rare / collected')],1);
});
test('empty collection and empty catalogue yield valid zero totals',()=>{
  const cars = [['a','g','r','Test',10,'Common',1,0]];
  for (const rows of [cars,[]]) {
    const r = fixture(rows,[]);
    assert.equal(r[key('01 Catalogue','Active packable cars')],rows.length);
    assert.equal(r[key('02 Collection','Remaining (not yet confirmed collected)')],rows.length);
    assert.equal(r[key('02 Collection','Unique collected')],0);
    assert.equal(r[key('02 Collection','Completion %')],0);
    assert.equal(r[key('05 Review','Unresolved rows (excluded from progress)')],0);
  }
});
test('seven-car seeded preview has five collected cars and 595 duplicates from 600 pulls',()=>{
  const rq=[15,25,35,45,60,75,90], rarity=['Common','Uncommon','Rare','Super Rare','Ultra Rare','Epic','Legendary'];
  const cars=rq.map((v,i)=>['test-'+(i+1),'test-guid-'+(i+1),'test-'+(i+1),'Test Car '+(i+1),v,rarity[i],1,0]);
  const pulls=[];
  for(let p=1;p<=120;p++){
    for(let s=1;s<=5;s++){
      const i=s<=2?3:s===3?4:s===4?(p%10===0?5:4):(p%40===0?7:p%8===0?6:5);
      pulls.push([pulls.length+1,'test-'+i,'Test Car '+i,rq[i-1],rarity[i-1],0]);
    }
  }
  const r=fixture(cars,pulls);
  assert.equal(r[key('01 Catalogue','Active packable cars')],7);
  assert.equal(r[key('02 Collection','Unique collected')],5);
  assert.equal(r[key('02 Collection','Remaining (not yet confirmed collected)')],2);
  assert.equal(r[key('02 Collection','Completion %')],71.43);
  assert.equal(r[key('02 Collection','Confirmed duplicate pulls')],595);
  assert.equal(r[key('05 Review','Unresolved rows (excluded from progress)')],0);
});

test('reviewed variant is counted once, disagreements with existing aliases are flagged',()=>{
  const key='Ford_Fiesta_1.0_2022', target='Ford_Fiesta_10_2022';
  const cars=[[target,'g','r','Fiesta',27,'Uncommon',1,0],['other','og','or','Fiesta',25,'Uncommon',1,0]];
  const pulls=[[1,key,'Fiesta',27,'Uncommon',0]];
  for(const aliases of [[],[[key,target]]]){
    assert.equal(fixture(cars,pulls,aliases)['04 Identity|Via verified alias'],1);
  }
  assert.equal(fixture(cars,pulls,[[key,'other']])['04 Identity|Conflicting car ID'],1);
});
