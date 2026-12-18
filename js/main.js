// UI wiring: screens, buttons and input. Game logic lives in game.js.
(function () {
  const { Game, Sound } = Dotline;
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), score: $('score'), mute: $('btn-mute'),
    start: $('screen-start'), over: $('screen-over'),
    bestStart: $('best-start'), finalScore: $('final-score'), finalBest: $('final-best')
  };
  let overAt = 0;

  function showScreen(node, on) {
    node.classList.toggle('visible', on);
    node.setAttribute('aria-hidden', String(!on));
  }

  function updateBestLabel() {
    const best = Game.getBest();
    el.bestStart.hidden = best === 0;
    el.bestStart.textContent = 'Best score: ' + best;
  }

  function startGame() {
    Sound.unlock();
    showScreen(el.start, false);
    showScreen(el.over, false);
    el.hud.classList.add('visible');
    Game.start();
  }

  Game.init($('game'), {
    onScore(s) {
      el.score.textContent = s;
      el.score.classList.remove('pop');
      void el.score.offsetWidth;                     // restart the CSS animation
      if (s > 0) el.score.classList.add('pop');
    },
    onOver(r) {
      overAt = performance.now();
      el.finalScore.textContent = r.score;
      el.finalBest.textContent = r.isNew ? 'New best score!' : 'Best score: ' + r.best;
      el.hud.classList.remove('visible');
      setTimeout(() => showScreen(el.over, true), 550);
    }
  });
  updateBestLabel();

  // Space / Enter: switch branch while playing, otherwise start or restart.
  function primaryAction() {
    const s = Game.getState();
    if (s === 'playing') Game.flip();
    else if (s === 'menu') startGame();
    else if (s === 'over' && performance.now() - overAt > 700) startGame();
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
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });

  // Mouse and touch: any press on the board switches branch.
  $('stage').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (Game.getState() === 'playing') { e.preventDefault(); Game.flip(); }
  });

  $('btn-play').addEventListener('click', (e) => { e.currentTarget.blur(); startGame(); });
  $('btn-again').addEventListener('click', (e) => { e.currentTarget.blur(); startGame(); });
  el.mute.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });

  // Refresh the best-score label when returning to the menu state after load.
  window.addEventListener('pageshow', updateBestLabel);
})();