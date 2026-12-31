(()=>{'use strict';
const $=s=>document.querySelector(s);
function addStyle(){if($('#kpiLayoutV37Style'))return;const s=document.createElement('style');s.id='kpiLayoutV37Style';s.textContent=`#cards{grid-template-columns:repeat(4,1fr)}.kpi-flow-summary{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:14px 16px;margin-top:-2px}.kpi-flow-row{background:#081827;border:1px solid #203a55;border-radius:11px;padding:12px 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.kpi-flow-title{font-size:12px;font-weight:800;color:#4fd1c5;min-width:120px}.kpi-flow-main{font-size:14px;color:#eef6ff;line-height:1.55}.kpi-flow-main strong{font-size:16px;color:#fff}.kpi-flow-gap{margin-left:auto;font-size:13px;color:#91a9c1}.kpi-flow-gap strong{color:#ffb454;font-size:15px}@media(max-width:900px){#cards{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi-flow-summary{grid-template-columns:1fr}.kpi-flow-gap{margin-left:0}}@media(max-width:650px){#cards{grid-template-columns:1fr}}`;document.head.appendChild(s)}
function num(txt){const m=String(txt||'').replace(/,/g,'').match(/-?[\d.]+/);return m?Number(m[0]):null}
const CARD_KEYS={'MBO 목표':'mbo','현재 누계':'current','현재 MBO 달성률':'mboRate','예상 마감':'forecast','예상 마감 증감':'forecastDelta','기준일 목표 누계':'paceTarget','기준일 달성률':'paceRate','기준일 부족액':'paceBaseGap'};
function cardMap(){const o={};document.querySelectorAll('#cards .card').forEach(c=>{const l=c.querySelector('.label')?.textContent?.trim(),k=c.dataset.kpiKey||CARD_KEYS[l];if(k)o[k]=c;if(l)o[l]=c});
 const gap=o.paceTarget?.querySelector('[data-kpi-key="paceGap"]');
 if(gap)o.paceGap=gap;
 return o;
}
function cloneCard(c,key,label,sub){if(!c)return null;const x=c.cloneNode(true);x.dataset.kpiKey=key;if(label)x.querySelector('.label').textContent=label;const description=x.querySelector('.sub')||x.querySelector('.sf-state-meta');if(sub!=null&&description)description.textContent=sub;return x}
function makeGapCard(key,label,value,sub,good){const c=document.createElement('div');c.className='card';c.dataset.kpiKey=key;c.innerHTML=`<div class="label">${label}</div><div class="value ${good?'good':'bad'}">${value}</div><div class="sub">${sub}</div>`;return c}
// Keep the original target nodes for forecast refreshes. The shortfall is a
// separate metric inside the same grid cell, with its own editable label.
function paceCard(source){
 const card=document.createElement('div');
 card.className='card';
 card.dataset.kpiKey='paceTarget';
 const pair=source.cloneNode(true);
 pair.className='sf-pace-pair';
 delete pair.dataset.kpiKey;
 const gap=makeGapCard('paceGap','기준일 부족액','','',false);
 gap.className='sf-pace-gap';
 const short=document.createElement('span');
 short.className='sf-pace-short';
 gap.appendChild(short);
 pair.appendChild(gap);
 card.appendChild(pair);
 return card;
}
let busy=false,queued=false,engineGapBasis=null;
function text(el,value){if(!el)return false;const next=String(value);if(el.textContent===next)return false;el.textContent=next;return true}
const formatGap=value=>value>0&&value<.05?'<0.05억':value.toFixed(1)+'억';
function gapCard(card,value,sub){if(!card)return false;const v=card.querySelector('.value');const pending=card.dataset.kpiKey==='paceGap'?'—':'계산 대기';let changed=text(v,value==null?pending:formatGap(value));changed=text(card.querySelector('.sub')||card.querySelector('.sf-state-meta'),sub)||changed;if(v){v.classList.remove('good','bad','warn','info');v.classList.add(value==null?'info':value===0?'good':'bad')}return changed}
function updatePaceCard(m,amount,description){
 const gap=m.paceGap;
 let changed=gapCard(gap,amount,description);
 const compact=gap.querySelector('.sf-pace-short');
 changed=text(compact,amount===0?'부족 없음':'부족')||changed;
 const state=amount==null?'pending':amount===0?'met':'short';
 if(gap.dataset.state!==state)gap.dataset.state=state;
 if(amount==null){
   changed=text(m.paceTarget.querySelector('.value'),'—')||changed;
 }
 const note=m.paceTarget.querySelector('.sub')||m.paceTarget.querySelector('.sf-state-meta');
 if(note&&m.paceTarget.title!==note.textContent)m.paceTarget.title=note.textContent;
 return changed;
}
function updateForecastDelta(card,model){
 const comparison=model?.forecastDelta,final=!!model?.boundary?.finalized;
 const node=card.querySelector('.value'),sub=card.querySelector('.sub')||card.querySelector('.sf-state-meta');
 let changed=false,label='—',description=model?'비교할 전 영업일 자료 없음':'전 영업일 비교 대기',tone='info';
 let hint='월 안에서 비교할 수 있는 전 영업일 전망이 필요합니다.';
 if(comparison){
  const {date,previous,change}=comparison;
  const shortDate=Number(date.slice(5,7))+'/'+Number(date.slice(8));
  const amount=window.SFSalesPace.decimal;
  const won=Math.round(change);
  const sign=won>0?'+':won<0?'−':'';
  const size=Math.abs(change)/1e8;
  label=won!==0&&size<.005?'0.01억 미만 '+(won>0?'증가':'감소'):sign+amount(size,2)+'억';
  tone=won>0?'good':won<0?'bad':'info';
  description=shortDate+' 재계산 '+amount(previous/1e8,2)+'억 대비';
  hint=(final?'마감 실적':'기준일 예상 마감')+'에서 '+date+'까지의 실적으로 같은 산식을 적용한 예상 마감을 뺀 금액입니다. '+sign+amount(Math.abs(won),0)+'원';
 }
 if(!window.__SF_UI_TEXT?.['kpi.forecastDelta']){
  changed=text(card.querySelector('.label'),final?'마감 실적 차이':'예상 마감 증감')||changed;
 }
 changed=text(node,label)||changed;
 changed=text(sub,description)||changed;
 if(card.title!==hint)card.title=hint;
 if(node&&!node.classList.contains(tone)){
  node.classList.remove('good','warn','bad','info');node.classList.add(tone);
 }
 return changed;
}
function measures(m){
 const value=window.__SF_FORECAST_V81;
 const ready=value?.month===$('#month')?.value&&Number.isFinite(value?.mbo);
 const displayMbo=num(m.mbo.querySelector('.value')?.textContent);
 const mbo=ready&&displayMbo!=null?value.mbo/1e8:displayMbo;
 const cur=ready?value.effectiveCurrent/1e8:num(m.current.querySelector('.value')?.textContent);
 const forecast=window.__SF_FORECAST_V81,month=$('#month')?.value;
 // The forecast engine owns collection/holiday/boundary calculations. Reuse its
 // completed result after its asynchronous update; this module only presents it.
 const hasForecast=forecast?.month===month&&Number.isFinite(forecast.goal)&&forecast.goal>0;
 const target=hasForecast?forecast.goal/1e8:num(m.paceTarget.querySelector('.value')?.textContent);
 const paceCurrent=hasForecast&&Number.isFinite(forecast.effectiveCurrent)?forecast.effectiveCurrent/1e8:cur;
 const mboGap=mbo!=null&&cur!=null?Math.max(0,mbo-cur):null;
 const basisKey=[month,cur,target].join('|');
 if(m.paceBaseGap)engineGapBasis={key:basisKey,gap:num(m.paceBaseGap.querySelector('.value')?.textContent)};
 const baseGap=engineGapBasis?.key===basisKey?engineGapBasis.gap:null;
 const paceGap=hasForecast&&paceCurrent!=null?Math.max(0,target-paceCurrent):baseGap!=null?baseGap:target!=null&&cur!=null?Math.max(0,target-cur):null;
 return{mbo,cur,target,paceCurrent,mboGap,paceGap,mboRate:mbo&&cur!=null?window.SFSalesPace.formatRate(cur/mbo):'-',paceRate:target&&paceCurrent!=null?window.SFSalesPace.formatRate(hasForecast?(forecast.paceRate??paceCurrent/target):paceCurrent/target):'-'};
}
const cardIcons={
 current:'M3 20h18 M6 16v-5 M12 16V4 M18 16V8',
 forecast:'M3 17l6-6 4 4 8-10 M15 5h6v6',
 paceRate:'M20.5 15a9 9 0 1 1-11-11.7 M16 12a4 4 0 1 1-4-4 M12 12l8-8 M16.5 3.5V7H20',
 mboGap:'M4 5h16v14H4z M4 10h16 M9 15h6'
};
function decorate(cards){
 for(const [key,path] of Object.entries(cardIcons)){
  const card=cards[key];
  if(card?.insertAdjacentHTML&&!card.querySelector('.sf-mini'))card.insertAdjacentHTML('beforeend','<svg class="sf-mini" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>');
 }
}
function apply(){
 if(busy)return;const cards=$('#cards');if(!cards)return;let m=cardMap();
 if(!m.mbo||!m.current||!m.mboRate||!m.forecast||!m.forecastDelta||!m.paceTarget)return;
 const fresh=!!(m.paceRate&&m.paceBaseGap);
 if(!fresh&&(!m.mboGap||!m.paceGap))return;
 busy=true;
 try{
  const a=measures(m),{mbo,cur,target,paceCurrent,mboGap,paceGap,mboRate,paceRate}=a;let changed=false;
  const mboSub=mboGap==null?'목표·실적 확인 후 계산':mboGap>0?'월 목표 '+mbo.toFixed(1)+'억 기준':'MBO 이상 달성';
  const paceSub=paceGap==null?'기준 목표·실적 확인 후 계산':paceGap>0?'기준 누계 대비 부족액':'기준 이상 확보';
  if(fresh){
   const order = [
    cloneCard(m.current, 'current'), cloneCard(m.forecast, 'forecast'), cloneCard(m.paceRate, 'paceRate'),
    makeGapCard('mboGap', 'MBO 부족액', mboGap==null?'계산 대기':formatGap(mboGap), mboSub, mboGap===0),
    cloneCard(m.mbo, 'mbo'), cloneCard(m.mboRate, 'mboRate'), cloneCard(m.forecastDelta, 'forecastDelta'),
    paceCard(m.paceTarget),
   ];
   cards.replaceChildren(...order);m=cardMap();decorate(m);changed=true;
  }
  const selectedModel=window.__SF_FORECAST_V81?.month===$('#month')?.value?window.__SF_FORECAST_V81:null;
  changed=updateForecastDelta(m.forecastDelta,selectedModel)||changed;
  if(Number.isFinite(selectedModel?.mbo)){
   const model=selectedModel;
   const sub=card=>card?.querySelector('.sub')||card?.querySelector('.sf-state-meta');
   const actualSub=mbo>0?'월 목표의 '+mboRate:model.date;
   changed=text(sub(m.current),actualSub)||changed;
   for(const [key,amount] of [['current',model.effectiveCurrent],['forecast',model.forecast],['mboGap',Math.max(0,model.mbo-model.effectiveCurrent)]]){
    const node=m[key]?.querySelector('.value');
    if(node&&Number.isFinite(amount)&&(key!=='mboGap'||mbo>0)){const label=window.SFSalesPace.decimal(Math.round(amount),0)+'원';if(node.title!==label)node.title=label}
   }
   // A finalized close has an actual won difference, even if both cards round to the same amount.
   const final=model.boundary?.finalized;
   const gapWon=model.forecast-model.mbo;
   const delta=final?Math.round(gapWon):gapWon;
   const size=Math.abs(delta);
   const deltaLabel=size>=.05e8?(size/1e8).toFixed(1)+'억'
     :final?window.SFSalesPace.decimal(size,0)+'원':'0.05억 미만';
   if(mbo>0)changed=text(sub(m.forecast),delta===0?'월 목표 일치':'목표 대비 '+deltaLabel+(delta>0?' 초과':' 부족'))||changed;
   if(final&&!window.__SF_UI_TEXT?.['kpi.forecast'])changed=text(m.forecast.querySelector('.label'),'마감 실적')||changed;
  }
  changed=gapCard(m.mboGap,mboGap,mboSub)||changed;changed=updatePaceCard(m,paceGap,paceSub)||changed;
  const pace = m.paceRate;
  // Use the engine's classification even when a shortfall rounds to 100.0%.
  const rate = pace?.querySelector('.value');
  const comparable = mbo > 0 && target > 0 && num(rate?.textContent) != null;
  if (pace && rate) {
    const above = rate.classList.contains('good');
    pace.dataset.pace = comparable ? (above ? 'above' : 'below') : 'unknown';
    const comparison = !comparable ? '비교 기준 대기' : above ? '기준 이상' : '기준 미달';
    changed = text(pace.querySelector('.sub')||pace.querySelector('.sf-state-meta'), comparable ? comparison+' · 목표 '+target.toFixed(1)+'억' : comparison) || changed;
  }
  let sum=$('#kpiFlowSummary');if(!sum){sum=document.createElement('section');sum.id='kpiFlowSummary';sum.className='panel kpi-flow-summary';cards.insertAdjacentElement('afterend',sum);changed=true}
  const signature=JSON.stringify(a);
  if(sum.dataset.kpiSignature!==signature){
   sum.dataset.kpiSignature=signature;
   const adjusted=paceCurrent!=null&&cur!=null&&Math.abs(paceCurrent-cur)>.05;
   sum.innerHTML=`<div class="kpi-flow-row"><span class="kpi-flow-title">MBO 기준</span><span class="kpi-flow-main">${mbo==null?'-':mbo.toFixed(1)+'억'} → 현재 ${cur==null?'-':cur.toFixed(1)+'억'} → <strong>${mboRate}</strong></span><span class="kpi-flow-gap">부족액 <strong>${mboGap==null?'-':formatGap(mboGap)}</strong></span></div><div class="kpi-flow-row"><span class="kpi-flow-title">기준일 목표</span><span class="kpi-flow-main">${target==null?'-':target.toFixed(1)+'억'} → ${adjusted?'보정 누계':'현재'} ${paceCurrent==null?'-':paceCurrent.toFixed(1)+'억'} → <strong>${paceRate}</strong></span><span class="kpi-flow-gap">부족액 <strong>${paceGap==null?'-':formatGap(paceGap)}</strong></span></div>`;
   changed=true;
  }
  const oldHelp=sum.nextElementSibling;if(oldHelp?.querySelector?.('.help'))oldHelp.style.display='none';
  if(changed)window.dispatchEvent(new Event('sf-kpi-layout-updated'));
 }finally{busy=false}
}
function schedule(){if(queued)return;queued=true;const enqueue=typeof queueMicrotask==='function'?queueMicrotask:setTimeout;enqueue(()=>{queued=false;apply()})}
const detailToggle = $('#sfKpiDetails');
if (detailToggle) detailToggle.addEventListener('click', () => {
 const open = detailToggle.getAttribute('aria-expanded') !== 'true';
 detailToggle.setAttribute('aria-expanded', String(open));
 detailToggle.textContent = open ? '지표 상세 접기' : '지표 상세 보기';
 $('#cards').dataset.expanded = String(open);
});
window.addEventListener('sf-master-mode-change', event => {
 const settings = $('#sfSettings');
 if (settings && event.detail?.on) settings.open = true;
});
addStyle();const obs=new MutationObserver(schedule);const start=()=>{const c=$('#cards');if(c){obs.observe(c,{childList:true,subtree:true,characterData:true});apply()}else setTimeout(start,100)};
start();window.addEventListener('sf-forecast-updated',schedule);
})();
