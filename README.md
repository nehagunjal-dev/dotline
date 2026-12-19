# Dotline

A minimalist arcade game. Your dot runs along a track that splits at every junction.
Pick the safe branch, dodge the obstacles and collect the dots. Built with plain
HTML, CSS and JavaScript (no libraries).

## Play locally
Open `index.html` in a browser. No build step or server needed.

## Controls
| Action | Keyboard | Mouse / touch |
| --- | --- | --- |
| Switch branch | Space or Enter | Click or tap the board |
| Pause / resume | P or Esc | Pause button |
| Mute | M | Speaker button |

## Obstacles
- **Diamond**: stays put.
- **Blinking diamond**: safe while hollow, deadly while filled.
- **Sliding diamond**: glides back and forth along its branch.
- **Orbiter**: two diamonds circling a point.

## Project layout
```
index.html      page structure
css/style.css   look and feel
js/config.js    tunable numbers
js/storage.js   best score, mute and tutorial flags (localStorage)
js/audio.js     sound effects (Web Audio)
js/game.js      game logic and drawing
js/main.js      buttons, screens and input
```

## Changelog
- **v0.5**: CrazyGames-ready build (SDK events, their save system and mute, no Escape key, no links), instant play with a skippable in-game coach, tutorial sound effects, pause when a phone is rotated, installable offline app (PWA) on your own site.
- **v0.4**: animated tutorial for first-time players (replay via How to play), daily streak counter, local top-5 scores, settings (sound, high contrast, reset data).
- **v0.3**: daily challenge (same course for everyone each UTC day, own best score, copy-result button), "How to play" button that replays the hint, menu buttons on the pause and game-over screens.
- **v0.2**: pause button with 3-2-1 resume, first-run hint, blinking / sliding / orbiting obstacles.
- **v0.1**: first playable prototype.

## Two builds, one codebase

- **Web build** (this folder): upload to GitHub Pages. Adds the installable, offline app (`manifest.webmanifest`, `sw.js`, `icons/`).
- **CrazyGames build** (`dotline-crazygames.zip`): the same code with the CrazyGames SDK script, no PWA files and no README. `index.html` is at the top level of the zip.

The build is chosen by `<meta name="dotline-platform" content="web">` in `index.html` (`crazygames` in the other build).

## CrazyGames notes

- New players reach gameplay in one click; the tutorial is an in-game coach that can be skipped.
- Escape is not used in that build (it exits fullscreen there). Pause is the P key or the on-screen button.
- Progress is saved through the CrazyGames Data module: turn on **Progress Save** when you submit.
- No external links, no ads yet. Ads come later through the CrazyGames SDK only.
