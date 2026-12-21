(() => {
  'use strict';

  // Allocate only the unbooked part of the published monthly forecast. Closed
  // vendors and finalized months keep their signed sales, including returns.
  function build(index, model) {
    const cells = new Map(), ordered = [], cuts = model.historyCuts || {};
    const closed = new Set(model.closedVendors || []);
    const history = Object.entries(cuts);
    function cell(row) {
      // Keep first-seen order for proportional rounding, without serializing every row.
      let products=cells.get(row.g);
      if (!products) cells.set(row.g,products=new Map());
      let vendors=products.get(row.m);
      if (!vendors) products.set(row.m,vendors=new Map());
      let item=vendors.get(row.v);
      if (!item) {
        item={g:row.g, m:row.m, v:row.v, now:0, afterCut:0, hasHistory:false};
        vendors.set(row.v,item);
        ordered.push(item);
      }
      return item;
    }
    for (const row of index.byMonth.get(model.month) || []) cell(row).now += row.a;
    const finalized = model.boundary.finalized;
    if (!finalized) {
      for (const [month, cut] of history) {
        for (const row of index.byMonth.get(month) || []) {
          const item = cell(row);
          item.hasHistory = true;
          if (row.d > cut) item.afterCut += row.a;
        }
      }
    }
    const rows = ordered, actual = rows.reduce((sum, row) => sum + row.now, 0);
    if (Math.abs(actual - model.effectiveCurrent) >= .5) return null;
    const remainder = finalized ? 0 : Math.round(model.forecast) - actual;
    const progress = model.goalProgress;
    const newItemFactor = progress > 0 ? Math.max(0, 1 / progress - 1) : 0;
    let weightSum = 0;
    for (const row of rows) {
      row.forecast = row.now;
      if (finalized || closed.has(row.v) || !remainder) continue;
      // New SKU/vendor combinations use their own pace until there is a comparable month.
      const future = row.hasHistory ? row.afterCut / history.length : row.now * newItemFactor;
      row.weight = Math.max(0, Math.sign(remainder) * future);
      weightSum += row.weight;
    }
    if (!weightSum && remainder && !finalized) {
      for (const row of rows) {
        if (closed.has(row.v)) continue;
        row.weight = Math.max(0, Math.sign(remainder) * row.now);
        weightSum += row.weight;
      }
    }
    let cumulative = 0, assigned = 0;
    if (weightSum > 0) {
      for (const row of rows) {
        if (!row.weight) continue;
        cumulative += row.weight;
        const next = Math.round(remainder * (cumulative / weightSum));
        row.forecast += next - assigned;
        assigned = next;
      }
    }
    return {rows, unallocated:remainder - assigned};
  }

  function summarize(rows, managedVendors) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.g)) groups.set(row.g, {name:row.g, now:0, forecast:0, vendors:new Map(), items:new Map()});
      const group = groups.get(row.g);
      group.now += row.now;
      group.forecast += row.forecast;
      const vendor = managedVendors.includes(row.v) ? row.v : '권역 외 업체';
      group.vendors.set(vendor, (group.vendors.get(vendor) || 0) + row.forecast);
      if (!group.items.has(row.m)) group.items.set(row.m, {name:row.m, now:0, forecast:0});
      const item = group.items.get(row.m);
      item.now += row.now;
      item.forecast += row.forecast;
    }
    return groups;
  }

  const normal = new Intl.NumberFormat('ko-KR', {minimumFractionDigits:2, maximumFractionDigits:2});
  const small = new Intl.NumberFormat('ko-KR', {maximumSignificantDigits:2});
  function eok(won) {
    if (won == null) return '—';
    const amount = won / 1e8;
    return amount !== 0 && Math.abs(amount) < .005 ? small.format(amount) : normal.format(amount);
  }

  window.SFProductForecast = {build, summarize, eok};
})();
