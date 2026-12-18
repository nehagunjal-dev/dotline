// Small wrapper around localStorage. Fails quietly if storage is blocked.
Dotline.Storage = (function () {
  function get(key, fallback) {
    try {
      const v = localStorage.getItem('dotline.' + key);
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function set(key, value) {
    try { localStorage.setItem('dotline.' + key, String(value)); } catch (e) { /* ignore */ }
  }
  return {
    getBest: () => parseInt(get('best', '0'), 10) || 0,
    setBest: (n) => set('best', n),
    getSeenTutorial: () => get('tutorial', '0') === '1',
    setSeenTutorial: () => set('tutorial', '1'),
    getDaily: (day) => parseInt(get('daily.' + day, '0'), 10) || 0,
    setDaily: (day, n) => set('daily.' + day, n),
    getMuted: () => get('muted', '0') === '1',
    setMuted: (m) => set('muted', m ? '1' : '0')
  };
})();