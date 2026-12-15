(() => {
const live=productionUploader && !regressionMode;
const rpcName=s=>'car_manager_'+(live?'':'test_')+s;
const el=k=>document.getElementById('car-compare-'+k);
const source=document.getElementById('car-import-file');
let result=null, generation=0, plan=null, busy=false, lastImport=null;
let historyReady=false, historyGeneration=0;
const rollbackDialog=document.createElement('dialog');
rollbackDialog.className='bg-slate-800 text-white rounded p-5 max-w-md border border-slate-600';
const rollbackMessage=document.createElement('p');
const rollbackCancel=document.createElement('button');rollbackCancel.type='button';rollbackCancel.textContent='Cancel';rollbackCancel.className='bg-slate-600 rounded px-4 py-2 mt-4 mr-2';
const rollbackConfirm=document.createElement('button');rollbackConfirm.type='button';rollbackConfirm.textContent=live?'Confirm LIVE rollback':'Confirm TEST rollback';rollbackConfirm.className='bg-orange-700 rounded px-4 py-2 mt-4';
rollbackDialog.append(rollbackMessage,rollbackCancel,rollbackConfirm);document.body.append(rollbackDialog);
let pendingRollback=null;
rollbackCancel.addEventListener('click',()=>rollbackDialog.close());
rollbackDialog.addEventListener('close',()=>{pendingRollback=null;});
function dismissRollback(){pendingRollback=null;if(rollbackDialog.open)rollbackDialog.close();}
function buttons(){el('confirm').disabled=busy||!historyReady||!plan||result.blocked||!(result.counts.modified+result.counts.new+result.counts.legacy);el('rollback').disabled=busy||!historyReady||lastImport===null;source.disabled=busy;el('refresh').disabled=busy;}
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

const historyRows=el('history-rows');
function formatHistoryDate(v) { const d=new Date(v);return v&&!Number.isNaN(d.getTime())?d.toLocaleString('en-GB'):'—'; }
function clearHistory(message){
 dismissRollback();++historyGeneration;historyReady=false;lastImport=null;
 historyRows.replaceChildren();el('history-status').textContent=message;buttons();
}
async function refreshHistory(){
 dismissRollback();const token=++historyGeneration;historyReady=false;lastImport=null;buttons();
 el('history-status').textContent='Loading '+(live?'live':'test')+' import history…';
 try{
 const {data,error}=await db.rpc(rpcName('history'));
 if(token!==historyGeneration)return false;
 if(error)throw error;
 if(!data||!Array.isArray(data.imports)||!(data.latest_applied_id===null||Number.isSafeInteger(data.latest_applied_id)))
 throw Error('Invalid history response');
 if(data.latest_applied_id!==null&&!data.imports.some(h=>h.id===data.latest_applied_id&&h.status==='applied'))
 throw Error('Latest applied import missing from history');
 historyRows.replaceChildren();
 for(const h of data.imports){
 const li=document.createElement('li');li.className='bg-slate-900 rounded p-3 text-sm';
 const head=document.createElement('strong');head.textContent='#'+h.id+' · '+h.status+' · '+formatHistoryDate(h.started_at);
 const detail=document.createElement('p');detail.className='text-slate-300 break-all';
 detail.textContent=(h.source_name||'Unnamed source')+' · '+(h.source_car_count??'—')+' cars · '+(h.updated_count??0)+' updated · '+(h.added_count??0)+' added · '+(h.prize_count??0)+' prize';
 li.append(head,detail);
 if(h.rolled_back_at){const p=document.createElement('p');p.className='text-slate-400';p.textContent='Rolled back: '+formatHistoryDate(h.rolled_back_at);li.append(p);}
 historyRows.append(li);
 }
 if(!data.imports.length){const li=document.createElement('li');li.textContent='No imports recorded.';historyRows.append(li);}
 lastImport=data.latest_applied_id;historyReady=true;
 el('history-status').textContent=lastImport===null?'History current. No applied import available for rollback.':'History current. Latest applied '+(live?'LIVE':'TEST')+' import: #'+lastImport+'.';
 buttons();return true;
 }catch(e){
 if(token===historyGeneration){clearHistory('History unavailable: '+(e.message||String(e))+'. Import and rollback disabled.');}
 return false;
 }
}
window.CarManagerHistory={refresh:refreshHistory,reset:()=>clearHistory('Sign in to load '+(live?'live':'test')+' import history.')};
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
 el('status').textContent='Retrieving current '+(live?'live':'test')+' database…';
 const {data,error}=await db.rpc(rpcName('snapshot'));
 if(token!==generation)return;
 if(error)throw error;
 if(!data||!Array.isArray(data.cars)||!Number.isSafeInteger(data.count)||data.count!==data.cars.length||data.count===0)throw Error('Incomplete or empty database snapshot');
 result=CarImportCompare.compare(incoming,data.cars);
 plan={p_before:data.cars,p_source:incoming,p_name:a.name};buttons();
 el('status').textContent='Retrieved '+data.count.toLocaleString('en-GB')+(live?' live cars. ':' test cars. ')+(result.blocked?'Missing cars or conflicts require review.':'Comparison complete. No database changes made.');
 render();
 }catch(e){if(token===generation)el('status').textContent='Comparison failed: '+e.message;}
}
el('confirm').addEventListener('click',async()=>{
 if(busy||!historyReady||!plan||result.blocked)return;
 if(!window.confirm('Apply reviewed changes to the '+(live?'LIVE production':'TEST')+' database?'))return;
 busy=true;clearHistory('Import in progress. History will refresh afterwards.');buttons();
 try{
 const {data,error}=await db.rpc(rpcName('import'),plan);
 if(error)throw error;
 plan=null;result=null;render();
 el('status').textContent=(live?'Live import ':'Test import ')+data.import_id+' applied: '+data.updated+' updated, '+data.added+' added. Refresh comparison to verify.';
 }catch(e){plan=null;result=null;render();el('status').textContent='Import failed or response lost: '+e.message+'. Refresh comparison before retrying.';}
 finally{clearCarSearchCache();await refreshHistory();busy=false;buttons();}
});
el('rollback').addEventListener('click',async()=>{
 if(busy||!historyReady||lastImport===null)return;
 pendingRollback=lastImport;
 rollbackMessage.textContent='Roll back '+(live?'LIVE':'TEST')+' import #'+pendingRollback+'? This restores the car database to its pre-import backup. Pack logs are not modified.';
 rollbackDialog.showModal();rollbackCancel.focus();
});
rollbackConfirm.addEventListener('click',async()=>{
 const rollbackId=pendingRollback;
 if(busy||!historyReady||rollbackId===null||rollbackId!==lastImport){dismissRollback();return;}
 dismissRollback();
 busy=true;clearHistory('Rollback in progress. History will refresh afterwards.');buttons();
 try{
 const {data,error}=await db.rpc(rpcName('rollback'),{p_import_id:rollbackId});
 if(error)throw error;
 plan=null;result=null;render();el('status').textContent='Rollback complete: '+data.restored+' cars restored. Refresh comparison to verify.';
 }catch(e){plan=null;result=null;render();el('status').textContent='Rollback failed or response lost: '+e.message+'. Refresh comparison before importing again.';}
 finally{clearCarSearchCache();await refreshHistory();busy=false;buttons();}
});
if(live){el('confirm').textContent='Confirm LIVE import';el('rollback').textContent='Rollback last LIVE import';document.querySelectorAll('[data-live-label]').forEach(n=>n.textContent=n.dataset.liveLabel);}
buttons();
el('history-refresh').addEventListener('click',()=>{if(!busy)refreshHistory();});
source.addEventListener('change',run);el('refresh').addEventListener('click',run);
el('filter').addEventListener('change',render);el('search').addEventListener('input',render);
})();