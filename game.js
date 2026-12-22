"use strict";

const SIZE = 7;
const CORPUSCULUM_GLYPH = "✦";
const EXAMPLE_INCANTAMENTA = { N: "IGNIS", S: "LUX" };
const TEMPORARY_LETTER_IMPETUS = 10;

const state = {
  grid: [], // Each locus holds "N", "S", or null; row 0 is North's home.
  turn: "S",
  selected: null,
  incantamenta: { ...EXAMPLE_INCANTAMENTA },
  pronouncedIndex: { N: -1, S: 0 },
  spellPhase: { N: "pronouncing", S: "pronouncing" },
  exampleWord: { N: true, S: true },
  lastLaunched: { N: null, S: null },
  impetus: { N: 0, S: 0 },
  salus: { N: 100, S: 100 },
  over: false,
};

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const turnIndicator = document.getElementById("turn-indicator");
const passBtn = document.getElementById("btn-pass");
const chooseWord = document.getElementById("choose-word");
const newWord = document.getElementById("new-word");
let aiTimer = null;

function newGame() {
  clearTimeout(aiTimer);
  state.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (let c = Math.floor(SIZE / 2) - 1; c <= Math.floor(SIZE / 2) + 1; c++) {
    state.grid[0][c] = "N";
    state.grid[SIZE - 1][c] = "S";
  }
  state.turn = "S";
  state.selected = null;
  state.incantamenta = { ...EXAMPLE_INCANTAMENTA };
  state.pronouncedIndex = { N: -1, S: 0 };
  state.spellPhase = { N: "pronouncing", S: "pronouncing" };
  state.exampleWord = { N: true, S: true };
  state.lastLaunched = { N: null, S: null };
  chooseWord.reset();
  newWord.setCustomValidity("");
  state.impetus = { N: 0, S: 0 };
  state.salus = { N: 100, S: 100 };
  state.over = false;
  render();
  say("Tua vice est. Elige corpusculum. · Your turn: choose a corpusculum.");
}

function startSpell(side, word, example) {
  state.incantamenta[side] = word;
  state.pronouncedIndex[side] = 0;
  state.spellPhase[side] = "pronouncing";
  state.exampleWord[side] = example;
  state.impetus[side] = 0;
}

function lettersFor(word) {
  return Array.from(word.matchAll(/\p{Script=Latin}\p{M}*/gu), (match) => match[0]);
}

function startTurn(side) {
  const word = state.incantamenta[side];
  if (word === null) {
    if (side === "N") {
      const example = state.lastLaunched.N === EXAMPLE_INCANTAMENTA.N ?
        EXAMPLE_INCANTAMENTA.S : EXAMPLE_INCANTAMENTA.N;
      startSpell(side, example, true);
    } else {
      state.spellPhase[side] = "choosing";
    }
  } else if (state.pronouncedIndex[side] === lettersFor(word).length - 1) {
    state.lastLaunched[side] = word;
    state.incantamenta[side] = null;
    state.pronouncedIndex[side] = -1;
    state.spellPhase[side] = "launched";
  } else {
    state.pronouncedIndex[side]++;
  }
}

function movesFor(r, c) {
  // Prototype movement includes diagonals; defined adjacency is orthogonal only.
  const side = state.grid[r][c];
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= SIZE || nc >= SIZE) continue;
      if (state.grid[nr][nc] === side) continue;
      out.push({ r: nr, c: nc, capture: state.grid[nr][nc] !== null });
    }
  }
  return out;
}

function applyMove(from, to) {
  const side = state.grid[from.r][from.c];
  state.grid[to.r][to.c] = side;
  state.grid[from.r][from.c] = null;
}

function count(side) {
  return state.grid.flat().filter((s) => s === side).length;
}

function winner(lastSide, to) {
  if (count("N") === 0) return "S";
  if (count("S") === 0) return "N";
  const goal = lastSide === "S" ? 0 : SIZE - 1;
  if (to && to.r === goal) return lastSide;
  return null;
}

function endTurn(side, to) {
  const w = winner(side, to);
  state.selected = null;
  if (w) {
    state.over = true;
    render();
    say(w === "S" ? "Victoria! Vicisti. · You prevail." : "Victus es. · The north prevails.");
    return;
  }
  state.turn = side === "S" ? "N" : "S";
  startTurn(state.turn);
  render();
  if (state.turn === "N") {
    say("Adversarius cogitat… · The foe ponders…");
    aiTimer = setTimeout(aiMove, 600);
  } else {
    if (state.spellPhase.S === "choosing") {
      say("Choose a Latin word for your next incantamentum.");
      newWord.focus();
    } else {
      say("Tua vice est. · Your turn.");
    }
  }
}

function onLocus(r, c) {
  if (state.over || state.turn !== "S" || state.spellPhase.S === "choosing") return;
  const sel = state.selected;
  if (sel) {
    const mv = movesFor(sel.r, sel.c).find((m) => m.r === r && m.c === c);
    if (mv) {
      applyMove(sel, mv);
      endTurn("S", mv);
      return;
    }
  }
  state.selected = state.grid[r][c] === "S" ? { r, c } : null;
  render();
}

function aiMove() {
  if (state.over) return;
  const all = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (state.grid[r][c] === "N")
        for (const m of movesFor(r, c)) all.push({ from: { r, c }, to: m });
  if (!all.length) return endTurn("N", null);
  // Placeholder AI: winning step > capture > advance > any.
  const score = (m) =>
    (m.to.r === SIZE - 1 ? 100 : 0) + (m.to.capture ? 10 : 0) + (m.to.r - m.from.r) + Math.random();
  all.sort((a, b) => score(b) - score(a));
  const best = all[0];
  applyMove(best.from, best.to);
  endTurn("N", best.to);
}

function say(msg) {
  statusEl.textContent = msg;
}

function render() {
  turnIndicator.textContent = state.over ? "Game over" :
    state.turn === "S" ? "Your turn · South" : "AI's turn · North";
  turnIndicator.className = `turn-indicator ${state.over ? "over" : state.turn === "N" ? "north" : "south"}`;
  boardEl.replaceChildren();
  const targets = state.selected ? movesFor(state.selected.r, state.selected.c) : [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const locus = document.createElement("div");
      locus.className = "locus " + ((r + c) % 2 ? "dark" : "light");
      locus.setAttribute("role", "gridcell");
      const t = targets.find((m) => m.r === r && m.c === c);
      if (t) locus.classList.add("target", t.capture ? "capture" : "move");
      if (state.selected && state.selected.r === r && state.selected.c === c)
        locus.classList.add("selected");
      const side = state.grid[r][c];
      if (side) {
        const corpusculum = document.createElement("span");
        corpusculum.className = "corpusculum " + side;
        corpusculum.textContent = CORPUSCULUM_GLYPH;
        locus.append(corpusculum);
      }
      locus.addEventListener("click", () => onLocus(r, c));
      boardEl.append(locus);
    }
  }
  for (const side of ["N", "S"]) {
    const word = state.incantamenta[side];
    const letters = word === null ? [] : lettersFor(word);
    const current = state.pronouncedIndex[side];
    const progress = current < 0 ? "not yet started" :
      `current letter ${letters[current]}, position ${current + 1} of ${letters.length}`;
    const tiles = document.getElementById(side === "N" ? "incantamentum-north" : "incantamentum-south");
    const sideName = side === "N" ? "North" : "South";
    const phaseMessage = state.spellPhase[side] === "launched" ? "Spell launched; effects not yet defined." :
      state.spellPhase[side] === "choosing" ? "Choose a new word." : "";
    document.getElementById(side === "N" ? "spell-message-north" : "spell-message-south").textContent = phaseMessage;
    document.getElementById(side === "N" ? "example-north" : "example-south").hidden = !word || !state.exampleWord[side];
    tiles.setAttribute("aria-label", word ?
      `${sideName} incantamentum: ${word}${state.exampleWord[side] ? " (example)" : ""}; ${progress}; each letter: +${TEMPORARY_LETTER_IMPETUS} Impetus (temporary)` :
      `${sideName} incantamentum: ${phaseMessage}`);
    tiles.replaceChildren(...letters.map((letter, index) => {
      const tile = document.createElement("span");
      const phase = index < current ? "past" : index === current ? "current" : "future";
      tile.className = `letter-tile ${phase}`;
      tile.setAttribute("aria-hidden", "true");
      tile.textContent = letter;
      const value = document.createElement("span");
      value.className = "letter-value";
      value.textContent = `+${TEMPORARY_LETTER_IMPETUS}`;
      tile.append(value);
      return tile;
    }));
    const el = document.getElementById(side === "N" ? "stats-north" : "stats-south");
    el.querySelector('[data-k="impetus"]').textContent = state.impetus[side];
    el.querySelector('[data-k="salus"]').textContent = state.salus[side];
    el.classList.toggle("active", !state.over && state.turn === side);
  }
  const choosing = !state.over && state.turn === "S" && state.spellPhase.S === "choosing";
  chooseWord.hidden = !choosing;
  passBtn.disabled = state.over || state.turn !== "S" || choosing;
}

const gameMenu = document.getElementById("game-menu");
document.getElementById("btn-new").addEventListener("click", () => {
  newGame();
  gameMenu.open = false;
});
document.addEventListener("click", (event) => {
  if (!gameMenu.contains(event.target)) gameMenu.open = false;
});
gameMenu.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && gameMenu.open) {
    gameMenu.open = false;
    gameMenu.querySelector("summary").focus();
  }
});
passBtn.addEventListener("click", () => {
  if (!state.over && state.turn === "S" && state.spellPhase.S !== "choosing") endTurn("S", null);
});
newWord.addEventListener("input", () => newWord.setCustomValidity(""));
chooseWord.addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.over || state.turn !== "S" || state.spellPhase.S !== "choosing") return;
  const word = newWord.value.trim().normalize("NFC").toUpperCase();
  if (!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u.test(word)) {
    newWord.setCustomValidity("Enter one word using Latin letters.");
    newWord.reportValidity();
    return;
  }
  startSpell("S", word, false);
  chooseWord.reset();
  render();
  say("Tua vice est. · Your turn.");
});

newGame();
