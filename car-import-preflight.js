/* Read-only JSON preflight. No Supabase client or write operations. */
(function(root) {
  'use strict';
  const rarity = {S:'Legendary', A:'Epic', B:'Ultra Rare', C:'Super Rare', D:'Rare', E:'Uncommon', F:'Common'};
  function preflight(raw) {
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length) throw Error('Expected a non-empty car array');
    const ids = new Set(), guids = new Set();
    const required = (v, field, i) => {
      if (typeof v !== 'string' || !v.trim()) throw Error('Invalid '+field+' at row '+(i+1));
      return v;
    };
    const cars = rows.map((c,i) => {
      if (!c || typeof c !== 'object') throw Error('Invalid car at row '+(i+1));
      const rid = required(c.rid,'rid',i), guid = required(c.guid,'guid',i);
      if (ids.has(rid) || guids.has(guid)) throw Error('Duplicate source identifier at row '+(i+1));
      ids.add(rid); guids.add(guid);
      if (!Number.isInteger(c.year) || !Number.isInteger(c.rq) || c.rq < 0 || !Object.prototype.hasOwnProperty.call(rarity,c.class) || typeof c.prize !== 'boolean') throw Error('Invalid year, RQ, class or prize status at row '+(i+1));
      return {rid,guid,name:required(c.name,'name',i),model_year:c.year,rq:c.rq,rarity:rarity[c.class],drive_type:required(c.drive,'drive',i),tyre_type:required(c.tyres,'tyres',i),is_prize:c.prize,is_active:true};
    });
    const prize = cars.filter(c=>c.is_prize).length;
    return {cars,total:cars.length,prize,packable:cars.length-prize};
  }
  root.CarImportPreflight = {preflight};
})(globalThis);
