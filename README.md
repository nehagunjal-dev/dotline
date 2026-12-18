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
- **v0.4**: animated tutorial for first-time players (replay via How to play), daily streak counter, local top-5 scores, settings (sound, high contrast, reset data).
- **v0.3**: daily challenge (same course for everyone each UTC day, own best score, copy-result button), "How to play" button that replays the hint, menu buttons on the pause and game-over screens.
- **v0.2**: pause button with 3-2-1 resume, first-run hint, blinking / sliding / orbiting obstacles.
- **v0.1**: first playable prototype.
