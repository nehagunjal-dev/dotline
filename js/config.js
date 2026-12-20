// Central place for game settings. Tweak numbers here to change how the game feels.
window.Dotline = window.Dotline || {};

Dotline.CONFIG = {
  viewW: 330,        // minimum world width always visible (world units)
  viewH: 620,        // minimum world height always visible
  dotY: 0.7,         // dot's vertical position on screen (0 = top, 1 = bottom)

  branch: 80,        // how far each branch bows out from the centre line
  dotR: 7,
  obsR: 11,
  coinR: 6,
  orbitR: 20,        // radius of the orbiting obstacle's circle

  baseSpeed: 180,    // starting speed (world units per second)
  maxSpeed: 420,
  accel: 4.5,        // speed gained per junction passed
  baseLen: 230,      // segment length between junctions at the start
  minLen: 170,       // segments never get shorter than this
  trailLen: 16,

  // CrazyGames leaderboard (only used in the CrazyGames build, and only when a key is set).
  leaderboard: { encryptionKey: '', mode: 'classic' },   // mode: 'classic' or 'daily'

  pointsJunction: 1,
  pointsCoin: 2
};
