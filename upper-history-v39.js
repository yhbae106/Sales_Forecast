(()=>{'use strict';
const $=s=>document.querySelector(s),N=v=>Number(v||0),W=v=>window.SFSalesPace.decimal(N(v)/1e8),X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY=[['수도권2,3','백제약품영등포지점'],['경남','백제약품(주)영남본부'],['충청','대전백제약품'],['강원','백제약품(주)원주지점'],['수도권1','(주)인천약품'],['수도권4,부산','(주)복산나이스'],['전라','유진약품(주)'],['대구','아이팜코리아(주)']],KN=KEY.map(x=>x[1]),BK=KEY.slice(0,4).map(x=>x[1]);
let upperVendor='',busy=false,lastViewMonth='';
function style(){if($('#upperHistoryV39Style'))return;const s=document.createElement('style');s.id='upperHistoryV39Style';s.textContent=`#vendorTable.v39-history th,#vendorTable.v39-history td{padding:8px 9px}#vendorTable.v39-history th:not(:first-child):not(:nth-child(2)),#vendorTable.v39-history td:not(:first-child):not(:nth-child(2)){text-align:right}.v39-current{background:linear-gradient(180deg,rgba(34,211,238,.13),rgba(20,184,166,.09))!important;color:#D5FFF8!important;border-left:2px solid rgba(34,211,238,.72)!important;border-right:2px solid rgba(34,211,238,.72)!important;font-size:13.2px!important;font-weight:950!important;letter-spacing:.01em!important;text-shadow:0 1px 0 #06131f,0 0 10px rgba(45,212,191,.20)!important}.v39-current-head{background:linear-gradient(180deg,#15364d,#123047)!important;color:#DDFBFF!important;border-left:2px solid rgba(34,211,238,.82)!important;border-right:2px solid rgba(34,211,238,.82)!important;border-top:2px solid rgba(34,211,238,.82)!important;font-weight:950!important;box-shadow:inset 0 0 0 1px rgba(125,211,252,.08)!important}.v39-overview .v39-current{border-bottom:2px solid rgba(34,211,238,.92)!important;background:linear-gradient(180deg,#15506b,#0f4058)!important;color:#E7FFFC!important}.v39-overview td{background:linear-gradient(90deg,#164e6e,#0e334d)!important;border-top:2px solid #4fd1c5!important;border-bottom:2px solid #4fd1c5!important;font-weight:900!important}.v39-click{cursor:pointer}.v39-click:hover td{background:rgba(79,209,197,.08)}.v39-selected td{background:rgba(79,209,197,.11)!important}.v39-cta{display:inline-flex;align-items:center;padding:6px 10px;border-radius:999px;background:#4fd1c5;color:#062033;font-size:10px;font-weight:900}.v39-month-note{color:#91a9c1;font-size:11px}.v39-pos{color:#59d98e!important}.v39-neg{color:#ff7285!important}.v39-rate-good{color:#59d98e!important}.v39-rate-bad{color:#ff7285!important}.sf-ratebar{position:relative;display:inline-flex;justify-content:flex-end;align-items:center;min-width:78px;height:20px;padding:0 6px;border-radius:6px;overflow:hidden;background:rgba(148,163,184,.08)}.sf-ratebar i{position:absolute;inset:0 auto 0 0;width:var(--rate);opacity:.18}.v39-rate-good .sf-ratebar i{background:#34D399}.v39-rate-bad .sf-ratebar i{background:#FB7185}.v39-rate-neutral{color:#9CAFC3!important}.v39-rate-neutral .sf-ratebar{background:rgba(148,163,184,.06)}#vendorTable.v39-history td.v39-rate-good,#vendorTable.v39-history tr.subtotal td.v39-rate-good,#vendorTable.v39-history tr.v39-overview td.v39-rate-good{color:#59d98e!important}#vendorTable.v39-history td.v39-rate-bad,#vendorTable.v39-history tr.subtotal td.v39-rate-bad,#vendorTable.v39-history tr.v39-overview td.v39-rate-bad{color:#ff7285!important}#vendorTable.v39-history td.v39-rate-neutral,#vendorTable.v39-history tr.subtotal td.v39-rate-neutral,#vendorTable.v39-history tr.v39-overview td.v39-rate-neutral{color:#9CAFC3!important}#vendorTable.v39-history td.v39-pos{color:#59d98e!important}#vendorTable.v39-history td.v39-neg{color:#ff7285!important}.v39-comparison{white-space:nowrap}.v39-benchmark{color:#C2DAE7!important;font-weight:800!important}.sf-ratebar b{position:relative;z-index:1;font-size:10px}.v39-history{min-width:var(--v39-min-width,1280px)}.v39-scroll-note{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:2px 6px;border:1px solid rgba(148,163,184,.18);border-radius:999px;color:#9fb2c5;background:rgba(15,23,42,.26);font-size:9.5px;font-weight:800;white-space:nowrap}`;document.head.appendChild(s)}
const emptyRows=[];
let dataCache=null, savedText, savedState={};
function state(){
 if(localStorage.salesSnapshot)return localStorage.salesSnapshot();
 try{
  const text=localStorage.getItem('sales_forecast_v16')||localStorage.getItem('sales_forecast_v15')||'{}';
  if(text!==savedText){savedState=JSON.parse(text)||{};savedText=text}
  return savedState;
 }catch{return {}}
}
function data(settings){
 const source=settings.up||settings.uploadRows||settings.uploads;
 const uploads=Array.isArray(source)&&source.length?source:(window.__SF_SHARED_UPLOADS||emptyRows);
 const seed=window.SEED_DATA?.dailyRecords||emptyRows;
 if(dataCache&&dataCache.seed===seed&&dataCache.uploads===uploads)return dataCache;
 if(window.sfSalesIndex){
  const index=window.sfSalesIndex(seed,uploads),vendor={};
  const source=index.vendorDays||index.byMonth;
  for(const [month,rows] of source)vendor[month]=sameDateMap(rows,null);
  paceCache=null;
  return dataCache={seed,uploads,vendor,byMonth:Object.fromEntries(source),last:index.last,months:index.months};
 }
 const replaced=new Set(uploads.map(r=>r.d||r.date));
 const byMonth={},vendor={},last={};
 function add(date,name,amount){
  if(!date)return;
  const m=date.slice(0,7);
  (byMonth[m]||=[]).push({d:date,v:name,a:amount});
  if(!last[m]||date>last[m])last[m]=date;
  const totals=vendor[m]||={__total:0,__outside:0,__bk:0};
  totals.__total+=amount;
  if(KN.includes(name))totals[name]=(totals[name]||0)+amount;else totals.__outside+=amount;
  if(BK.includes(name))totals.__bk+=amount;
 }
 for(const r of seed)if(!replaced.has(r.date))add(r.date,r.vendor||'',N(r.amount));
 for(const r of uploads)add(r.d||r.date,r.v||r.vendor||'',N(r.a??r.amount));
 paceCache=null;
 dataCache={seed,uploads,byMonth,vendor,last,months:Object.keys(byMonth).sort()};
 return dataCache;
}
const active=()=>$('#month')?.value||'';
function amount(totals,v,m){const vm=totals[m]||{};if(v==='백제약품 전체 합계')return N(vm.__bk);if(v==='권역 외 업체')return N(vm.__outside);if(!v)return N(vm.__total);return N(vm[v])}

const DEFAULT_S={'2026-04':['2026-04-21','2026-04-24'],'2026-05':['2026-05-20','2026-05-26'],'2026-06':['2026-06-19','2026-06-24'],'2026-07':['2026-07-22','2026-07-27'],'2026-08':['2026-08-20','2026-08-25']};
let paceCache=null,paceSig='';
function holidays(m){const out=new Set(),kr=window.SEED_DATA?.krHolidays2026||{},custom=window.SEED_DATA?.customHolidaysByMonth||{};Object.keys(kr).forEach(d=>{if(d.slice(0,7)===m)out.add(d)});const x=custom[m];if(Array.isArray(x))x.forEach(d=>out.add(String(d)));else if(x&&typeof x==='object')Object.keys(x).forEach(d=>out.add(d));return out}
function biz(m){const [y,mo]=m.split('-').map(Number),out=[],hol=holidays(m);for(let d=new Date(Date.UTC(y,mo-1,1));d.getUTCMonth()===mo-1;d.setUTCDate(d.getUTCDate()+1)){const wd=d.getUTCDay(),ds=y+'-'+String(mo).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');if(wd!==0&&wd!==6&&!hol.has(ds))out.push(ds)}return out}
function schedIndex(m,date){if(!date)return null;const b=biz(m);return Math.max(0,Math.min(b.length-1,b.filter(d=>d<=date).length-1))}
function inferredBounds(m,hist,sched){const b=biz(m),den=Math.max(1,b.length-1),a=[[],[]];hist.forEach(h=>{const hb=biz(h),s=sched[h]||[];[0,1].forEach(k=>{const ix=schedIndex(h,s[k]);if(ix!=null&&hb.length>1)a[k].push(ix/(hb.length-1))})});const avg=x=>x.length?x.reduce((u,v)=>u+v,0)/x.length:null;let f=avg(a[0])??.55,g=avg(a[1])??.75,i=Math.round(den*f),j=Math.round(den*g);i=Math.max(1,Math.min(Math.max(1,b.length-3),i));j=Math.max(i+1,Math.min(Math.max(i+1,b.length-2),j));return[i,j]}
function bounds(m,hist,sched){const s=sched[m]||[],a=schedIndex(m,s[0]),b=schedIndex(m,s[1]);return a!=null&&b!=null&&b>a?[a,b]:inferredBounds(m,hist,sched)}
function phase(m,date,bnd){const b=biz(m),i=Math.max(0,b.filter(d=>d<=date).length-1),[a,c]=bnd;return i<=a?[0,a?i/a:0]:i<=c?[1,(i-a)/Math.max(1,c-a)]:[2,(i-c)/Math.max(1,b.length-1-c)]}
function equivalent(m,ph,bnd){const b=biz(m),[a,c]=bnd,i=ph[0]===0?Math.round(a*ph[1]):ph[0]===1?Math.round(a+(c-a)*ph[1]):Math.round(c+(b.length-1-c)*ph[1]);return b[Math.max(0,Math.min(b.length-1,i))]||''}
function sameDateMap(monthRows,cut){const mp={__total:0,__outside:0,__bk:0};for(const r of monthRows){if(cut!=null&&r.d>cut)continue;mp.__total+=r.a;if(KN.includes(r.v))mp[r.v]=(mp[r.v]||0)+r.a;else mp.__outside+=r.a;if(BK.includes(r.v))mp.__bk+=r.a}return mp}
function paceContext(cur,hist,settings=state(),d=data(settings)){
 const last=d.last[cur]||'',raw=window.SFDataReliability?.sourceAsOfDate(window.__sfSharedMeta||{},cur,last)||last,asOf=raw?.slice(0,7)===cur?raw:last;
 const sched={...DEFAULT_S,...(window.__sfSharedMeta?.sched||{}),...(settings.sched||{})};
 const sig=cur+'|'+hist.join(',')+'|'+asOf+'|'+JSON.stringify(sched);
 if(paceCache&&paceSig===sig)return paceCache;
 const recent=d.recentPace||=new Map();
 if(recent.has(sig)){paceSig=sig;return paceCache=recent.get(sig)}
 const currentBiz=biz(cur),elapsed=currentBiz.filter(x=>x<=asOf).length,cuts={},aligned={};
 if(asOf&&hist.length&&elapsed>0){const ph=phase(cur,asOf,bounds(cur,hist,sched));for(const m of hist){cuts[m]=equivalent(m,ph,bounds(m,hist,sched));aligned[m]=cuts[m]>=d.last[m]?d.vendor[m]:sameDateMap(d.byMonth[m]||emptyRows,cuts[m])}}
 paceCache={month:cur,asOf,last,elapsed,totalBiz:currentBiz.length,cuts,aligned,available:!!(asOf&&hist.length&&elapsed>0)};paceSig=sig;
 if(recent.size>=10)recent.delete(recent.keys().next().value);
 recent.set(sig,paceCache);return paceCache
}
function alignedAmount(v,m,context){const mp=context.aligned[m]||{};if(v==='백제약품 전체 합계')return N(mp.__bk);if(v==='권역 외 업체')return N(mp.__outside);if(!v)return N(mp.__total);return N(mp[v])}
function metrics(v,cur,hist,show,pace=paceContext(cur,hist),totals=data(state()).vendor){
 const avg=hist.length?hist.reduce((s,m)=>s+amount(totals,v,m),0)/hist.length:0,now=amount(totals,v,cur),
 expected=pace.available?hist.reduce((s,m)=>s+alignedAmount(v,m,pace),0)/hist.length:null,
 previous=pace.available?alignedAmount(v,hist.at(-1),pace):null,
 prevDiff=previous==null?null:now-previous,avgDiff=expected==null?null:now-expected,
 rate=expected>0?now/expected:null;
 return{months:Object.fromEntries(show.map(m=>[m,amount(totals,v,m)])),avg,now,expected,previous,prevDiff,avgDiff,rate};
}
const displayedEok=v=>Math.sign(v)*Math.round(Math.abs(v)/1e7)/10;
function signed(v){if(v==null)return '—';const q=displayedEok(v);return q===0?'0.0':(q>0?'+':'')+W(v)}
function deltaTone(v){if(v==null)return 'v39-rate-neutral';const q=displayedEok(v);return q===0?'v39-rate-neutral':q>0?'v39-pos':'v39-neg'}
const moneyCell=(amount,cls='',text=amount==null?'—':W(amount))=>
 `<td${cls?' class="'+cls+'"':''} data-sf-amount-won="${amount??''}">${text}</td>`;
function comparisonCells(x){
 const title=x.expected==null?'비교 가능한 기준일 정보가 없습니다.':x.expected>0?'진행월 누계 ÷ 과거 확정월 동일 수금 진행위치 평균 누계':'동일 진행위치 과거 매출이 없어 달성률을 판정하지 않습니다.';
 return`${moneyCell(x.expected,'v39-benchmark')}${moneyCell(x.prevDiff,deltaTone(x.prevDiff)+' v39-comparison',signed(x.prevDiff))}${moneyCell(x.avgDiff,deltaTone(x.avgDiff)+' v39-comparison',signed(x.avgDiff))}${window.SFSalesPace.cell(x.rate,'vendor',title)}`;
}
function row(region,v,cur,hist,show,pace,totals,cls=''){const x=metrics(v,cur,hist,show,pace,totals),sel=upperVendor===v?' v39-selected':'';return`<tr class="${cls}v39-click${sel}" data-v39="${X(v)}"><td>${X(region)}</td><td><button type="button" class="sf-vendor-drill" aria-pressed="${upperVendor===v}">${X(v)}</button></td>${show.map(m=>moneyCell(x.months[m])).join('')}${moneyCell(x.avg)}${moneyCell(x.now,'v39-current')}${comparisonCells(x)}</tr>`}
function renderVendor(){
 const t=$('#vendorTable'),cur=active();if(!t||!cur)return;const settings=state(),d=data(settings),hist=d.months.filter(m=>m<cur),show=hist;if(!hist.length&&!d.byMonth[cur])return;
 const pace=paceContext(cur,hist,settings,d);let body='';
 KEY.forEach((kv,i)=>{body+=row(kv[0],kv[1],cur,hist,show,pace,d.vendor);if(i===3)body+=row('백제약품 전체 합계','백제약품 전체 합계',cur,hist,show,pace,d.vendor,'subtotal ')});
 body+=row('권역 외 업체','권역 외 업체',cur,hist,show,pace,d.vendor,'subtotal ');
 const total=metrics('',cur,hist,show,pace,d.vendor);
 body+=`<tr class="v39-overview" data-v39-reset="1"><td>총합계</td><td><button type="button" class="v39-cta">전체 업체 보기</button></td>${show.map(m=>moneyCell(total.months[m])).join('')}${moneyCell(total.avg)}${moneyCell(total.now,'v39-current')}${comparisonCells(total)}</tr>`;
 t.classList.add('v39-history');t.dataset.v39=cur;
 t.style.setProperty('--v39-min-width',Math.max(1350,850+show.length*88)+'px');
 const mm=String(Number(cur.slice(5,7)))+'월',dateLabel=pace.asOf?pace.asOf.replaceAll('-','.'):'확인 필요';
 t.innerHTML=`<thead><tr><th>권역</th><th>업체</th>${show.map(m=>`<th>${m.slice(2).replace('-','.')}</th>`).join('')}<th>확정월 평균</th><th class="v39-current-head">${mm} 누계</th><th>기준일 기대 누계</th><th>전월 동일시점 대비 증감</th><th>확정월 동일시점 대비 증감</th><th>기준일 대비 매출률</th></tr></thead><tbody>${body}</tbody>`;
 const p=t.closest('section.panel')?.querySelector('.head p'),range=show.length?(show[0].slice(2).replace('-','.')+'~'+show.at(-1).slice(2).replace('-','.')):'-';
 if(p)p.innerHTML=`업체 클릭 → 2단계 제품군 · <span class="v39-month-note">기준일 ${dateLabel}(업로드 기준) · 확정월 ${range} · 매출률은 과거 같은 수금 시점의 평균 누계와 비교합니다. 상단 달성률은 월 MBO가 기준입니다. · 확정월 평균은 월 전체 실적</span>${show.length>5?'<span class="v39-scroll-note">← 좌우 스크롤로 이전월 확인 →</span>':''}`;
 const box=t.closest('.table');if(box&&lastViewMonth!==cur){lastViewMonth=cur;window.SFSalesPace.showRecent(box)}
 window.__SF_VENDOR_PACE_META={asOf:pace.asOf,range};window.dispatchEvent(new CustomEvent('sf-vendor-table-rendered',{detail:{month:cur,asOf:pace.asOf}}))
}
window.__sfVendorTotals=(seed,uploads)=>data({up:uploads});
window.__sfVendorPaceContext=paceContext;
window.__sfVendorPaceMetrics=metrics;

function selectVendor(){
 const table=$('#vendorTable');
 if(!table?.tHead||table.dataset.v39!==active()){render();return}
 for(const row of table.querySelectorAll('tbody tr[data-v39]')){
  const selected=row.dataset.v39===upperVendor;
  row.classList.toggle('v39-selected',selected);
  row.querySelector('.sf-vendor-drill')?.setAttribute('aria-pressed',String(selected));
 }
 window.__SF_UPPER_VENDOR=upperVendor;
}
function render(){if(busy)return;busy=true;try{style();renderVendor();window.__SF_UPPER_VENDOR=upperVendor}finally{busy=false}}
document.addEventListener('click',e=>{if(e.target.closest('.v67-close-btn,[data-v67-close]'))return;const r=e.target.closest('#vendorTable [data-v39]');if(r){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();upperVendor=r.dataset.v39;selectVendor();window.dispatchEvent(new CustomEvent('sf-vendor-scope-change',{detail:{vendor:upperVendor}}));return}const reset=e.target.closest('#vendorTable [data-v39-reset]');if(reset){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();upperVendor='';selectVendor();window.dispatchEvent(new CustomEvent('sf-vendor-scope-change',{detail:{vendor:''}}))}},true);
document.addEventListener('change',e=>{if(e.target?.id==='month')render()});
window.addEventListener('sf-core-ready',render);
window.addEventListener('sf-settings-committed',render);
window.addEventListener('sf-radar-vendor-select',e=>{upperVendor=e.detail?.vendor||'';selectVendor();window.dispatchEvent(new CustomEvent('sf-vendor-scope-change',{detail:{vendor:upperVendor}}))});
window.addEventListener('sf-data-refreshed',()=>{dataCache=null;paceCache=null;paceSig='';render()});

})();