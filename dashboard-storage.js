function createDashboardStorage(getStorage) {
  const tabValues = new Map();
  // Read-only view for renderers. Master edits use their own working copy.
  // Keying by the stored text also catches corrections with identical row counts.
  let source, snapshot, pending;
  const salesKey = 'sales_forecast_v16';
  const closedKey = 'sales_forecast_vendor_closed_v66';
  const revisionKey = 'sales_forecast_verified_revision';
  const relevant = key => key === salesKey || key === closedKey || key === revisionKey;
  const flush = () => {
    const task = pending;
    if (!task) return;
    pending = null;
    // A different tab may already have saved an edit during the initial paint.
    try {
      if (task.previous.some(([key,raw])=>getStorage().getItem(key)!==raw)) {
        source = snapshot = undefined;
        return;
      }
    } catch { /* The writer retains an in-memory copy on storage failure. */ }
    task.persist();
  };
  const invalidate = key => {
    if (!key || key === salesKey || key === 'sales_forecast_v15' || (pending && relevant(key))) {
      pending = source = snapshot = undefined;
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', event => invalidate(event.key));
  return {
    stageSales(value, closed, persist) {
      if (typeof window === 'undefined' || !window.requestAnimationFrame) return false;
      let previous;
      try { previous = [salesKey,closedKey,revisionKey].map(key=>[key,getStorage().getItem(key)]); } catch { return false; }
      snapshot = value;
      source = undefined;
      pending = {previous, closed:JSON.stringify(closed), persist};
      // Only the verified startup copy is postponed. Reads, edits and page exit
      // flush synchronously. Writes from the upload and settings paths stay immediate.
      window.addEventListener('pagehide',flush,{once:true});
      // Serializing a large offline copy must not occupy the first paint.
      // Even if background tabs do not receive a frame, retain the exit and
      // timeout paths above and below. Synchronous edits always flush first.
      const afterPaint = () => window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
        if (!pending) return;
        if (window.requestIdleCallback) window.requestIdleCallback(flush,{timeout:1800});
        else setTimeout(flush,150);
      }));
      window.addEventListener('sf-tables-ready',afterPaint,{once:true});
      setTimeout(flush,5000);
      return true;
    },
    rememberSales(text, value) {
      source = text;
      snapshot = value;
    },
    salesSnapshot() {
      if (snapshot) return snapshot;
      const raw = this.getItem('sales_forecast_v16') || this.getItem('sales_forecast_v15') || '{}';
      if (source !== raw) this.rememberSales(raw, JSON.parse(raw) || {});
      return snapshot;
    },
    getItem(key) {
      if (pending && key === closedKey) return pending.closed;
      if (relevant(key)) flush();
      const copy = tabValues.get(key);
      if (!copy) return getStorage().getItem(key);
      let stored;
      try { stored = getStorage().getItem(key); } catch { return copy.value; }
      if (stored === copy.previous) return copy.value;
      invalidate(key);
      tabValues.delete(key);
      return stored;
    },
    setItem(key, value) {
      if (relevant(key)) flush();
      const storage=getStorage();
      // Skip repeated large writes only when the persistent copy matches byte for byte.
      let unchanged=false;
      if(key==='sales_forecast_v16'&&typeof value==='string'){
        try{unchanged=storage.getItem(key)===value;}catch{}
      }
      if(!unchanged)storage.setItem(key,value);
      invalidate(key);
      tabValues.delete(key);
    },
    removeItem(key) {
      if (relevant(key)) flush();
      getStorage().removeItem(key);
      invalidate(key);
      tabValues.delete(key);
    },
    keepForTab(key, value) {
      let previous = null;
      try { previous = getStorage().getItem(key); } catch {}
      invalidate(key);
      tabValues.set(key, {previous, value});
    }
  };
}
