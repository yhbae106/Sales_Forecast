// All readers use the same replacement rule and keep the original order of additions.
// Each verified upload replaces the input array. Never cache by row count or by month alone.
(() => {
  let cached;

  // A monthly subtotal can serve the radar, product table and SKU table.
  // Preserve source order even for partial uploads and returns. Cache only a
  // few distinct statement cutoffs for the lifetime of this sales revision.
  function breakdown(rows,last) {
    const recent=new Map();
    return cut=>{
      const key=!cut||cut>=last?'':cut;
      if(recent.has(key))return recent.get(key);
      const result={vendors:Object.create(null),groups:Object.create(null),materials:Object.create(null)};
      const {vendors,groups,materials}=result;
      for(let i=0;i<rows.length;i++){
        const r=rows[i];
        if(key&&r.d>key)continue;
        if(r.v)vendors[r.v]=(vendors[r.v]||0)+r.a;
        if(r.g)groups[r.g]=(groups[r.g]||0)+r.a;
        materials[r.m]=(materials[r.m]||0)+r.a;
      }
      if(recent.size>=6)recent.delete(recent.keys().next().value);
      recent.set(key,result);
      return result;
    };
  }
  window.addEventListener('sf-data-refreshed', () => { cached = null; });
  window.sfSalesIndex = (seed, uploads) => {
    if (cached?.seed === seed && cached.uploads === uploads) return cached;
    const byMonth = new Map(), byGroup = new Map(), summaries = new Map();
    const replaced = new Set(uploads.map(r => r.d || r.date));
    const days = Object.create(null), last = {}, choices = new Map();
    let legacySafe = true, previousDate, month, summary, batch;
    const vendorDays=new Map();
    function add(d,v,g,m,a) {
      if (!d) { legacySafe = false; return; }
      if (d !== previousDate) {
        previousDate = d;
        month = d.slice(0,7);
        summary = summaries.get(month);
        if (!summary) {
          summary = {rows:[], runs:[], magnitude:0, daily:{}, total:0, latest:'', last:null, entities:null};
          summaries.set(month,summary);
          byMonth.set(month,summary.rows);
          days[month]=summary.daily;
        }
      }
      const row = {d,v,g,m,a};
      // Only consecutive lines with the same date and vendor can share a run.
      // This keeps both original ordering and the exact original detail rows.
      const pos=summary.rows.length;
      if(!batch||batch.d!==d||batch.v!==v) {
        batch={d,v,a:0,from:pos,to:pos};
        summary.runs.push(batch);
      }
      batch.to++;batch.a+=a;
      summary.magnitude+=Number.isSafeInteger(a)?Math.abs(a):Infinity;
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
      let groupRows=group.byMonth.get(month);
      if(!groupRows)group.byMonth.set(month,groupRows=[]);
      groupRows.push(row);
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
      const info=summaries.get(month);
      info.breakdown=breakdown(info.rows,info.latest);
      // Fractional or very large values retain the ungrouped summation path.
      vendorDays.set(month,Number.isSafeInteger(info.magnitude)?info.runs:info.rows);
      Object.freeze(days[month]);
      totals[month]=Object.values(days[month]).reduce((s,n)=>s+n,0);
    }
    // Read only the ranges belonging to the requested vendor. A vendor
    // selection is shared by the product and SKU views during the same visit.
    let selected,filtered;
    function forVendor(vendor,managed){
      if(selected===vendor)return filtered;
      const include=vendor==='권역 외 업체'?name=>!managed.includes(name):
        vendor==='백제약품 전체 합계'?name=>managed.indexOf(name)>=0&&managed.indexOf(name)<4:
        name=>name===vendor;
      selected=vendor;filtered=new Map();
      for(const [month,info] of summaries){
        const rows=[];
        for(const part of info.runs)if(include(part.v)){
          for(let i=part.from;i<part.to;i++)rows.push(info.rows[i]);
        }
        filtered.set(month,rows);
      }
      return filtered;
    }
    return cached={seed,uploads,byMonth,byGroup,months,last,choices,vendorDays,forVendor,
      daily:{dailies:days,totals,months},
      radar:{seed,uploads,byMonth:summaries,months},
      legacy:legacySafe?{byMonth:summaries,months,groups:[...byGroup.keys()].sort()}:null};
  };
})();
