import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
let onStorage;
const window = {addEventListener(type,fn) {if (type==='storage') onStorage=fn;}};
const document = {querySelector:()=>null};
const ctx = vm.createContext({window, document});
for (const file of ['dashboard-storage.js','sales-pace.js','closing-view.js']) {
  vm.runInContext(read(file),ctx,{filename:file});
}
const key='sales_forecast_v16', value=n=>JSON.stringify({up:[{a:n}]});
const raw = new Map([[key, value(1)]]);
const storage = ctx.createDashboardStorage(()=>({
  getItem:k=>raw.get(k),setItem:(k,v)=>raw.set(k,v),removeItem:k=>raw.delete(k)
}));
const a = storage.salesSnapshot();
assert.equal(a.up[0].a,1);
assert.equal(storage.salesSnapshot(),a);
storage.setItem(key,value(2));
assert.equal(storage.salesSnapshot().up[0].a,2);
storage.keepForTab(key,value(3));
assert.equal(storage.salesSnapshot().up[0].a,3);
raw.set(key,value(4)); onStorage({key});
assert.equal(storage.salesSnapshot().up[0].a,4);
storage.removeItem(key);
assert.equal(storage.salesSnapshot().up,undefined);

// Check a scale that expands above MBO without changing the underlying amounts.
const goalOverview = overrides => window.SFClosing.summary({
  mbo:100e8,current:60e8,forecast:120e8,remainingBiz:3,needDaily:40e8/3,
  boundary:{progressForGoal:.5,goal:50e8,paceRate:1.2},hist:['2026-10'],
  recent3Months:[],recent3CloseAvg:90e8,forecastRate:1.2,...overrides
},null,[],'','');
const over = goalOverview({});
assert.match(over,/class="sf-booked" style="width:50%"/);
assert.match(over,/class="sf-projected" style="left:100%"/);
assert.match(over,/class="sf-target" style="left:83\.33/);
assert.match(over,/예상 <b>120\.0%/);
assert.match(goalOverview({forecast:95e8}),/class="sf-projected" style="left:95%"/);
for (const state of [{finalized:true},{mbo:0},{current:-1},{forecast:NaN}]) {
  assert.doesNotMatch(goalOverview(state),/sf-goal-scale/);
}

const history = {'2024-02-01':20,'2024-02-03':-6,'2024-02-04':1000};
const series = window.SFClosing.series;
assert.deepEqual(Array.from(series('2024-02','2024-02-03',history),r=>r.total),[20,20,14]);
assert.equal(series('2024-02','2024-02-31',history).length,29);
assert.equal(series('2026-02','2026-02-31',{}).length,28);
const {allocateWon,decimal,readCell} = window.SFSalesPace;
assert.equal(decimal(-.001),'0.0');
assert.equal(decimal(-.05),'-0.1');
assert.equal(readCell({dataset:{sfAmountWon:'12345678912'}}),123.45678912);
assert.equal(readCell({dataset:{sfAmountWon:''}}),null);
for (const total of [0,1,2,3,17,17654321088]){
  for (const weights of [{a:-5,b:0,c:0},{a:1,b:8,c:17},{a:0,b:0,c:0},{a:1,b:1,c:1}]){
    const x=allocateWon(total,['a','b','c'],{...weights,d:999});
    assert.ok(Object.values(x).every(v=>Number.isInteger(v)&&v>=0));
    assert.equal(x.d,undefined);
    assert.equal(x.a+x.b+x.c,total);
  }
}
assert.deepEqual(Object.keys(allocateWon(15,[],{})),[]);
assert.equal(allocateWon(15,['a','b'],{a:-1,b:5}).a,0);

const excel=read('vendor-excel-format-v48.js').replace(/\n\}\)\(\);\s*$/,'\nwindow.gross=applyVat;\n})();');
vm.runInContext(excel,ctx);
const headers=['업체','26.04','4~11월 평균','12월 누계','기준일 기대 누계','전월 동일시점 대비 증감','기준일 대비 매출률','마감 체크','MBO 대비 부족액','제품군 추가 필요액'];
const row=['업체명',12.1,11.01,123.45678912,121.5501,-1.5,99.96,'-',170.74783382,0];
const gross = window.gross([headers,row])[1];
for(const [i,v] of row.entries()) assert.equal(gross[i],[0,6,7].includes(i)?v:v*1.1);
assert.equal(row[3],123.45678912);
console.log('Overview, storage, signed daily totals, allocations and export checks passed.');
