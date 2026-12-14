(() => {
const el=k=>document.getElementById('car-compare-'+k);
const source=document.getElementById('car-import-file');
let result=null, generation=0, plan=null, busy=false, lastImport=null;
function buttons(){el('confirm').disabled=busy||!plan||result.blocked||!(result.counts.modified+result.counts.new+result.counts.legacy);el('rollback').disabled=busy||lastImport===null;source.disabled=busy;el('refresh').disabled=busy;}
function render(){
 el('counts').replaceChildren();el('results').replaceChildren();el('visible').textContent='';
 if(!result)return;
 for(const [k,n] of Object.entries(result.counts)){
 const box=document.createElement('div');box.className='bg-slate-900 rounded p-3';box.textContent=k+': '+n.toLocaleString('en-GB');el('counts').append(box);
 }
 const q=el('search').value.toLowerCase(), f=el('filter').value;
 const rows=result.entries.filter(e=>(f==='all'||e.category===f)&&[e.id,e.before?.name,e.after?.name,e.after?.rid].join(' ').toLowerCase().includes(q));
 el('visible').textContent='Showing '+Math.min(rows.length,50)+' of '+rows.length+' matching results';
 for(const e of rows.slice(0,50)){
 const li=document.createElement('li');li.className='bg-slate-900 rounded p-3 text-sm';
 const heading=document.createElement('strong');heading.textContent=e.category+' · '+(e.after?.name||e.before?.name||e.id);li.append(heading);
 for(const line of [e.id?'Existing ID: '+e.id:'New source ID: '+e.after.rid,e.reason,...e.changes.map(c=>c.field+': '+(c.before??'—')+' → '+(c.after??'—'))].filter(Boolean)){
 const p=document.createElement('p');p.className='break-all text-slate-300';p.textContent=line;li.append(p);}
 el('results').append(li);
 }
}
async function run(){
 if(busy)return;
 const token=++generation;result=null;plan=null;buttons();render();
 const a=source.files[0];
 el('status').textContent='Select a source JSON file.';
 if(!a)return;
 try{
 if(a.size>30*1024*1024)throw Error('File exceeds 30 MB');
 const incoming=CarImportPreflight.preflight(await a.text()).cars;
 if(token!==generation)return;
 el('status').textContent='Retrieving current test database…';
 const {data,error}=await db.rpc('car_manager_test_snapshot');
 if(token!==generation)return;
 if(error)throw error;
 if(!data||!Array.isArray(data.cars)||!Number.isSafeInteger(data.count)||data.count!==data.cars.length||data.count===0)throw Error('Incomplete or empty database snapshot');
 result=CarImportCompare.compare(incoming,data.cars);
 plan={p_before:data.cars,p_source:incoming,p_name:a.name};buttons();
 el('status').textContent='Retrieved '+data.count.toLocaleString('en-GB')+' test cars. '+(result.blocked?'Missing cars or conflicts require review.':'Comparison complete. No database changes made.');
 render();
 }catch(e){if(token===generation)el('status').textContent='Comparison failed: '+e.message;}
}
el('confirm').addEventListener('click',async()=>{
 if(busy||!plan||result.blocked)return;
 if(!window.confirm('Apply reviewed changes to the TEST database only?'))return;
 busy=true;buttons();
 try{
 const {data,error}=await db.rpc('car_manager_test_import',plan);
 if(error)throw error;
 lastImport=data.import_id;plan=null;result=null;render();
 el('status').textContent='Test import '+data.import_id+' applied: '+data.updated+' updated, '+data.added+' added. Refresh comparison to verify.';
 }catch(e){plan=null;el('status').textContent='Import failed or response lost: '+e.message+'. Refresh before retrying.';}
 finally{busy=false;buttons();}
});
el('rollback').addEventListener('click',async()=>{
 if(busy||lastImport===null||!window.confirm('Restore the test database to before this import?'))return;
 busy=true;buttons();
 try{
 const {data,error}=await db.rpc('car_manager_test_rollback',{p_import_id:lastImport});
 if(error)throw error;
 lastImport=null;plan=null;result=null;render();el('status').textContent='Rollback complete: '+data.restored+' cars restored. Refresh comparison to verify.';
 }catch(e){el('status').textContent='Rollback failed: '+e.message;}
 finally{busy=false;buttons();}
});
buttons();
source.addEventListener('change',run);el('refresh').addEventListener('click',run);
el('filter').addEventListener('change',render);el('search').addEventListener('input',render);
})();