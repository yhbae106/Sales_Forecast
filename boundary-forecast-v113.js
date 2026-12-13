(()=>{'use strict';
// Compare the same stage of the collection schedule across historical months.
const defaultSchedule={'2026-04':['2026-04-21','2026-04-24'],'2026-05':['2026-05-20','2026-05-26'],'2026-06':['2026-06-19','2026-06-24'],'2026-07':['2026-07-22','2026-07-27'],'2026-08':['2026-08-20','2026-08-25']};
window.sfForecastSchedule=stored=>({...defaultSchedule,...window.__sfSharedMeta?.sched,...stored});
const N=v=>Number.isFinite(Number(v))?Number(v):0;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function median(a){const x=a.filter(Number.isFinite).slice().sort((p,q)=>p-q);const n=x.length;return n?(n%2?x[(n-1)/2]:(x[n/2-1]+x[n/2])/2):0}
// Use the previous business day's signed cumulative only. Same-day orders,
// the MBO and future transactions must never move the day's progress ratio.
function calibratedProgress(path, recentAvg, totalBiz) {
  let prior, target = 0, result;
  for (const stage of path) {
    // Returns are part of both booked and closing sales. Only the fractions
    // used to set a target are restricted to the feasible [0, 1] interval.
    const ratios = stage.values.filter(Number.isFinite).map(p => clamp(p, 0, 1));
    const h = mean(ratios);
    let candidate = h, method = 'history';
    if (!(h > 0)) {
      candidate = stage.elapsed / totalBiz;
      method = 'business-days';
    } else if (stage.elapsed === 1) {
      // Size-weighted opening share. A month with virtually no opening
      // orders should not by itself give a near-zero divisor.
      candidate = Math.max(1 / totalBiz, mean(ratios.map(p => p * p)) / h);
      method = 'opening';
    } else if (recentAvg > 0 && prior?.baseProgress > 0) {
      const observed = stage.previousActual / recentAvg;
      // Share the difference equally between historical timing and observed
      // timing. The limit shrinks near both boundaries of the month.
      const limit = h * (1 - h);
      candidate = h + clamp(observed - prior.baseProgress, -limit, limit) / 2;
      method = 'previous-business-day';
    }
    target = Math.max(target, Math.min(1, candidate));
    result = {baseProgress:h, progressForGoal:target, adjustmentMethod:method,
      adjustmentDate:method === 'previous-business-day' ? prior.date : null,
      previousActual:stage.previousActual, previousBaseProgress:prior?.baseProgress ?? null};
    prior = {date:stage.date, baseProgress:h};
  }
  return result;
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
  const recent = Math.max(0, N(a.recentAvg));
  const rawProgress = N(a.rawProgress), rawForecast = rawProgress > 0 ? current / rawProgress : 0;
  const calibrated = calibratedProgress(a.progressPath || [], recent, totalBiz);
  const values = (a.histProgress || []).filter(Number.isFinite).map(p => clamp(p, 0, 1));
  const baseProgress = calibrated?.baseProgress ?? (mean(values) || clamp(rawProgress, 0, 1));
  const progressForGoal = finalized ? 1 : calibrated?.progressForGoal ?? (baseProgress || elapsed / totalBiz);
  const adjustmentMethod = finalized ? 'finalized' :
    calibrated?.adjustmentMethod ?? (baseProgress > 0 ? 'history' : 'business-days');
  const goal = mbo * progressForGoal;
  const paceRate = goal > 0 ? current / goal : null;
  let forecast, ruleApplied;
  if (finalized) {
    forecast = current;
    ruleApplied = a.allClosed ? 'closed' : a.pastMonth ? 'past-month' : 'end-of-business-month';
  } else if (paceRate !== null) {
    forecast = progressForGoal === 1 ? current : mbo * paceRate;
    ruleApplied = 'mbo-pace';
  } else if (samples.length || recent > 0) {
    const center = median(samples.map(s => N(s.close)));
    const anchor = center && recent ? center * .7 + recent * .3 : center || recent;
    forecast = historicalForecast(current, rawForecast, anchor, early, elapsed, totalBiz, anchor * progressForGoal, samples);
    ruleApplied = 'historical-only';
  } else {
    forecast = current;
    ruleApplied = 'observed-only';
  }
  return {forecast, goal, paceRate, progressForGoal, effectiveCurrent:current, observedCurrent:current,
    rawForecast, rawProgress, early, late:remaining <= 1, elapsed, remaining, totalBiz, finalized, ruleApplied,
    recentAvg:recent, baseProgress, adjustmentMethod,
    adjustmentDate:finalized ? null : calibrated?.adjustmentDate ?? null,
    previousActual:calibrated?.previousActual ?? null, previousBaseProgress:calibrated?.previousBaseProgress ?? null,
    businessDayFallback:adjustmentMethod === 'business-days', historicalSampleCount:samples.length};
}
window.__sfBoundaryAdjust=adjust;
window.__SF_BOUNDARY_MODEL_META={version:116,method:'lagged collection progress, monthly MBO multiplied by unrounded as-of attainment'};
})();
