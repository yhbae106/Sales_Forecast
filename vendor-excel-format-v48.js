(()=>{'use strict';
const $=s=>document.querySelector(s),KEY=['백제약품영등포지점','백제약품(주)영남본부','대전백제약품','백제약품(주)원주지점','(주)인천약품','(주)복산나이스','유진약품(주)','아이팜코리아(주)'],BK=KEY.slice(0,4),STORE='sales_forecast_v16',CLOSE_KEY='sales_forecast_vendor_closed_v66';
const month=()=>$('#month')?.value||'',safe=s=>String(s||'export').replace(/[\\/:*?"<>|]/g,'_').replace(/\s+/g,'_');
function loadX(){if(window.XLSX)return Promise.resolve(window.XLSX);return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';s.onload=()=>resolve(window.XLSX);s.onerror=()=>reject(new Error('Excel 모듈 로딩 실패'));document.head.appendChild(s)})}
function state(){try{return localStorage.salesSnapshot?.()||JSON.parse(localStorage.getItem(STORE)||localStorage.getItem('sales_forecast_v15')||'{}')}catch(e){return{}}}
function closeState(){let local={};try{local=JSON.parse(localStorage.getItem(CLOSE_KEY)||'{}')}catch(e){}const shared=window.__SF_SHARED_CLOSED;return shared&&typeof shared==='object'?{...local,...shared}:local}
function closedSet(){return new Set(closeState()[month()]||[])}
function stored(){const z=state(),a=z.up||z.uploadRows||z.uploads;if(Array.isArray(a)&&a.length)return a;return window.__SF_SHARED_UPLOADS||[]}
function seed(){return(window.SEED_DATA?.dailyRecords||[]).map(r=>({d:r.date,v:r.vendor||'',g:r.productGroup||'미분류',a:Number(r.amount||0)}))}
function allRows(){const up=stored().map(r=>({d:r.d||r.date,v:r.v||r.vendor||'',g:r.g||r.productGroup||'미분류',a:Number(r.a??r.amount??0)})),rep=new Set(up.map(r=>r.d));return seed().filter(r=>!rep.has(r.d)).concat(up)}
function exportIndex(){
 const months=new Map();
 for(const r of allRows()){
  const m=r.d?.slice(0,7);if(!m)continue;
  if(!months.has(m))months.set(m,new Map());
  const groups=months.get(m);
  if(!groups.has(r.g))groups.set(r.g,Object.create(null));
  const totals=groups.get(r.g);
  totals[r.v]=(totals[r.v]||0)+r.a;
 }
 return months;
}
function productGap(g,targetEok,index){const cur=month(),hist=[...index.keys()].filter(m=>m<cur).sort(),avg={};KEY.forEach(v=>avg[v]=0);hist.forEach(m=>{const mp=index.get(m).get(g)||{};KEY.forEach(v=>avg[v]+=Number(mp[v]||0))});KEY.forEach(v=>avg[v]=hist.length?avg[v]/hist.length:0);const cm=index.get(cur)?.get(g)||{},outside=Object.keys(cm).filter(v=>!KEY.includes(v)).reduce((s,v)=>s+Number(cm[v]||0),0),curTotal=KEY.reduce((s,v)=>s+Number(cm[v]||0),0)+outside,target=Number(targetEok||0)*1e8,overallGap=Math.max(0,target-curTotal),closed=closedSet(),open=KEY.filter(v=>!closed.has(v)),gap={};KEY.forEach(v=>gap[v]=0);Object.assign(gap,window.SFSalesPace.allocateWon(overallGap,open,avg));gap['권역 외 업체']=0;gap['백제약품 전체 합계']=BK.reduce((s,v)=>s+Number(gap[v]||0),0);gap['총합계']=KEY.reduce((s,v)=>s+Number(gap[v]||0),0);return gap}
function cleanVendorName(s){return String(s||'').replace(/마감\s*완료/g,'').trim()}
function nameOf(r){const a=cleanVendorName(r.cells?.[0]?.innerText),b=cleanVendorName(r.cells?.[1]?.innerText);if(['백제약품 전체 합계','권역 외 업체','총합계'].includes(a))return a;return b}
function baseAOA(t){const rows=[...t.rows],headers=[...rows[0].cells].map(c=>c.innerText.trim());return rows.map((r,ri)=>[...r.cells].map((c,ci)=>{const s=c.innerText.trim(),h=headers[ci]||'';if(ri===0)return s;const pace=window.SFSalesPace.readCell(c);if(pace!==undefined)return pace;if(h.includes('비중')&&/%$/.test(s)){const n=Number(s.replace(/[,%]/g,''));return Number.isFinite(n)?n/100:s}if(/^[-+]?\d[\d,]*(?:\.\d+)?(?:억)?$/.test(s)){const n=Number(s.replace(/[,억]/g,''));return Number.isFinite(n)?n:s}return s}))}
function buildAOA(t){const out=baseAOA(t),z=state(),gmbo=(z.gmbo||z.groupMbo||{})[month()]||{},groups=Object.entries(gmbo).filter(([,v])=>v!==''&&v!=null&&Number.isFinite(Number(v))&&Number(v)>=0);if(!groups.length)return{a:out,extra:[]};const index=exportIndex(),gaps=Object.fromEntries(groups.map(([g,v])=>[g,productGap(g,Number(v),index)]));const start=out[0].length;groups.forEach(([g])=>out[0].push(`${g} 추가 필요액`));[...t.tBodies].flatMap(b=>[...b.rows]).forEach((r,i)=>{const row=out[i+1];if(!row)return;const name=nameOf(r);groups.forEach(([g])=>row.push(Number(gaps[g]?.[name]||0)/1e8))});return{a:out,extra:groups.map((_,i)=>start+i)}}
function isMoneyHeader(h){const s=String(h||'').trim();return/^\d{2}\.\d{2}$/.test(s)||/^현재\s+\d{2}\.\d{2}$/.test(s)||/월 누계|평균|기대 누계|증감/.test(s)||s.includes('부족액')||s.includes('추가 필요액')}
function applyVat(a){if(!a.length)return a;const money=a[0].map((h,i)=>isMoneyHeader(h)?i:-1).filter(i=>i>=0);return a.map((r,ri)=>ri===0?[...r]:r.map((v,ci)=>money.includes(ci)&&typeof v==='number'?v*1.1:v))}
function format(ws,a,extra){const headers=a[0]||[],range=ws['!ref']?XLSX.utils.decode_range(ws['!ref']):null;if(!range)return;headers.forEach((h,c)=>{if(String(h).includes('비중'))for(let r=1;r<=range.e.r;r++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell&&cell.t==='n')cell.z='0.0%'}if(isMoneyHeader(h))for(let r=1;r<=range.e.r;r++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell&&cell.t==='n')cell.z='0.0'}});extra.forEach(c=>{for(let r=1;r<=range.e.r;r++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell&&cell.t==='n')cell.z='0.0'}});ws['!cols']=headers.map((h,c)=>({wch:Math.min(36,Math.max(10,String(h).length+2,...a.slice(1).map(r=>String(r[c]??'').length+2)))}))}
async function exportVendor(btn){try{btn.disabled=true;btn.textContent='생성중…';await loadX();const t=$('#vendorTable'),{a,extra}=buildAOA(t),ws=XLSX.utils.aoa_to_sheet(a);format(ws,a,extra);window.SFSalesPace.formatWorksheet(ws,a[0]||[],XLSX);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'권역_업체현황');
 const gross=applyVat(a),vatSheet=XLSX.utils.aoa_to_sheet(gross);
 format(vatSheet,gross,extra);window.SFSalesPace.formatWorksheet(vatSheet,gross[0]||[],XLSX);
 XLSX.utils.book_append_sheet(wb,vatSheet,'금액 10% 가산_참고');
 XLSX.writeFile(wb,`${safe('권역_업체현황')}_${month()||'전체'}.xlsx`)}finally{btn.disabled=false;btn.textContent='Excel'}}
function install(){const t=$('#vendorTable'),sec=t?.closest('section.panel'),btn=sec?.querySelector('.head .export-btn');if(!btn||btn.dataset.v48==='2')return;const b=btn.cloneNode(true);b.dataset.v48='2';b.title='화면 기준과 금액 10% 가산 기준을 두 시트로 저장';btn.replaceWith(b);b.onclick=()=>exportVendor(b)}
install();
window.addEventListener('sf-detail-shell-ready',install);
})();