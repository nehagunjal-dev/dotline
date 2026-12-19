// A short looping animation that shows a new player how the game works.
// It has its own little canvas and a scripted dot, so it needs no video file.
Dotline.Tutorial = (function () {
  const C = Dotline.CONFIG;
  const SEG = 230, LOOP = SEG * 3, SPEED = 105;      // 3 junctions, then the loop repeats
  const SIDE = [-1, 1, -1];                          // branch the demo dot takes in each segment
  const OBSTACLE = [0, -1, 1];                       // side of the diamond (0 = none)
  const COIN = [0, 1, -1];                           // side of the dots (0 = none)
  const TAPS = [140, 380];                           // where in the loop the demo "taps"
  const CAPTIONS = [
    'The dot runs on its own.',
    'Before a junction, tap, click or press Space to choose the next branch.',
    'Dodge the diamonds and collect the dots.'
  ];

  let canvas, ctx, caption, dots = [];
  let w = 0, h = 0, scale = 1, colors = {};
  let dist = 0, step = -1, last = 0, rafId = 0, running = false;
  let trail = [];
  let prevP = 0;

  // Sounds that match what happens on screen: taps, junctions and collected dots.
  const SOUNDS = [
    { at: 140, name: 'flip' }, { at: 380, name: 'flip' },
    { at: 0, name: 'node' }, { at: SEG, name: 'node' }, { at: SEG * 2, name: 'node' }
  ];
  [0.3, 0.5, 0.7].forEach((t) => {
    SOUNDS.push({ at: SEG + t * SEG, name: 'coin' });          // coins collected in junction 2
    SOUNDS.push({ at: SEG * 2 + t * SEG, name: 'coin' });      // coins collected in junction 3
  });

  function playSounds(from, to) {                              // events between two points of the loop
    const wrapped = to < from;
    SOUNDS.forEach((e) => {
      const hit = wrapped ? (e.at > from || e.at <= to) : (e.at > from && e.at <= to);
      if (hit && Dotline.Sound) Dotline.Sound.play(e.name);
    });
  }

  const branchX = (side, t) => side * C.branch * Math.sin(Math.PI * t);
  const sx = (x) => w / 2 + x * scale;
  const sy = (d) => h * 0.72 - (d - dist) * scale;

  function stepFor(p) {                              // which caption fits this point of the loop
    if (p < 100) return 0;
    if (p < 200) return 1;
    if (p < 340) return 2;
    if (p < 420) return 1;
    return 2;
  }

  function previewSide(nextIdx, p) {                 // branch highlighted for the next junction
    const m = nextIdx % 3;
    if (m === 1) return p < TAPS[0] ? -1 : 1;
    if (m === 2) return p < TAPS[1] ? 1 : -1;
    return -1;
  }

  function setStep(s, instant) {
    if (s === step) return;
    step = s;
    dots.forEach((d, i) => d.classList.toggle('on', i === s));
    if (instant) { caption.textContent = CAPTIONS[s]; caption.style.opacity = 1; return; }
    caption.style.opacity = 0;
    setTimeout(() => { caption.textContent = CAPTIONS[step]; caption.style.opacity = 1; }, 180);
  }

  function readColors() {
    const css = getComputedStyle(document.documentElement);
    const get = (n, fb) => (css.getPropertyValue(n) || '').trim() || fb;
    colors = { bg: get('--bg', '#F2F1ED'), ink: get('--ink', '#26282B'), faint: get('--faint', '#D5D3CB'), accent: get('--accent', '#4B3BFF') };
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth || 300; h = canvas.clientHeight || 360;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(w / 300, h / 380);
  }

  function strokeBranch(start, side, color, width) {
    ctx.beginPath();
    for (let k = 0; k <= 20; k++) {
      const t = k / 20;
      const x = sx(branchX(side, t)), y = sy(start + t * SEG);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color; ctx.lineWidth = width * scale; ctx.stroke();
  }

  function circle(x, y, r, color) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  }

  function draw(p) {
    ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const k = Math.floor(dist / SEG);

    for (let idx = k - 1; idx <= k + 3; idx++) {
      const start = idx * SEG;
      strokeBranch(start, -1, colors.faint, 2);
      strokeBranch(start, 1, colors.faint, 2);
    }
    strokeBranch(k * SEG, SIDE[k % 3], colors.ink, 3);                          // branch we are on
    strokeBranch((k + 1) * SEG, previewSide(k + 1, p), colors.accent, 3);       // branch chosen next

    for (let idx = k - 1; idx <= k + 3; idx++) {
      const start = idx * SEG, m = ((idx % 3) + 3) % 3;
      ctx.beginPath(); ctx.arc(sx(0), sy(start), 5 * scale, 0, Math.PI * 2);   // junction node
      ctx.fillStyle = colors.bg; ctx.fill(); ctx.lineWidth = 2 * scale; ctx.strokeStyle = colors.ink; ctx.stroke();

      if (COIN[m]) [0.3, 0.5, 0.7].forEach((t) => {
        const age = (dist - (start + t * SEG)) / SPEED;                          // seconds since passing
        const x = sx(branchX(COIN[m], t)), y = sy(start + t * SEG);
        if (age <= 0) circle(x, y, C.coinR * scale, colors.accent);
        else if (age < 0.35 && SIDE[m] === COIN[m]) {                            // little pop when collected
          ctx.globalAlpha = 1 - age / 0.35; ctx.beginPath();
          ctx.arc(x, y, (C.coinR + age * 40) * scale, 0, Math.PI * 2);
          ctx.strokeStyle = colors.accent; ctx.lineWidth = 2 * scale; ctx.stroke(); ctx.globalAlpha = 1;
        }
      });
      if (OBSTACLE[m]) {
        const x = sx(branchX(OBSTACLE[m], 0.5)), y = sy(start + 0.5 * SEG), r = C.obsR * 1.15 * scale;
        ctx.fillStyle = colors.ink; ctx.beginPath();
        ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
      }
    }

    // the dot, with a short trail
    const t = (dist - k * SEG) / SEG, dx = branchX(SIDE[k % 3], t);
    trail.push({ x: dx, d: dist }); if (trail.length > 14) trail.shift();
    trail.forEach((q, i) => { ctx.globalAlpha = (i / trail.length) * 0.35; circle(sx(q.x), sy(q.d), C.dotR * scale * 0.7, colors.accent); });
    ctx.globalAlpha = 1;
    circle(sx(dx), sy(dist), C.dotR * scale, colors.accent);

    // a "finger" tap ripple at the moments the demo taps
    TAPS.forEach((tp) => {
      const age = (p - tp) / (SPEED * 0.7);
      if (age < 0 || age > 1) return;
      ctx.globalAlpha = 1 - age;
      circle(w / 2, h * 0.9, 12 * scale, colors.ink);
      ctx.beginPath(); ctx.arc(w / 2, h * 0.9, (14 + 26 * age) * scale, 0, Math.PI * 2);
      ctx.strokeStyle = colors.ink; ctx.lineWidth = 2 * scale; ctx.stroke(); ctx.globalAlpha = 1;
    });
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    dist += SPEED * dt;
    const p = dist % LOOP;
    setStep(stepFor(p));
    playSounds(prevP, p);
    prevP = p;
    draw(p);
    rafId = requestAnimationFrame(frame);
  }

  function init(opts) {
    canvas = opts.canvas; ctx = canvas.getContext('2d');
    caption = opts.caption; dots = Array.from(opts.steps.children);
    window.addEventListener('resize', () => { if (running) resize(); });
  }

  function start() {
    readColors(); resize();
    dist = 0; trail = []; step = -1; last = 0; prevP = 0; running = true;
    setStep(0, true);
    rafId = requestAnimationFrame(frame);
  }

  function stop() { running = false; cancelAnimationFrame(rafId); }

  return { init, start, stop };
})();
