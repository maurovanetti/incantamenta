"use strict";

const SIZE = 7;
const CORPUSCULUM_GLYPH = "✦";
const TEMPORARY_LETTER_IMPETUS = 10;
const wordOrder = new Intl.Collator("la", { sensitivity: "base" });

const state = {
  grid: [], // Each locus holds "N", "S", or null; row 0 is North's home.
  turn: null,
  setup: true,
  blocked: false,
  selected: null,
  incantamenta: { N: null, S: null },
  pronouncedIndex: { N: -1, S: -1 },
  spellPhase: { N: "waiting", S: "choosing" },
  usedWords: [],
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
let startingAiWord = null;

function chooseAiWord() {
  const available = AI_WORDS.filter((word) =>
    !state.usedWords.some((used) => wordOrder.compare(word, used) === 0));
  return available.length ? available[Math.floor(Math.random() * available.length)] : null;
}

function newGame() {
  clearTimeout(aiTimer);
  state.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (let c = Math.floor(SIZE / 2) - 1; c <= Math.floor(SIZE / 2) + 1; c++) {
    state.grid[0][c] = "N";
    state.grid[SIZE - 1][c] = "S";
  }
  state.turn = null;
  state.setup = true;
  state.blocked = false;
  state.selected = null;
  state.incantamenta = { N: null, S: null };
  state.pronouncedIndex = { N: -1, S: -1 };
  state.spellPhase = { N: "waiting", S: "choosing" };
  state.usedWords = [];
  startingAiWord = chooseAiWord();
  chooseWord.reset();
  newWord.setCustomValidity("");
  state.impetus = { N: 0, S: 0 };
  state.salus = { N: 100, S: 100 };
  state.over = false;
  render();
  say("Choose your secret starting word. The AI has chosen its word.");
}

function startSpell(side, word) {
  state.incantamenta[side] = word;
  state.pronouncedIndex[side] = 0;
  state.spellPhase[side] = "pronouncing";
  state.usedWords.push(word);
  state.impetus[side] = 0;
}

function lettersFor(word) {
  return Array.from(word.matchAll(/\p{Script=Latin}\p{M}*/gu), (match) => match[0]);
}

function startTurn(side) {
  const word = state.incantamenta[side];
  if (word === null) {
    if (side === "N") {
      const word = chooseAiWord();
      if (word === null) {
        state.blocked = true;
        state.spellPhase.N = "blocked";
      } else {
        startSpell(side, word);
      }
    } else {
      state.spellPhase[side] = "choosing";
    }
  } else if (state.pronouncedIndex[side] === lettersFor(word).length - 1) {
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

function beginTurn() {
  startTurn(state.turn);
  render();
  if (state.blocked) {
    say("The AI has no unused words remaining. Start a new game to continue.");
    return;
  }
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
  beginTurn();
}

function onLocus(r, c) {
  if (state.over || state.setup || state.blocked || state.turn !== "S" || state.spellPhase.S === "choosing") return;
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
  if (state.over || state.setup || state.blocked || state.turn !== "N") return;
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
  turnIndicator.textContent = state.over ? "Game over" : state.setup ? "Choose starting words" :
    state.blocked ? "AI has no unused words" :
    state.turn === "S" ? "Your turn · South" : "AI's turn · North";
  turnIndicator.className = `turn-indicator ${state.over || state.setup || state.blocked ? "over" : state.turn === "N" ? "north" : "south"}`;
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
    const phaseMessage = state.setup ? "Starting words are secret until both are chosen." :
      state.spellPhase[side] === "blocked" ? "No unused AI words remain." :
      state.spellPhase[side] === "launched" ? "Spell launched; effects not yet defined." :
      state.spellPhase[side] === "choosing" ? "Choose a new word." : "";
    document.getElementById(side === "N" ? "spell-message-north" : "spell-message-south").textContent = phaseMessage;
    tiles.setAttribute("aria-label", word ?
      `${sideName} incantamentum: ${word}; ${progress}; each letter: +${TEMPORARY_LETTER_IMPETUS} Impetus (temporary)` :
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
  const choosing = !state.over && !state.blocked &&
    (state.setup || (state.turn === "S" && state.spellPhase.S === "choosing"));
  chooseWord.hidden = !choosing;
  chooseWord.querySelector("label").textContent = state.setup ? "Choose your secret starting word" : "Choose a Latin word";
  chooseWord.querySelector("button").textContent = state.setup ? "Choose word" : "Pronounce";
  passBtn.disabled = state.over || state.setup || state.blocked || state.turn !== "S" || choosing;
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
  if (!state.over && !state.setup && !state.blocked && state.turn === "S" && state.spellPhase.S !== "choosing") endTurn("S", null);
});
newWord.addEventListener("input", () => newWord.setCustomValidity(""));
chooseWord.addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.over || state.blocked || (!state.setup && (state.turn !== "S" || state.spellPhase.S !== "choosing"))) return;
  const word = newWord.value.trim().normalize("NFC").toUpperCase();
  if (!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u.test(word)) {
    newWord.setCustomValidity("Enter one word using Latin letters.");
    newWord.reportValidity();
    return;
  }
  if (state.setup && wordOrder.compare(word, startingAiWord) === 0) {
    startingAiWord = chooseAiWord();
    newWord.setCustomValidity("Both players chose the same word. Choose another starting word.");
    newWord.reportValidity();
    say("Both players chose the same word. Both must choose again.");
    return;
  }
  if (state.usedWords.some((used) => wordOrder.compare(word, used) === 0)) {
    newWord.setCustomValidity("This word has already been used in this game.");
    newWord.reportValidity();
    return;
  }
  if (state.setup) {
    state.incantamenta = { N: startingAiWord, S: word };
    state.usedWords.push(startingAiWord, word);
    state.spellPhase = { N: "pronouncing", S: "pronouncing" };
    state.turn = wordOrder.compare(word, startingAiWord) < 0 ? "S" : "N";
    state.setup = false;
    startingAiWord = null;
    chooseWord.reset();
    beginTurn();
    return;
  }
  startSpell("S", word);
  chooseWord.reset();
  render();
  say("Tua vice est. · Your turn.");
});

newGame();
