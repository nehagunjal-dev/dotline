// Sound effects generated with the Web Audio API, so no audio files are needed.
Dotline.Sound = (function () {
  let ctx = null;
  let muted = Dotline.Storage.getMuted();      // the player's own choice (Settings / M key)
  let platformMuted = false;                   // the host site's mute button (CrazyGames)

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state !== 'running') ctx.resume();    // also covers iOS 'interrupted'
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || platformMuted) return;
    const c = unlock();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const effects = {
    start: () => { tone(392, 0.12, 'sine', 0.12); tone(587, 0.16, 'sine', 0.12, 0, 0.09); },
    flip:  () => tone(520, 0.06, 'triangle', 0.12),
    node:  () => tone(300, 0.05, 'sine', 0.04),
    coin:  () => { tone(880, 0.09, 'sine', 0.13); tone(1320, 0.14, 'sine', 0.1, 0, 0.07); },
    crash: () => { tone(200, 0.45, 'sawtooth', 0.16, 40); tone(90, 0.5, 'square', 0.08, 30); }
  };

  // iOS stops audio when the app is backgrounded; it can only be revived from a real touch.
  document.addEventListener('touchend', () => { if (ctx && ctx.state !== 'running') ctx.resume(); }, { passive: true });

  return {
    unlock,
    reload: () => { muted = Dotline.Storage.getMuted(); },
    setPlatformMute: (m) => { platformMuted = !!m; },
    isPlatformMuted: () => platformMuted,
    play: (name) => { if (effects[name]) effects[name](); },
    isMuted: () => muted,
    toggle: () => { muted = !muted; Dotline.Storage.setMuted(muted); return muted; }
  };
})();
