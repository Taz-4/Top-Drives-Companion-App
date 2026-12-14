/* Pure read-only comparison; never writes to Supabase. */
(function(root){
'use strict';
const legacy = new Map([
["Alfa_Romeo_6C_2500_Villa_dEste_1949","Alfa_Romeo_6C_2500_Villa_d'Este_1949"],
["Lotus_2-Eleven_Scharged_2007","Lotus_2-Eleven_S'charged_2007"],
["Nissan_Silvia_Js_(S13)_1988","Nissan_Silvia_J's_(S13)_1988"],
["Nissan_Silvia_Ks_(S14a)_1996","Nissan_Silvia_K's_(S14a)_1996"],
["Peugeot_402_Darlmat_1937","Peugeot_402_Darl'mat_1937"],
["Plymouth_HEMI_Cuda_1970","Plymouth_HEMI_'Cuda_1970"],
["Ram_Dodge_Lil_Red_Express_Truck_1978","Ram_Dodge_Li'l_Red_Express_Truck_1978"],
["Vauxhall_Insignia_VXR_Ssport_2016","Vauxhall_Insignia_VXR_S'sport_2016"]
]);
const fields=['name','model_year','rq','rarity','drive_type','tyre_type','is_prize','guid','rid'];
function compare(source,existing){
 if(!Array.isArray(source)||!source.length||!Array.isArray(existing)||!existing.length) throw Error('Both complete datasets are required');
 function index(rows,key,optional=false){
 const m=new Map(); for(const r of rows){const v=r[key];if(optional&&(v===null||v===undefined))continue;
 if(typeof v!=='string'||!v.trim()||m.has(v))throw Error('Invalid or duplicate '+key+': '+v);m.set(v,r);}return m;
 }
 const sg=index(source,'guid'),sr=index(source,'rid');
 index(existing,'id');index(existing,'guid',true);index(existing,'rid',true);
 const claims=new Map(), entries=[];
 for(const old of existing){
 const candidates=new Set([sg.get(old.guid),sr.get(old.rid),sr.get(old.id),sr.get(legacy.get(old.id))].filter(Boolean));
 const e={id:old.id,before:old,after:null,changes:[],category:'missing'};
 if(candidates.size>1){e.category='conflict';e.reason='Identifiers point to different source cars';}
 else if(candidates.size===1){
 const car=[...candidates][0];e.after=car;
 if((old.guid&&old.guid!==car.guid)||(old.rid&&old.rid!==car.rid)){e.category='conflict';e.reason='Stored identifier differs';}
 else {e.changes=fields.filter(k=>old[k]!==car[k]).map(k=>({field:k,before:old[k],after:car[k]}));
 e.category=legacy.get(old.id)===car.rid&&!old.rid?'legacy':e.changes.length?'modified':'unchanged';}
 }
 for(const c of candidates){if(!claims.has(c.rid))claims.set(c.rid,[]);claims.get(c.rid).push(e);}
 entries.push(e);
 }
 for(const group of claims.values())if(group.length>1)for(const e of group){e.category='conflict';e.reason='Multiple existing cars claim one source car';}
 for(const car of source)if(!claims.has(car.rid))entries.push({id:null,before:null,after:car,changes:[],category:'new'});
 const counts={unchanged:0,modified:0,new:0,missing:0,legacy:0,conflict:0};
 for(const e of entries)counts[e.category]++;
 return {entries,counts,blocked:counts.conflict>0||counts.missing>0};
}
root.CarImportCompare={compare};
})(globalThis);
