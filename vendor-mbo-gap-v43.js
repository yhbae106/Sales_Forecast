(()=>{'use strict';
const $=s=>document.querySelector(s),N=v=>Number(v||0),W=v=>window.SFSalesPace.decimal(N(v)/1e8),ALL='__ALL_PRODUCTS__',CLOSE_KEY='sales_forecast_vendor_closed_v66';
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'],BK=KEY.slice(0,4),OUT='권역 외 업체',ALL_BUCKETS=[...KEY,OUT];
let busy=false,timer=null,bucketCache;
function active(){return $('#month')?.value||''}
function vendorTotals(){
 const state=localStorage.salesSnapshot?.()||JSON.parse(localStorage.getItem('sales_forecast_v16')||localStorage.getItem('sales_forecast_v15')||'{}');
 const up=state.up||state.uploadRows||state.uploads||window.__SF_SHARED_UPLOADS||[],seed=window.SEED_DATA?.dailyRecords||[];
 if(bucketCache?.seed===seed&&bucketCache.up===up)return bucketCache.totals;
 const shared=window.__sfVendorTotals?.(seed,up);
 if(shared&&shared.seed===seed&&shared.uploads===up){
  const totals=new Map();
  for(const [m,row] of Object.entries(shared.vendor)){
   totals.set(m,Object.fromEntries(ALL_BUCKETS.map(v=>[v,v===OUT?row.__outside:N(row[v])])));
  }
  bucketCache={seed,up,totals};return totals;
 }
 const totals=new Map(),replaced=new Set(up.map(r=>r.d||r.date));
 function add(row){
  const month=(row.d||row.date||'').slice(0,7),v=row.v||row.vendor;
  if(!totals.has(month))totals.set(month,Object.fromEntries(ALL_BUCKETS.map(k=>[k,0])));
  totals.get(month)[KEY.includes(v)?v:OUT]+=N(row.a??row.amount);
 }
 for(const r of seed)if(!replaced.has(r.date))add(r);
 for(const r of up)add(r);
 bucketCache={seed,up,totals};return totals;
}
function sharesFrom(totals,cur){
 const out=Object.fromEntries(ALL_BUCKETS.map(k=>[k,0]));
 for(const [month,mp] of totals){
  if(month>=cur)continue;
  const total=Object.values(mp).reduce((s,v)=>s+v,0);
  if(total>0)for(const v of ALL_BUCKETS)out[v]+=mp[v]/total;
 }
 const weight=Object.values(out).reduce((s,v)=>s+v,0)||1;
 for(const v of ALL_BUCKETS)out[v]/=weight;
 return {out};
}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function closedSet(){return new Set(closeState()[active()]||[])}
function removeAllProductOption(){const sel=$('#groupTarget');if(!sel)return;const opt=sel.querySelector(`option[value="${ALL}"]`);if(opt){const was=sel.value===ALL;opt.remove();if(was){sel.selectedIndex=0;sel.dispatchEvent(new Event('change',{bubbles:true}))}}}
function rowVendor(tr){if(tr.dataset.v39)return tr.dataset.v39;const t0=tr.cells?.[0]?.textContent?.replace('마감 완료','').trim(),t1=tr.cells?.[1]?.textContent?.replace('마감 완료','').trim();if(t0==='백제약품 전체 합계')return'백제약품 전체 합계';if(t0===OUT)return OUT;if(t0==='총합계')return'총합계';return t1||''}
function ensureStyle(){if($('#vendorCloseV66Style'))return;const s=document.createElement('style');s.id='vendorCloseV66Style';s.textContent=`#vendorTable tbody tr.v66-closed td{opacity:.62;background:rgba(120,135,150,.07)!important}#vendorTable tbody tr.v66-closed td:first-child,#vendorTable tbody tr.v66-closed td:nth-child(2),#vendorTable tbody tr.v66-closed td[data-v67-close]{opacity:1}.v66-close-badge{display:inline-block;margin-left:6px;padding:2px 6px;border-radius:999px;border:1px solid #738397;background:rgba(115,131,151,.16);color:#c7d2df;font-size:9px;font-weight:900;white-space:nowrap}`;document.head.appendChild(s)}
function allocateGap(overallGap,mbo,mp,h,closed){
 const open=KEY.filter(v=>!closed.has(v)),weight=v=>Math.max(0,N(h.out[v]));
 const sum=open.reduce((s,v)=>s+weight(v),0),needs={};
 for(const v of open){
  const share=sum?weight(v)/sum:1/open.length;
  needs[v]=Math.max(0,mbo*share-N(mp[v]));
 }
 const weights=open.some(v=>needs[v]>0)?needs:h.out;
 return window.SFSalesPace.allocateWon(overallGap,open,weights);
}
function decorateClosed(table,closed){table.querySelectorAll('tbody tr').forEach(tr=>{const v=rowVendor(tr),is=KEY.includes(v)&&closed.has(v);tr.classList.toggle('v66-closed',is);tr.querySelectorAll('.v66-close-badge').forEach(x=>x.remove());if(is){const cell=tr.cells?.[1]||tr.cells?.[0];if(cell){const b=document.createElement('span');b.className='v66-close-badge';b.textContent='마감 완료';cell.appendChild(b)}}})}
function apply(){if(busy)return;const table=$('#vendorTable'),cur=active();if(!table||!cur||!table.tHead)return;busy=true;try{ensureStyle();removeAllProductOption();const rows=vendorTotals(),mbo=N($('#mbo')?.value)*1e8,mp=rows.get(cur)||{},h=sharesFrom(rows,cur),curTotal=Object.values(mp).reduce((s,a)=>s+N(a),0),overallGap=mbo?Math.max(0,mbo-curTotal):null,closed=closedSet(),allocated=mbo?allocateGap(overallGap,mbo,mp,h,closed):{};const head=table.querySelector('thead tr');if(!head)return;let gapHead=head.querySelector('th[data-v43-gap]');if(!gapHead){gapHead=document.createElement('th');gapHead.dataset.v43Gap='1';head.appendChild(gapHead)}gapHead.textContent='MBO 대비 부족액';gapHead.title='전체 MBO Gap을 마감 완료되지 않은 관리업체에만 재배분합니다.';table.querySelectorAll('tbody tr').forEach(tr=>{let td=tr.querySelector('td[data-v43-gap]');if(!td){td=document.createElement('td');td.dataset.v43Gap='1';tr.appendChild(td)}const v=rowVendor(tr);let gap=null,title='';if(mbo){if(v==='총합계'){gap=Math.round(N(overallGap));title=`전체 MBO ${W(mbo)}억 - 현재 총누계 ${W(curTotal)}억`}else if(v==='백제약품 전체 합계'){gap=BK.reduce((s,x)=>s+N(allocated[x]),0);title='4개 백제약품 중 미마감 업체에 배분된 부족액 합계'}else if(v===OUT){gap=0;title='권역 외 업체는 컨트롤 대상이 아니므로 부족액 0.0억'}else if(KEY.includes(v)){gap=closed.has(v)?0:N(allocated[v]);title=closed.has(v)?'마감 완료 업체: 추가 매출 배분 제외':`전체 Gap ${W(overallGap)}억 중 미마감 업체에 재배분된 부족액`}}td.dataset.sfAmountWon=gap??'';td.textContent=gap==null?'-':W(gap);td.classList.toggle('bad',gap!=null&&gap>0);td.classList.toggle('good',gap===0);td.title=title});decorateClosed(table,closed);const p=table.closest('section.panel')?.querySelector('.head p');if(p){const pace=window.__SF_VENDOR_PACE_META||{},asOf=pace.asOf||'확인 필요',range=pace.range||'-';p.innerHTML=`기준일 ${asOf} · 매출률은 ${range} 같은 수금 시점의 평균 누계와 비교합니다. <span class="v39-month-note">상단 달성률은 월 MBO 기준이며, 부족액은 미마감 업체에 배분합니다.</span>`;}window.dispatchEvent(new Event('sf-vendor-gap-updated'))}finally{busy=false}}
function schedule(delay=0){clearTimeout(timer);timer=setTimeout(apply,delay)}
window.addEventListener('sf-vendor-table-rendered',()=>schedule());
window.addEventListener('sf-vendor-close-change',()=>schedule());
window.addEventListener('sf-data-refreshed',()=>{bucketCache=null;schedule()});
})();