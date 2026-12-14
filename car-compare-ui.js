(() => {
const el=k=>document.getElementById('car-compare-'+k);
const source=document.getElementById('car-import-file');
let result=null, generation=0;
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
function parseSnapshot(raw){
 const s=raw.replace(/^\uFEFF/,'').trim();
 if(s.startsWith('['))return JSON.parse(s);
 const match=s.match(/^"?cars"?\r?\n"([\s\S]*)"$/);
 if(!match)throw Error('Expected the single-column cars CSV export or a JSON array');
 return JSON.parse(match[1].replace(/""/g,'"'));
}
async function run(){
 const token=++generation;result=null;render();
 const a=source.files[0],b=el('file').files[0];
 el('status').textContent='Select both files to compare.';
 if(!a||!b)return;
 try{
 if(a.size>30*1024*1024||b.size>30*1024*1024)throw Error('File exceeds 30 MB');
 const [raw,snapshot]=await Promise.all([a.text(),b.text()]);
 if(token!==generation)return;
 const existing=parseSnapshot(snapshot);
 if(!Array.isArray(existing)||existing.length!==5627)throw Error('Development baseline must contain all 5,627 existing cars');
 result=CarImportCompare.compare(CarImportPreflight.preflight(raw).cars,existing);
 el('status').textContent=result.blocked?'Comparison complete: missing cars or conflicts require review.':'Comparison complete. No database changes made.';
 render();
 }catch(e){if(token===generation)el('status').textContent='Comparison failed: '+e.message;}
}
source.addEventListener('change',run);el('file').addEventListener('change',run);
el('filter').addEventListener('change',render);el('search').addEventListener('input',render);
})();