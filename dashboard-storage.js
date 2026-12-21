function createDashboardStorage(getStorage) {
  const tabValues = new Map();
  // Read-only view for renderers. Master edits use their own working copy.
  // Keying by the stored text also catches corrections with identical row counts.
  let source, snapshot;
  const invalidate = key => {
    if (!key || key === 'sales_forecast_v16' || key === 'sales_forecast_v15') {
      source = snapshot = undefined;
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', event => invalidate(event.key));
  return {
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
