// Core game: world generation, movement, collisions and rendering.
//
// How it works: the world is a chain of "segments". Between two junctions every
// segment splits into a left and a right branch. The dot always travels forward
// (up the screen). Tapping flips which branch it will take at the NEXT junction.
// Obstacles sit on one branch, so the player must pick the clear one in time.
Dotline.Game = (function () {
  const C = Dotline.CONFIG;
  const Sound = Dotline.Sound;

  let canvas, ctx, w = 0, h = 0, scale = 1;
  let colors = {};
  let highContrast = false;       // bolder lines, no background grid
  let callbacks = {};
  let state = 'menu';            // 'menu' | 'playing' | 'over'

  let segs = [], segCount = 0, curSeg = null;
  let dist = 0, dotX = 0, speed = 0, time = 0;
  let nextSide = 1, score = 0, best = 0, junctions = 0;
  let trail = [], parts = [], shake = 0, last = 0;
  let combo = 0, lastCoinAt = -99;   // dots collected in quick succession

  // Daily challenge: the world is built from `wr`, a random function. In classic mode it is
  // Math.random; in daily mode it is a generator seeded by today's date (UTC), so every
  // player gets exactly the same course that day. Visual effects keep using Math.random.
  let mode = 'classic', dayKey = '', dailyBest = 0, wr = Math.random;
  const wrand = (a, b) => a + wr() * (b - a);
  const todayKey = () => new Date().toISOString().slice(0, 10);

  function seededRandom(text) {
    let seed = 2166136261;                           // hash the text into a 32-bit number
    for (let i = 0; i < text.length; i++) { seed ^= text.charCodeAt(i); seed = Math.imul(seed, 16777619); }
    let a = seed >>> 0;
    return function () {                             // mulberry32: small, fast, repeatable
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const branchX = (side, t) => side * C.branch * Math.sin(Math.PI * t);

  // Everything dangerous that an obstacle contributes right now (world units).
  // Collision and drawing both use this, so what you see is what hurts you.
  function getHazards(seg) {
    const o = seg.obstacle;
    if (!o) return [];
    const bx = (t) => branchX(o.side, t);
    const bd = (t) => seg.start + t * seg.len;
    switch (o.kind) {
      case 'slide': {                                   // glides back and forth along its branch
        const t = 0.5 + 0.28 * Math.sin(time * 2.2 + o.phase);
        return [{ x: bx(t), d: bd(t), r: C.obsR, solid: true }];
      }
      case 'pulse': {                                   // blinks: solid when filled, safe when hollow
        const solid = ((time * 1.1 + o.phase / 6.28) % 1) < 0.55;
        return [{ x: bx(o.t), d: bd(o.t), r: C.obsR, solid }];
      }
      case 'orbit': {                                   // two small diamonds circling a point
        const cx = bx(o.t), cd = bd(o.t), a = time * 2.6 + o.phase;
        return [0, Math.PI].map((off) => ({
          x: cx + Math.cos(a + off) * C.orbitR, d: cd + Math.sin(a + off) * C.orbitR,
          r: C.obsR * 0.6, solid: true, ring: { x: cx, d: cd }
        }));
      }
      case 'chain':                                     // a row of small diamonds: a wall along the branch
        return [0.34, 0.42, 0.5, 0.58, 0.66].map((t) => ({ x: bx(t), d: bd(t), r: C.obsR * 0.62, solid: true }));
      case 'comet': {                                   // rushes toward you along its branch, with a fading tail
        const t = 0.8 - 0.6 * ((time * 0.85 + o.phase / 6.28) % 1);
        const list = [{ x: bx(t), d: bd(t), r: C.obsR, solid: true }];
        for (let k = 1; k <= 3; k++) {
          const tt = Math.min(0.85, t + k * 0.05);
          list.push({ x: bx(tt), d: bd(tt), r: C.obsR * (1 - k * 0.2), solid: false });
        }
        return list;
      }
      case 'sweep': {                                   // swings across BOTH branches: time your choice
        const x = C.branch * 1.1 * Math.sin(time * 2.4 + o.phase);
        return [{ x, d: bd(0.5), r: C.obsR, solid: true, track: C.branch * 1.1 }];
      }
      default:                                          // 'static'
        return [{ x: bx(o.t), d: bd(o.t), r: C.obsR, solid: true }];
    }
  }

  // New obstacle types unlock as the run goes on (junction number -> kind).
  const UNLOCKS = [[0, 'static'], [6, 'pulse'], [10, 'chain'], [14, 'slide'], [17, 'comet'], [22, 'orbit'], [26, 'sweep']];

  function pickKind(index) {
    const open = UNLOCKS.filter((u) => index >= u[0]);
    const newest = open[open.length - 1];
    // a brand-new kind shows up more often for a few junctions so you meet it soon; after that all kinds share evenly
    if (index - newest[0] < 8 && wr() < 0.4) return newest[1];
    return open[Math.floor(wr() * open.length)][1];
  }

  /* ---------- World generation ---------- */

  function makeSegment(index, start) {
    const len = Math.max(C.minLen, C.baseLen - Math.floor(index / 8) * 8);
    const seg = { start, len, end: start + len, side: 0, obstacle: null, coins: [] };
    if (index < 2) return seg;                       // the first junctions are safe

    const freeSide = wr() < 0.5 ? -1 : 1;   // this branch is always clear
    const pObstacle = Math.min(0.9, 0.5 + index * 0.012);
    if (wr() < pObstacle) {
      const kind = pickKind(index);
      seg.obstacle = {
        kind, side: kind === 'sweep' ? 0 : -freeSide,
        t: kind === 'static' || kind === 'slide' ? wrand(0.4, 0.6) : 0.5,
        phase: wrand(0, 6.28)
      };
    }
    const coinSide = seg.obstacle && seg.obstacle.side !== 0 ? freeSide : (wr() < 0.5 ? -1 : 1);
    if (wr() < (seg.obstacle ? 0.75 : 0.6)) {
      const slots = [0.3, 0.5, 0.7].slice(0, 1 + Math.floor(wr() * 3));
      slots.forEach((t) => seg.coins.push({ side: coinSide, t, taken: false }));
    }
    return seg;
  }

  function ensureSegments() {
    const ahead = dist + h / scale + 300;
    while (!segs.length || segs[segs.length - 1].end < ahead) {
      const prev = segs[segs.length - 1];
      segs.push(makeSegment(segCount++, prev ? prev.end : 0));
    }
    while (segs.length > 2 && segs[0].end < dist - 250) segs.shift();
  }

  function resetWorld() {
    segs = []; segCount = 0; curSeg = null;
    combo = 0; lastCoinAt = -99;
    dist = 0; dotX = 0; time = 0; junctions = 0; score = 0;
    trail = []; parts = []; shake = 0;
    nextSide = wr() < 0.5 ? -1 : 1;
  }

  /* ---------- Game flow ---------- */

  function start(opts) {
    mode = opts && opts.daily ? 'daily' : 'classic';
    if (mode === 'daily') {
      dayKey = todayKey();
      dailyBest = Dotline.Storage.getDaily(dayKey);
      wr = seededRandom('dotline-' + dayKey);
    } else {
      wr = Math.random;
    }
    resetWorld();
    state = 'playing';
    Sound.play('start');
    if (callbacks.onScore) callbacks.onScore(0);
  }

  function flip() {
    if (state !== 'playing') return;
    nextSide = -nextSide;
    Sound.play('flip');
    if (callbacks.onFlip) callbacks.onFlip();
  }

  function toMenu() {                               // back to the start screen demo
    mode = 'classic'; wr = Math.random;
    resetWorld();
    state = 'menu';
  }

  function pause() { if (state === 'playing') state = 'paused'; }
  function resume() { if (state === 'paused') state = 'playing'; }

  function addScore(n) {
    score += n;
    if (callbacks.onScore) callbacks.onScore(score);
  }

  function burst(x, d, count, color) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2), s = rand(40, 190);
      parts.push({ x, d, vx: Math.cos(a) * s, vd: Math.sin(a) * s, life: 0.7, max: 0.7, color });
    }
  }

  function crash() {
    state = 'over';
    shake = 1;
    burst(dotX, dist, 34, colors.accent);
    burst(dotX, dist, 10, colors.ink);
    Sound.play('crash');
    const daily = mode === 'daily';
    const isNew = score > (daily ? dailyBest : best);
    if (isNew) {
      if (daily) { dailyBest = score; Dotline.Storage.setDaily(dayKey, score); }
      else { best = score; Dotline.Storage.setBest(best); }
    }
    if (callbacks.onOver) {
      callbacks.onOver({ score, best: daily ? dailyBest : best, isNew, mode, day: dayKey });
    }
  }

  /* ---------- Update ---------- */

  function updateEffects(dt) {
    parts.forEach((p) => { p.x += p.vx * dt; p.d += p.vd * dt; p.life -= dt; });
    parts = parts.filter((p) => p.life > 0);
    shake = Math.max(0, shake - dt * 3);
  }

  function step(dt) {
    if (state === 'paused') return;
    updateEffects(dt);
    if (state === 'over') return;

    const demo = state === 'menu';                  // the start screen runs a harmless demo
    time += dt;
    speed = demo ? 150 : Math.min(C.maxSpeed, C.baseSpeed + junctions * C.accel);
    dist += speed * dt;
    ensureSegments();

    const seg = segs.find((s) => dist >= s.start && dist < s.end);
    if (seg !== curSeg) {                           // we just reached a junction
      if (curSeg && !demo) {
        junctions++;
        addScore(C.pointsJunction);
        Sound.play('node');
      }
      curSeg = seg;
      seg.side = nextSide;                          // commit the chosen branch
      if (demo) {                                   // demo "autopilot" avoids obstacles
        const upcoming = segs[segs.indexOf(seg) + 1];
        nextSide = upcoming && upcoming.obstacle && upcoming.obstacle.side !== 0 ? -upcoming.obstacle.side : (Math.random() < 0.5 ? -1 : 1);
      }
    }

    const t = (dist - seg.start) / seg.len;
    dotX = branchX(seg.side, t);
    trail.push({ x: dotX, d: dist });
    if (trail.length > C.trailLen) trail.shift();
    if (demo) return;

    if (seg.obstacle && (seg.obstacle.side === 0 || seg.obstacle.side === seg.side)) {
      for (const hz of getHazards(seg)) {
        if (!hz.solid) continue;
        const dx = dotX - hz.x, dy = dist - hz.d, r = hz.r + C.dotR * 0.6;
        if (dx * dx + dy * dy < r * r) { crash(); return; }
      }
    }
    seg.coins.forEach((c) => {
      if (c.taken || c.side !== seg.side) return;
      const dx = dotX - branchX(c.side, c.t);
      const dy = dist - (seg.start + c.t * seg.len);
      const r = C.coinR + C.dotR + 2;
      if (dx * dx + dy * dy < r * r) {
        c.taken = true;
        addScore(C.pointsCoin);
        combo = time - lastCoinAt < 1.4 ? combo + 1 : 0;
        lastCoinAt = time;
        Sound.play('coin', combo);
        burst(dotX, dist, 8, colors.accent);
      }
    });
  }

  /* ---------- Rendering ---------- */

  const sx = (x) => w / 2 + x * scale;
  const sy = (d) => h * C.dotY - (d - dist) * scale;

  function strokeBranch(seg, side, color, width) {
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const px = sx(branchX(side, t)), py = sy(seg.start + t * seg.len);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width * scale;
    ctx.stroke();
  }

  function drawGrid() {
    if (highContrast) return;
    const gs = 40;
    ctx.fillStyle = colors.faint;
    const topD = dist + (h * C.dotY) / scale + gs;
    const botD = dist - (h * (1 - C.dotY)) / scale - gs;
    const halfW = w / scale / 2 + gs;
    for (let d = Math.floor(botD / gs) * gs; d < topD; d += gs) {
      for (let x = -Math.floor(halfW / gs) * gs; x <= halfW; x += gs) {
        ctx.fillRect(sx(x) - 1, sy(d) - 1, 2, 2);
      }
    }
  }

  function drawDiamond(x, y, r, color, solid) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.15, y);
    ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r * 1.15, y);
    ctx.closePath();
    if (solid) { ctx.fillStyle = color; ctx.fill(); }
    else { ctx.strokeStyle = color; ctx.lineWidth = 1.5 * scale; ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1; }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const dpr = canvas.width / w;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 14);

    drawGrid();
    ctx.lineCap = 'round';
    const next = curSeg ? segs[segs.indexOf(curSeg) + 1] : null;

    // 1) every branch, faint
    segs.forEach((s) => { const fw = highContrast ? 3 : 2; strokeBranch(s, -1, colors.faint, fw); strokeBranch(s, 1, colors.faint, fw); });
    // 2) the branch we are on (dark) and the branch selected for the next junction (accent)
    if (curSeg) strokeBranch(curSeg, curSeg.side, colors.ink, 3);
    if (next) strokeBranch(next, nextSide, colors.accent, 3);

    // junction nodes
    segs.forEach((s) => {
      const isNext = next && s === next;
      ctx.beginPath();
      ctx.arc(sx(0), sy(s.start), (isNext ? 8 : 5) * scale, 0, Math.PI * 2);
      ctx.fillStyle = colors.bg; ctx.fill();
      ctx.lineWidth = 2 * scale; ctx.strokeStyle = isNext ? colors.accent : colors.ink; ctx.stroke();
    });

    // coins and obstacles
    segs.forEach((s) => {
      s.coins.forEach((c) => {
        if (c.taken) return;
        ctx.beginPath();
        ctx.arc(sx(branchX(c.side, c.t)), sy(s.start + c.t * s.len), C.coinR * scale, 0, Math.PI * 2);
        ctx.fillStyle = colors.accent; ctx.fill();
      });
      getHazards(s).forEach((hz) => {
        if (hz.ring) {
          ctx.beginPath(); ctx.arc(sx(hz.ring.x), sy(hz.ring.d), C.orbitR * scale, 0, Math.PI * 2);
          ctx.strokeStyle = colors.faint; ctx.lineWidth = 1.5 * scale; ctx.stroke();
        }
        if (hz.track) {
          ctx.beginPath(); ctx.moveTo(sx(-hz.track), sy(hz.d)); ctx.lineTo(sx(hz.track), sy(hz.d));
          ctx.setLineDash([4 * scale, 7 * scale]); ctx.strokeStyle = colors.faint; ctx.lineWidth = 1.5 * scale;
          ctx.stroke(); ctx.setLineDash([]);
        }
        drawDiamond(sx(hz.x), sy(hz.d), hz.r * scale, colors.ink, hz.solid);
      });
    });

    // trail + dot
    if (state !== 'over') {
      trail.forEach((p, i) => {
        ctx.globalAlpha = (i / trail.length) * 0.35;
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.d), C.dotR * scale * (0.4 + 0.5 * i / trail.length), 0, Math.PI * 2);
        ctx.fillStyle = colors.accent; ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.shadowColor = colors.accent; ctx.shadowBlur = 16 * scale;
      ctx.beginPath(); ctx.arc(sx(dotX), sy(dist), C.dotR * scale, 0, Math.PI * 2);
      ctx.fillStyle = colors.accent; ctx.fill();
      ctx.restore();
    }

    // particles
    parts.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.d), 3 * scale, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  /* ---------- Setup ---------- */

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = rect.width; h = rect.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    scale = Math.min(w / C.viewW, h / C.viewH);
  }

  function setHighContrast(on) { highContrast = !!on; readColors(); }

  function readColors() {
    const css = getComputedStyle(document.documentElement);
    const get = (name, fb) => (css.getPropertyValue(name) || '').trim() || fb;
    colors = {
      bg: get('--bg', '#F2F1ED'), ink: get('--ink', '#26282B'),
      faint: get('--faint', '#D5D3CB'), accent: get('--accent', '#4B3BFF')
    };
  }

  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function init(canvasEl, cbs) {
    canvas = canvasEl; ctx = canvas.getContext('2d'); callbacks = cbs || {};
    best = Dotline.Storage.getBest();
    readColors(); resize(); resetWorld();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { last = performance.now(); });
    requestAnimationFrame(frame);
  }

  return {
    init, start, flip, pause, resume, toMenu, todayKey, setHighContrast,
    getIntensity: () => Math.max(0, Math.min(1, (speed - C.baseSpeed) / (C.maxSpeed - C.baseSpeed))),
    getState: () => state, getBest: () => best, getMode: () => mode
  };
})();
