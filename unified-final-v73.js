(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],N=v=>Number(v||0),W=v=>window.SFSalesPace.decimal(N(v)/1e8),X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STORE='sales_forecast_v16',CLOSE_KEY='sales_forecast_vendor_closed_v66',KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
const EMPTY_ROWS=[];
let upperVendor='',gSort='avg',gDir='desc',cSort='avg',cDir='desc',mSort='avg',mDir='desc',busy=false,inputTm;
let indexCache=null,stateSource,stateCache={};
window.__SF_UNIFIED_FINAL_ACTIVE=true;upperVendor=window.__SF_UPPER_VENDOR||'';
// The MBO and SKU controls describe the same product scope. Keep selection separate
// from persisted MBO values so navigation cannot commit a target for another group.
const ALL_PRODUCTS='__ALL_PRODUCTS__';
let selectedProductGroup='',productSelectionReady=false,syncingProductSelection=false;
function normalizeProductGroup(value){return value===ALL_PRODUCTS?'':String(value||'')}
function setProductOption(select,value){
 if(!select)return false;
 if(value&&![...select.options].some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=value;select.appendChild(option)}
 if(select.value===value)return false;
 select.value=value;return true;
}
function syncProductSelection(value,origin=''){
 if(syncingProductSelection)return;
 syncingProductSelection=true;
 try{
  const group=normalizeProductGroup(value),changed=group!==selectedProductGroup;
  selectedProductGroup=group;productSelectionReady=true;
  if(changed)clearTimeout(inputTm);
  const upper=$('#groupTarget'),lower=$('#v51Group'),input=$('#groupMbo');
  // Hydrate the matching saved target directly; never emit an input/blur event.
  if(input&&(changed||origin==='month'||origin==='refresh'||origin==='init')){
   const z=state(),storedTarget=(z.gmbo||z.groupMbo||{})[cur()]?.[group];
   input.value=group&&storedTarget!=null&&String(storedTarget).trim()!==''&&Number.isFinite(Number(storedTarget))?String(storedTarget):'';
  }
  const upperValue=!group&&upper?.value===ALL_PRODUCTS?ALL_PRODUCTS:group;
  if(setProductOption(upper,upperValue)&&origin!=='groupTarget')upper.dispatchEvent(new Event('change',{bubbles:true}));
  if(setProductOption(lower,group)&&origin!=='v51Group')lower.dispatchEvent(new Event('change',{bubbles:true}));
  window.dispatchEvent(new CustomEvent('sf-product-scope-change',{detail:{group,vendor:$('#v51Vendor')?.value||'',month:cur()}}));
 }finally{syncingProductSelection=false}
}
function restoreProductSelection(origin=''){
 const group=productSelectionReady?selectedProductGroup:normalizeProductGroup($('#groupTarget')?.value||$('#v51Group')?.value);
 syncProductSelection(group,origin||'init');
}

function state(){
 if(localStorage.salesSnapshot)return localStorage.salesSnapshot();
 try{
  const raw=localStorage.getItem(STORE)||localStorage.getItem('sales_forecast_v15')||'{}';
  if(raw!==stateSource){stateSource=raw;stateCache={};stateCache=JSON.parse(raw)||{}}
  return stateCache;
 }catch(e){return{}}
}
function saveState(z){
 try{
  const raw=JSON.stringify(z);localStorage.setItem(STORE,raw);
  stateSource=raw;stateCache=z;
 }catch(e){}
}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function closedSet(){return new Set(closeState()[cur()]||[])}
function salesIndex(z=state()){
 const seed=window.SEED_DATA?.dailyRecords||EMPTY_ROWS,local=z.up||z.uploadRows||z.uploads;
 const uploads=Array.isArray(local)&&local.length?local:(window.__SF_SHARED_UPLOADS||EMPTY_ROWS);
 if(indexCache?.seed===seed&&indexCache.uploads===uploads)return indexCache;

 if(window.sfSalesIndex)return indexCache=window.sfSalesIndex(seed,uploads);
 const replacedDates=new Set(uploads.map(r=>r.d||r.date)),byMonth=new Map(),byGroup=new Map();
 function add(row){
  const month=row.d?.slice(0,7);
  if(!month)return;
  if(!byMonth.has(month))byMonth.set(month,[]);
  byMonth.get(month).push(row);
  if(!byGroup.has(row.g))byGroup.set(row.g,{rows:[],byMonth:new Map()});
  const group=byGroup.get(row.g);
  group.rows.push(row);
  if(!group.byMonth.has(month))group.byMonth.set(month,[]);
  group.byMonth.get(month).push(row);
 }
 for(const r of seed)if(!replacedDates.has(r.date)){
  add({d:r.date,v:r.vendor||'',g:r.productGroup||'미분류',m:r.material||'미분류',a:N(r.amount)});
 }
 for(const r of uploads){
  add({d:r.d||r.date,v:r.v||r.vendor||'',g:r.g||r.productGroup||'미분류',m:r.m||r.material||'미분류',a:N(r.a??r.amount)});
 }
 indexCache={seed,uploads,byMonth,byGroup,months:[...byMonth.keys()].sort()};
 return indexCache;
}
const cur=()=>$('#month')?.value||'';
function history(index=salesIndex(),selected=cur()){const ms=index.months.filter(m=>m<=selected),hist=ms.filter(m=>m<selected),show=hist;return{ms,hist,show,last:hist.at(-1)||''}}
function scope(rs,v){if(!v)return rs;if(v==='권역 외 업체')return rs.filter(r=>!KEY.includes(r.v));if(v==='백제약품 전체 합계')return rs.filter(r=>KEY.slice(0,4).includes(r.v));return rs.filter(r=>r.v===v)}
function sumRows(rows,key,cut){
 const totals={},aligned={};
 for(const r of rows){
  const name=r[key]||'미분류',amount=N(r.a);
  totals[name]=(totals[name]||0)+amount;
  if(cut&&r.d<=cut)aligned[name]=(aligned[name]||0)+amount;
 }
 return{totals,aligned};
}
function style(){if($('#unifiedFinalV73Style'))return;const s=document.createElement('style');s.id='unifiedFinalV73Style';s.textContent=`#groupTable th[data-v61],#v51CompareTable th[data-v61],#groupTargetTable th[data-v61]{cursor:pointer;user-select:none}#groupTable th[data-v61]:hover,#v51CompareTable th[data-v61]:hover,#groupTargetTable th[data-v61]:hover{color:#4fd1c5!important;background:#173752!important}.v61-active{color:#4fd1c5!important;background:#173752!important}.v61-pos{color:#59d98e!important}.v61-neg{color:#ff7285!important}.v61-neutral{color:#94A3B8!important}.v61-benchmark{color:#C2DAE7!important;font-weight:800!important}#groupTable td.v61-pos,#groupTargetTable td.v61-pos,#v51CompareTable td.v61-pos{color:#59d98e!important}#groupTable td.v61-neg,#groupTargetTable td.v61-neg,#v51CompareTable td.v61-neg{color:#ff7285!important}#groupTable td.v61-neutral,#groupTargetTable td.v61-neutral,#v51CompareTable td.v61-neutral{color:#94A3B8!important}.v61-current{background:linear-gradient(180deg,rgba(34,211,238,.13),rgba(20,184,166,.09))!important;color:#D5FFF8!important;border-left:2px solid rgba(34,211,238,.68)!important;border-right:2px solid rgba(34,211,238,.68)!important;font-weight:950!important;text-shadow:0 1px 0 #06131f,0 0 9px rgba(45,212,191,.18)!important}.v61-current-head{background:linear-gradient(180deg,#15364d,#123047)!important;color:#DDFBFF!important;border-left:2px solid rgba(34,211,238,.82)!important;border-right:2px solid rgba(34,211,238,.82)!important;border-top:2px solid rgba(34,211,238,.82)!important;font-weight:950!important}.v61-target{color:#66a7ff!important;font-weight:800}.v61-need{color:#ffb454!important;font-weight:800}.v61-context{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0 11px;padding:8px 11px;border:1px solid #4fd1c5;border-radius:10px;background:rgba(79,209,197,.08);font-size:11px;color:#cfe9ec}.v61-context strong{color:#fff;background:rgba(79,209,197,.14);border:1px solid rgba(79,209,197,.45);border-radius:999px;padding:3px 9px}.v61-context .arr{color:#4fd1c5;font-weight:900}.v61-mbo-summary{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0}.v61-mbo-summary .label{font-size:10px;color:#91a9c1;font-weight:800}.v61-chip{font-size:10px;padding:4px 8px;border:1px solid #315a75;border-radius:999px;background:#0d2b42;color:#d7edf5}.v61-chip b{color:#4fd1c5}.v73-closed td{opacity:.62;background:rgba(120,135,150,.05)!important}.v73-closed td:first-child,.v73-closed td.v61-current{opacity:1}.v73-badge{display:inline-block;margin-left:6px;padding:2px 6px;border-radius:999px;border:1px solid #738397;background:rgba(115,131,151,.16);color:#c7d2df;font-size:9px;font-weight:900;white-space:nowrap}.v52-group-banner,.v54-context,.v58-context{display:none!important}.sf-ratebar{position:relative;display:inline-flex;justify-content:flex-end;align-items:center;min-width:78px;height:20px;padding:0 6px;border-radius:6px;overflow:hidden;background:rgba(148,163,184,.08)}.sf-ratebar i{position:absolute;inset:0 auto 0 0;width:var(--rate);background:currentColor;opacity:.16}.sf-ratebar b{position:relative;z-index:1;font-size:10px}.sf-product-drill{font:inherit;font-weight:750;color:inherit;text-align:left;border:0;background:none;padding:0;cursor:pointer}.sf-product-drill:focus-visible{outline:2px solid #4fd1c5;outline-offset:4px;border-radius:3px}#groupTable .sf-selected-product td{background:#163d50!important}#groupTable .sf-selected-product .sf-product-drill{color:#9df4e7}.sf-sku-clear{margin-left:auto;padding:5px 9px;border:1px solid #426a80;border-radius:7px;background:#16364b;color:#d3f3f0;font:inherit;cursor:pointer}.sf-sku-clear:focus-visible{outline:2px solid #4fd1c5}.sku-v115-summary .sf-sku-scope{flex-basis:100%;display:flex;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid #29475a;padding-bottom:8px}.sku-v115-summary .sf-sku-scope strong{margin-left:4px}.sf-sku-linked{color:#9df4e7;font-size:10px}`;document.head.appendChild(s)}
function fitHistory(t,count){if(!t)return;t.style.minWidth=Math.max(1180,700+count*88)+'px';const box=t.closest('.table'),m=cur();if(box&&t.dataset.historyViewMonth!==m){t.dataset.historyViewMonth=m;window.SFSalesPace.showRecent(box)}}
function sortAttrs(k,sk,sd){
 return 'tabindex="0" aria-sort="'+(k===sk?(sd==='asc'?'ascending':'descending'):'none')+'"';
}
document.addEventListener('keydown',e=>{
 if(!['Enter',' '].includes(e.key))return;
 const header=e.target.closest('th[data-v61]');if(!header)return;
 e.preventDefault();
 const table=header.closest('table'),key=header.dataset.v61;
 header.click();
 const next=[...table.querySelectorAll('th[data-v61]')].find(h=>h.dataset.v61===key);
 next?.focus({preventScroll:true});
});
function th(k,l,sk,sd){return`<th ${sortAttrs(k,sk,sd)} data-v61="${X(k)}" class="${sk===k?'v61-active':''}">${l} ${sk===k?(sd==='asc'?'▲':'▼'):'↕'}</th>`}
function currentTh(k,l,sk,sd){return`<th ${sortAttrs(k,sk,sd)} data-v61="${X(k)}" class="v61-current-head ${sk===k?'v61-active':''}">${l} ${sk===k?(sd==='asc'?'▲':'▼'):'↕'}</th>`}
function sortRows(rows,k,d){const val=(r,key)=>key==='name'?r.name:key.startsWith('m:')?N(r.months[key.slice(2)]):N(r[key]);rows.sort((a,b)=>k==='name'?(d==='asc'?1:-1)*String(a.name).localeCompare(String(b.name),'ko'):(d==='asc'?1:-1)*(val(a,k)-val(b,k)));return rows}
function paceFor(hist){const fn=window.__sfVendorPaceContext;if(typeof fn!=='function')return null;const p=fn(cur(),hist);return p?.available&&p.month===cur()?p:null}
const eok1=v=>Math.sign(v)*Math.round(Math.abs(v)/1e7)/10,dFmt=v=>v==null?'—':eok1(v)===0?'0.0':(eok1(v)>0?'+':'')+W(v),dTone=v=>v==null||eok1(v)===0?'v61-neutral':eok1(v)>0?'v61-pos':'v61-neg',nFmt=v=>v==null?'—':W(v);
// Keep a small number of recently visited scopes. The on-screen sort and
// forecast annotations must never mutate a cached result.
const metricCache=new WeakMap();
function metrics(kind,vendor='',group='',index=salesIndex()){
 const selected=cur(),{ms,hist,show,last}=history(index,selected),maps={},stage={},pace=paceFor(hist);
 let cache=metricCache.get(index);
 if(!cache)metricCache.set(index,cache=new Map());
 const key=JSON.stringify([kind,vendor,group,selected,pace?.cuts]);
 const copy=data=>({...data,rows:data.rows.map(row=>({...row}))});
 if(cache.has(key)){
  const hit=cache.get(key);
  cache.delete(key);cache.set(key,hit);
  return copy(hit);
 }
 const subset=!group&&vendor?index.forVendor?.(vendor,KEY):null;
 const byMonth=group?index.byGroup.get(group)?.byMonth:subset||index.byMonth;
 const field=kind==='g'?'groups':kind==='m'?'materials':'';
 for(const m of ms){
  const through=m<selected?pace?.cuts[m]:undefined;
  const shared=!vendor&&!group&&field&&index.radar?.byMonth.get(m)?.breakdown;
  if(shared){
   maps[m]=shared()[field];stage[m]=through?shared(through)[field]:{};
   continue;
  }
  const source=byMonth?.get(m)||EMPTY_ROWS;
  const rows=subset?source:scope(source,vendor);
  const {totals,aligned}=sumRows(rows,kind,through);
  maps[m]=totals;stage[m]=aligned;
 }
 const names=[...new Set(ms.flatMap(m=>Object.keys(maps[m]||{})))],cm=maps[selected]||{};
 const result={show,last,rows:names.map(name=>{
  const mo=Object.fromEntries(show.map(m=>[m,N(maps[m]?.[name])])),avg=hist.length?hist.reduce((s,m)=>s+N(maps[m]?.[name]),0)/hist.length:0,now=N(cm[name]),prev=N(maps[last]?.[name]);
  const expected=pace?hist.reduce((s,m)=>s+N(stage[m]?.[name]),0)/hist.length:null,prevStage=pace?N(stage[last]?.[name]):null;
  return{name,months:mo,avg,now,prev,expected,prevDiff:prevStage==null?null:now-prevStage,avgDiff:expected==null?null:now-expected,rate:expected>0?now/expected:null};
 })};
 if(cache.size>=24)cache.delete(cache.keys().next().value);
 cache.set(key,result);
 return copy(result);
}
let forecastCache;
const projections=new WeakMap();
function forecastView(index,vendor=''){
 const model=window.__SF_FORECAST_V81,engine=window.SFProductForecast;
 if(!engine||model?.month!==cur()||!model?.boundary||!Number.isFinite(model.forecast))return null;
 if(forecastCache?.index!==index||forecastCache.model!==model){
  let recent=projections.get(index);
  if(!recent)projections.set(index,recent=new Map());
  // All inputs used to allocate the forecast are part of the key, even when
  // the headline total is unchanged after a schedule or vendor-close edit.
  const key=JSON.stringify([model.month,model.effectiveCurrent,model.forecast,model.goalProgress,
   model.boundary.finalized,model.historyCuts,model.closedVendors]);
  if(!recent.has(key)){
   if(recent.size>=4)recent.delete(recent.keys().next().value);
   recent.set(key,{data:engine.build(index,model),scopes:new Map()});
  }
  forecastCache={index,model,...recent.get(key)};
 }
 const {data,scopes}=forecastCache;
 if(!data)return null;
 if(!scopes.has(vendor)){
  const groups=engine.summarize(scope(data.rows,vendor),KEY);
  const unallocated=vendor?0:data.unallocated;
  const total=[...groups.values()].reduce((sum,g)=>sum+g.forecast,unallocated);
  scopes.set(vendor,{groups,total,unallocated,finalized:model.boundary.finalized});
 }
 return scopes.get(vendor);
}
const wonFormat=new Intl.NumberFormat('ko-KR');
const forecastLabel='예상 마감(억)';
function forecastCell(value){
 if(value==null)return '<td class="sf-forecast-cell">—</td>';
 return `<td class="sf-forecast-cell" data-sf-forecast-won="${value}" title="${wonFormat.format(value)}원">${window.SFProductForecast.eok(value)}</td>`;
}
function forecastItems(view,group,visibleGroups){
 if(!view)return [];
 const groups=group?[view.groups.get(group)].filter(Boolean):[...view.groups.values()];
 const rows=[];
 for(const g of groups){
  if(visibleGroups&&!visibleGroups.has(g.name))continue;
  for(const item of g.items.values())rows.push({group:g.name,...item});
 }
 rows.sort((a,b)=>b.forecast-a.forecast||a.name.localeCompare(b.name,'ko')||a.group.localeCompare(b.group,'ko'));
 if(!group&&view.unallocated&&!visibleGroups)rows.push({group:'미배분',name:'배분 근거 없는 잔액',now:0,forecast:view.unallocated});
 return rows;
}
const itemPanels=new WeakMap();
function groupItemScope(){
 const search=$('#sfGroupSearch')?.value.trim()||'';
 const visible=search?new Set($$('#groupTable tbody tr[data-v61-group]').filter(r=>!r.hidden).map(r=>r.dataset.v61Group)):null;
 const group=visible&&!visible.has(selectedProductGroup)?'':selectedProductGroup;
 return{group,search,visible};
}
function renderForecastItems(id,view,group,vendor,search='',visible=null){
 const box=$('#'+id);if(!box)return;
 const previous=itemPanels.get(box),month=cur();
 if(previous&&previous.view===view&&previous.month===month&&previous.group===group&&previous.vendor===vendor&&previous.search===search)return;
 itemPanels.set(box,{view,group,vendor,month,search});
 const summary=box.querySelector('summary'),body=box.querySelector('.sf-forecast-items');
 let total=view?.total??null;
 if(view&&group)total=view.groups.get(group)?.forecast||0;
 else if(view&&visible)total=[...visible].reduce((sum,g)=>sum+(view.groups.get(g)?.forecast||0),0);
 summary.querySelector('span').textContent=`품목별 예상 마감 · ${group||(search?'검색된 제품군':'전체 제품군')} · ${vendor||'전체 업체'}`;
 summary.querySelector('strong').textContent=total==null?'—':window.SFProductForecast.eok(total)+'억';
 if(!previous||previous.group!==group)box.open=!!group;
 let drawn=false;
 function draw(){
  if(!box.open||drawn)return;
  drawn=true;
  const rows=forecastItems(view,group,visible);
  if(!rows.length){body.innerHTML=view?'<p>선택 범위에 예측할 품목이 없습니다.</p>':'<p>기준월의 예상 마감 자료가 없습니다.</p>';return}
  const method=view.finalized?'마감된 월은 품목별 실제 누계를 표시합니다.':'예상 잔여 매출은 최근 확정월의 동일 수금 시점 이후 매출 비중으로 배분합니다. 비교 이력이 없는 품목·업체 조합은 현재 누계를 활용합니다.';
  body.innerHTML='<p>'+method+' 합계는 원 단위로 계산합니다.</p><table><thead><tr><th scope="col">품목명 (SKU)</th><th scope="col">현재 누계(억)</th><th scope="col">예상 마감(억)</th></tr></thead><tbody>'+
   rows.map(r=>`<tr><td>${X(r.name)}${group?'':' <small>('+X(r.group)+')</small>'}</td><td>${window.SFProductForecast.eok(r.now)}</td>${forecastCell(r.forecast)}</tr>`).join('')+'</tbody></table>';
 }
 body.textContent='';box.ontoggle=draw;draw();
}
function refreshGroupForecastItems(view=forecastView(salesIndex(),upperVendor)){
 const {group,search,visible}=groupItemScope();
 renderForecastItems('sfGroupForecastItems',view,group,upperVendor,search,visible);
}
window.sfRefreshGroupForecastItems=refreshGroupForecastItems;
window.sfProductForecastExport=id=>{
 const isGroup=id==='groupTable';
 if(!isGroup&&id!=='groupTargetTable')return null;
 const view=forecastView(salesIndex(),isGroup?upperVendor:'');
 if(!view)return null;
 const {group,visible}=isGroup?groupItemScope():{group:normalizeProductGroup($('#groupTarget')?.value),visible:null};
 return [['제품군','품목명 (SKU)','현재 누계(억)',forecastLabel],
  ...forecastItems(view,group,visible).map(r=>[r.group,r.name,r.now/1e8,r.forecast/1e8])];
};

function renderGroup(index=salesIndex()){
 const t=$('#groupTable');if(!t||!cur())return;
 const r=metrics('g',upperVendor,'',index),mm=String(Number(cur().slice(5,7)))+'월 누계';
 const view=forecastView(index,upperVendor);
 for(const row of r.rows)row.forecast=view?(view.groups.get(row.name)?.forecast||0):null;
 sortRows(r.rows,gSort,gDir);
 t.innerHTML=`<thead><tr>${th('name','제품군',gSort,gDir)}${r.show.map(m=>th('m:'+m,m.slice(2).replace('-','.'),gSort,gDir)).join('')}${th('avg','확정월 평균',gSort,gDir)}${currentTh('now',mm,gSort,gDir)}${th('expected','기준일 기대 누계',gSort,gDir)}${th('prevDiff','전월 동일시점 대비 증감',gSort,gDir)}${th('avgDiff','확정월 동일시점 대비 증감',gSort,gDir)}${th('rate','기준일 대비 매출률',gSort,gDir)}${th('forecast',forecastLabel,gSort,gDir)}</tr></thead><tbody>${r.rows.map(x=>`<tr data-v61-group="${X(x.name)}" class="${x.name===selectedProductGroup?'sf-selected-product':''}"><td><button type="button" class="sf-product-drill" aria-pressed="${x.name===selectedProductGroup}" aria-controls="sfGroupForecastItems" title="${X(x.name)} 품목별 예상 마감 · MBO 상세 보기">${X(x.name)}</button></td>${r.show.map(m=>`<td>${W(x.months[m])}</td>`).join('')}<td>${W(x.avg)}</td><td class="v61-current">${W(x.now)}</td><td class="v61-benchmark">${nFmt(x.expected)}</td><td class="${dTone(x.prevDiff)}">${dFmt(x.prevDiff)}</td><td class="${dTone(x.avgDiff)}">${dFmt(x.avgDiff)}</td>${window.SFSalesPace.cell(x.rate,'group')}${forecastCell(x.forecast)}</tr>`).join('')}</tbody>`;
 if(view?.unallocated)t.insertAdjacentHTML('beforeend',`<tfoot><tr><td colspan="${7+r.show.length}">배분 근거 없는 잔액</td>${forecastCell(view.unallocated)}</tr></tfoot>`);
 fitHistory(t,r.show.length);
 window.dispatchEvent(new CustomEvent('sf-product-table-rendered',{detail:{group:selectedProductGroup,vendor:upperVendor,month:cur()}}));
 refreshGroupForecastItems(view)
}
function syncSkuVendor(v){const s=$('#v51Vendor');if(!s)return;const wanted=[...s.options].some(o=>o.value===v)?v:'';if(s.value!==wanted){s.value=wanted;s.dispatchEvent(new Event('change',{bubbles:true}))}}

let lastSkuMatrixGroup='';
function buildSkuMatrix(source,vendor,selected,hist,show,last){
 const skuMap=new Map(),total=Object.create(null),totalAligned=Object.create(null),seenVendors=new Set(),pace=paceFor(hist);
 const add=(o,m,a)=>o[m]=(o[m]||0)+N(a);
 const filtered=scope(source,vendor);
 for(const r of filtered){
  const mo=r.d.slice(0,7);if(mo>selected)continue;
  const sku=String(r.m||'미분류'),v=String(r.v||'미분류');
  if(!skuMap.has(sku))skuMap.set(sku,{name:sku,month:Object.create(null),aligned:Object.create(null),vendors:new Map()});
  const x=skuMap.get(sku);
  if(!x.vendors.has(v))x.vendors.set(v,{name:v,month:Object.create(null),aligned:Object.create(null)});
  add(x.month,mo,r.a);add(x.vendors.get(v).month,mo,r.a);add(total,mo,r.a);seenVendors.add(v);
  if(pace&&mo<selected&&r.d<=pace.cuts[mo]){add(x.aligned,mo,r.a);add(x.vendors.get(v).aligned,mo,r.a);add(totalAligned,mo,r.a)}
 }
 function metric(name,mo,aligned){
  const months=Object.fromEntries(show.map(m=>[m,N(mo[m])]));
  const now=N(mo[selected]),prev=N(mo[last]);
  const avg=hist.length?hist.reduce((s,m)=>s+N(mo[m]),0)/hist.length:0;
  const expected=pace?hist.reduce((s,m)=>s+N(aligned[m]),0)/hist.length:null,prevStage=pace?N(aligned[last]):null;
  return{name,months,now,prev,avg,expected,prevDiff:prevStage==null?null:now-prevStage,avgDiff:expected==null?null:now-expected,rate:expected>0?now/expected:null};
 }
 const skus=[...skuMap.values()].map(s=>({name:s.name,subtotal:metric(s.name,s.month,s.aligned),details:[...s.vendors.values()].map(v=>metric(v.name,v.month,v.aligned))}));
 return{skus,grand:metric('제품군 합계',total,totalAligned),skuCount:skus.length,vendorCount:seenVendors.size};
}
// Keep product, dosage form and strength; strip only an explicit tablet/capsule pack.
// Ambiguous descriptions stay as separate SKUs rather than merging unlike products.
function skuStrengthName(name){
 const normalized=String(name).replace(/\s+/g,' ').trim();
 const pack=/[\s/_-]+\d+(?:[.,]\d+)?\s*(?:TT|T|CP|C|TB)(?=$|[\s(\-])/i.exec(normalized);
 if(!pack)return normalized;
 return normalized.slice(0,pack.index).replace(/[\s/_-]+$/,'').replace(/(\d)\s*mg\b/gi,'$1밀리그램').trim();
}
function groupSkuPacks(skus,show){
 const families=new Map();
 for(const node of skus){const name=skuStrengthName(node.name);if(!families.has(name))families.set(name,[]);families.get(name).push(node)}
 return [...families].map(([name,items])=>{
  const sum={name,months:Object.fromEntries(show.map(m=>[m,0])),now:0,prev:0,avg:0,expected:items.every(n=>n.subtotal.expected!=null)?0:null};
  for(const node of items){
   for(const k of ['now','prev','avg'])sum[k]+=node.subtotal[k];
   if(sum.expected!=null)sum.expected+=N(node.subtotal.expected);
   for(const m of show)sum.months[m]+=N(node.subtotal.months[m]);
  }
  const comparable=items.every(n=>n.subtotal.prevDiff!=null);
  const prevStage=comparable?items.reduce((s,n)=>s+n.subtotal.now-n.subtotal.prevDiff,0):null;
  sum.prevDiff=prevStage==null?null:sum.now-prevStage;sum.avgDiff=sum.expected==null?null:sum.now-sum.expected;sum.rate=sum.expected>0?sum.now/sum.expected:null;
  return{name,items,subtotal:sum};
 });
}
function matrixOrder(a,b,key,dir){
 const sign=dir==='asc'?1:-1;
 if(key==='name'||key==='vendor')return sign*String(a.name).localeCompare(String(b.name),'ko');
 const num=r=>key.startsWith('m:')?N(r.months[key.slice(2)]):N(r[key]);
 return sign*(num(a)-num(b))||String(a.name).localeCompare(String(b.name),'ko');
}
const matrixW=v=>{const n=Math.round(N(v)/1e6)/100;return window.SFSalesPace.decimal(Object.is(n,-0)?0:n,2)};
const matrixExcel=v=>Number((N(v)/1e8).toFixed(4));
function matrixStyle(){
 if($('#skuVendorMatrixStyleV115'))return;
 const s=document.createElement('style');s.id='skuVendorMatrixStyleV115';
 s.textContent=`#v51CompareTable.sku-v115-matrix{border-collapse:separate;border-spacing:0}
 #v51CompareTable.sku-v115-matrix th:first-child,#v51CompareTable.sku-v115-matrix td:first-child{position:sticky;left:0;width:300px;min-width:300px;max-width:300px;overflow:hidden;text-overflow:ellipsis;z-index:4}
 #v51CompareTable.sku-v115-matrix th:nth-child(2),#v51CompareTable.sku-v115-matrix td:nth-child(2){position:sticky;left:300px;width:195px;min-width:195px;max-width:195px;overflow:hidden;text-overflow:ellipsis;text-align:left;z-index:4}
 #v51CompareTable.sku-v115-matrix thead th:first-child,#v51CompareTable.sku-v115-matrix thead th:nth-child(2){background:#173752!important;z-index:8}
 #v51CompareTable.sku-v115-matrix tbody td:first-child,#v51CompareTable.sku-v115-matrix tbody td:nth-child(2){background:#19293e!important}
 #v51CompareTable.sku-v115-matrix tr.sku-v115-subtotal td{background:#123650!important;font-weight:850;border-top:1px solid #436984}
 #v51CompareTable.sku-v115-matrix tr.sku-v115-grand td{background:#0e4450!important;font-weight:900;border-top:2px solid #4fd1c5}
 #v51CompareTable.sku-v115-matrix tr.sku-v115-detail td:first-child{color:#92a9c1;font-weight:400}
 #v51CompareTable.sku-v115-matrix tr.sku-v115-detail:hover td{background:#243b53!important}
 #v51CompareTable.sku-v115-matrix .sku-v115-now{color:#9df4e7!important;font-weight:850}
 #v51CompareTable.sku-v115-matrix .sku-v115-share{color:#b9d9ec}
 #v51CompareTable.sku-v115-matrix .sku-v115-fold{border:1px solid #42738c;background:#12334c;color:#aaf4eb;border-radius:5px;padding:2px 6px;font-size:10px;margin-right:8px;cursor:pointer}
 #v51CompareTable.sku-v115-matrix .sku-v115-fold:focus-visible{outline:2px solid #4fd1c5}
 #v51CompareTable.sku-v115-matrix tr[hidden]{display:none!important}
 #v51CompareTable.sku-v115-single thead th:nth-child(2),#v51CompareTable.sku-v115-single tbody td:nth-child(2){position:static!important;left:auto!important;min-width:105px!important;max-width:none!important;width:auto!important;text-align:right!important}#v51CompareTable.sku-v115-single tbody tr.sku-v115-single-row td:first-child{font-weight:750;color:#e7f8ff}#v51CompareTable.sku-v115-single tbody tr.sku-v115-single-row:hover td{background:#233b52!important}
 .sku-v115-summary{display:flex;flex-wrap:wrap;gap:11px;align-items:center;padding:10px 12px;margin:6px 0 12px;border:1px solid #264d63;border-radius:10px;background:#0e273b;font-size:11px;color:#adc7dc}
 .sku-v115-summary strong{font-size:13px;color:#eefaff;margin-left:6px}
 .sku-v115-summary small{flex-basis:100%;color:#90b1c8;font-size:10px}`;
 document.head.appendChild(s);
}
function renderSkuMatrix(t,vendor,group,index){
 matrixStyle();const singleVendor=!!vendor&&vendor!=='백제약품 전체 합계'&&vendor!=='권역 외 업체';
 t.classList.add('sku-v115-matrix');t.classList.toggle('sku-v115-single',singleVendor);
 if(lastSkuMatrixGroup!==group){cSort='now';cDir='desc';lastSkuMatrixGroup=group}
 if(singleVendor&&cSort==='vendor'){cSort='now';cDir='desc'}
 const {hist,show,last}=history(index),r=buildSkuMatrix(index.byGroup.get(group)?.rows||EMPTY_ROWS,vendor,cur(),hist,show,last);
 const mm=String(Number(cur().slice(5,7)))+'월 누계',prevName=last?String(Number(last.slice(5,7)))+'월 마감':'직전월';
 const monthHeads=show.map(m=>m.slice(2).replace('-','.'));
 const headings=singleVendor?['SKU / 상세 제품명',...monthHeads,'확정월 평균',mm,'기준일 기대 누계','전월 동일시점 대비 증감','확정월 동일시점 대비 증감','기준일 대비 매출률']:['SKU / 상세 제품명','업체',...monthHeads,'확정월 평균',mm,'기준일 기대 누계','전월 동일시점 대비 증감','확정월 동일시점 대비 증감','기준일 대비 매출률'];
 const head='<thead><tr>'+(singleVendor?[th('name',headings[0],cSort,cDir),...show.map(m=>th('m:'+m,m.slice(2).replace('-','.'),cSort,cDir)),th('avg','확정월 평균',cSort,cDir),currentTh('now',mm,cSort,cDir),th('expected','기준일 기대 누계',cSort,cDir),th('prevDiff','전월 동일시점 대비 증감',cSort,cDir),th('avgDiff','확정월 동일시점 대비 증감',cSort,cDir),th('rate','기준일 대비 매출률',cSort,cDir)].join(''):[th('name',headings[0],cSort,cDir),th('vendor',headings[1],cSort,cDir),...show.map(m=>th('m:'+m,m.slice(2).replace('-','.'),cSort,cDir)),th('avg','확정월 평균',cSort,cDir),currentTh('now',mm,cSort,cDir),th('expected','기준일 기대 누계',cSort,cDir),th('prevDiff','전월 동일시점 대비 증감',cSort,cDir),th('avgDiff','확정월 동일시점 대비 증감',cSort,cDir),th('rate','기준일 대비 매출률',cSort,cDir)].join(''))+'</tr></thead>';
 const skuKey=cSort==='vendor'?'now':cSort;
 const ordered=r.skus.sort((a,b)=>matrixOrder(a.subtotal,b.subtotal,skuKey,cDir));
 const rows=[],excel=[headings.map((h,i)=>singleVendor?(i===0?h:h.includes('매출률')?h+' (%)':h+' (억 원)'):(i===0||i===1?h:h.includes('매출률')?h+' (%)':h+' (억 원)'))];
 function cols(p){
  const txt=v=>v==null?'—':matrixW(v),diff=v=>v==null?'—':Math.round(Math.abs(v)/1e6)===0?'0.00':(v>0?'+':'')+matrixW(v),tone2=v=>v==null||Math.round(Math.abs(v)/1e6)===0?'v61-neutral':v>0?'v61-pos':'v61-neg';
  return `${show.map(m=>`<td>${matrixW(p.months[m])}</td>`).join('')}<td>${matrixW(p.avg)}</td><td class="sku-v115-now v61-current">${matrixW(p.now)}</td><td class="v61-benchmark">${txt(p.expected)}</td><td class="${tone2(p.prevDiff)}">${diff(p.prevDiff)}</td><td class="${tone2(p.avgDiff)}">${diff(p.avgDiff)}</td>${window.SFSalesPace.cell(p.rate,'sku')}`;
 }
 function exportRow(sku,v,p){
  const asExcel=v=>v==null?null:matrixExcel(v);
  const measures=[...show.map(m=>matrixExcel(p.months[m])),matrixExcel(p.avg),matrixExcel(p.now),asExcel(p.expected),asExcel(p.prevDiff),asExcel(p.avgDiff),p.rate==null?null:p.rate*100];
  return singleVendor?[sku,...measures]:[sku,v,...measures];
 }
const families=groupSkuPacks(ordered,show).sort((a,b)=>matrixOrder(a.subtotal,b.subtotal,skuKey,cDir));
 const fold=(id,label)=>`<button type="button" class="sku-v115-fold" data-sku-v115-fold="${id}" aria-expanded="false" aria-label="${X(label)} 펼치기">▸</button>`;
 const ancestry=ids=>ids.length?` hidden data-sku-v115-parent="${ids.at(-1)}" data-sku-v121-ancestors="${ids.join(' ')}"`:'';
 function emitSku(node,id,parents=[]){
  const sum=node.subtotal,n=node.details.length,vendorKey=cSort==='name'?'now':cSort;
  if(singleVendor){
   rows.push(`<tr${ancestry(parents)} class="sku-v115-single-row"><td title="${X(node.name)}">${parents.length?'↳ ':''}${X(node.name)}</td>${cols(sum)}</tr>`);
   excel.push(exportRow(node.name,vendor,sum));return;
  }
  node.details.sort((a,b)=>matrixOrder(a,b,vendorKey,cDir));
  rows.push(`<tr${ancestry(parents)} class="sku-v115-subtotal"><td title="${X(node.name)}">${fold(id,node.name+' 업체 상세')}${X(node.name)} <span style="font-size:10px;color:#9dbfd3">${n}개 업체</span></td><td>SKU 소계</td>${cols(sum)}</tr>`);
  excel.push(exportRow(node.name,'SKU 소계',sum));
  node.details.forEach(d=>{
   rows.push(`<tr${ancestry([...parents,id])} class="sku-v115-detail"><td title="${X(node.name)}">↳ ${X(node.name)}</td><td title="${X(d.name)}">${X(d.name)}</td>${cols(d)}</tr>`);
   excel.push(exportRow(node.name,d.name,d));
  });
 }
 families.forEach((family,i)=>{
  if(family.items.length===1){emitSku(family.items[0],'s'+i);return}
  const id='f'+i,label=family.name+' 합계';
  rows.push(`<tr class="sku-v115-subtotal sku-v121-strength"><td title="${X(label)}">${fold(id,label+' 포장단위')}${X(label)}</td>${singleVendor?'':'<td>포장단위 합계</td>'}${cols(family.subtotal)}</tr>`);
  excel.push(exportRow(label,singleVendor?vendor:'포장단위 합계',family.subtotal));
  family.items.forEach((node,j)=>emitSku(node,'s'+i+'_'+j,[id]));
 });
 if(ordered.length){
  if(!singleVendor||ordered.length>1){
   rows.push(`<tr class="sku-v115-grand"><td>제품군 합계</td>${singleVendor?'':`<td>${X(vendor||'전체 업체')}</td>`}${cols(r.grand)}</tr>`);
   excel.push(exportRow('제품군 합계',vendor||'전체 업체',r.grand));
  }
 }else rows.push(`<tr><td colspan="${headings.length}" style="text-align:center;padding:22px">선택 조건의 SKU·업체별 매출이 없습니다.</td></tr>`);
 t.innerHTML=head+'<tbody>'+rows.join('')+'</tbody>';
 t.style.minWidth=Math.max(singleVendor?1180:1400,(singleVendor?810:1040)+show.length*96)+'px';
 const signature=[cur(),group,vendor].join('|'),scroller=t.closest('.table');
 if(scroller&&t.dataset.skuV115Signature!==signature)window.SFSalesPace.showRecent(scroller);
 t.dataset.skuV115Signature=signature;
 const summary=skuSummary(t);
 if(summary){summary.hidden=false;summary.innerHTML=skuScope(group,vendor)+
  `<span>SKU<strong>${r.skuCount}종</strong></span>${singleVendor?'':`<span>업체<strong>${r.vendorCount}개</strong></span>`}<span>${mm}<strong>${matrixW(r.grand.now)}억</strong></span><span>${prevName} 동일시점 대비<strong>${r.grand.prevDiff==null?'—':(r.grand.prevDiff>0?'+':'')+matrixW(r.grand.prevDiff)+'억'}</strong></span><small>${singleVendor?'같은 제품·함량의 포장단위를 합산합니다. 합계 왼쪽 ▸를 누르면 세부 SKU를 볼 수 있습니다.':'합계 왼쪽 ▸는 포장단위 SKU를, SKU 왼쪽 ▸는 업체별 매출을 펼칩니다.'} 과거 월 전체 실적 → 현재 누계 → 동일 수금 진행위치 비교 순입니다. 단위: 억 원.</small>`}
 window.__SF_SKU_VENDOR_EXPORT={month:cur(),group,vendor,rows:excel,count:r.skuCount};
}
function skuSummary(table){
 matrixStyle();
 const panel=table.closest('section.panel');if(!panel)return null;
 let summary=panel.querySelector('.sku-v115-summary');
 if(!summary){summary=document.createElement('div');summary.className='sku-v115-summary';summary.setAttribute('aria-live','polite');table.closest('.table')?.insertAdjacentElement('beforebegin',summary)}
 return summary;
}
function skuScope(group,vendor){
 return `<div class="sf-sku-scope"><span>제품군<strong>${X(group||'전체 제품군')}</strong></span><span>업체<strong>${X(vendor||'전체 업체')}</strong></span><span>조회월<strong>${X(cur().replace('-','.'))}</strong></span><span class="sf-sku-linked">상·하단 제품군 연동</span>${group?'<button type="button" class="sf-sku-clear" data-sf-clear-product>전체 제품군 보기</button>':''}</div>`;
}

const pageSize=40;
const normalizeSku=s=>s.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
let skuPage=0,skuSearch='',skuScopeKey='',allSkuCache=null;
function skuControls(table,enabled){
 const panel=table.closest('section.panel');
 if(!panel?.querySelector)return;
 let tools=panel.querySelector('#sfSkuFilters');
 if(!tools&&panel.insertAdjacentHTML){
  tools=document.createElement('div');tools.id='sfSkuFilters';tools.className='sf-group-filter';
  tools.innerHTML='<label for="sfSkuSearch">품목 찾기 <input type="search" id="sfSkuSearch" placeholder="제품명 또는 함량" aria-controls="v51CompareTable" autocomplete="off"></label><button type="button" data-page="-1" aria-label="이전 SKU 페이지">‹ 이전</button><span id="sfSkuPage" role="status"></span><button type="button" data-page="1" aria-label="다음 SKU 페이지">다음 ›</button>';
  table.closest('.table').insertAdjacentElement('beforebegin',tools);
  tools.querySelector('input').oninput=e=>{skuSearch=e.target.value;skuPage=0;renderSku()};
  for(const button of tools.querySelectorAll('button'))button.onclick=()=>{skuPage+=Number(button.dataset.page);renderSku();table.closest('.table').scrollTop=0};
 }
 if(tools)tools.hidden=!enabled;
 return tools;
}
function renderSku(index=salesIndex()){
 const t=$('#v51CompareTable');if(!t||!cur())return;
 const vendor=$('#v51Vendor')?.value||'',group=$('#v51Group')?.value||'';
 const tools=skuControls(t,!group);
 const scopeKey=JSON.stringify([cur(),group,vendor,cSort,cDir]);
 if(skuScopeKey!==scopeKey){skuPage=0;skuScopeKey=scopeKey}
 if(group){allSkuCache=null;skuSearch='';if(tools)tools.querySelector('input').value='';renderSkuMatrix(t,vendor,group,index);return}
 t.classList.remove('sku-v115-matrix','sku-v115-single');
 const mm=String(Number(cur().slice(5,7)))+'월 누계';
 if(allSkuCache?.index!==index||allSkuCache?.key!==scopeKey){
  const data=metrics('m',vendor,group,index);
  sortRows(data.rows,cSort,cDir);
  for(const row of data.rows)row.searchName=normalizeSku(row.name);
  allSkuCache={index,key:scopeKey,data};
 }
 const r=allSkuCache.data;
 const query=normalizeSku(skuSearch);
 if(query!==allSkuCache.query){
  allSkuCache.query=query;
  allSkuCache.matches=query?r.rows.filter(row=>row.searchName.includes(query)):r.rows;
 }
 const matched=allSkuCache.matches;
 const pages=Math.max(1,Math.ceil(matched.length/pageSize));
 skuPage=Math.max(0,Math.min(pages-1,skuPage));
 const start=skuPage*pageSize,visible=matched.slice(start,start+pageSize);
 if(tools){
  tools.querySelector('[data-page="-1"]').disabled=skuPage===0;
  tools.querySelector('[data-page="1"]').disabled=skuPage===pages-1;
  tools.querySelector('#sfSkuPage').textContent=(skuPage+1)+' / '+pages;
 }
 const summary=skuSummary(t);
 if(summary){summary.hidden=false;summary.innerHTML=skuScope('',vendor)+`<span>전체 SKU<strong>${r.rows.length}종</strong></span><span>검색 결과<strong>${matched.length}종</strong></span><span>표시 SKU<strong>${visible.length?(start+1)+'–'+(start+visible.length):'0'}종</strong></span><small>Excel에는 검색된 모든 페이지가 포함됩니다. 금액 단위는 억 원입니다.</small>`}
 // Export every result in sort order, independent of the current page.
 const heads=['SKU / 상세 제품명',...r.show.map(m=>m.slice(2).replace('-','.')),'확정월 평균',mm,'기준일 기대 누계','전월 동일시점 대비 증감','확정월 동일시점 대비 증감','기준일 대비 매출률 (%)'];
 const asAmount=n=>n==null?null:n/1e8;
 if(allSkuCache.exported!==matched){
  allSkuCache.exported=matched;
  window.__SF_SKU_VENDOR_EXPORT={month:cur(),group,vendor,count:matched.length,rows:[heads,...matched.map(x=>[
  x.name,...r.show.map(m=>asAmount(x.months[m])),...[x.avg,x.now,x.expected,x.prevDiff,x.avgDiff].map(asAmount),x.rate==null?null:x.rate*100
  ])]};
 }
 const prior=allSkuCache.visible;
 if(prior&&prior.length===visible.length&&prior.every((x,i)=>x===visible[i]))return;
 allSkuCache.visible=visible;
 const cols=7+r.show.length,body=visible.length?visible.map(x=>x.html??=`<tr><td>${X(x.name)}</td>${r.show.map(m=>`<td>${W(x.months[m])}</td>`).join('')}<td>${W(x.avg)}</td><td class="v61-current">${W(x.now)}</td><td class="v61-benchmark">${nFmt(x.expected)}</td><td class="${dTone(x.prevDiff)}">${dFmt(x.prevDiff)}</td><td class="${dTone(x.avgDiff)}">${dFmt(x.avgDiff)}</td>${window.SFSalesPace.cell(x.rate,'group')}</tr>`).join(''):`<tr><td colspan="${cols}">선택 조건에 조회 가능한 SKU가 없습니다.</td></tr>`;
 if(prior&&t.tBodies?.[0]){
  t.tBodies[0].innerHTML=body;
  return;
 }
 t.innerHTML=`<thead><tr>${th('name','SKU / 상세 제품명',cSort,cDir)}${r.show.map(m=>th('m:'+m,m.slice(2).replace('-','.'),cSort,cDir)).join('')}${th('avg','확정월 평균',cSort,cDir)}${currentTh('now',mm,cSort,cDir)}${th('expected','기준일 기대 누계',cSort,cDir)}${th('prevDiff','전월 동일시점 대비 증감',cSort,cDir)}${th('avgDiff','확정월 동일시점 대비 증감',cSort,cDir)}${th('rate','기준일 대비 매출률',cSort,cDir)}</tr></thead><tbody>${body}</tbody>`;
 fitHistory(t,r.show.length)
}
function mboValue(z){const g=$('#groupTarget')?.value||'',raw=String($('#groupMbo')?.value??'').trim().replace(',','.'),o=(z.gmbo||z.groupMbo||{})[cur()]||{};const saved=o[g];let v=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):(saved!=null&&String(saved).trim()!==''?Number(saved):null);return{g,v:v!=null&&Number.isFinite(v)?v:null}}
function saveMbo(){
 const input=$('#groupMbo'),g=$('#groupTarget')?.value,m=cur();if(!input||!g||!m)return;
 const raw=String(input.value||'').trim().replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(raw))return;
 const z=state(),gmbo=z.gmbo||z.groupMbo||{};
 saveState({...z,gmbo:{...gmbo,[m]:{...gmbo[m],[g]:Number(raw)}}});
 window.dispatchEvent(new Event('sf-group-mbo-committed'));renderMboSummary();renderMbo();
}
function renderMboSummary(z=state()){const t=$('#groupTargetTable'),panel=t?.closest('section.panel');if(!panel)return;let box=panel.querySelector('.v61-mbo-summary');if(!box){box=document.createElement('div');box.className='v61-mbo-summary';const controls=panel.querySelector('.controls');controls?.insertAdjacentElement('afterend',box)}const o=(z.gmbo||z.groupMbo||{})[cur()]||{},es=Object.entries(o).filter(([g,v])=>g&&v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))).sort((a,b)=>a[0].localeCompare(b[0],'ko'));box.innerHTML=`<span class="label">입력된 제품군 MBO</span>${es.length?es.map(([g,v])=>`<span class="v61-chip">${X(g)} <b>${Number(v).toLocaleString('ko-KR',{maximumFractionDigits:2})}억</b></span>`).join(''):'<span class="label">없음</span>'}`}
function renderMbo(index,z=state()){
 const t=$('#groupTargetTable'),input=$('#groupMbo');if(!t||!input||!cur())return;
 const {g,v:storedOrEntered}=mboValue(z);
 const activeField=productSelectionReady&&g===selectedProductGroup;
 const v=activeField&&!String(input.value??'').trim()?null:storedOrEntered;
 index=index||salesIndex(z);
 const view=forecastView(index),projected=view?.groups.get(g);
 renderForecastItems('sfMboForecastItems',view,normalizeProductGroup(g),'');
 if(!g||g===ALL_PRODUCTS){
  for(const id of ['groupCurrent','groupRate','groupNeed']){const el=$('#'+id);if(el){el.textContent='—';el.classList.remove('good','warn','bad','info','sf-tone-positive','sf-tone-caution','sf-tone-warning','sf-tone-negative','sf-tone-info');el.classList.add('sf-tone-neutral')}}
  delete t.dataset.noMboFinal;
  const description=t.closest('section.panel')?.querySelector('.head p');if(description)description.textContent='제품군을 선택하면 업체별 현재 누계와 예상 마감을 확인할 수 있습니다.';
  t.innerHTML='<tbody><tr><td>제품군을 선택하면 업체별 실적과 예상 마감을 확인할 수 있습니다.</td></tr></tbody>';return
 }
 for(const id of ['groupCurrent','groupRate','groupNeed'])$('#'+id)?.classList.remove('sf-tone-neutral');
 if(v==null)t.dataset.noMboFinal='90';else delete t.dataset.noMboFinal;
 const selected=cur(),target=v==null?null:v*1e8,{hist,show,last}=history(index,selected),maps={},pace=paceFor(hist),stageMaps={};
 const byMonth=index.byGroup.get(g)?.byMonth;
 for(const m of [...show,selected]){
  const {totals,aligned}=sumRows(byMonth?.get(m)||EMPTY_ROWS,'v',m<selected?pace?.cuts[m]:undefined);
  maps[m]=totals;stageMaps[m]=aligned;
 }
 const avg={},now=maps[selected];
 KEY.forEach(k=>avg[k]=hist.length?hist.reduce((s,m)=>s+N(maps[m][k]),0)/hist.length:0);
 const outsideMapValue=mp=>Object.keys(mp||{}).filter(k=>!KEY.includes(k)).reduce((s,k)=>s+N(mp[k]),0);
 const outsideMo=Object.fromEntries(show.map(m=>[m,outsideMapValue(maps[m])]));
 const outsideAvg=hist.length?hist.reduce((s,m)=>s+outsideMo[m],0)/hist.length:0,outsideNow=outsideMapValue(now),outsidePrev=outsideMo[last]||0,curTotal=KEY.reduce((s,k)=>s+N(now[k]),0)+outsideNow,totalNeed=target==null?0:Math.max(0,target-curTotal),closed=closedSet(),open=KEY.filter(k=>!closed.has(k));
 const alloc=window.SFSalesPace.allocateWon(totalNeed,open,avg);
 let rows=KEY.map(k=>{const mo=Object.fromEntries(show.map(m=>[m,N(maps[m]?.[k])])),current=N(now[k]),prev=N(maps[last]?.[k]),isClosed=closed.has(k),add=isClosed?0:N(alloc[k]),expected=pace?hist.reduce((s,m)=>s+N(stageMaps[m]?.[k]),0)/hist.length:null,prevStage=pace?N(stageMaps[last]?.[k]):null;return{name:k,months:mo,avg:N(avg[k]),now:current,prev,expected,prevDiff:prevStage==null?null:current-prevStage,avgDiff:expected==null?null:current-expected,rate:expected>0?current/expected:null,forecast:view?(projected?.vendors.get(k)||0):null,target:current+add,need:add,closed:isClosed}});
 sortRows(rows,mSort,mDir);
 const current=$('#groupCurrent'),rate=$('#groupRate'),need=$('#groupNeed');if(current)current.textContent=W(curTotal)+'억';if(rate)rate.textContent=target==null?'목표 미입력':target?window.SFSalesPace.formatRate(curTotal/target):'-';if(need)need.textContent=target==null?'—':W(totalNeed)+'억';
 if(target==null){for(const el of [rate,need]){if(!el)continue;el.classList.remove('good','warn','bad','info','sf-tone-positive','sf-tone-caution','sf-tone-warning','sf-tone-negative','sf-tone-info');el.classList.add('sf-tone-neutral')}}
 const missingTarget='<td class="sf-tone-neutral" title="제품군 목표 입력 후 계산">—</td>';
 const outsideExpected=pace?hist.reduce((s,m)=>s+outsideMapValue(stageMaps[m]),0)/hist.length:null,outsidePrevStage=pace?outsideMapValue(stageMaps[last]):null;
 const stageTotal=m=>Object.values(stageMaps[m]||{}).reduce((s,v)=>s+N(v),0);
 const totalExpected=pace?hist.reduce((s,m)=>s+stageTotal(m),0)/hist.length:null,prevStageTotal=pace?stageTotal(last):null;
 const mm=String(Number(cur().slice(5,7)))+'월 누계',histAvg=KEY.reduce((s,k)=>s+N(avg[k]),0)+outsideAvg,prevTotalDiff=prevStageTotal==null?null:curTotal-prevStageTotal,avgTotalDiff=totalExpected==null?null:curTotal-totalExpected,totalRate=totalExpected>0?curTotal/totalExpected:null;
 t.innerHTML=`<thead><tr>${th('name','업체',mSort,mDir)}${show.map(m=>th('m:'+m,m.slice(2).replace('-','.'),mSort,mDir)).join('')}${th('avg','확정월 평균',mSort,mDir)}${currentTh('now',mm,mSort,mDir)}${th('expected','기준일 기대 누계',mSort,mDir)}${th('prevDiff','전월 동일시점 대비 증감',mSort,mDir)}${th('avgDiff','확정월 동일시점 대비 증감',mSort,mDir)}${th('rate','기준일 대비 매출률',mSort,mDir)}${th('target','업체 목표',mSort,mDir)}${th('need','추가 필요',mSort,mDir)}${th('forecast',forecastLabel,mSort,mDir)}</tr></thead><tbody>${rows.map(r=>`<tr class="${r.closed?'v73-closed':''}"><td>${X(r.name)}${r.closed?'<span class="v73-badge">마감 완료</span>':''}</td>${show.map(m=>`<td>${W(r.months[m])}</td>`).join('')}<td>${W(r.avg)}</td><td class="v61-current">${W(r.now)}</td><td class="v61-benchmark">${nFmt(r.expected)}</td><td class="${dTone(r.prevDiff)}">${dFmt(r.prevDiff)}</td><td class="${dTone(r.avgDiff)}">${dFmt(r.avgDiff)}</td>${window.SFSalesPace.cell(r.rate,'group')}${target==null?missingTarget.repeat(2):`<td class="v61-target">${W(r.target)}</td><td class="${r.closed?'v61-pos':'v61-need'}">${W(r.need)}</td>`}${forecastCell(r.forecast)}</tr>`).join('')}<tr class="subtotal"><td>권역 외 업체</td>${show.map(m=>`<td>${W(outsideMo[m])}</td>`).join('')}<td>${W(outsideAvg)}</td><td class="v61-current">${W(outsideNow)}</td><td class="v61-benchmark">${nFmt(outsideExpected)}</td><td class="${dTone(outsidePrevStage==null?null:outsideNow-outsidePrevStage)}">${dFmt(outsidePrevStage==null?null:outsideNow-outsidePrevStage)}</td><td class="${dTone(outsideExpected==null?null:outsideNow-outsideExpected)}">${dFmt(outsideExpected==null?null:outsideNow-outsideExpected)}</td>${window.SFSalesPace.cell(outsideExpected>0?outsideNow/outsideExpected:null,'group')}${target==null?missingTarget.repeat(2):`<td>${W(outsideNow)}</td><td class="v61-pos">0.0</td>`}${forecastCell(view?(projected?.vendors.get('권역 외 업체')||0):null)}</tr><tr class="subtotal"><td>합계</td>${show.map(m=>`<td>${W(KEY.reduce((s,k)=>s+N(maps[m]?.[k]),0)+N(outsideMo[m]))}</td>`).join('')}<td>${W(histAvg)}</td><td class="v61-current">${W(curTotal)}</td><td class="v61-benchmark">${nFmt(totalExpected)}</td><td class="${dTone(prevTotalDiff)}">${dFmt(prevTotalDiff)}</td><td class="${dTone(avgTotalDiff)}">${dFmt(avgTotalDiff)}</td>${window.SFSalesPace.cell(totalRate,'group')}${target==null?missingTarget.repeat(2):`<td class="v61-target">${W(target)}</td><td class="v61-need">${W(totalNeed)}</td>`}${forecastCell(view?(projected?.forecast||0):null)}</tr></tbody>`;
 const p=t.closest('section.panel')?.querySelector('.head p');if(p)p.textContent=target==null?`${g} · 목표 미입력 · 업체별 실적과 예상 마감을 표시합니다.`:`${g} · 확정월 평균은 월 전체 매출이며, 증감·매출률은 동일 수금 진행위치 기준입니다. 마감 완료 업체는 추가 필요 0, 남은 부족액은 미마감 업체의 확정월 평균 비중으로 배분합니다.`;
 fitHistory(t,show.length)
}
window.sfRenderGroupSimulation=renderMbo;
// A month, schedule or upload may emit several events before the next paint.
const SKU=1,PROJECT=2,GROUPS=4,FULL=SKU|PROJECT|GROUPS;
let pendingFrame=false,dirty=0;
function queueView(parts=FULL){
 dirty|=typeof parts==='number'?parts:FULL;
 if(pendingFrame)return;
 pendingFrame=true;
 requestAnimationFrame(()=>{pendingFrame=false;run()});
}
window.addEventListener('sf-forecast-updated',()=>{allSkuCache=null;queueView()});
function context(){const sec=$('#groupTable')?.closest('section.panel');if(!sec)return;sec.querySelectorAll('.v52-group-banner,.v54-context,.v58-context,.v61-context').forEach((x,i)=>{if(i||!x.classList.contains('v61-context'))x.remove()});let b=sec.querySelector('.v61-context');if(!b){b=document.createElement('div');b.className='v61-context';sec.querySelector('.head')?.insertAdjacentElement('afterend',b)}const name=upperVendor||sec.querySelector('.scope-badge strong')?.textContent?.trim()||'전체 업체';b.innerHTML=`<span>선택 업체</span><strong>${X(name)}</strong><span class="arr">→</span><span>제품군 월별 현황</span>`}
let pendingTables=false;
function finishTables(){
 if(!pendingTables||busy)return;
 busy=true;pendingTables=false;
 try{
  const z=state(),index=salesIndex(z);
  const parts=dirty;dirty=0;
  if(parts&GROUPS){
   renderGroup(index);context();
  }else if(parts&PROJECT){
   // A new product selection changes the highlight and detail panels, not the totals.
   for(const row of $('#groupTable')?.querySelectorAll?.('tr[data-v61-group]')||[]){
    const selected=row.dataset.v61Group===selectedProductGroup;
    if(row.classList.contains('sf-selected-product')===selected)continue;
    row.classList.toggle('sf-selected-product',selected);
    row.querySelector('.sf-product-drill')?.setAttribute('aria-pressed',String(selected));
   }
   refreshGroupForecastItems();
  }
  if(parts&SKU)renderSku(index);
  if(parts&PROJECT){renderMboSummary(z);renderMbo(index,z)}
  window.dispatchEvent(new Event('sf-tables-ready'));
 }finally{busy=false}
}
window.sfPrepareSection=key=>{if(['group','mbo','sku'].includes(key))finishTables()};
function run(){
 if(!productSelectionReady)restoreProductSelection('init');
 style();pendingTables=true;
 const first=!$('#groupTable')?.tHead;
 if(first&&typeof requestIdleCallback==='function'){
  // Give the overview a frame of its own. Jump links still flush pending
  // tables immediately, even if the user selects a section during startup.
  requestAnimationFrame(()=>{
   if(pendingTables)requestIdleCallback(finishTables,{timeout:180});
  });
 }else finishTables();
}
document.addEventListener('click',e=>{const clear=e.target.closest('[data-sf-clear-product]');if(clear){e.preventDefault();syncProductSelection('','clear');queueView(SKU|PROJECT);return}const b=e.target.closest('#v51CompareTable [data-sku-v115-fold]');if(b){e.preventDefault();e.stopPropagation();const t=$('#v51CompareTable'),id=b.dataset.skuV115Fold,collapsed=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'▸':'▾';const folds=new Map([...t.querySelectorAll('[data-sku-v115-fold]')].map(x=>[x.dataset.skuV115Fold,x.getAttribute('aria-expanded')==='true']));t.querySelectorAll('tr[data-sku-v121-ancestors]').forEach(x=>{x.hidden=x.dataset.skuV121Ancestors.split(' ').some(parent=>!folds.get(parent))});return}const gh=e.target.closest('#groupTable th[data-v61]');if(gh){e.preventDefault();e.stopPropagation();const k=gh.dataset.v61;if(gSort===k)gDir=gDir==='asc'?'desc':'asc';else{gSort=k;gDir=k==='name'?'asc':'desc'}renderGroup();return}const sh=e.target.closest('#v51CompareTable th[data-v61]');if(sh){const k=sh.dataset.v61;if(cSort===k)cDir=cDir==='asc'?'desc':'asc';else{cSort=k;cDir=k==='name'?'asc':'desc'}renderSku();return}const mh=e.target.closest('#groupTargetTable th[data-v61]');if(mh){const k=mh.dataset.v61;if(mSort===k)mDir=mDir==='asc'?'desc':'asc';else{mSort=k;mDir=k==='name'?'asc':'desc'}renderMbo();return}const gr=e.target.closest('#groupTable [data-v61-group]');if(gr){syncProductSelection(gr.dataset.v61Group||'','row');queueView(SKU|PROJECT)}},true);
document.addEventListener('input',e=>{if(e.target?.id==='groupMbo'){clearTimeout(inputTm);inputTm=setTimeout(saveMbo,220)}},true);
document.addEventListener('change',e=>{const id=e.target?.id;if(id==='month'){clearTimeout(inputTm);restoreProductSelection('month');queueView()}else if(id==='groupTarget'||id==='v51Group'){if(syncingProductSelection)return;syncProductSelection(e.target.value,id);queueView(SKU|PROJECT)}else if(id==='v51Vendor'){queueView(SKU)}},true);
document.addEventListener('blur',e=>{if(e.target?.id==='groupMbo'){let v=String(e.target.value||'').trim().replace(',','.');if(/^\d+\.$/.test(v))e.target.value=v.slice(0,-1);saveMbo()}},true);
window.addEventListener('sf-vendor-close-change',queueView);window.addEventListener('sf-data-refreshed',()=>{indexCache=null;restoreProductSelection('refresh');queueView()});
window.addEventListener('sf-vendor-scope-change',e=>{upperVendor=e.detail?.vendor||'';window.__SF_UPPER_VENDOR=upperVendor;syncSkuVendor(upperVendor);queueView(GROUPS|SKU)});
window.addEventListener('sf-detail-shell-ready',()=>{restoreProductSelection();syncSkuVendor($('#v51Vendor')?.value||'');queueView()});
queueView();window.__SF_V61_READY=true;window.__SF_V73_READY=true;window.dispatchEvent(new Event('sf-v61-ready'));
})();
