// UI wiring: screens, buttons and input. Game logic lives in game.js.
(function () {
  const { Game, Sound, Storage } = Dotline;
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), score: $('score'), mute: $('btn-mute'), pause: $('btn-pause'),
    start: $('screen-start'), over: $('screen-over'), paused: $('screen-pause'),
    countdown: $('countdown'), hint: $('hint'), hintMain: $('hint-main'),
    bestStart: $('best-start'), dailyInfo: $('daily-info'), modeTag: $('mode-tag'),
    overTitle: $('over-title'), finalScore: $('final-score'), finalBest: $('final-best'),
    share: $('btn-share')
  };
  let overAt = 0;
  let counting = false;       // true during the 3-2-1 after pressing Resume
  let countTimer = null;
  let mode = 'classic';       // mode of the current / last run, used by Play again
  let lastResult = null;
  let shareTimer = null;
  const isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function showScreen(node, on) {
    node.classList.toggle('visible', on);
    node.setAttribute('aria-hidden', String(!on));
  }

  function updateMenuInfo() {
    const best = Game.getBest();
    el.bestStart.hidden = best === 0;
    el.bestStart.textContent = 'Best score: ' + best;
    const today = Storage.getDaily(Game.todayKey());
    el.dailyInfo.textContent = today > 0 ? "Today's best: " + today : 'Same course for everyone, new every day';
  }

  /* ----- First-run tutorial hint ----- */
  function showHint(force) {                         // force = replay it from "How to play"
    if (!force && Storage.getSeenTutorial()) return;
    el.hintMain.textContent = isTouch ? 'Tap to switch branch' : 'Click or press Space to switch branch';
    el.hint.classList.add('visible');
  }
  function hideHint() { el.hint.classList.remove('visible'); }

  /* ----- Start / pause / resume ----- */
  function startGame(newMode, forceHint) {
    mode = newMode || mode;
    Sound.unlock();
    clearInterval(countTimer); counting = false;
    el.countdown.classList.remove('visible');
    showScreen(el.start, false);
    showScreen(el.over, false);
    showScreen(el.paused, false);
    el.hud.classList.add('visible');
    el.pause.classList.add('visible');
    el.modeTag.textContent = mode === 'daily' ? 'Daily challenge · ' + Game.todayKey() : '';
    Game.start({ daily: mode === 'daily' });
    showHint(forceHint);
  }

  function backToMenu() {
    clearInterval(countTimer); counting = false;
    el.countdown.classList.remove('visible');
    Game.toMenu();
    hideHint();
    el.hud.classList.remove('visible');
    el.pause.classList.remove('visible');
    showScreen(el.over, false);
    showScreen(el.paused, false);
    updateMenuInfo();
    showScreen(el.start, true);
  }

  function shareResult() {
    if (!lastResult) return;
    let text = 'Dotline daily ' + lastResult.day + ': ' + lastResult.score + ' points';
    if (/^https?:/.test(location.protocol)) text += '\n' + location.href.split(/[?#]/)[0];
    const done = (ok) => {
      el.share.textContent = ok ? 'Copied' : 'Copy failed';
      clearTimeout(shareTimer);
      shareTimer = setTimeout(() => { el.share.textContent = 'Copy result'; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
    } else {
      done(false);
    }
  }

  function pauseGame() {
    if (Game.getState() !== 'playing') return;
    Game.pause();
    el.pause.classList.remove('visible');
    showScreen(el.paused, true);
  }

  function resumeGame() {
    if (Game.getState() !== 'paused' || counting) return;
    counting = true;
    showScreen(el.paused, false);
    let n = 3;
    function tick() {
      el.countdown.textContent = n;
      el.countdown.classList.remove('tick');
      void el.countdown.offsetWidth;                 // restart the CSS animation
      el.countdown.classList.add('visible', 'tick');
      Sound.play('node');
    }
    tick();
    countTimer = setInterval(() => {
      n--;
      if (n > 0) { tick(); return; }
      clearInterval(countTimer);
      counting = false;
      el.countdown.classList.remove('visible');
      Game.resume();
      el.pause.classList.add('visible');
    }, 650);
  }

  Game.init($('game'), {
    onScore(s) {
      el.score.textContent = s;
      el.score.classList.remove('pop');
      void el.score.offsetWidth;
      if (s > 0) el.score.classList.add('pop');
    },
    onFlip() {                                       // the player has learned the controls
      if (el.hint.classList.contains('visible')) { hideHint(); Storage.setSeenTutorial(); }
    },
    onOver(r) {
      overAt = performance.now();
      hideHint();
      lastResult = r;
      const daily = r.mode === 'daily';
      el.overTitle.textContent = daily ? 'Daily challenge' : 'You crashed';
      el.share.hidden = !daily;
      el.share.textContent = 'Copy result';
      el.finalScore.textContent = r.score;
      el.finalBest.textContent = daily
        ? (r.isNew ? 'New best for today!' : "Today's best: " + r.best)
        : (r.isNew ? 'New best score!' : 'Best score: ' + r.best);
      el.hud.classList.remove('visible');
      el.pause.classList.remove('visible');
      setTimeout(() => showScreen(el.over, true), 550);
    }
  });
  updateMenuInfo();

  /* ----- Input ----- */
  function primaryAction() {                         // Space / Enter
    const s = Game.getState();
    if (s === 'playing') Game.flip();
    else if (s === 'paused') resumeGame();
    else if (s === 'menu') startGame('classic');
    else if (s === 'over' && performance.now() - overAt > 700) startGame(mode);
  }

  function toggleMute() {
    const muted = Sound.toggle();
    el.mute.setAttribute('aria-pressed', String(muted));
    el.mute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    if (!muted) Sound.play('flip');
  }
  el.mute.setAttribute('aria-pressed', String(Sound.isMuted()));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) primaryAction();
    } else if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (Game.getState() === 'playing') pauseGame(); else resumeGame();
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });

  $('stage').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (Game.getState() === 'playing') { e.preventDefault(); Game.flip(); }
  });

  const onClick = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
  onClick('btn-play', () => startGame('classic'));
  onClick('btn-daily', () => startGame('daily'));
  onClick('btn-how', () => startGame('classic', true));
  onClick('btn-again', () => startGame(mode));
  onClick('btn-restart', () => startGame(mode));
  onClick('btn-share', shareResult);
  onClick('btn-menu-over', backToMenu);
  onClick('btn-menu-pause', backToMenu);
  onClick('btn-resume', resumeGame);
  onClick('btn-pause', pauseGame);
  onClick('btn-mute', toggleMute);

  // Leaving the tab pauses the game so you never crash unfairly.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (counting) {                                  // leaving during the 3-2-1: go back to the pause screen
      clearInterval(countTimer); counting = false;
      el.countdown.classList.remove('visible');
      showScreen(el.paused, true);
    } else {
      pauseGame();
    }
  });
  window.addEventListener('pageshow', updateMenuInfo);
})();