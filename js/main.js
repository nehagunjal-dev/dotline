// UI wiring: screens, buttons and input. Game logic lives in game.js.
(function () {
  const { Game, Sound, Storage, Progress, Tutorial } = Dotline;
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), score: $('score'), mute: $('btn-mute'), pause: $('btn-pause'),
    start: $('screen-start'), over: $('screen-over'), paused: $('screen-pause'),
    countdown: $('countdown'), hint: $('hint'), hintMain: $('hint-main'),
    bestStart: $('best-start'), dailyInfo: $('daily-info'), modeTag: $('mode-tag'),
    overTitle: $('over-title'), finalScore: $('final-score'), finalBest: $('final-best'),
    share: $('btn-share'), finalExtra: $('final-extra'),
    tutorial: $('screen-tutorial'), tutGo: $('btn-tutorial-go'),
    scores: $('screen-scores'), settings: $('screen-settings'),
    swSound: $('sw-sound'), swContrast: $('sw-contrast'), reset: $('btn-reset'),
    statStreak: $('stat-streak'), statLongest: $('stat-longest'), statBest: $('stat-best'),
    topList: $('top-list'), topEmpty: $('top-empty')
  };
  let overAt = 0;
  let counting = false;       // true during the 3-2-1 after pressing Resume
  let countTimer = null;
  let mode = 'classic';       // mode of the current / last run, used by Play again
  let lastResult = null;
  let shareTimer = null;
  let tutorialThen = null;    // while the tutorial is open: 'classic' | 'daily' (then play) or 'menu'
  let panel = null;           // open side screen: 'scores' | 'settings'
  let panelFrom = null;       // the screen to return to when it closes
  let resetArmed = false;
  const isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function showScreen(node, on) {
    node.classList.toggle('visible', on);
    node.setAttribute('aria-hidden', String(!on));
  }

  function updateMenuInfo() {
    const best = Game.getBest();
    el.bestStart.hidden = best === 0;
    el.bestStart.textContent = 'Best score: ' + best;
    const day = Game.todayKey();
    const today = Storage.getDaily(day);
    const streak = Progress.getStreakInfo(day);
    let line = today > 0 ? "Today's best: " + today : 'Same course for everyone, new every day';
    if (streak.current > 0) {
      line = streak.playedToday
        ? line + ' · ' + streak.current + '-day streak'
        : 'Play today to keep your ' + streak.current + '-day streak';
    }
    el.dailyInfo.textContent = line;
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
    if (mode === 'daily') Progress.recordDaily(Game.todayKey());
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

  /* ----- Animated tutorial (first-time players, or from "How to play") ----- */
  const introSeen = () => Storage.getSeenIntro() || Storage.getSeenTutorial();   // older players skip it

  function requestPlay(m) {
    if (introSeen()) startGame(m); else openTutorial(m);
  }

  function openTutorial(then) {
    tutorialThen = then;
    el.tutGo.textContent = then === 'menu' ? 'Done' : 'Start playing';
    showScreen(el.start, false);
    showScreen(el.tutorial, true);
    Tutorial.start();
  }

  function closeTutorial() {
    if (!tutorialThen) return;
    const then = tutorialThen;
    tutorialThen = null;
    Tutorial.stop();
    Storage.setSeenIntro();
    Storage.setSeenTutorial();                       // they have seen how it works: no extra in-game hint
    showScreen(el.tutorial, false);
    if (then === 'menu') showScreen(el.start, true); else startGame(then);
  }

  /* ----- Scores and settings screens ----- */
  function span(cls, text) {
    const n = document.createElement('span');
    n.className = cls; n.textContent = text;
    return n;
  }

  function renderScores() {
    const info = Progress.getStreakInfo(Game.todayKey());
    el.statStreak.textContent = info.current;
    el.statLongest.textContent = info.longest;
    el.statBest.textContent = Game.getBest();
    const top = Progress.getTop();
    el.topList.textContent = '';
    top.forEach((r, i) => {
      const li = document.createElement('li');
      li.appendChild(span('rank', i + 1));
      li.appendChild(span('sc', r.s));
      li.appendChild(span('tag', (r.m === 'daily' ? 'Daily' : 'Classic') + ' · ' + Progress.formatDay(r.d)));
      el.topList.appendChild(li);
    });
    el.topEmpty.hidden = top.length > 0;
  }

  function syncSettings() {
    el.swSound.setAttribute('aria-checked', String(!Sound.isMuted()));
    el.swContrast.setAttribute('aria-checked', String(Storage.getContrast()));
    resetArmed = false;
    el.reset.textContent = 'Reset all data';
  }

  function openPanel(name, fromNode) {
    panel = name; panelFrom = fromNode;
    if (name === 'scores') renderScores(); else syncSettings();
    showScreen(fromNode, false);
    showScreen(el[name], true);
  }

  function closePanel() {
    if (!panel) return;
    showScreen(el[panel], false);
    showScreen(panelFrom, true);
    panel = null;
  }

  function applyContrast(on) {
    const root = document.documentElement;
    if (on) root.setAttribute('data-contrast', 'high'); else root.removeAttribute('data-contrast');
    Game.setHighContrast(on);
  }

  function toggleContrast() {
    const on = !Storage.getContrast();
    Storage.setContrast(on);
    applyContrast(on);
    syncSettings();
  }

  function resetData() {                             // two taps: the first one asks for confirmation
    if (!resetArmed) {
      resetArmed = true;
      el.reset.textContent = 'Tap again to erase scores, streak and settings';
      return;
    }
    Storage.clearAll();
    location.reload();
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

  if (Storage.getContrast()) document.documentElement.setAttribute('data-contrast', 'high');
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
      const rank = Progress.addRun({ score: r.score, mode: r.mode, day: r.mode === 'daily' ? r.day : Game.todayKey() });
      const extra = [];
      if (rank >= 0) extra.push('#' + (rank + 1) + ' in your top 5');
      if (r.mode === 'daily') extra.push(Progress.getStreakInfo(r.day).current + '-day streak');
      el.finalExtra.textContent = extra.join(' · ');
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
  Game.setHighContrast(Storage.getContrast());
  Tutorial.init({ canvas: $('tutorial-canvas'), caption: $('tutorial-caption'), steps: $('tutorial-steps') });
  updateMenuInfo();

  /* ----- Input ----- */
  function primaryAction() {                         // Space / Enter
    if (tutorialThen) { closeTutorial(); return; }
    if (panel) return;                               // scores/settings are open: Space does nothing
    const s = Game.getState();
    if (s === 'playing') Game.flip();
    else if (s === 'paused') resumeGame();
    else if (s === 'menu') requestPlay('classic');
    else if (s === 'over' && performance.now() - overAt > 700) startGame(mode);
  }

  function toggleMute() {
    const muted = Sound.toggle();
    el.mute.setAttribute('aria-pressed', String(muted));
    el.mute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    el.swSound.setAttribute('aria-checked', String(!muted));
    if (!muted) Sound.play('flip');
  }
  el.mute.setAttribute('aria-pressed', String(Sound.isMuted()));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) primaryAction();
    } else if (e.code === 'Escape' && panel) {
      closePanel();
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
  onClick('btn-play', () => requestPlay('classic'));
  onClick('btn-daily', () => requestPlay('daily'));
  onClick('btn-how', () => openTutorial('menu'));
  onClick('btn-tutorial-go', closeTutorial);
  onClick('btn-scores', () => openPanel('scores', el.start));
  onClick('btn-scores-back', closePanel);
  onClick('btn-settings', () => openPanel('settings', el.start));
  onClick('btn-settings-pause', () => openPanel('settings', el.paused));
  onClick('btn-settings-back', closePanel);
  onClick('sw-sound', toggleMute);
  onClick('sw-contrast', toggleContrast);
  onClick('btn-reset', resetData);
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
