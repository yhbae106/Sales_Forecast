(()=>{'use strict';
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
const $=s=>document.querySelector(s),N=v=>Number(v||0),W=v=>(N(v)/1e8).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1}),X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let cache=null,cacheKey='';
function uploads(){try{const z=JSON.parse(localStorage.getItem('sales_forecast_v16')||localStorage.getItem('sales_forecast_v15')||'{}');const a=z.up||z.uploadRows||z.uploads;if(Array.isArray(a)&&a.length)return a}catch(e){}return Array.isArray(window.__SF_SHARED_UPLOADS)?window.__SF_SHARED_UPLOADS:[]}
function build(){const seed=window.SEED_DATA?.dailyRecords||[],up=uploads(),sig=[seed.length,up.length,window.__SF_SHARED_LAST||''].join('|');if(cache&&cacheKey===sig)return cache;const rep=new Set(up.map(r=>r.d||r.date)),by={},months=new Set,dayRecords=[];const add=(d,v,g,a)=>{if(!d||!g)return;dayRecords.push({d,v,g,a:N(a)});const m=d.slice(0,7);months.add(m);const mg=by[m]||(by[m]={}),x=mg[g]||(mg[g]={total:0,outside:0,v:{}});x.total+=N(a);if(KEY.includes(v))x.v[v]=(x.v[v]||0)+N(a);else x.outside+=N(a)};for(const r of seed)if(r.date&&!rep.has(r.date))add(r.date,r.vendor||'',r.productGroup||'미분류',r.amount);for(const r of up)add(r.d||r.date,r.v||r.vendor||'',r.g||r.productGroup||'미분류',r.a??r.amount);cache={by,months:[...months].sort(),dayRecords};cacheKey=sig;return cache}
function render(){
 const sel=$('#groupTarget'),input=$('#groupMbo'),table=$('#groupTargetTable'),month=$('#month')?.value||'';
 if(!sel||!input||!table||!month)return false;
 const g=sel.value,raw=String(input.value??'').trim();
 if(!g||g==='__ALL_PRODUCTS__'||raw!=='')return false;
 if(window.sfRenderGroupSimulation){window.sfRenderGroupSimulation();return true}
 const d=build(),hist=d.months.filter(m=>m<month),show=hist,last=hist.at(-1)||'',cur=d.by[month]?.[g]||{total:0,outside:0,v:{}},maps={},aligned={},getPace=window.__sfVendorPaceContext,pace=typeof getPace==='function'?getPace(month,hist):null;
 for(const m of show)maps[m]=d.by[m]?.[g]||{total:0,outside:0,v:{}};
 if(pace?.available&&pace.month===month){for(const r of d.dayRecords){const m=r.d.slice(0,7);if(r.g!==g||!pace.cuts[m]||r.d>pace.cuts[m])continue;const x=aligned[m]||(aligned[m]={total:0,outside:0,v:{}});x.total+=r.a;if(KEY.includes(r.v))x.v[r.v]=(x.v[r.v]||0)+r.a;else x.outside+=r.a}}
 const comparable=!!(pace?.available&&pace.month===month),sameAvg=fn=>comparable?hist.reduce((s,m)=>s+fn(aligned[m]||{}),0)/hist.length:null,prevSame=fn=>comparable?fn(aligned[last]||{}):null;
 const eok1=v=>Math.sign(v)*Math.round(Math.abs(v)/1e7)/10,fmt=v=>v==null?'—':eok1(v)===0?'0.0':(v>0?'+':'')+W(v),num=v=>v==null?'—':W(v),tone=v=>v==null||eok1(v)===0?'sf-tone-neutral':v>0?'v61-pos':'v61-neg';
 const avg={};KEY.forEach(v=>avg[v]=hist.length?hist.reduce((s,m)=>s+N(d.by[m]?.[g]?.v?.[v]),0)/hist.length:0);
 const outsideAvg=hist.length?hist.reduce((s,m)=>s+N(d.by[m]?.[g]?.outside),0)/hist.length:0,curTotal=N(cur.total),lastMap=d.by[last]?.[g]||{outside:0,v:{}};
 const current=$('#groupCurrent'),rate=$('#groupRate'),need=$('#groupNeed');if(current)current.textContent=W(curTotal)+'억';
 for(const [el,text] of [[rate,'목표 미입력'],[need,'—']]){if(!el)continue;el.textContent=text;el.classList.remove('good','warn','bad','info','sf-tone-positive','sf-tone-caution','sf-tone-warning','sf-tone-negative','sf-tone-info');el.classList.add('sf-tone-neutral')}
 const rows=KEY.map(v=>{const now=N(cur.v[v]),a=N(avg[v]),expected=sameAvg(x=>N(x.v?.[v])),previous=prevSame(x=>N(x.v?.[v])),prevDiff=previous==null?null:now-previous,avgDiff=expected==null?null:now-expected,rate=expected>0?now/expected:null;return{name:v,months:Object.fromEntries(show.map(m=>[m,N(maps[m]?.v?.[v])])),avg:a,now,expected,prevDiff,avgDiff,rate}}).sort((a,b)=>b.now-a.now);
 const outsideNow=N(cur.outside),outsideExpected=sameAvg(x=>N(x.outside)),outsidePrev=prevSame(x=>N(x.outside)),outsideDiff=outsidePrev==null?null:outsideNow-outsidePrev,outsideAvgDiff=outsideExpected==null?null:outsideNow-outsideExpected,outsideRate=outsideExpected>0?outsideNow/outsideExpected:null,mm=String(Number(month.slice(5,7)))+'월 누계',histAvg=hist.length?hist.reduce((s,m)=>s+N(d.by[m]?.[g]?.total),0)/hist.length:0,totalExpected=sameAvg(x=>N(x.total)),prevTotal=prevSame(x=>N(x.total)),prevTotalDiff=prevTotal==null?null:curTotal-prevTotal,avgTotalDiff=totalExpected==null?null:curTotal-totalExpected,totalRate=totalExpected>0?curTotal/totalExpected:null;
 table.innerHTML=`<thead><tr><th>업체 ↕</th>${show.map(m=>`<th>${m.slice(2).replace('-','.')} ↕</th>`).join('')}<th>확정월 평균 ▼</th><th class="v61-current-head">${mm} ↕</th><th>기준일 기대 누계</th><th>전월 동일시점 대비 증감 ↕</th><th>확정월 동일시점 대비 증감 ↕</th><th>기준일 대비 매출률 ↕</th><th>업체 목표 ↕</th><th>추가 필요 ↕</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${X(r.name)}</td>${show.map(m=>`<td>${W(r.months[m])}</td>`).join('')}<td>${W(r.avg)}</td><td class="v61-current">${W(r.now)}</td><td class="v61-benchmark">${num(r.expected)}</td><td class="${tone(r.prevDiff)}">${fmt(r.prevDiff)}</td><td class="${tone(r.avgDiff)}">${fmt(r.avgDiff)}</td>${window.SFSalesPace.cell(r.rate,'noTarget')}<td class="sf-tone-neutral" title="제품군 목표 입력 후 계산">—</td><td class="sf-tone-neutral" title="제품군 목표 입력 후 계산">—</td></tr>`).join('')}<tr class="subtotal"><td>권역 외 업체</td>${show.map(m=>`<td>${W(maps[m]?.outside)}</td>`).join('')}<td>${W(outsideAvg)}</td><td class="v61-current">${W(outsideNow)}</td><td class="v61-benchmark">${num(outsideExpected)}</td><td class="${tone(outsideDiff)}">${fmt(outsideDiff)}</td><td class="${tone(outsideAvgDiff)}">${fmt(outsideAvgDiff)}</td>${window.SFSalesPace.cell(outsideRate,'noTarget')}<td class="sf-tone-neutral">—</td><td class="sf-tone-neutral">—</td></tr><tr class="subtotal"><td>합계</td>${show.map(m=>`<td>${W(N(maps[m]?.total))}</td>`).join('')}<td>${W(histAvg)}</td><td class="v61-current">${W(curTotal)}</td><td class="v61-benchmark">${num(totalExpected)}</td><td class="${tone(prevTotalDiff)}">${fmt(prevTotalDiff)}</td><td class="${tone(avgTotalDiff)}">${fmt(avgTotalDiff)}</td>${window.SFSalesPace.cell(totalRate,'noTarget')}<td class="sf-tone-neutral">—</td><td class="sf-tone-neutral">—</td></tr></tbody>`;
 const p=table.closest('section.panel')?.querySelector('.head p');if(p)p.textContent=`${g} · 목표 미입력 · 확정월 평균은 월 전체 실적이며, 증감·매출률은 동일 수금 진행위치 기준입니다. 업체 목표·추가 필요액은 제품군 MBO 입력 후 계산합니다.`;
 table.style.minWidth=Math.max(1250,840+show.length*88)+'px';
 const box=table.closest('.table');if(box&&table.dataset.historyViewMonth!==month){table.dataset.historyViewMonth=month;requestAnimationFrame(()=>{box.scrollLeft=box.scrollWidth})}
 table.dataset.noMboFinal='90';return true
}
// Integrated screens handle selection, upload and month changes in the unified renderer.
let timer;
function settle(){clearTimeout(timer);timer=setTimeout(render,0)}
document.addEventListener('input',e=>{if(e.target?.id==='groupMbo'&&e.target.value.trim()==='')settle()});
if(!window.__sfBundledScripts){
 document.addEventListener('change',e=>{if(['groupTarget','month'].includes(e.target?.id))settle()});
 window.addEventListener('sf-data-refreshed',()=>{cache=null;cacheKey='';settle()});
 settle();
}
window.__sfRenderGroupWithoutMbo=render;window.__SF_NO_MBO_FINAL_V88=true;
})();
