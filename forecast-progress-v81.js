(()=>{'use strict';
const $=s=>document.querySelector(s),N=v=>Number(v||0),W=v=>(N(v)/1e8).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1}),P=v=>window.SFSalesPace.formatRate(v);
const STORE='sales_forecast_v16',CLOSE_KEY='sales_forecast_vendor_closed_v66';
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
const EMPTY_ROWS=[];
let cache=null,timer=null,storedSource,storedSettings;
function state(){
 let z;
 try{
  const raw=localStorage.getItem(STORE)||localStorage.getItem('sales_forecast_v15');
  if(raw!==storedSource){storedSettings=raw?JSON.parse(raw):null;storedSource=raw}
  z=storedSettings;
 }catch{}
 z=z||window.__SF_BOOTSTRAP_LEAN||{};
 const up=z.up||z.uploadRows||z.uploads;
 return{mbo:z.mbo||window.__sfSharedMeta?.mbo||{},sched:window.sfForecastSchedule(z.sched),up:Array.isArray(up)&&up.length?up:window.__SF_SHARED_UPLOADS||EMPTY_ROWS}
}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function build(){
 const z=state(),seed=window.SEED_DATA?.dailyRecords||EMPTY_ROWS,up=z.up;
 if(cache?.seed===seed&&cache.up===up)return{...cache,z};
 const replaced=new Set(up.map(r=>r.d||r.date)),dailies={};
 function add(date,amount){
  if(!date)return;
  const month=date.slice(0,7),days=dailies[month]||(dailies[month]={});
  days[date]=(days[date]||0)+N(amount);
 }
 for(const r of seed)if(!replaced.has(r.date))add(r.date,r.amount);
 for(const r of up)add(r.d||r.date,r.a??r.amount);
 const totals=Object.fromEntries(Object.entries(dailies).map(([m,days])=>[m,Object.values(days).reduce((s,a)=>s+a,0)]));
 cache={seed,up,dailies,totals,months:Object.keys(dailies).sort()};return{...cache,z}
}
function biz(m){const[y,mo]=m.split('-').map(Number),a=[],kr=window.SEED_DATA?.krHolidays2026||{},custom=window.SEED_DATA?.customHolidaysByMonth||{},hol=new Set(Object.keys(kr).filter(d=>d.slice(0,7)===m));const x=custom[m];if(Array.isArray(x))x.forEach(d=>hol.add(String(d)));else if(x&&typeof x==='object')Object.keys(x).forEach(d=>hol.add(d));for(let d=new Date(y,mo-1,1);d.getMonth()===mo-1;d.setDate(d.getDate()+1)){const ds=`${y}-${String(mo).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;if(d.getDay()!=0&&d.getDay()!=6&&!hol.has(ds))a.push(ds)}return a}
function latest(o){return Object.keys(o||{}).sort().at(-1)||null}function asOfDate(m,o){const salesLast=latest(o);return window.SFDataReliability?.sourceAsOfDate(window.__sfSharedMeta||{},m,salesLast)||salesLast}function cum(o,d){let s=0;for(const [x,v] of Object.entries(o||{}))if(x<=d)s+=v;return s}
function schedIndex(m,date){if(!date)return null;const b=biz(m),n=b.filter(x=>x<=date).length;return Math.max(0,Math.min(b.length-1,n-1))}
function inferredBounds(cur,hist,sched){const b=biz(cur),den=Math.max(1,b.length-1),r=[[],[]];hist.forEach(m=>{const hb=biz(m),s=sched[m]||[];[0,1].forEach(k=>{const ix=schedIndex(m,s[k]);if(ix!=null&&hb.length>1)r[k].push(ix/(hb.length-1))})});const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;let r1=avg(r[0])??.55,r2=avg(r[1])??.75,a=Math.round(den*r1),c=Math.round(den*r2);a=Math.max(1,Math.min(b.length-3,a));c=Math.max(a+1,Math.min(b.length-2,c));return[a,c]}
function bounds(m,hist,sched){const s=sched[m]||[],a=schedIndex(m,s[0]),c=schedIndex(m,s[1]);return a!=null&&c!=null&&c>a?[a,c]:inferredBounds(m,hist,sched)}
function phase(m,date,bnd){const b=biz(m),i=Math.max(0,b.filter(x=>x<=date).length-1),[a,c]=bnd;return i<=a?[0,a?i/a:0]:i<=c?[1,(i-a)/Math.max(1,c-a)]:[2,(i-c)/Math.max(1,b.length-1-c)]}
function eq(m,ph,bnd){const b=biz(m),[a,c]=bnd;let i=ph[0]===0?Math.round(a*ph[1]):ph[0]===1?Math.round(a+(c-a)*ph[1]):Math.round(c+(b.length-1-c)*ph[1]);return b[Math.max(0,Math.min(b.length-1,i))]}
function progress(m,d,data){
 // Use the five latest finished months regardless of size; avoid a 230eok selection floor.
 const hist=data.months.filter(x=>x<m&&data.totals[x]>0).slice(-5);
 if(!hist.length){window.__SF_PROGRESS_DETAIL={month:m,date:d,hist:[],vals:[],samples:[],p:0};return 0}
 const ph=phase(m,d,bounds(m,hist,data.z.sched)),vals=[],samples=[];
 hist.forEach(h=>{
  const f=data.totals[h],cut=eq(h,ph,bounds(h,hist,data.z.sched));
  const booked=cum(data.dailies[h],cut),r=booked/f;
  if(Number.isFinite(r)&&r>=0&&r<1.4){vals.push(r);samples.push({month:h,cut,close:f,progress:r,remaining:Math.max(0,f-booked)})}
 });
 const p=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:0;
 window.__SF_PROGRESS_DETAIL={month:m,date:d,hist:[...hist],vals:[...vals],samples,p};
 return p;
}
function cardMap(){
 const keyed={forecast:'예상 마감',forecastRate:'예상 MBO 달성률',paceTarget:'기준일 목표 누계',paceRate:'기준일 달성률'};
 const map={};document.querySelectorAll('#cards .card').forEach(card=>{
  const label=card.querySelector('.label')?.textContent?.trim();if(label)map[label]=card;
  const key=keyed[card.dataset?.kpiKey];if(key)map[key]=card;
 });return map;
}function setCard(c,val,sub,cls){if(!c)return;const v=c.querySelector('.value'),s=c.querySelector('.sub')||c.querySelector('.sf-state-meta');if(v){v.textContent=val;v.classList.remove('good','warn','bad','info');if(cls)v.classList.add(cls)}if(s&&sub!=null)s.textContent=sub}
function patch(){
 const m=$('#month')?.value||'',data=build(),o=data.dailies[m]||{},salesLast=latest(o),d=asOfDate(m,o);
 if(!m||!d){
  if(window.__SF_FORECAST_V81){window.__SF_FORECAST_V81=null;window.dispatchEvent(new Event('sf-forecast-updated'))}
  return;
 }
 const stored=data.z.mbo?.[m],mboValue=stored==null?Number($('#mbo')?.value||0):Number(stored);
 const M=Math.max(0,Number.isFinite(mboValue)?mboValue:0)*1e8;
 const cur=data.totals[m]||0,p=progress(m,d,data);
 const closedVendors=closeState()[m]||[],closed=KEY.every(v=>closedVendors.includes(v)),detail=window.__SF_PROGRESS_DETAIL||{};
 const hist=detail.hist||data.months.filter(x=>x<m&&data.totals[x]>0).slice(-5);
 const recentHist=hist.slice(-3),recentAvg=recentHist.length?recentHist.reduce((s,h)=>s+N(data.totals[h]),0)/recentHist.length:0;
 const b=biz(m),elapsedBiz=Math.max(1,b.filter(x=>x<=d).length);
 const adj=window.__sfBoundaryAdjust({
  current:cur,mbo:M,recentAvg,rawProgress:p,histProgress:detail.vals||[],historySamples:detail.samples||[],
  elapsedBiz,totalBiz:b.length,allClosed:closed,pastMonth:m<data.months.at(-1)
 });
 const {goal,paceRate,progressForGoal,forecast,ruleApplied}=adj,cm=cardMap();
 const final=adj.finalized;
 const forecastSub=closed?'전체 관리업체 마감완료 · 실제 누계'
  :final?'마감 실적 · 실제 누계'
  :M>0?'월 MBO × 기준일 달성률':'과거 확정월 실적 기준';
 const paceSub=final?'마감 기준 · 월 MBO':adj.businessDayFallback?'경과 영업일 ÷ 전체 영업일':'확정월 동일 수금 진행위치 기준';
 if(goal>0){
  setCard(cm['기준일 목표 누계'],W(goal)+'억',paceSub,'info');
  setCard(cm['기준일 달성률'],P(paceRate),'실제 누계 ÷ 기준일 목표',cur>=goal?'good':'bad');
  setCard(cm['기준일 부족액'],W(Math.max(0,goal-cur))+'억',cur<goal?'추가 필요':'기준 이상',cur>=goal?'good':'bad');
 }
 setCard(cm['예상 마감'],window.SFSalesPace.formatAmount(forecast,M)+'억',forecastSub,M>0&&forecast>=M?'good':'warn');
 if(M>0)setCard(cm['예상 MBO 달성률'],P(paceRate),final?'실제 누계 ÷ MBO':'예상 마감 ÷ MBO',forecast>=M?'good':'warn');
 window.__SF_FORECAST_V81={month:m,date:d,salesLast,progress:p,goalProgress:progressForGoal,goal,paceRate,forecast,
  rawForecast:adj.rawForecast,effectiveCurrent:cur,allClosed:closed,boundary:adj,ruleApplied,closedVendors,
  historyCuts:Object.fromEntries(detail.samples.map(s=>[s.month,s.cut]))};
 window.dispatchEvent(new Event('sf-forecast-updated'));
}
function schedule(delay=60){clearTimeout(timer);timer=setTimeout(patch,delay)}
document.addEventListener('change',e=>{if(e.target?.id==='month')schedule()});window.addEventListener('sf-settings-committed',()=>schedule(30));window.addEventListener('sf-vendor-close-change',()=>schedule(30));window.addEventListener('sf-data-refreshed',()=>{cache=null;schedule(20)});window.addEventListener('sf-core-ready',()=>schedule(120));setTimeout(()=>schedule(0),900);
})();
