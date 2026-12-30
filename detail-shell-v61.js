(()=>{'use strict';
const $=s=>document.querySelector(s),N=v=>Number(v||0),X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'];
// Index the first month in which each group and vendor appear once per upload.
let optionsIndex;
function choices() {
 const seed=window.SEED_DATA?.dailyRecords||[];
 let state={};
 try{state=localStorage.salesSnapshot?.()||JSON.parse(localStorage.getItem('sales_forecast_v16')||localStorage.getItem('sales_forecast_v15')||'{}')}catch{}
 let up=state.up||state.uploadRows||state.uploads;
 if(!up?.length)up=window.__SF_SHARED_UPLOADS||null;
 if(optionsIndex?.seed===seed&&optionsIndex.up===up)return optionsIndex;
 if(window.sfSalesIndex&&up)return optionsIndex={seed,up,groups:window.sfSalesIndex(seed,up).choices};
 const groups=new Map(),replaced=new Set((up||[]).map(r=>r.d||r.date));
 function add(r){
  const m=(r.d||r.date||'').slice(0,7),g=r.g||r.productGroup||'미분류',v=r.v||r.vendor;
  if(!m||!v)return;
  if(!groups.has(g))groups.set(g,{first:m,vendors:new Map()});
  const entry=groups.get(g);
  if(m<entry.first)entry.first=m;
  if(!entry.vendors.has(v)||entry.vendors.get(v)>m)entry.vendors.set(v,m);
 }
 for(const r of seed)if(!replaced.has(r.date))add(r);
 for(const r of up||[])add(r);
 return optionsIndex={seed,up,groups};
}
const byName=new Intl.Collator('ko');
let lastGroups,groupKey;
function populateGroups(){
 const m=$('#month')?.value||'',g=$('#v51Group');if(!g)return;
 const old=g.value;
 const opts=choices();
 const gs=[...opts.groups].filter(([,entry])=>entry.first<=m).map(([g])=>g).sort(byName.compare);
 const key=JSON.stringify([gs,old&&!gs.includes(old)?old:'']);
 if(lastGroups===g&&groupKey===key&&g.options.length===gs.length+1)return;
 lastGroups=g;groupKey=key;
 g.innerHTML='<option value="">전체 제품군</option>'+gs.map(x=>`<option value="${X(x)}">${X(x)}</option>`).join('');
 if(old&&!gs.includes(old)){const option=document.createElement('option');option.value=old;option.textContent=old;g.appendChild(option)}
 if(old)g.value=old;
}
function populateVendors(){
 const m=$('#month')?.value||'',g=$('#v51Group')?.value||'',v=$('#v51Vendor');if(!v)return;
 const old=v.value,available=new Set();
 for(const [v,first] of choices().groups.get(g)?.vendors||[])if(first<=m)available.add(v);
 const vendors=g?[...available].sort((a,b)=>{const ia=KEY.indexOf(a),ib=KEY.indexOf(b);return ia>=0&&ib>=0?ia-ib:ia>=0?-1:ib>=0?1:a.localeCompare(b,'ko')}):KEY;
 const showBaekje=!g||KEY.slice(0,4).some(x=>available.has(x));
 const showOutside=!g||[...available].some(x=>!KEY.includes(x));
 v.innerHTML='<option value="">전체 업체</option>'+vendors.map(x=>`<option value="${X(x)}">${X(x)}</option>`).join('')+(showBaekje?'<option value="백제약품 전체 합계">백제약품 전체 합계</option>':'')+(showOutside?'<option value="권역 외 업체">권역 외 업체</option>':'');
 if([...v.options].some(o=>o.value===old))v.value=old;
}
function install(){const table=$('#detailTable'),panel=table?.closest('section.panel');if(!panel)return;panel.dataset.v61Shell='1';const h=panel.querySelector('.head h3'),p=panel.querySelector('.head p');if(h)h.innerHTML='<span class="hierarchy-level">3단계</span> SKU 월별 비교';if(p)p.textContent='상단과 같은 제품군으로 SKU별 월별 실적을 확인합니다. 제품군을 먼저 선택하고 업체를 좁혀 보세요.';panel.querySelectorAll('.tabs,.scope-tools,.v50-tools,.v51-tools,.v51-current-head,.v51-current-wrap,.v51-compare-head,.v51-compare-wrap').forEach(x=>x.remove());table.style.display='none';let tools=panel.querySelector('.v61-detail-tools');if(!tools){tools=document.createElement('div');tools.className='v61-detail-tools';tools.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 12px';tools.innerHTML=`<label style="font-size:11px;color:#91a9c1;font-weight:800">제품군<select id="v51Group" style="width:100%;margin-top:5px;padding:9px;border-radius:9px;border:1px solid #31506b;background:#071522;color:#eef6ff"><option value="">전체 제품군</option></select></label><label style="font-size:11px;color:#91a9c1;font-weight:800">업체<select id="v51Vendor" style="width:100%;margin-top:5px;padding:9px;border-radius:9px;border:1px solid #31506b;background:#071522;color:#eef6ff"><option value="">전체 업체</option>${KEY.map(v=>`<option value="${X(v)}">${X(v)}</option>`).join('')}<option value="백제약품 전체 합계">백제약품 전체 합계</option><option value="권역 외 업체">권역 외 업체</option></select></label>`;panel.querySelector('.head')?.insertAdjacentElement('afterend',tools)}let wrap=panel.querySelector('.v61-detail-wrap');if(!wrap){wrap=document.createElement('div');wrap.className='table v61-detail-wrap';wrap.innerHTML='<table id="v51CompareTable"></table>';tools.insertAdjacentElement('afterend',wrap)}const oldCompare=$('#compareTable')?.closest('section.panel');if(oldCompare)oldCompare.style.display='none';populateGroups();populateVendors();window.__sfPopulateSkuGroups=populateGroups;window.dispatchEvent(new Event('sf-detail-shell-ready'));const g=$('#v51Group');if(g&&!g.dataset.bound61){g.dataset.bound61='1';g.addEventListener('change',populateVendors)}window.__SF_DETAIL_V61_READY=true}
install();document.addEventListener('change',e=>{if(e.target?.id==='month'){populateGroups();populateVendors()}});window.addEventListener('sf-core-ready',()=>requestAnimationFrame(install),{once:true});window.addEventListener('sf-data-refreshed',()=>{optionsIndex=null;install()});
})();
