// Small wrapper around localStorage. Fails quietly if storage is blocked.
Dotline.Storage = (function () {
  let backend = null;                                // CrazyGames' Data module, when available
  const store = () => backend || localStorage;

  function get(key, fallback) {
    try {
      const v = store().getItem('dotline.' + key);
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function set(key, value) {
    try { store().setItem('dotline.' + key, String(value)); } catch (e) { /* ignore */ }
  }
  return {
    getBest: () => parseInt(get('best', '0'), 10) || 0,
    setBest: (n) => set('best', n),
    getSeenTutorial: () => get('tutorial', '0') === '1',
    setSeenTutorial: () => set('tutorial', '1'),
    getDaily: (day) => parseInt(get('daily.' + day, '0'), 10) || 0,
    setDaily: (day, n) => set('daily.' + day, n),
    getSeenIntro: () => get('intro', '0') === '1',
    setSeenIntro: () => set('intro', '1'),
    getContrast: () => get('contrast', '0') === '1',
    setContrast: (on) => set('contrast', on ? '1' : '0'),
    getStreak: () => parseInt(get('streak', '0'), 10) || 0,
    getStreakDay: () => get('streakDay', ''),
    setStreak: (n, day) => { set('streak', n); set('streakDay', day); },
    getLongest: () => parseInt(get('longest', '0'), 10) || 0,
    setLongest: (n) => set('longest', n),
    getTop: () => {
      try { const v = JSON.parse(get('top', '[]')); return Array.isArray(v) ? v : []; } catch (e) { return []; }
    },
    setTop: (list) => set('top', JSON.stringify(list)),
    useBackend: (b) => { backend = b; },
    clearAll: () => {
      try { if (backend && typeof backend.clear === 'function') backend.clear(); } catch (e) { /* ignore */ }
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.indexOf('dotline.') === 0) localStorage.removeItem(k);
        }
      } catch (e) { /* ignore */ }
    },
    getMusic: () => get('music', '1') === '1',
    setMusic: (on) => set('music', on ? '1' : '0'),
    getMuted: () => get('muted', '0') === '1',
    setMuted: (m) => set('muted', m ? '1' : '0')
  };
})();
