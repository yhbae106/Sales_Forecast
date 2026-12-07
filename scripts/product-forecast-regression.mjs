import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(fs.readFileSync(new URL('../product-forecast.js', import.meta.url), 'utf8'), {window});
const {build, summarize, eok} = window.SFProductForecast;
const month = '2026-12';
const pastA = '2026-10', pastB = '2026-11';
const row = (d, g, m, v, a) => ({d, g, m, v, a});
const current = [
  row(month+'-07', '제품군1', '28T', '마감업체', 40),
  row(month+'-07', '제품군1', '28T', '진행업체', 30),
  row(month+'-07', '제품군2', '100T', '신규업체', 20)
];
const index = {byMonth:new Map([
  [pastA, [
    row(pastA+'-10', '제품군1', '28T', '진행업체', 300),
    row(pastA+'-11', '제품군1', '28T', '진행업체', 60),
    row(pastA+'-20', '제품군1', '300T', '진행업체', 20),
    row(pastA+'-20', '제품군1', '28T', '마감업체', 1000)
  ]],
  [pastB, [
    row(pastB+'-16', '제품군1', '28T', '진행업체', 20),
    row(pastB+'-16', '제품군1', '300T', '진행업체', 20)
  ]],
  [month,current]
])};
const model = {month, boundary:{finalized:false}, goalProgress:.5, forecast:170.37, effectiveCurrent:90,
  closedVendors:['마감업체'], historyCuts:{[pastA]:pastA+'-10',[pastB]:pastB+'-15'}};
const result = build(index, model);
const groups = summarize(result.rows, ['마감업체','진행업체']);
const first = groups.get('제품군1'), next = groups.get('제품군2');
assert.equal(result.unallocated, 0);
assert.equal(first.items.get('28T').forecast, 110);
assert.equal(first.items.get('300T').forecast, 20);
assert.equal(first.vendors.get('마감업체'), 40);
assert.equal(first.vendors.get('진행업체'), 90);
assert.equal(next.vendors.get('권역 외 업체'), 40);
assert.equal(next.items.get('100T').forecast, 40);
assert.equal(first.forecast + next.forecast, Math.round(model.forecast));
assert.equal(build(index, {...model,effectiveCurrent:100}), null);

// Completed months preserve signed sales, including returns and old SKUs.
const returned = row(month+'-07','제품군2','반품','신규업체',-8);
const final = build({byMonth:new Map([[month,[...current,returned]]])},
  {...model,boundary:{finalized:true},forecast:82,effectiveCurrent:82});
assert.equal(final.rows.length, 4);
assert.ok(final.rows.every(x=>x.forecast===x.now));
assert.equal(final.unallocated, 0);

// Whole-won rounding reconciles even when no one item can take an exact share.
const equalRows = ['A','B','C'].map(m=>row(month+'-07','동일비중',m,'진행업체',10));
const equalIndex = {byMonth:new Map([[month,equalRows]])};
const equalModel = {...model,goalProgress:1,forecast:31.6,effectiveCurrent:30,historyCuts:{}};
const fallback = build(equalIndex,equalModel);
assert.equal(fallback.unallocated,0);
assert.deepEqual(Array.from(fallback.rows,r=>r.forecast),[11,10,11]);
const unsupported = build(equalIndex,{...equalModel,closedVendors:['진행업체']});
assert.equal(unsupported.unallocated,2);
assert.ok(unsupported.rows.every(r=>r.forecast===r.now));
assert.equal(eok(null),'—');
assert.notEqual(Number(eok(1)),0);
console.log('PRODUCT FORECAST OK: aligned history, new SKUs, closed vendors, returns, scope totals and whole-won reconciliation.');
