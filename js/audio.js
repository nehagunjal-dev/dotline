// All sound is generated with the Web Audio API, so no audio files are needed.
//   - Sound effects: short synthesised tones and noise bursts.
//   - Music: a calm generative loop that gets busier as the game speeds up.
// Silence rules: the player's master mute (speaker icon / M), CrazyGames' own mute button,
// and a separate Music switch in Settings. Nothing makes sound until the player has interacted.
Dotline.Sound = (function () {
  const S = Dotline.Storage;
  let ctx = null, master = null, musicBus = null;
  let muted = S.getMuted();               // the player's master mute
  let platformMuted = false;              // the host site's mute button (CrazyGames)
  let musicOn = S.getMusic();             // Settings > Music
  const silent = () => muted || platformMuted;

  const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];     // semitone steps for the rising dot combo
  const noiseBuffers = new WeakMap();

  /* ---------- building blocks (take the context explicitly, so they can also render offline) ---------- */

  // One note. A short fade-in (attack) avoids the click a hard start would make.
  function voice(c, out, when, freq, dur, type, vol, slideTo, attack) {
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    const a = Math.min(attack || 0.008, dur * 0.5);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(vol || 0.1, when + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain); gain.connect(out);
    osc.start(when); osc.stop(when + dur + 0.03);
  }

  function getNoise(c) {                              // one second of white noise, made once per context
    let buf = noiseBuffers.get(c);
    if (!buf) {
      buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noiseBuffers.set(c, buf);
    }
    return buf;
  }

  // A single burst of filtered noise (the crash).
  function noiseHit(c, out, when, dur, vol, cutoff, filterType) {
    const buf = getNoise(c);
    const src = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    src.buffer = buf;
    filter.type = filterType || 'lowpass';
    filter.frequency.setValueAtTime(cutoff, when);
    if ((filterType || 'lowpass') === 'lowpass') filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.1), when + dur);
    gain.gain.setValueAtTime(0.0001, when);                       // short fade-in: a hard start can click
    gain.gain.exponentialRampToValueAtTime(vol, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter); filter.connect(gain); gain.connect(out);
    src.start(when, Math.random() * 0.5); src.stop(when + dur + 0.03);
  }

  // Hi-hats: ONE looping noise source per output that is opened and closed by a gain envelope.
  // (Creating a new noise node for every hat caused rare loud glitches in my offline tests.)
  const hatChannels = new WeakMap();
  function hatTick(c, out, when, dur, vol) {
    let ch = hatChannels.get(out);
    if (!ch) {
      const src = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
      src.buffer = getNoise(c); src.loop = true;
      filter.type = 'highpass'; filter.frequency.value = 7000;
      gain.gain.value = 0;
      src.connect(filter); filter.connect(gain); gain.connect(out); src.start();
      ch = { gain: gain.gain };
      hatChannels.set(out, ch);
    }
    ch.gain.setValueAtTime(0, when);
    ch.gain.linearRampToValueAtTime(vol, when + 0.004);
    ch.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    ch.gain.setValueAtTime(0, when + dur + 0.002);
  }

  /* ---------- the audio graph ---------- */

  function applyMute(instant) {
    if (!master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(silent() ? 0 : 1, t, instant ? 0.005 : 0.03);
  }

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
      applyMute(true);
    }
    if (ctx.state !== 'running') ctx.resume();     // also covers iOS 'interrupted'
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (silent()) return;
    const c = unlock();
    if (c) voice(c, master, c.currentTime + (delay || 0), freq, dur, type, vol, slideTo);
  }

  /* ---------- sound effects ---------- */

  const effects = {
    start: () => { tone(392, 0.12, 'sine', 0.12); tone(587, 0.16, 'sine', 0.12, 0, 0.09); },
    flip:  () => tone(520, 0.06, 'triangle', 0.12),
    node:  () => tone(300, 0.05, 'sine', 0.04),
    count: () => tone(440, 0.08, 'sine', 0.1),
    ui:    () => tone(680, 0.035, 'triangle', 0.06),
    // Dots collected in quick succession climb a pentatonic scale, so they always sound good together.
    coin:  (combo) => {
      const f = 880 * Math.pow(2, PENTATONIC[Math.min(combo || 0, PENTATONIC.length - 1)] / 12);
      tone(f, 0.09, 'sine', 0.13);
      tone(f * 1.5, 0.14, 'sine', 0.08, 0, 0.06);
    },
    crash: () => {
      if (silent()) return;
      const c = unlock(); if (!c) return;
      noiseHit(c, master, c.currentTime, 0.45, 0.28, 2200, 'lowpass');
      tone(200, 0.45, 'sawtooth', 0.12, 40);
      tone(90, 0.5, 'square', 0.06, 30);
    },
    best: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.09))
  };

  /* ---------- music ---------- */

  // Four chords (A minor, F, C, G), eight steps per bar. Every note comes from the chord, so it never clashes.
  const CHORDS = [
    { bass: 110.0,  notes: [220.0, 261.63, 329.63, 440.0] },
    { bass: 87.31,  notes: [174.61, 220.0, 261.63, 349.23] },
    { bass: 130.81, notes: [261.63, 329.63, 392.0, 523.25] },
    { bass: 98.0,   notes: [196.0, 246.94, 293.66, 392.0] }
  ];
  const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

  // Plays one eighth-note step. intensity 0..1 adds layers: arpeggio density, a soft kick, hi-hats.
  function playStep(c, out, when, stepIndex, intensity, stepDur) {
    const chord = CHORDS[Math.floor(stepIndex / 8) % 4], s = stepIndex % 8;
    if (s === 0) chord.notes.slice(0, 3).forEach((f) => voice(c, out, when, f, stepDur * 8, 'sine', 0.02, 0, 0.5));   // pad
    if (s === 0 || s === 4) voice(c, out, when, chord.bass, stepDur * 3.2, 'triangle', 0.11);                          // bass
    if (intensity > 0.3 && s % 4 === 0) voice(c, out, when, 120, 0.16, 'sine', 0.09, 45);                              // soft kick
    if (intensity >= 0.25 || s % 2 === 0) {                                                                            // arpeggio
      const high = intensity > 0.6 && s % 4 === 3 ? 2 : 1;
      voice(c, out, when, chord.notes[ARP[s]] * high, stepDur * 1.6, 'triangle', 0.05 + 0.03 * intensity);
    }
    if (intensity >= 0.5 && s % 2 === 1) hatTick(c, out, when, stepDur * 0.3, 0.018);                                     // hi-hat
  }

  let wanted = false;                     // the game wants music right now (during a run)
  let level = 1;                          // 1 = normal, lower while paused
  let intensity = 0, timer = null, nextTime = 0, stepIndex = 0;
  const stepDur = () => 30 / (88 + 28 * intensity);          // 88 bpm calm, up to 116 bpm at full speed

  function schedule() {
    while (nextTime < ctx.currentTime + 0.25) {
      playStep(ctx, musicBus, nextTime, stepIndex++, intensity, stepDur());
      nextTime += stepDur();
    }
  }

  // Starts or stops the music so it matches every rule at once.
  function syncMusic() {
    const should = wanted && musicOn && !silent();
    if (should && !timer) {
      const c = unlock(); if (!c) return;
      nextTime = c.currentTime + 0.1; stepIndex = 0;
      timer = setInterval(schedule, 60);
      schedule();
    } else if (!should && timer) {
      clearInterval(timer); timer = null;
    }
    if (ctx && musicBus) {
      musicBus.gain.setTargetAtTime(should ? level : 0, ctx.currentTime, should ? 0.25 : 0.12);   // fade in / out
    }
  }

  /* ---------- housekeeping ---------- */

  // iOS stops audio when the app is backgrounded; it can only be revived from a real touch.
  document.addEventListener('touchend', () => { if (ctx && ctx.state !== 'running') ctx.resume(); }, { passive: true });
  // No sound while the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  return {
    unlock,
    play: (name, arg) => { if (effects[name]) effects[name](arg); },
    reload: () => { muted = S.getMuted(); musicOn = S.getMusic(); applyMute(true); syncMusic(); },
    isMuted: () => muted,
    toggle: () => { muted = !muted; S.setMuted(muted); applyMute(); syncMusic(); return muted; },
    setPlatformMute: (m) => { platformMuted = !!m; applyMute(); syncMusic(); },
    isPlatformMuted: () => platformMuted,
    isMusicOn: () => musicOn,
    toggleMusic: () => { musicOn = !musicOn; S.setMusic(musicOn); syncMusic(); return musicOn; },
    setMusicWanted: (on) => { wanted = !!on; syncMusic(); },
    setMusicLevel: (v) => { level = v; syncMusic(); },
    setMusicIntensity: (v) => { intensity = Math.max(0, Math.min(1, v)); },
    _internals: { voice, noiseHit, hatTick, playStep }        // used by the automated tests
  };
})();
