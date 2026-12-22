# Incantamenta

A two-player magic-duel boardgame prototype with Latin flavour. Human plays South, a placeholder AI plays North, alternating turns on a 7×7 checkerboard.

Layout: stats bars above (North) and below (South) the board, controls on the right, status bar at the bottom.

Run: open `index.html` in a browser (no build step), or `python3 -m http.server`.

Where to extend: `game.js` — `movesFor` (rules), `aiMove` (AI), `render` (UI).

The collapsed Rulebook panel displays confirmed rules and downloads them as Markdown.
Edit `rulebook.js` as rules are established; it is the source for both the panel and
the download. The current gameplay rules are placeholders.
