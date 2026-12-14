// Run with node scripts/forecast-backtest.mjs. Read-only, with no network access.
// The production engine receives just the past and the cutoff's signed daily net.
// This is a chronological replay of the latest export, not archived file versions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const window = {addEventListener() {}};
const runtime = vm.createContext({window, document:{addEventListener() {}}});
for (const name of ['data.js', 'boundary-forecast-v113.js', 'forecast-progress-v81.js']) {
  vm.runInContext(read(name), runtime, {filename:name});
}
const {biz, estimate, indexRows} = window.SFForecastProgress;
const {dailyRecords, krHolidays2026, customHolidaysByMonth} = window.SEED_DATA;
// The engine can read the calendar, but cannot inspect a later seed transaction.
window.SEED_DATA = {krHolidays2026, customHolidaysByMonth};
const source = JSON.parse(read('shared-data/sales-history.json'));
const ledger = indexRows(dailyRecords, source.uploads);
const schedule = window.sfForecastSchedule(source.sched);
const mean = xs => xs.reduce((sum,x) => sum+x,0)/xs.length;
const sum = days => Object.values(days).reduce((s,x) => s+x,0);
const subset = (object,keys) => Object.fromEntries(keys.map(k => [k, object[k]]));
const near = (a,b) => assert.ok(Math.abs(a-b) <= Math.max(1e-6, Math.abs(b)*1e-12), a+' != '+b);

// Frozen v115 benchmark (4d9f00e). Same calendar, schedule, and signed daily cuts.
// v115 used the stored target when choosing between two opening patterns. The
// main comparison substitutes the prior three closes' mean for both models so
// that retrospective MBO edits cannot reveal the outcome.
function oldProjection(model,mbo) {
  const {elapsed,totalBiz,recentAvg} = model.boundary;
  const current = model.effectiveCurrent;
  const samples = model.historySamples.filter(s => s.progress >= 0 && s.progress < 1.4);
  const x = samples.map(s => s.progress).sort((a,b) => a-b);
  const median = values => {
    const sorted = [...values].sort((a,b) => a-b);
    const n = sorted.length;
    return n ? (sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2 : 0;
  };
  let base = x.length>=5 ? mean(x.slice(1,-1)) : x.length>=3 ? median(x) : x.length ? mean(x) : 0;
  if (elapsed<=3 && x.length>=4) {
    let gap=0,split=0;
    for (let i=1;i<x.length;i++) {
      if (x[i]-x[i-1]>gap) { gap=x[i]-x[i-1]; split=i; }
    }
    if (gap>=Math.max(.035,base*.35)) {
      const historical = median(samples.map(s => s.close))*.7+recentAvg*.3;
      const observed = current/(historical*.7+mbo*.3);
      const low = mean(x.slice(0,split)), high = mean(x.slice(split));
      base = Math.abs(observed-low)<=Math.abs(observed-high) ? low : high;
    }
  }
  const progress = Math.min(1,base || (x.length && mean(x)) || elapsed/totalBiz);
  return progress===1 ? current : mbo*(current/(mbo*progress));
}

function checkModel(model) {
  const {goal,goalProgress,paceRate,forecast,effectiveCurrent:current,mbo,boundary} = model;
  assert.ok(Number.isFinite(forecast));
  assert.ok(goalProgress>0 && goalProgress<=1);
  assert.equal(goal,mbo*goalProgress);
  if (boundary.finalized) {
    assert.equal(forecast,current);
    assert.equal(goal,mbo);
  } else if (mbo>0) {
    assert.equal(paceRate,current/goal);
    near(forecast,mbo*paceRate);
    assert.equal(Math.sign(forecast-mbo),Math.sign(current-goal));
  } else {
    assert.equal(paceRate,null);
  }
}

function examples() {
  const month='2026-10', d1='2026-10-01', d2='2026-10-02', d3='2026-10-06';
  const data=indexRows([{date:d1,amount:999}],[
    {d:'2026-08-03',a:20},{d:'2026-08-31',a:80},
    {d:'2026-09-01',a:20},{d:'2026-09-30',a:80},
    {d:d1,a:52},{d:d1,a:-12},{d:d2,a:3},{d:d3,a:-7}
  ]);
  const input={...data,month,date:d2,mbo:200};
  const model=estimate(input);
  checkModel(model);
  assert.equal(model.effectiveCurrent,43);
  assert.equal(model.boundary.previousActual,40);
  assert.equal(model.boundary.adjustmentDate,d1);
  assert.equal(model.boundary.baseProgress,.2);
  near(model.goalProgress,.2+.2*(1-.2)/2);
  assert.equal(estimate({...input,date:d3}).boundary.adjustmentDate,d2);
  assert.ok(!model.businessDates.includes('2026-10-05'));
  const sameDay = amount => estimate({...input,dailies:{...data.dailies,[month]:{[d1]:40,[d2]:amount-40}}});
  for (const current of [-9,0,model.goal-1,model.goal,model.goal+1,600]) {
    const changed=sameDay(current);
    assert.equal(changed.goal,model.goal,'today must not move its own target');
    checkModel(changed);
  }
  const above = window.__sfBoundaryAdjust({current:151.35e8,mbo:300e8,rawProgress:0.5,elapsedBiz:10,totalBiz:20});
  near(above.paceRate,1.009);
  near(above.forecast,302.7e8);
  const negative = {...input,dailies:{...data.dailies,[month]:{[d1]:-9}}};
  for (const state of [{allClosed:true},{months:[...data.months,'2026-11']},{date:biz(month).at(-1)}]) {
    const final=estimate({...negative,...state});
    checkModel(final);
    assert.equal(final.forecast,-9);
  }
  const fallback = estimate({...input,months:[month]});
  assert.ok(fallback.boundary.businessDayFallback);
  assert.equal(fallback.goalProgress,2/biz(month).length);
  checkModel(estimate({...input,mbo:0}));
  const unsupported=estimate({...negative,mbo:0,months:[month]});
  assert.equal(unsupported.forecast,-9);
  assert.equal(unsupported.paceRate,null);
  const extreme=estimate({...input,dailies:{...data.dailies,[month]:{[d1]:10000,[d2]:0}}});
  near(extreme.goalProgress,.2+.2*(1-.2)/2);
  assert.ok(extreme.forecast>extreme.effectiveCurrent);
  const opening=estimate({...input,date:d1});
  near(opening.goalProgress,.2);
  assert.equal(opening.boundary.adjustmentMethod,'opening');
  assert.equal(opening.boundary.previousActual,null);
  assert.equal(opening.forecastDelta,null);
  assert.equal(estimate({...input,dailies:{...data.dailies,[month]:{[d2]:10}}}).forecastDelta,null);
  assert.equal(model.forecastDelta.date,d1);
  near(model.forecastDelta.previous,opening.forecast);
  near(model.forecastDelta.change,model.forecast-opening.forecast);
  near(sameDay(2000).forecastDelta.previous,opening.forecast);
  for(const date of ['2026-10-03','2026-10-05',d3]){
    // Holiday and weekend transactions after d2 affect only this cutoff.
    const x=estimate({...input,date,dailies:{...data.dailies,[month]:{...data.dailies[month],'2026-10-03':-31}}});
    assert.equal(x.forecastDelta.date,d2);
    near(x.forecastDelta.previous,model.forecast);
    near(x.forecastDelta.change,x.forecast-model.forecast);
  }
  for(const flags of [{allClosed:true},{months:[...data.months,'2026-11']}]){
    const x=estimate({...input,...flags});
    near(x.forecastDelta.previous,opening.forecast);
    near(x.forecastDelta.change,x.effectiveCurrent-opening.forecast);
  }
  const noGoal=estimate({...input,mbo:0});
  near(noGoal.forecastDelta.previous,estimate({...input,mbo:0,date:d1}).forecast);
  assert.equal(unsupported.forecastDelta,null);
  const correction=estimate({...input,date:d3,dailies:{...data.dailies,[month]:{[d1]:40,[d2]:-80}}});
  assert.ok(correction.goal>=model.goal,'a return must not roll back the cumulative target');
  const returns=indexRows([],[
    {d:'2026-08-03',a:-20},{d:'2026-08-31',a:120},
    {d:'2026-09-01',a:150},{d:'2026-09-30',a:-50},{d:d1,a:50}
  ]);
  const signed=estimate({...input,...returns});
  near(signed.boundary.baseProgress,.5);
  assert.equal(signed.historySamples[0].progress,-.2);
  assert.equal(signed.historySamples[1].progress,1.5);
  checkModel(signed);
}
examples();

const rows = [];
// Reserve the newest month. Without timestamped closure flags, replay earlier
// months as open on every pre-final business day with cumulative data. Include
// quiet dates after the first transaction. The first month has no usable prior.
for (const month of ledger.months.slice(1,-1)) {
  const past=ledger.months.filter(m=>m<month);
  const priorCloses=past.map(m=>ledger.totals[m]).filter(v=>v>0).slice(-3);
  if (!priorCloses.length) continue;
  const mbo=mean(priorCloses), configured=Number(source.mbo?.[month])*1e8;
  const dates=biz(month), days=ledger.dailies[month];
  let lastProgress=0, previousReplay=null;
  for (const date of dates.slice(0,-1)) {
    const seen=Object.fromEntries(Object.entries(days).filter(([d])=>d<=date));
    if (!Object.keys(seen).length) continue;
    const months=[...past,month];
    const input={month,date,mbo,months,sched:subset(schedule,months),
      totals:{...subset(ledger.totals,past),[month]:sum(seen)},
      dailies:{...subset(ledger.dailies,past),[month]:seen}};
    const model=estimate(input);
    checkModel(model);
    if(previousReplay){
      assert.equal(model.forecastDelta.date,previousReplay.date);
      near(model.forecastDelta.previous,previousReplay.forecast);
      near(model.forecastDelta.change,model.forecast-previousReplay.forecast);
    }
    previousReplay=model;
    const {boundary,forecast}=model;
    assert.ok(!boundary.finalized && model.goalProgress>=lastProgress);
    lastProgress=model.goalProgress;
    assert.ok(model.historySamples.length<=5);
    assert.ok(model.historySamples.every(s=>s.month<month && s.cut.startsWith(s.month)));
    assert.ok(!boundary.adjustmentDate || boundary.adjustmentDate<date);
    assert.equal(model.effectiveCurrent,sum(seen));
    const old=oldProjection(model,mbo);
    // Sensitivity only. The stored MBO was not necessarily available that day.
    const stored=configured>0 ? oldProjection(model,configured) : null;
    const changed=estimate({...input,mbo:configured>0?configured:mbo*2});
    assert.equal(changed.goalProgress,model.goalProgress);
    near(changed.forecast,forecast);
    const actual=ledger.totals[month];
    rows.push({month,date,actual,old,stored,forecast,elapsed:boundary.elapsed,
      remaining:boundary.remaining,history:model.historySamples.length,booked:Object.hasOwn(seen,date)});
  }
}

const error = (r,k) => Math.abs(r[k]-r.actual);
const amount = n => (n/1e8).toFixed(2);
function report(label,sample) {
  if (!sample.length) return;
  const mae=k=>mean(sample.map(r=>error(r,k)));
  const old=mae('old'),now=mae('forecast');
  const valid=sample.filter(r=>r.actual>0);
  const mape=k=>valid.length?(100*mean(valid.map(r=>error(r,k)/r.actual))).toFixed(2):'–';
  console.log(label, sample.length, amount(old), amount(now), old?(100*(1-now/old)).toFixed(1):'–',
    mape('old'),mape('forecast'),sample.every(r=>r.stored!=null)?amount(mae('stored')):'–');
}
console.log('FORECAST REPLAY | dates | MAE old/new (억) | reduction % | MAPE old/new % | old MAE with stored MBO');
report('All',rows);
report('Opening days 1–3',rows.filter(r=>r.elapsed<=3));
report('Middle',rows.filter(r=>r.elapsed>3 && r.remaining>5));
report('Last 5 before final',rows.filter(r=>r.remaining<=5));
report('Full 5-month history',rows.filter(r=>r.history===5));
report('Dated transactions',rows.filter(r=>r.booked));
const months=[...new Set(rows.map(r=>r.month))];
const latest=months.slice(-2);
report('Last two replay months',rows.filter(r=>latest.includes(r.month)));
for (const month of months) report(month,rows.filter(r=>r.month===month));
if (!rows.length) console.log('No prior positive closes available for replay.');
