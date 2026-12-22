# Incantamenta

A two-player magic-duel boardgame prototype with Latin flavour. Human plays South, a placeholder AI plays North, alternating turns on a 7×7 checkerboard.

Layout: stats bars above (North) and below (South) the board, controls on the right, status bar at the bottom.

Run: open `index.html` in a browser (no build step), or `python3 -m http.server`.

Where to extend: `game.js` — `movesFor` (rules), `aiMove` (AI), `render` (UI).
