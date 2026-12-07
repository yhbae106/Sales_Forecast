function createDashboardStorage(getStorage) {
  const tabValues = new Map();
  return {
    getItem(key) {
      const copy = tabValues.get(key);
      if (!copy) return getStorage().getItem(key);
      let stored;
      try { stored = getStorage().getItem(key); } catch { return copy.value; }
      if (stored === copy.previous) return copy.value;
      tabValues.delete(key);
      return stored;
    },
    setItem(key, value) {
      getStorage().setItem(key, value);
      tabValues.delete(key);
    },
    removeItem(key) {
      getStorage().removeItem(key);
      tabValues.delete(key);
    },
    keepForTab(key, value) {
      let previous = null;
      try { previous = getStorage().getItem(key); } catch {}
      tabValues.set(key, {previous, value});
    }
  };
}
