(()=>{'use strict';
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
const REGION={'백제약품영등포지점':'수도권2,3','백제약품(주)영남본부':'경남','대전백제약품':'충청','백제약품(주)원주지점':'강원','(주)인천약품':'수도권1','(주)복산나이스':'수도권4,부산','유진약품(주)':'전라','아이팜코리아(주)':'대구'};
const STORE='sales_forecast_v16',CLOSE_KEY='sales_forecast_vendor_closed_v66';
const $=s=>document.querySelector(s),N=v=>Number(v||0);
const W=v=>window.SFSalesPace.decimal(N(v)/1e8);
const E1=v=>Math.round(N(v)/1e7)/10||0;
const PC=v=>window.SFSalesPace.formatRate(v);
const X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EMPTY_ROWS=[],EMPTY_MONTH={total:0,daily:{},latest:''};
let renderTimer=null,dataCache=null,stateSource,stateCache={};

function state(){
 if(localStorage.salesSnapshot)return localStorage.salesSnapshot();
  try{
    const raw=localStorage.getItem(STORE)||localStorage.getItem('sales_forecast_v15')||'{}';
    if(raw!==stateSource){stateSource=raw;stateCache={};stateCache=JSON.parse(raw)||{}}
    return stateCache;
  }catch(e){return{}}
}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function data(z=state()){
  const seed=window.SEED_DATA?.dailyRecords||EMPTY_ROWS,local=z.up||z.uploadRows||z.uploads;
  const uploads=Array.isArray(local)&&local.length?local:(window.__SF_SHARED_UPLOADS||EMPTY_ROWS);
  if(dataCache?.seed===seed&&dataCache.uploads===uploads)return dataCache;

  if(window.sfSalesIndex)return dataCache=window.sfSalesIndex(seed,uploads).radar;
  const replacedDates=new Set(uploads.map(r=>r.d||r.date)),byMonth=new Map();
  function add(d,v,g,a){
    const key=d?.slice(0,7);
    if(!key)return;
    if(!byMonth.has(key))byMonth.set(key,{rows:[],total:0,daily:{},latest:'',entities:null});
    const month=byMonth.get(key),amount=N(a)||0;
    month.rows.push({d,v,g,a:amount});
    month.total+=amount;
    month.daily[d]=(month.daily[d]||0)+amount;
    if(d>month.latest)month.latest=d;
  }
  for(const r of seed)if(!replacedDates.has(r.date))add(r.date,r.vendor||'',r.productGroup||'미분류',r.amount);
  for(const r of uploads)add(r.d||r.date,r.v||r.vendor||'',r.g||r.productGroup||'미분류',r.a??r.amount);
  dataCache={seed,uploads,byMonth,months:[...byMonth.keys()].sort()};
  return dataCache;
}
const cur=()=>$('#month')?.value||'';
const mboValue=(z,month)=>z.mbo?.[month]??$('#mbo')?.value;
function asOfDate(m,salesLast){return window.SFDataReliability?.sourceAsOfDate(window.__sfSharedMeta||{},m,salesLast)||salesLast}
function cum(daily,d){let s=0;for(const[x,v]of Object.entries(daily))if(x<=d)s+=N(v);return s}
function holidaySet(m){const out=new Set(),kr=window.SEED_DATA?.krHolidays2026||{},custom=window.SEED_DATA?.customHolidaysByMonth||{};Object.keys(kr).forEach(d=>{if(d.slice(0,7)===m)out.add(d)});const x=custom[m];if(Array.isArray(x))x.forEach(d=>out.add(String(d)));else if(x&&typeof x==='object')Object.keys(x).forEach(d=>out.add(d));return out}
function biz(m){const[y,mo]=m.split('-').map(Number),a=[],hol=holidaySet(m);for(let d=new Date(Date.UTC(y,mo-1,1));d.getUTCMonth()===mo-1;d.setUTCDate(d.getUTCDate()+1)){const wd=d.getUTCDay(),ds=y+'-'+String(mo).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');if(wd!==0&&wd!==6&&!hol.has(ds))a.push(ds)}return a}
function schedIndex(m,date){if(!date)return null;const b=biz(m),n=b.filter(x=>x<=date).length;return Math.max(0,Math.min(b.length-1,n-1))}
function inferredBounds(m,hist,sched){const b=biz(m),den=Math.max(1,b.length-1),r=[[],[]];hist.forEach(h=>{const hb=biz(h),s=sched[h]||[];[0,1].forEach(k=>{const ix=schedIndex(h,s[k]);if(ix!=null&&hb.length>1)r[k].push(ix/(hb.length-1))})});const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;let r1=avg(r[0])??.55,r2=avg(r[1])??.75,a=Math.round(den*r1),c=Math.round(den*r2);a=Math.max(1,Math.min(Math.max(1,b.length-3),a));c=Math.max(a+1,Math.min(Math.max(a+1,b.length-2),c));return[a,c]}
function bounds(m,hist,sched){const s=sched[m]||[],a=schedIndex(m,s[0]),c=schedIndex(m,s[1]);return a!=null&&c!=null&&c>a?[a,c]:inferredBounds(m,hist,sched)}
function phase(m,date,bnd){const b=biz(m),i=Math.max(0,b.filter(x=>x<=date).length-1),a=bnd[0],c=bnd[1];return i<=a?[0,a?i/a:0]:i<=c?[1,(i-a)/Math.max(1,c-a)]:[2,(i-c)/Math.max(1,b.length-1-c)]}
function eq(m,ph,bnd){const b=biz(m),a=bnd[0],c=bnd[1];let i=ph[0]===0?Math.round(a*ph[1]):ph[0]===1?Math.round(a+(c-a)*ph[1]):Math.round(c+(b.length-1-c)*ph[1]);return b[Math.max(0,Math.min(b.length-1,i))]||''}
function entitiesAt(month,cut){
  if(!month)return{vendors:{},groups:{}};
  if(month.breakdown)return month.breakdown(cut);
  if(month.entities&&month.entities.cut===cut)return month.entities;
  const recent=month.recentEntities||=new Map();
  if(recent.has(cut))return recent.get(cut);
  const vendors={},groups={};
  for(const r of month.rows){
    if(cut&&r.d>cut)continue;
    if(r.v)vendors[r.v]=(vendors[r.v]||0)+r.a;
    if(r.g)groups[r.g]=(groups[r.g]||0)+r.a;
  }
  month.entities={cut,vendors,groups};
  if(recent.size>=6)recent.delete(recent.keys().next().value);
  recent.set(cut,month.entities);
  return month.entities;
}
function classify(now,expected){const diff=now-expected,ratio=expected?now/expected:(now>0?9:0),material=Math.max(now,expected);if(material<3e7)return null;if(ratio<.70&&diff<-2e7)return{signal:'부진',tone:'bad',score:Math.abs(diff)*(1+(.70-ratio))};if(ratio>1.45&&diff>2e7)return{signal:'급증',tone:'up',score:Math.abs(diff)*(1+(ratio-1.45)*.4)};if(ratio<.85&&diff<-1e7)return{signal:'주의',tone:'warn',score:Math.abs(diff)*.7};if(ratio>1.25&&diff>1e7)return{signal:'증가',tone:'up',score:Math.abs(diff)*.6};return null}
function analyze(z=state(),index=data(z)){
  const m=cur(),summary=month=>index.byMonth.get(month)||EMPTY_MONTH,total=month=>summary(month).total;
  const salesLast=summary(m).latest,last=asOfDate(m,salesLast),allMonths=index.months,displayHist=allMonths.filter(x=>x<m&&total(x)>0),hist=displayHist.slice(-5),sched=window.sfForecastSchedule(z.sched);
  if(!m||!last||!hist.length)return null;
  const ph=phase(m,last,bounds(m,hist,sched)),cuts={};hist.forEach(h=>cuts[h]=eq(h,ph,bounds(h,hist,sched)));
  const historySamples=hist.map(h=>{const {total:close,daily}=summary(h),booked=cum(daily,cuts[h]),p=close>0?booked/close:0;return{month:h,close,progress:p,remaining:Math.max(0,close-booked)}}).filter(s=>Number.isFinite(s.progress)&&s.progress>=0&&s.progress<1.4);
  const progressVals=historySamples.map(s=>s.progress),progress=progressVals.length?progressVals.reduce((a,b)=>a+b,0)/progressVals.length:0;
  const current=total(m),mbo=N(mboValue(z,m))*1e8,closed=new Set(closeState()[m]||[]);
  const closedCount=KEY.filter(name=>closed.has(name)).length,allClosed=KEY.every(name=>closed.has(name));
  const mboMet=mbo>0&&current>=mbo,recent3Months=hist.slice(-3);
  const recent3CloseAvg=recent3Months.length?recent3Months.reduce((s,x)=>s+total(x),0)/recent3Months.length:0;
  const bcur=biz(m),elapsedBiz=Math.max(1,bcur.filter(d=>d<=last).length);
  const engine=window.__SF_FORECAST_V81;
  const sameMonth=engine?.month===m&&engine.date===last&&engine.effectiveCurrent===current&&engine.mbo===mbo;
  const boundary=sameMonth?engine.boundary:window.__sfBoundaryAdjust({current,mbo,recentAvg:recent3CloseAvg,rawProgress:progress,
    histProgress:progressVals,historySamples,elapsedBiz,totalBiz:bcur.length,allClosed,pastMonth:m<allMonths.at(-1)});
  const {forecast,rawForecast,finalized,paceRate:forecastRate}=boundary;
  const remain=mbo?Math.max(0,mbo-current):0,remainingBiz=finalized?0:bcur.filter(d=>d>last).length,needDaily=finalized?0:(remain>0?(remainingBiz?remain/remainingBiz:remain):0),forecastVsRecent3=recent3CloseAvg&&forecast!=null?forecast/recent3CloseAvg:null;
  const {vendors:curV,groups:curG}=entitiesAt(index.byMonth.get(m),last);
  const histV={},histG={};
  for(const h of hist){const {vendors,groups}=entitiesAt(index.byMonth.get(h),cuts[h]);histV[h]=vendors;histG[h]=groups}
  const vendorStatus=KEY.map(name=>{const expected=hist.reduce((s,h)=>s+N(histV[h]?.[name]),0)/hist.length,now=N(curV[name]),q=classify(now,expected),isClosed=closed.has(name);return{name,region:REGION[name]||'',expected,now,diff:now-expected,ratio:expected>0?now/expected:null,signal:isClosed?'마감완료':(q?.signal||'정상'),tone:isClosed?'closed':(q?.tone||'good'),closed:isClosed}});
  const names=[...new Set(Object.keys(curG).concat(hist.flatMap(h=>Object.keys(histG[h]||{}))))];
  const groupIssues=names.map(name=>{const expected=hist.reduce((s,h)=>s+N(histG[h]?.[name]),0)/hist.length,now=N(curG[name]),q=classify(now,expected);return q?{name,expected,now,diff:now-expected,ratio:expected>0?now/expected:null,signal:q.signal,tone:q.tone,score:q.score}:null}).filter(Boolean).sort((a,b)=>b.score-a.score);
  let closeSignal='관찰',closeTone='neutral';
  if(finalized){if(mbo&&!mboMet){closeSignal='마감완료 · MBO 미달';closeTone='warn'}else if(mboMet){closeSignal='MBO 달성';closeTone='good'}else{closeSignal='마감완료';closeTone='good'}}
  else if(mbo){if(forecastRate!=null&&forecastRate<.95){closeSignal='위험';closeTone='bad'}else if(forecastRate!=null&&forecastRate<1){closeSignal='주의';closeTone='warn'}else if(forecastVsRecent3!=null&&forecastVsRecent3<.9){closeSignal='추세 주의';closeTone='warn'}else{closeSignal='모형상 목표 이상';closeTone='good'}}else closeSignal='MBO 미입력';
  return{month:m,last,salesLast,hist,displayHist,progress,current,mbo,mboMet,rawForecast,forecast,forecastRate,remain,remainingBiz,needDaily,recent3Months,recent3CloseAvg,forecastVsRecent3,closeSignal,closeTone,vendorStatus,groupIssues,closedCount,allClosed,finalized,boundary};
}
function style(){if($('#decisionRadarV93Style'))return;const s=document.createElement('style');s.id='decisionRadarV93Style';s.textContent='.sf-radar{border-color:rgba(56,189,248,.24)!important}.sf-radar .head{margin-bottom:14px!important}.sf-radar-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px}.sf-radar-kpi{background:rgba(15,23,42,.42);border:1px solid rgba(148,163,184,.14);border-radius:12px;padding:12px 13px;min-height:88px}.sf-radar-kpi .k{font-size:10.5px;color:#94A3B8;font-weight:800}.sf-radar-kpi .v{margin-top:7px;font-size:20px;font-weight:900;letter-spacing:-.03em;color:#E2E8F0}.sf-radar-kpi .s{margin-top:5px;font-size:10px;color:#8297AC;line-height:1.4}.sf-radar-good{color:#34D399!important}.sf-radar-warn{color:#FBBF24!important}.sf-radar-bad{color:#FB7185!important}.sf-radar-up{color:#60A5FA!important}.sf-radar-closed{color:#94A3B8!important}.sf-radar-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.sf-radar-box{background:rgba(10,18,32,.25);border:1px solid rgba(148,163,184,.12);border-radius:12px;overflow:hidden}.sf-radar-box h4{margin:0;padding:11px 12px 4px;font-size:12px;color:#E2E8F0}.sf-radar-box p{margin:0;padding:0 12px 9px;font-size:9.5px;color:#7F93A9}.sf-radar-scroll{max-height:330px;overflow:auto;scrollbar-gutter:stable}.sf-radar-scroll th{position:sticky;top:0;z-index:3}.sf-radar-box table{font-size:10.5px}.sf-radar-box th{font-size:9.5px;padding:7px 8px!important}.sf-radar-box td{padding:8px!important}.sf-radar-link{border:0;background:none;color:#E2E8F0;font:inherit;font-weight:800;padding:0;cursor:pointer;text-align:left}.sf-radar-link:hover{color:#67E8F9;text-decoration:underline}.sf-radar-signal{display:inline-block;padding:2px 6px;border-radius:999px;font-size:9px;font-weight:900;border:1px solid currentColor}.sf-radar-empty{padding:18px 12px!important;text-align:center!important;color:#8297AC!important}.sf-radar-note{font-size:10px;color:#7DD3FC;font-weight:800}.sf-radar-trend{margin:0 0 12px;padding:12px 13px;border:1px solid rgba(148,163,184,.12);border-radius:12px;background:rgba(10,18,32,.25)}.sf-radar-trend-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-end;margin-bottom:8px}.sf-radar-trend-head b{font-size:12px;color:#E2E8F0}.sf-radar-trend-head span{font-size:9.5px;color:#8297AC}.sf-radar-trend svg{display:block;width:100%;height:auto;max-height:220px}.sf-radar-trend-scroll{overflow-x:auto;overflow-y:hidden;scrollbar-gutter:stable;padding-bottom:2px;overscroll-behavior-inline:contain}.sf-radar-legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:5px;color:#8297AC;font-size:9px}.sf-radar-legend i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:4px;vertical-align:-1px}.sf-radar-legend .hist{background:#64748B}.sf-radar-legend .average{background:#CBD5E1}.sf-radar-legend .actual{background:#14B8A6}.sf-radar-legend .forecast{background:#38BDF8}.sf-radar-legend .target{background:#FBBF24}.sf-radar-trend-head>div{display:flex;flex-direction:column;gap:3px}.sf-radar-trend-state{padding:4px 8px;border-radius:999px;font-size:9px;font-weight:900;border:1px solid rgba(148,163,184,.18)}.sf-radar-trend-state.done{color:#86EFAC;border-color:rgba(134,239,172,.28);background:rgba(34,197,94,.08)}.sf-radar-trend-state.live{color:#7DD3FC;border-color:rgba(125,211,252,.28);background:rgba(56,189,248,.07)}.sf-radar-chart-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 0 8px}.sf-radar-chart-stats>div{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:rgba(15,23,42,.34);border:1px solid rgba(148,163,184,.09)}.sf-radar-chart-stats span{font-size:8.8px;color:#8297AC}.sf-radar-chart-stats b{font-size:10.5px;color:#DCE7F0}.sf-radar-chart-stats b.actual{color:#5EEAD4}.sf-radar-chart-stats b.good{color:#86EFAC}.sf-radar-chart-stats b.warn{color:#FBBF24}@media(max-width:1050px){.sf-radar-kpis,.sf-radar-grid{grid-template-columns:1fr 1fr}.sf-radar-chart-stats{grid-template-columns:1fr}}@media(max-width:650px){.sf-radar-kpis,.sf-radar-grid{grid-template-columns:1fr}}';document.head.appendChild(s)}

function enhanceTrendStyle(){if($('#decisionRadarV105Style'))return;const s=document.createElement('style');s.id='decisionRadarV105Style';s.textContent=
'.sf-radar-trend{padding:14px 15px 13px!important;background:linear-gradient(180deg,rgba(10,18,32,.34),rgba(8,18,31,.22))!important}'+
'.sf-radar-trend-head{align-items:center!important;margin-bottom:10px!important}.sf-radar-trend-head b{font-size:13px!important;letter-spacing:-.01em}.sf-radar-trend-head>div>span{font-size:9.5px!important;line-height:1.45}'+
'.sf-radar-viz-chips{display:flex;gap:7px;flex-wrap:wrap;margin:0 0 9px}.sf-radar-viz-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border-radius:999px;background:rgba(15,23,42,.5);border:1px solid rgba(148,163,184,.11);font-size:9px;color:#90A4B8}.sf-radar-viz-chip b{font-size:10.5px;color:#E6EEF7}.sf-radar-viz-chip.actual b{color:#5EEAD4}.sf-radar-viz-chip.forecast b{color:#7DD3FC}.sf-radar-viz-chip.target b{color:#FBBF24}'+
'.sf-radar-main-svg{display:block;width:100%!important;height:auto!important;max-height:none!important;min-height:260px}.sf-radar-trend-scroll{border:1px solid rgba(148,163,184,.08);border-radius:11px;background:linear-gradient(180deg,rgba(15,23,42,.18),rgba(15,23,42,.05));padding:4px 0 1px!important}'+
'.sf-radar-viz-grid{display:grid;grid-template-columns:1.02fr 1.52fr 1.18fr 1.16fr;gap:9px;margin-top:10px}.sf-radar-viz-card{min-height:126px;padding:10px 11px;border:1px solid rgba(148,163,184,.10);border-radius:11px;background:rgba(15,23,42,.30);overflow:hidden}.sf-radar-viz-card .t{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:9.5px;color:#91A5B8;font-weight:800}.sf-radar-viz-card .t b{font-size:10.5px;color:#DFE9F3}.sf-radar-viz-card .n{font-size:8.5px;color:#71869A;line-height:1.35;margin-top:3px}'+
'.sf-radar-ring-wrap{display:flex;align-items:center;gap:10px;margin-top:6px}.sf-radar-ring{width:78px!important;height:78px!important;max-height:none!important;flex:0 0 auto}.sf-radar-ring-kpis{display:grid;gap:5px;min-width:0}.sf-radar-ring-kpis span{font-size:8px;color:#8297AC}.sf-radar-ring-kpis b{display:block;font-size:13px;color:#E2E8F0;margin-top:1px}.sf-radar-ring-kpis b.teal{color:#5EEAD4}.sf-radar-ring-kpis b.cyan{color:#7DD3FC}'+
'.sf-radar-bullet-labels{display:flex;justify-content:space-between;gap:8px;margin-top:14px;font-size:8px;color:#8195A8}.sf-radar-bullet-track{position:relative;height:18px;border-radius:999px;background:#162538;border:1px solid rgba(148,163,184,.12);margin-top:6px;overflow:visible}.sf-radar-bullet-forecast{position:absolute;left:0;top:3px;height:10px;border-radius:999px;background:rgba(56,189,248,.24);box-shadow:inset 0 0 0 1px rgba(56,189,248,.36)}.sf-radar-bullet-current{position:absolute;left:0;top:3px;height:10px;border-radius:999px;background:#14B8A6}.sf-radar-bullet-marker{position:absolute;top:-5px;width:2px;height:26px;border-radius:2px}.sf-radar-bullet-marker.target{background:#FBBF24}.sf-radar-bullet-marker.avg{background:#CBD5E1;opacity:.85}.sf-radar-bullet-legend{display:flex;gap:9px;flex-wrap:wrap;margin-top:9px;font-size:8px;color:#8297AC}.sf-radar-bullet-legend i{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:3px}.sf-radar-bullet-legend .c{background:#14B8A6}.sf-radar-bullet-legend .f{background:#38BDF8}.sf-radar-bullet-legend .m{background:#FBBF24}.sf-radar-bullet-legend .a{background:#CBD5E1}'+
'.sf-radar-delta-list{display:grid;gap:9px;margin-top:10px}.sf-radar-delta-row{display:grid;grid-template-columns:68px 1fr 55px;gap:6px;align-items:center}.sf-radar-delta-row>span{font-size:8px;color:#8297AC}.sf-radar-delta-row>b{font-size:9.5px;text-align:right;color:#DCE7F0}.sf-radar-delta-row>b.pos{color:#86EFAC}.sf-radar-delta-row>b.neg{color:#FBBF24}.sf-radar-delta-track{position:relative;height:11px;border-radius:4px;background:rgba(30,41,59,.72);overflow:hidden}.sf-radar-delta-track:after{content:"";position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(226,232,240,.22)}.sf-radar-delta-bar{position:absolute;top:2px;height:7px;border-radius:3px}.sf-radar-delta-bar.pos{left:50%;background:#34D399}.sf-radar-delta-bar.neg{right:50%;background:#F59E0B}'+
'.sf-radar-bridge-svg{display:block!important;width:100%!important;height:86px!important;max-height:none!important;margin-top:5px}.sf-radar-legend{margin-top:8px!important;padding-top:7px;border-top:1px solid rgba(148,163,184,.08)}'+
'@media(max-width:1250px){.sf-radar-viz-grid{grid-template-columns:1fr 1fr}}@media(max-width:720px){.sf-radar-viz-grid{grid-template-columns:1fr}.sf-radar-main-svg{min-height:220px}.sf-radar-viz-card{min-height:116px}}';
document.head.appendChild(s)}

function toneClass(t){return t==='good'?'sf-radar-good':t==='bad'?'sf-radar-bad':t==='warn'?'sf-radar-warn':t==='up'?'sf-radar-up':t==='closed'?'sf-radar-closed':''}
function vendorTable(items){return'<table><thead><tr><th>권역</th><th>업체</th><th>현재</th><th>동일위치 기준</th><th>편차</th><th>수준</th><th>상태</th></tr></thead><tbody>'+items.map(x=>'<tr><td>'+X(x.region)+'</td><td><button type="button" class="sf-radar-link" data-radar-vendor="'+X(x.name)+'">'+X(x.name)+'</button></td><td>'+W(x.now)+'</td><td>'+W(x.expected)+'</td><td class="'+(x.diff>=0?'sf-radar-up':'sf-radar-bad')+'">'+(x.diff>=0?'+':'')+W(x.diff)+'</td><td class="'+toneClass(x.tone)+'">'+PC(x.ratio)+'</td><td><span class="sf-radar-signal '+toneClass(x.tone)+'">'+x.signal+'</span></td></tr>').join('')+'</tbody></table>'}
function issueTable(items){if(!items.length)return'<div class="sf-radar-empty">현재 기준 우선 확인 이슈가 없습니다.</div>';return'<table><thead><tr><th>대상</th><th>신호</th><th>현재</th><th>동일위치 기준</th><th>편차</th><th>수준</th></tr></thead><tbody>'+items.map(x=>'<tr><td><button type="button" class="sf-radar-link" data-radar-group="'+X(x.name)+'">'+X(x.name)+'</button></td><td><span class="sf-radar-signal '+toneClass(x.tone)+'">'+x.signal+'</span></td><td>'+W(x.now)+'</td><td>'+W(x.expected)+'</td><td class="'+(x.diff>=0?'sf-radar-up':'sf-radar-bad')+'">'+(x.diff>=0?'+':'')+W(x.diff)+'</td><td class="'+toneClass(x.tone)+'">'+PC(x.ratio)+'</td></tr>').join('')+'</tbody></table>'}

function trendSvg(a,index=data()){
  const hist=a.displayHist?.length?a.displayHist:a.hist,vals=hist.map(m=>({m,v:index.byMonth.get(m)?.total||0})),forecast=a.forecast??a.current,showForecast=!a.finalized&&forecast!=null&&Math.abs(forecast-a.current)>5e6,target=a.mbo||0,avg=a.recent3CloseAvg||0;
  const rolling=vals.map((p,i)=>{const q=vals.slice(Math.max(0,i-2),i+1);return q.reduce((s,x)=>s+x.v,0)/Math.max(1,q.length)});
  const refs=[...vals.map(x=>x.v),...rolling,a.current,avg,target,showForecast?forecast:0].filter(v=>Number.isFinite(v)&&v>0),maxV=Math.max(1,...refs)*1.14,w=Math.max(560,(vals.length+1)*85),h=226,padL=58,padR=28,padT=28,padB=42,plotH=h-padT-padB,plotW=w-padL-padR,n=vals.length+1,step=plotW/Math.max(1,n),x=i=>padL+step*i+step/2,y=v=>padT+plotH-(Math.max(0,v)/maxV)*plotH,label=v=>window.SFSalesPace.formatAmount(v,target)+'억',baseY=y(0),barW=Math.min(56,step*.46),curX=x(n-1),curY=y(a.current),forecastY=y(forecast);
  const currentRate=target?a.current/target:null,forecastRate=target&&forecast!=null?forecast/target:null,deltaMbo=target?E1(a.current-target)*1e8:null,deltaAvg=avg?E1(a.current-avg)*1e8:null,sign=v=>v>0?'+':'',pct=PC,labelsClose=showForecast&&Math.abs(curY-forecastY)<24,clampLabel=v=>Math.max(12,Math.min(h-padB-5,v)),currentLabelY=clampLabel(labelsClose?(forecastY<curY?curY+17:curY-11):curY-12),forecastLabelY=clampLabel(labelsClose?(forecastY<curY?forecastY-10:forecastY+17):forecastY-10);
  let svg='<div class="sf-radar-viz-chips"><span class="sf-radar-viz-chip actual">현재 <b>'+label(a.current)+'</b></span>'+(showForecast?'<span class="sf-radar-viz-chip forecast">예상 <b>'+label(forecast)+'</b></span>':'')+(target?'<span class="sf-radar-viz-chip target">MBO <b>'+label(target)+'</b></span>':'')+(avg?'<span class="sf-radar-viz-chip">최근 3M <b>'+label(avg)+'</b></span>':'')+'</div>';
  svg+='<div class="sf-radar-trend-scroll"><svg class="sf-radar-main-svg" viewBox="0 0 '+w+' '+h+'" style="min-width:'+w+'px" role="img" aria-label="월별 확정 마감 막대, 3개월 이동평균, 현재 누계, 예상 마감과 MBO 기준 비교"><defs><linearGradient id="sfHist105" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8191A5"/><stop offset="100%" stop-color="#435268"/></linearGradient><linearGradient id="sfCurrent105" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2DD4BF"/><stop offset="100%" stop-color="#0F9F93"/></linearGradient></defs>';
  [0,.25,.5,.75,1].forEach(k=>{const v=maxV*k,yy=y(v);svg+='<line x1="'+padL+'" x2="'+(w-padR)+'" y1="'+yy+'" y2="'+yy+'" stroke="rgba(148,163,184,'+(k===0?'.18':'.10')+')" stroke-width="1"/><text x="'+(padL-8)+'" y="'+(yy+3)+'" text-anchor="end" fill="#667B91" font-size="8.5">'+W(v)+'</text>'});
  if(avg){const yy=y(avg);svg+='<line x1="'+padL+'" x2="'+(w-padR)+'" y1="'+yy+'" y2="'+yy+'" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="2 5" opacity=".58"/>'}
  if(target){const yy=y(target);svg+='<line x1="'+padL+'" x2="'+(w-padR)+'" y1="'+yy+'" y2="'+yy+'" stroke="#FBBF24" stroke-width="1.6" stroke-dasharray="7 5"/>'}
  vals.forEach((p,i)=>{const xx=x(i),yy=y(p.v),hh=Math.max(2,baseY-yy);svg+='<rect x="'+(xx-barW/2)+'" y="'+yy+'" width="'+barW+'" height="'+hh+'" rx="7" fill="url(#sfHist105)" opacity=".86"/><text x="'+xx+'" y="'+(h-13)+'" text-anchor="middle" fill="#b5c5db" font-size="11">'+p.m.slice(2).replace('-','.')+'</text>'});
  if(rolling.length){const pts=rolling.map((v,i)=>x(i)+','+y(v)).join(' ');svg+='<polyline points="'+pts+'" fill="none" stroke="#818CF8" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'+rolling.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.1" fill="#111827" stroke="#A5B4FC" stroke-width="1.5"/>').join('')}
  vals.forEach((p,i)=>{const xx=x(i),yy=y(p.v);svg+='<text x="'+xx+'" y="'+Math.max(12,yy-8)+'" text-anchor="middle" fill="#F1F5F9" stroke="#07111F" stroke-width="3.2" paint-order="stroke fill" stroke-linejoin="round" font-size="11.5" font-weight="800">'+W(p.v)+'</text>'});
  const currentH=Math.max(2,baseY-curY);svg+='<rect x="'+(curX-barW/2)+'" y="'+curY+'" width="'+barW+'" height="'+currentH+'" rx="8" fill="url(#sfCurrent105)"/>';
  if(showForecast&&forecast>a.current){const top=forecastY,hh=Math.max(2,curY-top);svg+='<rect x="'+(curX-barW/2)+'" y="'+top+'" width="'+barW+'" height="'+hh+'" rx="8" fill="rgba(56,189,248,.12)" stroke="#38BDF8" stroke-width="1.3" stroke-dasharray="4 3"/>'}
  svg+='<circle cx="'+curX+'" cy="'+curY+'" r="8" fill="rgba(20,184,166,.16)"/><circle cx="'+curX+'" cy="'+curY+'" r="4.5" fill="#14B8A6" stroke="#99F6E4" stroke-width="1.3"/><text x="'+curX+'" y="'+currentLabelY+'" text-anchor="middle" fill="#D9FFF9" stroke="#04101D" stroke-width="4" paint-order="stroke fill" stroke-linejoin="round" font-size="10.8" font-weight="900">'+W(a.current)+'</text><text x="'+curX+'" y="'+(h-13)+'" text-anchor="middle" fill="#5EEAD4" stroke="#07111F" stroke-width="2.4" paint-order="stroke fill" font-size="10.5" font-weight="900">'+a.month.slice(2).replace('-','.')+'</text>';
  if(showForecast){svg+='<circle cx="'+curX+'" cy="'+forecastY+'" r="6.5" fill="#0F172A" stroke="#38BDF8" stroke-width="2"/><text x="'+curX+'" y="'+forecastLabelY+'" text-anchor="middle" fill="#BAE6FD" stroke="#04101D" stroke-width="3.6" paint-order="stroke fill" stroke-linejoin="round" font-size="11.5" font-weight="900">'+window.SFSalesPace.formatAmount(forecast,target)+'</text>'}
  if(a.finalized)svg+='<text x="'+curX+'" y="'+Math.min(h-padB-5,curY+18)+'" text-anchor="middle" fill="#86EFAC" font-size="8.5" font-weight="800">마감완료</text>';
  svg+='</svg></div>';

  const r1=30,circ=2*Math.PI*r1,curDash=Math.max(0,Math.min(1,currentRate||0))*circ,fcDash=Math.max(0,Math.min(1,forecastRate||0))*circ;
  const scaleMax=Math.max(1,a.current,forecast||0,target||0,avg||0)*1.08,curP=Math.min(100,a.current/scaleMax*100),fcP=Math.min(100,(forecast||a.current)/scaleMax*100),mboP=target?Math.min(100,target/scaleMax*100):0,avgP=avg?Math.min(100,avg/scaleMax*100):0;
  const varianceMax=Math.max(1,Math.abs(deltaMbo||0),Math.abs(deltaAvg||0)),deltaRow=(name,val)=>{if(val==null)return '<div class="sf-radar-delta-row"><span>'+name+'</span><div class="sf-radar-delta-track"></div><b>-</b></div>';const wp=Math.min(48,Math.abs(val)/varianceMax*48),cls=val>=0?'pos':'neg';return '<div class="sf-radar-delta-row"><span>'+name+'</span><div class="sf-radar-delta-track"><i class="sf-radar-delta-bar '+cls+'" style="width:'+wp+'%"></i></div><b class="'+cls+'">'+sign(val)+label(val)+'</b></div>'};
  const bridgeMax=Math.max(1,a.current,forecast||0,target||0),bh=58,by=v=>76-(Math.max(0,v)/bridgeMax)*bh,add=Math.max(0,(forecast||a.current)-a.current),gap=target?E1((forecast??a.current)-target)*1e8:null;
  let bridge='<svg class="sf-radar-bridge-svg" viewBox="0 0 250 86" role="img" aria-label="현재 누계에서 예상 추가 매출을 거쳐 예상 마감으로 이어지는 브리지"><line x1="14" x2="238" y1="76" y2="76" stroke="rgba(148,163,184,.20)"/>';
  if(target){const ty=by(target);bridge+='<line x1="14" x2="238" y1="'+ty+'" y2="'+ty+'" stroke="#FBBF24" stroke-dasharray="5 4"/>'}
  const yCur=by(a.current),yFc=by(forecast||a.current);bridge+='<rect x="26" y="'+yCur+'" width="42" height="'+Math.max(2,76-yCur)+'" rx="5" fill="#14B8A6"/><text x="47" y="84" text-anchor="middle" fill="#8297AC" font-size="7.5">현재</text>';
  if(showForecast&&add>0){bridge+='<rect x="103" y="'+yFc+'" width="42" height="'+Math.max(2,yCur-yFc)+'" rx="5" fill="rgba(56,189,248,.38)" stroke="#38BDF8" stroke-dasharray="3 2"/><line x1="68" x2="103" y1="'+yCur+'" y2="'+yCur+'" stroke="#64748B" stroke-dasharray="3 3"/><text x="124" y="84" text-anchor="middle" fill="#8297AC" font-size="7.5">예상 추가</text>'}
  bridge+='<rect x="180" y="'+yFc+'" width="42" height="'+Math.max(2,76-yFc)+'" rx="5" fill="#38BDF8"/><text x="201" y="84" text-anchor="middle" fill="#8297AC" font-size="7.5">'+(a.finalized?'최종':'예상')+'</text></svg>';

  svg+='<details class="sf-more-charts"><summary>달성률과 목표 편차 상세</summary><div class="sf-radar-viz-grid">'+
    '<div class="sf-radar-viz-card"><div class="t"><span>MBO 달성 게이지</span><b>'+(currentRate==null?'-':pct(currentRate))+'</b></div><div class="sf-radar-ring-wrap"><svg class="sf-radar-ring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="30" fill="none" stroke="#1F3145" stroke-width="8"/>'+(target?'<circle cx="40" cy="40" r="30" fill="none" stroke="#38BDF8" stroke-width="8" stroke-linecap="round" stroke-dasharray="'+fcDash+' '+(circ-fcDash)+'" transform="rotate(-90 40 40)" opacity=".45"/><circle cx="40" cy="40" r="23" fill="none" stroke="#193044" stroke-width="7"/><circle cx="40" cy="40" r="23" fill="none" stroke="#14B8A6" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(Math.max(0,Math.min(1,currentRate||0))*2*Math.PI*23)+' '+(2*Math.PI*23-Math.max(0,Math.min(1,currentRate||0))*2*Math.PI*23)+'" transform="rotate(-90 40 40)"/>':'')+'<text x="40" y="43" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="900">'+(currentRate==null?'-':PC(currentRate))+'</text></svg><div class="sf-radar-ring-kpis"><span>현재<b class="teal">'+(currentRate==null?'-':pct(currentRate))+'</b></span><span>'+(a.finalized?'최종':'예상')+'<b class="cyan">'+(forecastRate==null?'-':pct(forecastRate))+'</b></span></div></div><div class="n">안쪽 링=현재, 바깥 링='+(a.finalized?'최종':'예상')+' MBO 달성률</div></div>'+
    '<div class="sf-radar-viz-card"><div class="t"><span>현재 → 예상 포지션</span><b>'+label(a.current)+' → '+label(forecast||a.current)+'</b></div><div class="sf-radar-bullet-labels"><span>0</span><span>'+label(scaleMax)+'</span></div><div class="sf-radar-bullet-track"><i class="sf-radar-bullet-forecast" style="width:'+fcP+'%"></i><i class="sf-radar-bullet-current" style="width:'+curP+'%"></i>'+(target?'<i class="sf-radar-bullet-marker target" style="left:'+mboP+'%"></i>':'')+(avg?'<i class="sf-radar-bullet-marker avg" style="left:'+avgP+'%"></i>':'')+'</div><div class="sf-radar-bullet-legend"><span><i class="c"></i>현재</span><span><i class="f"></i>'+(a.finalized?'최종':'예상')+'</span>'+(target?'<span><i class="m"></i>MBO</span>':'')+(avg?'<span><i class="a"></i>최근3M</span>':'')+'</div><div class="n">한 축에서 현재·예상·MBO·최근 평균의 위치를 바로 비교합니다.</div></div>'+
    '<div class="sf-radar-viz-card"><div class="t"><span>현재 편차</span><b>0 기준 좌/우</b></div><div class="sf-radar-delta-list">'+deltaRow('MBO 대비',deltaMbo)+deltaRow('3M 대비',deltaAvg)+'</div><div class="n">왼쪽=부족, 오른쪽=초과. 금액 편차의 방향과 크기를 표시합니다.</div></div>'+
    '<div class="sf-radar-viz-card"><div class="t"><span>Forecast Bridge</span><b>'+(gap==null?'-':(gap>=0?'+':'')+label(gap))+'</b></div>'+bridge+'<div class="n">현재 누계 + 예상 추가 = '+(a.finalized?'최종':'예상')+' 마감 · 상단 점선은 MBO</div></div>'+
  '</div></details>';

  svg+='<div class="sf-radar-legend"><span><i class="hist"></i>확정월 마감 막대</span><span><i style="background:#818CF8"></i>3M 이동평균</span><span><i class="average"></i>최근 3개월 평균</span><span><i class="actual"></i>'+(a.finalized?'최종 마감':'현재 누계')+'</span>'+(showForecast?'<span><i class="forecast"></i>예상 잔여/마감</span>':'')+(target?'<span><i class="target"></i>MBO 기준</span>':'')+'</div>';
  return svg;
}

function render(){
const z=state(),index=data(z),a=analyze(z,index);style();enhanceTrendStyle();let sec=$('#decisionRadarV93');if(!sec){sec=document.createElement('section');sec.id='decisionRadarV93';sec.className='panel sf-radar';const anchor=$('#kpiFlowSummary')||$('#cards');anchor?.insertAdjacentElement('afterend',sec)}if(!sec)return;
if(!a){
 const month=cur(),[year,number]=month.split('-'),monthLabel=month?year+'년 '+Number(number)+'월':'',hasSales=!!index.byMonth.get(month)?.latest;
 const message=month?(hasSales?'이전 확정월 자료가 없어 동일 수금 진행위치를 비교할 수 없습니다.':'선택한 기준월에 확인할 실적 자료가 없습니다.'):'기준월을 선택하세요.';
 window.SFClosing?.mount(sec);
 delete sec.dataset.trendViewMonth;
 sec.innerHTML='<div class="head"><h3>운영 판단 · 이슈 레이더</h3><p role="status">'+(monthLabel?X(monthLabel)+' · ':'')+message+'</p></div>';
 window.dispatchEvent(new Event('sf-radar-rendered'));
 return;
}
const configuredMbo=mboValue(z,a.month),hasMbo=configuredMbo!=null&&String(configuredMbo).trim()!==''&&Number.isFinite(Number(configuredMbo));
const closeSignal=hasMbo&&a.mbo===0&&!a.finalized?'목표 0.0억':a.closeSignal;
const basis=window.SFDataReliability?.periodBasis?.(window.__sfSharedMeta||{},a.month,a.salesLast)?.basis==='upload'?'업로드 기준':'실적 기준';const histText=a.hist.length?(a.hist[0].slice(2).replace('-','.')+'~'+a.hist.at(-1).slice(2).replace('-','.')):'-',forecastText=a.forecast==null?'-':window.SFSalesPace.formatAmount(a.forecast,a.mbo)+'억',closeSub=a.finalized?(forecastText+' 최종'+(a.allClosed?' · '+a.closedCount+'/'+KEY.length+' 업체 마감':' · 월 마감 실적')+(hasMbo?' · MBO '+W(a.mbo)+'억'+(a.forecastRate!=null?' · '+PC(a.forecastRate):''):'')) : (hasMbo?(forecastText+' 예상 · MBO '+W(a.mbo)+'억'+(a.forecastRate!=null?' · '+PC(a.forecastRate):'')):(forecastText+' 예상 · MBO 미입력')),needSub=a.finalized?'마감완료 · 추가 예상 0.0억':(!hasMbo?'목표를 입력하면 필요 일평균을 표시합니다.':a.remain>0?('잔여 '+a.remainingBiz+'영업일 · 남은 '+W(a.remain)+'억'):'MBO 이상 달성'),recent3Text=a.recent3Months?.length?(a.recent3Months[0].slice(2).replace('-','.')+'~'+a.recent3Months.at(-1).slice(2).replace('-','.')):'-',recentSub=a.forecastVsRecent3!=null?((a.finalized?'최종 마감은':'현재 예상마감은')+' 최근 3개월 평균의 '+PC(a.forecastVsRecent3)+' · '+recent3Text):'최근 3개 확정월 마감 평균',trendRange=a.displayHist?.length?(a.displayHist[0].slice(2).replace('-','.')+'~'+a.displayHist.at(-1).slice(2).replace('-','.')):'-',trendSub=(a.finalized?'마감완료 · 현재 누계가 최종 마감값입니다.':'확정월 마감 · 현재 누계/예상 마감 · 3M 이동평균 · 최근3M/MBO 기준')+' · 확정월 전체 '+trendRange+(a.displayHist?.length>5?' · 좌우 스크롤':'');
const kpis='<div class="sf-radar-kpis"><div class="sf-radar-kpi"><div class="k">월마감 전망</div><div class="v '+toneClass(a.closeTone)+'">'+closeSignal+'</div><div class="s">'+closeSub+'</div></div><div class="sf-radar-kpi"><div class="k">남은 MBO</div><div class="v '+(hasMbo?(a.remain>0?'sf-radar-warn':'sf-radar-good'):'')+'">'+(hasMbo?W(a.remain)+'억':'목표 미입력')+'</div><div class="s">현재 '+W(a.current)+'억'+(hasMbo?' / 목표 '+W(a.mbo)+'억':'')+'</div></div><div class="sf-radar-kpi"><div class="k">잔여 영업일 필요 일평균</div><div class="v '+(a.finalized?'sf-radar-closed':hasMbo?(a.remain>0?(a.remainingBiz===0?'sf-radar-bad':'sf-radar-warn'):'sf-radar-good'):'')+'">'+(hasMbo?W(a.needDaily)+'억':'목표 미입력')+'</div><div class="s">'+needSub+'</div></div><div class="sf-radar-kpi"><div class="k">최근 3개월 마감 평균</div><div class="v">'+W(a.recent3CloseAvg)+'억</div><div class="s">'+recentSub+'</div></div></div>';
const monthly='<div class="sf-radar-trend"><div class="sf-radar-trend-head"><div><b>월 마감 추세</b><span>'+trendSub+'</span></div><span class="sf-radar-trend-state '+(a.finalized?'done':'live')+'">'+(a.finalized?'마감 확정':'진행 중')+'</span></div>'+trendSvg(a,index)+'</div>';
const charts=window.SFClosing?.summary(a,index,window.sfForecastSchedule(z.sched)[a.month],monthly,kpis) || kpis+monthly;
const panel='<div class="head"><div><h3>운영 판단 · 이슈 레이더</h3><p class="sf-radar-note">'+histText+' 수금 단계 비교 · '+basis+' '+a.last+(a.salesLast&&a.salesLast!==a.last?' · 실적 '+a.salesLast+'까지':'')+'</p></div></div>';
const tables='<div class="sf-radar-grid"><div class="sf-radar-box"><h4>관리업체 전체 현황 · 8개</h4><p>업체별 누계와 과거 동일 시점의 평균 매출을 비교합니다.</p><div class="sf-radar-scroll">'+vendorTable(a.vendorStatus)+'</div></div><div class="sf-radar-box"><h4>제품군 이슈 · '+a.groupIssues.length+'건</h4><p>과거 동일 시점 대비 매출 변동이 큰 제품군입니다.</p><div class="sf-radar-scroll">'+issueTable(a.groupIssues)+'</div></div></div>';
sec.innerHTML=panel+charts+tables;
window.SFClosing?.mount(sec,a,index);
window.dispatchEvent(new Event('sf-radar-rendered'))
}
function schedule(){if(renderTimer)return;renderTimer=true;requestAnimationFrame(()=>{renderTimer=false;render()})}
document.addEventListener('click',e=>{const vb=e.target.closest('[data-radar-vendor]');if(vb){window.dispatchEvent(new CustomEvent('sf-radar-vendor-select',{detail:{vendor:vb.dataset.radarVendor||''}}));setTimeout(()=>$('#groupTable')?.closest('section.panel')?.scrollIntoView({behavior:'smooth',block:'start'}),60);return}const gb=e.target.closest('[data-radar-group]');if(gb){const g=gb.dataset.radarGroup||'';window.dispatchEvent(new CustomEvent('sf-radar-vendor-select',{detail:{vendor:''}}));setTimeout(()=>{window.__sfPopulateSkuGroups?.();const s=$('#v51Group');if(s){if(![...s.options].some(o=>o.value===g)){const o=document.createElement('option');o.value=g;o.textContent=g;s.appendChild(o)}s.value=g;s.dispatchEvent(new Event('change',{bubbles:true}))}$('#v51CompareTable')?.closest('section.panel')?.scrollIntoView({behavior:'smooth',block:'start'})},80)}},true);
window.addEventListener('sf-forecast-updated',schedule);
window.addEventListener('sf-data-refreshed',()=>{dataCache=null;schedule()});
schedule();
window.__SF_DECISION_RADAR_V94=true;
})();
