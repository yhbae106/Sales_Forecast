// Compare the accelerated readers with a direct scan before each publication.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const window={addEventListener(){}};
runInNewContext(read('sales-index.js'),{window});
runInNewContext(read('data.js'),{window});
const make=window.sfSalesIndex;
const {uploads}=JSON.parse(read('shared-data/sales-history.json'));
const seed=window.SEED_DATA.dailyRecords;
const index=make(seed,uploads);
const replaced=new Set(uploads.map(x=>x.d||x.date));
const count=seed.filter(r=>!replaced.has(r.date)).length+uploads.length;
let checked=0;
function totals(rows,field,through) {
  const out=Object.create(null);
  for (const r of rows) {
    if (!r[field] || (through && r.d>through)) continue;
    out[r[field]]=(out[r[field]]||0)+r.a;
  }
  return {...out};
}
for (const [month,rows] of index.byMonth) {
  checked+=rows.length;
  const summary=index.radar.byMonth.get(month);
  const days=[...new Set(rows.map(r=>r.d))].sort();
  // More than six cutoffs checks cache eviction. Revisit the earliest day.
  for (const cutoff of [undefined,...days,days[0]]) {
    const result=summary.breakdown(cutoff);
    for (const [field,section] of [['v','vendors'],['g','groups'],['m','materials']])
      assert.deepEqual({...result[section]},totals(rows,field,cutoff),month+' '+section+' at '+cutoff);
    assert.deepEqual(totals(index.vendorDays.get(month),'v',cutoff),{...result.vendors});
  }
}
assert.equal(checked,count);
const managed=['a','b','c','d','e'];
const row=(day,v,a)=>({d:'2026-01-'+day,v,g:'g',m:'m',a});
const sample=[row('01','a',30),row('01','a',-5),row('01','e',11),row('02','b',17),row('01','a',-7),row('02','other',9)];
const fixture=make([],sample);
for(const [scope,names] of [['a',['a']],['백제약품 전체 합계',managed.slice(0,4)],['권역 외 업체',['other']]]) {
  const actual=fixture.forVendor(scope,managed).get('2026-01');
  assert.deepEqual(Array.from(actual,r=>({...r})),sample.filter(r=>names.includes(r.v)));
}
for(const amount of [0.1,Number.MAX_SAFE_INTEGER]){
  const source=make([],sample.concat(row('02','other',amount)));
  assert.equal(source.byMonth.get('2026-01'),source.vendorDays.get('2026-01'));
}
console.log('Verified '+checked+' rows across '+index.months.length+' months, daily cutoffs, returns and vendor selections.');
