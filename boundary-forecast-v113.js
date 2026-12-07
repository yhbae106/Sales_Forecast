(()=>{'use strict';
// Compare the same stage of the collection schedule across historical months.
const defaultSchedule={'2026-04':['2026-04-21','2026-04-24'],'2026-05':['2026-05-20','2026-05-26'],'2026-06':['2026-06-19','2026-06-24'],'2026-07':['2026-07-22','2026-07-27'],'2026-08':['2026-08-20','2026-08-25']};
window.sfForecastSchedule=stored=>({...defaultSchedule,...window.__sfSharedMeta?.sched,...stored});
const N=v=>Number.isFinite(Number(v))?Number(v):0;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function median(a){const x=a.filter(Number.isFinite).slice().sort((p,q)=>p-q);const n=x.length;return n?(n%2?x[(n-1)/2]:(x[n/2-1]+x[n/2])/2):0}
function robust(a){const x=(a||[]).filter(Number.isFinite).filter(v=>v>=0&&v<1.4).sort((p,q)=>p-q);if(!x.length)return 0;if(x.length>=5)return mean(x.slice(1,-1));if(x.length>=3)return median(x);return mean(x)}
function conditionalProgress(vals,observedRatio){
 const x=(vals||[]).filter(Number.isFinite).filter(v=>v>=0&&v<1.4).sort((a,b)=>a-b);
 if(x.length<4)return robust(x);
 let gap=0,at=-1;for(let i=0;i<x.length-1;i++){const g=x[i+1]-x[i];if(g>gap){gap=g;at=i}}
 const base=robust(x);if(at<0||gap<Math.max(.035,base*.35))return base;
 const lo=x.slice(0,at+1),hi=x.slice(at+1),lm=mean(lo),hm=mean(hi);
 return Math.abs(observedRatio-lm)<=Math.abs(observedRatio-hm)?lm:hm;
}
// Without an MBO, retain the historical estimate using close amounts and remaining sales.
function historicalForecast(current, rawForecast, anchor, early, elapsed, totalBiz, expected, samples) {
  let trust = elapsed <= 1 ? .05 : elapsed === 2 ? .16 : elapsed === 3 ? .34 : Math.min(.96, .42 + .52 * elapsed / totalBiz);
  if (early && expected > 0 && (current > expected * 1.25 || current < expected * .75)) trust *= .55;
  const bounded = rawForecast > 0 ? clamp(rawForecast, anchor * (early ? .78 : .68), anchor * (early ? 1.25 : 1.42)) : anchor;
  let forecast = anchor * (1 - trust) + bounded * trust;
  if (samples.length >= 2 && !early) {
    const weight = totalBiz - elapsed <= 2 ? .50 : .20;
    const remainder = median(samples.map(s => Math.max(0, N(s.remaining))));
    forecast = forecast * (1 - weight) + (current + remainder) * weight;
  }
  return Math.max(current, forecast);
}

function adjust(a) {
  const current = N(a.current), mbo = Math.max(0, N(a.mbo));
  const elapsed = Math.max(1, N(a.elapsedBiz)), totalBiz = Math.max(elapsed, N(a.totalBiz));
  const remaining = totalBiz - elapsed, early = elapsed <= 3;
  const finalized = !!(a.allClosed || a.pastMonth || remaining === 0);
  const samples = (a.historySamples || []).filter(s => N(s.close) > 0);
  const center = median(samples.map(s => N(s.close))), recent = Math.max(0, N(a.recentAvg));
  const historicalAnchor = center && recent ? center * .7 + recent * .3 : center || recent;
  const rawProgress = N(a.rawProgress), rawForecast = rawProgress > 0 ? current / rawProgress : 0;
  const anchor = (historicalAnchor && mbo ? historicalAnchor * .7 + mbo * .3 : historicalAnchor || mbo) || Math.max(current, rawForecast);
  const hist = a.histProgress || [];
  const historicalProgress = (early ? conditionalProgress(hist, anchor > 0 ? current / anchor : 0) : robust(hist)) || rawProgress;
  const progressForGoal = finalized ? 1 : Math.min(1, historicalProgress > 0 ? historicalProgress : elapsed / totalBiz);
  const goal = mbo * progressForGoal;
  const paceRate = goal > 0 ? current / goal : null;
  let forecast, ruleApplied;
  if (finalized) {
    forecast = current;
    ruleApplied = a.allClosed ? 'closed' : a.pastMonth ? 'past-month' : 'end-of-business-month';
  } else if (paceRate !== null) {
    forecast = progressForGoal === 1 ? current : mbo * paceRate;
    ruleApplied = 'mbo-pace';
  } else {
    forecast = historicalForecast(current, rawForecast, anchor, early, elapsed, totalBiz, anchor * progressForGoal, samples);
    ruleApplied = 'historical-only';
  }
  return {forecast, goal, paceRate, progressForGoal, effectiveCurrent:current, observedCurrent:current,
    rawForecast, rawProgress, early, late:remaining <= 1, elapsed, remaining, totalBiz, finalized, ruleApplied,
    businessDayFallback:!finalized && !(historicalProgress > 0), historicalSampleCount:samples.length};
}
window.__sfBoundaryAdjust=adjust;
window.__SF_BOUNDARY_MODEL_META={version:115,method:'monthly MBO multiplied by unrounded as-of attainment'};
})();
