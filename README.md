# Incantamenta

A two-player magic-duel boardgame prototype with Latin flavour. Human plays South, a heuristic AI plays North, alternating turns on a 7×7 checkerboard. The game menu can start a two-human hotseat game or an AI-vs-AI match; "new game" returns to human-vs-AI play. In hotseat, South and North choose their starting words in turn, passing the device between them; both words are revealed when both have been chosen.

Layout: stats bars above (North) and below (South) the board, controls on the right, status bar at the bottom.
Each mage's spell number starts at I and advances when they launch or abort a spell;
the game log shows the number of completed turns, including an aborted spell.
Before choosing starting words, edit either Salus value to set the same positive
whole-number starting Salus for both mages. It carries over to new games and AI
autobattles, and resets to 100 when the page is refreshed.
The Grimoire lists launched and aborted spells in order, labeled and colored
by mage; a launched spell shows its full damage, even if the opponent has less
Salus.
Any outstanding spells are listed as incomplete when the game ends.

Run: open `index.html` in a browser (no build step), or `python3 -m http.server`.

## Deployment

The GitHub Actions workflow deploys the static game to GitHub Pages on pushes to
`main` and can also be started manually from the Actions tab. Its expected
address is <https://maurovanetti.github.io/incantamenta/>.

To enable deployment, configure **Settings → Pages → Build and deployment →
Source** as **GitHub Actions**. The workflow must be present on `main` for
automatic deployment; use the Actions tab to run it manually once available.
GitHub Pages availability for private repositories depends on the repository's
GitHub plan and settings. The repository can remain private if its plan supports
Pages, but the deployed site and its JavaScript are publicly accessible.

Where to extend: `game.js` — `legalActions` and its helpers (letter effects),
`activateLetter` (turn activation), and `render` (UI). `executeAction` validates
actions for both players before updating the game.
The letter A grows a friendly campus twice by adding corpuscula on empty
orthogonally adjacent loci, recalculating the campus after each addition, and
then removes a pre-existing corpusculum from the resulting campus. Joined
friendly campi become part of it. Choosing the fallback before completion cancels
both provisional additions. B grows once and removes two distinct pre-existing
corpuscula from the grown campus. C removes an enemy immediately beside or
behind a friendly corpusculum. D moves two distinct corpuscula one locus each
orthogonally, sequentially. F removes every corpusculum in a column with more
friendly than enemy corpuscula, then removes disconnected campi.
H moves a corpusculum from anywhere to an empty
locus beside or immediately beyond an enemy, toward its starting row.
G jumps a contiguous line of friendly or enemy corpuscula in any orthogonal or
diagonal direction, landing on the first empty locus beyond it.
Q moves a corpusculum enclosed by friendly pieces or
board edges to an empty locus adjacent to another friendly campus.
P moves a corpusculum along the board border in either direction, including
around corners, without entering or crossing an occupied locus.
R shoots a friendly corpusculum in any of eight directions, removing it and
the first friendly or enemy corpusculum it hits. Both use the spell explosion
animation before disconnected campi are removed.
L moves one corpusculum forward and then sideways through
empty loci. E, I and O add corpuscula under their respective conditions;
M moves one corpusculum forward, N moves diagonally at least two loci along an
empty path, and S moves one immediately left or right of another member of its
original campus. X sacrifices an entire friendly campus to remove one enemy
corpusculum, provided all remaining enemy corpuscula stay anchored.
V sacrifices one friendly corpusculum and fills every empty locus around its
original position, including diagonals, up to eight. Occupied loci are unchanged.
T selects a friendly corpusculum and automatically adds one corpusculum on each
side. It adds two corpuscula on each side instead when the four destinations are
empty.
Any corpusculum disconnected by a letter effect swaps to the enemy when an
enemy campus is adjacent; otherwise it is removed.
Each defined letter has a provisional Impetus modifier, shown beside its tile
and listed in the rulebook. Unsupported letters temporarily move one locus
orthogonally and add 5 Impetus.
Instead of using a letter effect, either mage may spawn on an empty starting-row
locus and forfeit that letter's bonus or avoid its penalty. If the starting row
is full, they may instead pass with the same Impetus adjustment. Once spawn is
chosen, a locus must be selected; any unfinished letter-effect selections are
canceled.
After a
complete board-changing effect, each same-player campus not connected to its owner's starting row
disappears.
A player loses when their Salus reaches 0;
future effects that change Salus must use `setSalus(side, value)`.
Each player's Defensa is based on the opponent's most advanced corpusculum;
it is 0, 10, 20 or 30 from the defender's starting row through
the middle row, otherwise infinity, and is subtracted from the opponent's
Impetus. These values use
`DIVIDER_VALUE_STEP`.
Impetus is displayed as the accumulated value minus the opponent's Defensa;
the modifier is hidden when it is zero. If the result is positive, launch a
spell by selecting an orthogonally connected path of friendly corpuscula from
the starting row to the foremost row reached by any friendly corpusculum.
On launch, the path's foremost corpusculum explodes, destroying friendly and
enemy corpuscula in the four adjacent loci. Launching also removes the path and
newly detached campi, resets Impetus, and deals the modified Impetus at launch
as damage to the opponent's Salus. Otherwise the spell is aborted and only
Impetus resets. The completed word remains visible while its spell is ready,
with a notice at that mage's end of the board. Shields are not implemented.
The game menu can hide or show highlights on corpuscula available to move;
destination markers remain visible. A board notice appears when the letter
effect has no legal action.
Redo clears the current effect selections or spell path without ending the turn.
The in-game log records turns, words, actions, spell calculations, removals,
Salus changes and the winner; it is cleared when starting a new game.

The collapsed Rulebook panel displays confirmed rules and downloads them as Markdown.
Edit `rulebook.js` as rules are established; it is the source for both the panel and
the download. The current gameplay rules are placeholders.

The AI scores every legal action, including the fallback, on the resulting position
after any detached campuses vanish. It values its corpuscula, their advancement,
advanced pieces in less-threatened columns, and pieces in threatened columns;
it also accounts for the Impetus bonus or penalty avoided by a fallback. Equally scored effects
are preferred over the fallback. Its fixed 400-word vocabulary
is in `latin-words.js`. For spell launches it traces a shortest valid path.
Word comparisons ignore case and accents; the human's
Latin spelling is not checked.

Checks: serve the project locally and open `tests/word-selection.html` and
`tests/letter-effects.html`.
