// Everything that differs between the two ways this game is published:
//   "web"         - your own site / GitHub Pages (installable app, offline support)
//   "crazygames"  - the CrazyGames build (their SDK, their save system, their mute button)
// The build is chosen by <meta name="dotline-platform"> in index.html.
Dotline.Platform = (function () {
  const meta = document.querySelector('meta[name="dotline-platform"]');
  const name = meta && meta.content === 'crazygames' ? 'crazygames' : 'web';
  let sdk = null;               // only set when running on a CrazyGames (or local test) page
  let inGameplay = false;

  // SDK calls must never be able to break the game.
  function safe(fn) {
    try { const r = fn(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch (e) { /* ignore */ }
  }

  function connectData() {      // CrazyGames' Data module has the same API as localStorage
    try {
      if (sdk.data && typeof sdk.data.getItem === 'function') {
        sdk.data.getItem('dotline.__probe');
        Dotline.Storage.useBackend(sdk.data);
      }
    } catch (e) { /* "Progress Save" off or unavailable: keep using localStorage */ }
  }

  function connectMute() {      // CrazyGames' own mute button must silence the game
    try {
      const apply = (s) => Dotline.Sound.setPlatformMute(!!(s && s.muteAudio));
      apply(sdk.game.settings);
      sdk.game.addSettingsChangeListener(apply);
    } catch (e) { /* ignore */ }
  }

  // CrazyGames wants the score encrypted (AES-GCM) with the key from the Developer Portal,
  // and both the encrypted and the plain score sent together.
  async function encryptScore(score, key) {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const keyBytes = new Uint8Array(atob(key).split('').map((c) => c.charCodeAt(0)));
    const cryptoKey = await window.crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM', iv }, false, ['encrypt']);
    const data = new TextEncoder().encode(String(score));
    const encrypted = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, data);
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);
    return btoa(String.fromCharCode(...combined));
  }

  // Does nothing unless: running on CrazyGames, a key is set in js/secrets.js, and the mode matches.
  function submitScore(score, mode) {
    const lb = Dotline.CONFIG.leaderboard;
    const value = Math.round(score);
    if (!sdk || !lb || !lb.encryptionKey || lb.mode !== mode || !(value > 0)) return;
    if (!sdk.user || typeof sdk.user.submitScore !== 'function') return;
    encryptScore(value, lb.encryptionKey)
      .then((encryptedScore) => sdk.user.submitScore({ encryptedScore, score: value }))
      .catch(() => { /* a failed submission must never affect the game */ });
  }

  function init() {
    const SDK = window.CrazyGames && window.CrazyGames.SDK;
    if (name !== 'crazygames' || !SDK) return Promise.resolve();
    // On domains the SDK doesn't support it can take ~7 s to give up, so never wait longer than 4 s.
    const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), 4000));
    return Promise.race([SDK.init().then(() => 'ready'), timeout]).then((result) => {
      if (result !== 'ready' || SDK.environment === 'disabled') return;
      sdk = SDK;
      safe(() => sdk.game.loadingStart());
      connectData();
      connectMute();
    }).catch(() => { sdk = null; });
  }

  return {
    name,
    init,
    submitScore,
    loadingStop() { if (sdk) safe(() => sdk.game.loadingStop()); },
    // Call when the player starts or resumes playing / when play is interrupted by a menu or pause.
    gameplayStart() { if (inGameplay) return; inGameplay = true; if (sdk) safe(() => sdk.game.gameplayStart()); },
    gameplayStop() { if (!inGameplay) return; inGameplay = false; if (sdk) safe(() => sdk.game.gameplayStop()); }
  };
})();
