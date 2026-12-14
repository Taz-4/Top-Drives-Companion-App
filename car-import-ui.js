(() => {
  const el = id => document.getElementById('car-import-'+id);
  let cars = [], generation = 0;
  function render() {
    const q = el('search').value.trim().toLowerCase();
    el('results').replaceChildren();
    for (const c of cars.filter(c => (c.name+' '+c.rid).toLowerCase().includes(q)).slice(0,50)) {
      const li = document.createElement('li');
      li.className = 'bg-slate-900 rounded p-2 text-sm';
      li.textContent = (c.is_prize ? '🏆 ' : '')+c.name+' · '+c.model_year+' · RQ '+c.rq+' · '+c.rarity;
      el('results').append(li);
    }
  }
  el('search').addEventListener('input',render);
  el('file').addEventListener('change',async () => {
    const token = ++generation;
    cars = []; render();
    for (const k of ['total','packable','prize']) el(k).textContent = '—';
    const file = el('file').files[0];
    el('status').textContent = file ? 'Validating…' : '';
    if (!file) return;
    try {
      if (file.size > 30*1024*1024) throw Error('File exceeds 30 MB');
      const result = CarImportPreflight.preflight(await file.text());
      if (token !== generation) return;
      cars = result.cars;
      for (const k of ['total','packable','prize']) el(k).textContent = result[k].toLocaleString('en-GB');
      el('status').textContent = 'Validation passed. No database changes made.';
      render();
    } catch (e) {
      if (token === generation) el('status').textContent = 'Validation failed: '+e.message;
    }
  });
})();