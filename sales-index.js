// All readers use the same replacement rule and keep the original order of additions.
// Each verified upload replaces the input array. Never cache by row count or by month alone.
(() => {
  let cached;
  window.addEventListener('sf-data-refreshed', () => { cached = null; });
  window.sfSalesIndex = (seed, uploads) => {
    if (cached?.seed === seed && cached.uploads === uploads) return cached;
    const byMonth = new Map(), byGroup = new Map(), summaries = new Map();
    const replaced = new Set(uploads.map(r => r.d || r.date));
    const days = Object.create(null), last = {}, choices = new Map();
    let legacySafe = true, previousDate, month, summary;
    function add(d,v,g,m,a) {
      if (!d) { legacySafe = false; return; }
      if (d !== previousDate) {
        previousDate = d;
        month = d.slice(0,7);
        summary = summaries.get(month);
        if (!summary) {
          summary = {rows:[], daily:{}, total:0, latest:'', last:null, entities:null};
          summaries.set(month,summary);
          byMonth.set(month,summary.rows);
          days[month]=summary.daily;
        }
      }
      const row = {d,v,g,m,a};
      summary.rows.push(row);
      summary.daily[d]=(summary.daily[d]||0)+a;
      summary.total+=a;
      if (d>summary.latest) last[month]=summary.last=summary.latest=d;
      let group=byGroup.get(g);
      if (!group) {
        group={rows:[],byMonth:new Map()};
        byGroup.set(g,group);
      }
      group.rows.push(row);
      let batch=group.byMonth.get(month);
      if(!batch)group.byMonth.set(month,batch=[]);
      batch.push(row);
      if (!v) return;
      let item=choices.get(g);
      if (!item) choices.set(g,item={first:month,vendors:new Map()});
      if (month<item.first) item.first=month;
      const first = item.vendors.get(v);
      if (first===undefined || month<first) item.vendors.set(v,month);
    }
    for (const r of seed) if(!replaced.has(r.date)) {
      add(r.date,r.vendor||'',r.productGroup||'미분류',r.material||'미분류',Number(r.amount||0));
    }
    for (const summary of summaries.values()) summary.hasSeed=true;
    for (const r of uploads) {
      if(!r.d||!r.v||!r.g||!r.m||r.a==null) legacySafe=false;
      add(r.d||r.date,r.v||r.vendor||'',r.g||r.productGroup||'미분류',r.m||r.material||'미분류',Number((r.a??r.amount)||0));
    }
    const months=[...byMonth.keys()].sort(), totals={};
    for (const month of months) {
      Object.freeze(days[month]);
      totals[month]=Object.values(days[month]).reduce((s,n)=>s+n,0);
    }
    return cached={seed,uploads,byMonth,byGroup,months,last,choices,
      daily:{dailies:days,totals,months},
      radar:{seed,uploads,byMonth:summaries,months},
      legacy:legacySafe?{byMonth:summaries,months,groups:[...byGroup.keys()].sort()}:null};
  };
})();
