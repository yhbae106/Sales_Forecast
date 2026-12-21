(()=>{'use strict';
const $=s=>document.querySelector(s),N=v=>Number(v||0),W=v=>(N(v)/1e8).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1}),P=v=>window.SFSalesPace.formatRate(v);
const STORE='sales_forecast_v16',CLOSE_KEY='sales_forecast_vendor_closed_v66';
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
const EMPTY_ROWS=[];
let cache=null,storedSource,storedSettings;
function state(){
 let z;
 try{
  if(typeof localStorage.salesSnapshot==='function')z=localStorage.salesSnapshot();
  else {
   const raw=localStorage.getItem(STORE)||localStorage.getItem('sales_forecast_v15');
   if(raw!==storedSource){storedSettings=raw?JSON.parse(raw):null;storedSource=raw}
   z=storedSettings;
  }
 }catch{}
 z=z||window.__SF_BOOTSTRAP_LEAN||{};
 const up=z.up||z.uploadRows||z.uploads;
 return{mbo:z.mbo||window.__sfSharedMeta?.mbo||{},sched:window.sfForecastSchedule(z.sched),up:Array.isArray(up)&&up.length?up:window.__SF_SHARED_UPLOADS||EMPTY_ROWS}
}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function build(){
 const z=state(),seed=window.SEED_DATA?.dailyRecords||EMPTY_ROWS,up=z.up;
 if(!cache||cache.seed!==seed||cache.up!==up)cache={seed,up,...indexRows(seed,up)};
 return {...cache,z};
}
function indexRows(seed,up){
 if(window.sfSalesIndex)return window.sfSalesIndex(seed,up).daily;
 const replaced=new Set(up.map(r=>r.d||r.date)),dailies={};
 function add(date,amount){
  if(!date)return;
  const month=date.slice(0,7),days=dailies[month]||(dailies[month]={});
  days[date]=(days[date]||0)+N(amount);
 }
 for(const r of seed)if(!replaced.has(r.date))add(r.date,r.amount);
 for(const r of up)add(r.d||r.date,r.a??r.amount);
 const totals=Object.fromEntries(Object.entries(dailies).map(([m,days])=>[m,Object.values(days).reduce((s,a)=>s+a,0)]));
 for(const days of Object.values(dailies))Object.freeze(days);
 return {dailies,totals,months:Object.keys(dailies).sort()};
}
function biz(m){const[y,mo]=m.split('-').map(Number),a=[],kr=window.SEED_DATA?.krHolidays2026||{},custom=window.SEED_DATA?.customHolidaysByMonth||{},hol=new Set(Object.keys(kr).filter(d=>d.slice(0,7)===m));const x=custom[m];if(Array.isArray(x))x.forEach(d=>hol.add(String(d)));else if(x&&typeof x==='object')Object.keys(x).forEach(d=>hol.add(d));for(let d=new Date(y,mo-1,1);d.getMonth()===mo-1;d.setDate(d.getDate()+1)){const ds=`${y}-${String(mo).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;if(d.getDay()!=0&&d.getDay()!=6&&!hol.has(ds))a.push(ds)}return a}
function latest(o){return Object.keys(o||{}).sort().at(-1)||null}function asOfDate(m,o){const salesLast=latest(o);return window.SFDataReliability?.sourceAsOfDate(window.__sfSharedMeta||{},m,salesLast)||salesLast}function cum(o,d){let s=0;for(const [x,v] of Object.entries(o||{}))if(x<=d)s+=v;return s}
// Resolve calendars once for all cutoffs in this calculation. Recompute on
// the next run so a saved schedule or holiday edit is effective immediately.
function calendars(month,hist,sched){
 const days=Object.fromEntries([month,...hist].map(m=>[m,biz(m)]));
 function index(m,date){
  if(!date||!days[m].length)return null;
  return Math.max(0,days[m].filter(d=>d<=date).length-1);
 }
 const positions=[[],[]],bounds={};
 for(const m of [...hist,month]){
  const first=index(m,sched[m]?.[0]),second=index(m,sched[m]?.[1]);
  if(first!=null&&second!=null&&second>first)bounds[m]=[first,second];
  if(m!==month&&days[m].length>1){
   if(first!=null)positions[0].push(first/(days[m].length-1));
   if(second!=null)positions[1].push(second/(days[m].length-1));
  }
 }
 const ratio=positions.map((a,k)=>a.length?a.reduce((s,v)=>s+v,0)/a.length:(k===0 ? .55 : .75));
 for(const [m,b] of Object.entries(days)){
  if(bounds[m])continue;
  const first=Math.max(1,Math.min(b.length-3,Math.round((b.length-1)*ratio[0])));
  const second=Math.max(first+1,Math.min(b.length-2,Math.round((b.length-1)*ratio[1])));
  bounds[m]=[first,second];
 }
 function cut(m,i){
  const [a,c]=bounds[month],[first,second]=bounds[m];
  const pos=i<=a?first*(a?i/a:0)
   :i<=c?first+(second-first)*((i-a)/(c-a))
   :second+(days[m].length-1-second)*((i-c)/Math.max(1,days[month].length-1-c));
  return days[m][Math.max(0,Math.min(days[m].length-1,Math.round(pos)))]||'';
 }
 return {businessDates:Object.freeze(days[month]),cut};
}

// Shared by the dashboard and the chronological backtest. Current totals
// always stop at the cutoff, even if a caller supplies an untrimmed month.
function estimate(data){
 const {month:m,date,dailies,totals,sched={},mbo=0,allClosed=false}=data;
 const hist=data.months.filter(x=>x<m&&data.totals[x]>0).slice(-5);
 const {businessDates,cut}=calendars(m,hist,sched);
 const elapsedBiz=Math.max(1,businessDates.filter(x=>x<=date).length);
 const recent=hist.slice(-3);
 const recentAvg=recent.length?recent.reduce((s,h)=>s+totals[h],0)/recent.length:0;
 const currentDays=dailies[m]||{},current=cum(currentDays,date);
 const progressPath=[];
 // Reuse the same calendar, history and calibration path. Today's closure
 // flags and later month totals must not finalize the previous projection.
 const previousDate=businessDates.filter(day=>day<date).at(-1);
 const canCompare=previousDate&&Object.keys(currentDays).some(day=>day<=previousDate);
 let historySamples=[],previous=null;
 function project(actual,closed,past){
  const histProgress=progressPath.at(-1).values;
  const rawProgress=histProgress.length?histProgress.reduce((s,p)=>s+p,0)/histProgress.length:0;
  return window.__sfBoundaryAdjust({current:actual,mbo,recentAvg,rawProgress,histProgress,
   historySamples,progressPath,elapsedBiz:progressPath.length,totalBiz:businessDates.length,
   allClosed:closed,pastMonth:past});
 }
 for(let i=0;i<elapsedBiz;i++){
  historySamples=hist.map(h=>{
   const through=cut(h,i),close=totals[h],booked=cum(dailies[h],through);
   return {month:h,cut:through,close,progress:booked/close,remaining:Math.max(0,close-booked)};
  });
  progressPath.push({date:businessDates[i],elapsed:i+1,values:historySamples.map(s=>s.progress),
   previousActual:i?cum(currentDays,businessDates[i-1]):null});
  if(canCompare&&businessDates[i]===previousDate){
   const prior=project(cum(currentDays,previousDate),false,false);
   if(prior.ruleApplied!=='observed-only'&&!prior.finalized)previous=prior.forecast;
  }
 }
 const boundary=project(current,allClosed,m<data.months.at(-1));
 const {goal,paceRate,progressForGoal,forecast,ruleApplied,rawForecast,rawProgress:progress}=boundary;
 const forecastDelta=Number.isFinite(previous)&&Number.isFinite(forecast)
  ? {date:previousDate,previous,change:forecast-previous} : null;
 return {month:m,date,mbo,businessDates,dailies:currentDays,progress,goalProgress:progressForGoal,forecastDelta,
  goal,paceRate,forecast,rawForecast,effectiveCurrent:current,allClosed,boundary,ruleApplied,historySamples,
  historyCuts:Object.fromEntries(historySamples.map(s=>[s.month,s.cut]))};
}
window.SFForecastProgress={estimate,indexRows,biz};

function cardMap(){
 const keyed={forecast:'예상 마감',paceTarget:'기준일 목표 누계',paceRate:'기준일 달성률'};
 const map={};document.querySelectorAll('#cards .card').forEach(card=>{
  const label=card.querySelector('.label')?.textContent?.trim();if(label)map[label]=card;
  const key=keyed[card.dataset?.kpiKey];if(key)map[key]=card;
 });return map;
}function setCard(c,val,sub,cls){if(!c)return;const v=c.querySelector('.value'),s=c.querySelector('.sub')||c.querySelector('.sf-state-meta');if(v){v.textContent=val;v.classList.remove('good','warn','bad','info');if(cls)v.classList.add(cls)}if(s&&sub!=null)s.textContent=sub}
function patch(){
 const m=$('#month')?.value||'',data=build(),o=data.dailies[m]||{},salesLast=latest(o),d=asOfDate(m,o);
 if(!m||!d||!salesLast){
  window.__SF_PROGRESS_DETAIL=null;
  if(window.__SF_FORECAST_V81){window.__SF_FORECAST_V81=null;window.dispatchEvent(new Event('sf-forecast-updated'))}
  return;
 }
 const stored=data.z.mbo?.[m],mboValue=stored==null?Number($('#mbo')?.value||0):Number(stored);
 const M=Math.max(0,Number.isFinite(mboValue)?mboValue:0)*1e8;
 const closedVendors=closeState()[m]||[],closed=KEY.every(v=>closedVendors.includes(v));
 const model=estimate({...data,month:m,date:d,mbo:M,sched:data.z.sched,allClosed:closed});
 const {goal,paceRate,forecast,boundary:adj,effectiveCurrent:cur,historySamples:samples}=model;
 const final=adj.finalized,cm=cardMap();
 const forecastSub=closed?'전체 관리업체 마감완료 · 실제 누계'
  :final?'마감 실적 · 실제 누계'
  :M>0?'월 MBO × 기준일 달성률':samples.length?'과거 확정월 실적 기준':'과거 자료 없음 · 실제 누계';
 const paceSub=final?'마감 기준 · 월 MBO':adj.businessDayFallback?'경과 영업일 ÷ 전체 영업일'
  :adj.adjustmentMethod==='opening'?'확정월 첫 영업일 가중 진행률'
  :adj.adjustmentDate?'수금 단계 · 전 영업일 실적 반영':'확정월 동일 수금 단계 기준';
 if(goal>0){
  setCard(cm['기준일 목표 누계'],W(goal)+'억',paceSub,'info');
  setCard(cm['기준일 달성률'],P(paceRate),'실제 누계 ÷ 기준일 목표',cur>=goal?'good':'bad');
  setCard(cm['기준일 부족액'],W(Math.max(0,goal-cur))+'억',cur<goal?'추가 필요':'기준 이상',cur>=goal?'good':'bad');
 }
 setCard(cm['예상 마감'],window.SFSalesPace.formatAmount(forecast,M)+'억',forecastSub,M>0&&forecast>=M?'good':'warn');
 window.__SF_PROGRESS_DETAIL={month:m,date:d,hist:samples.map(s=>s.month),
  vals:samples.map(s=>s.progress),samples,p:model.progress};
 window.__SF_FORECAST_V81={...model,salesLast,closedVendors};
 window.dispatchEvent(new Event('sf-forecast-updated'));
}
document.addEventListener('change',e=>{if(e.target?.id==='month')patch()});
window.addEventListener('sf-settings-committed',patch);
window.addEventListener('sf-vendor-close-change',patch);
window.addEventListener('sf-data-refreshed',()=>{cache=null;patch()});
window.addEventListener('sf-core-ready',patch);
if(window.__sfCoreReady)patch();
})();
