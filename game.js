"use strict";

const SIZE = 7;
const CORPUSCULUM_GLYPH = "✦";
const DEFAULT_LETTER_IMPETUS = 5;
const DIVIDER_VALUE_STEP = 10;
const AI_IMPETUS_SCORE_WEIGHT = 2.5; // Five Impetus is worth roughly one home-row corpusculum.
const AI_EMPTY_BOARD_PENALTY = 40;
const wordOrder = new Intl.Collator("la", { sensitivity: "base" });

const state = {
  grid: [], // Each locus holds "N", "S", or null; row 0 is North's home.
  aiVsAi: false,
  hotseat: false,
  turn: null,
  setup: true,
  blocked: false,
  pendingEffect: null,
  spawnSelection: false,
  currentBonus: 0,
  moveSelection: null,
  growthSelection: [],
  sequenceSelection: [],
  spellPath: [],
  spellOrigin: null,
  removing: [],
  removalKind: null,
  incantamenta: { N: null, S: null },
  pronouncedIndex: { N: -1, S: -1 },
  spellPhase: { N: "waiting", S: "choosing" },
  usedWords: [],
  log: [],
  grimoire: [],
  initialWordsLogged: false,
  launchWord: null,
  spellNumber: { N: 1, S: 1 },
  turnsPlayed: 0,
  impetus: { N: 0, S: 0 },
  salus: { N: 100, S: 100 },
  over: false,
  winner: null,
};

const boardEl = document.getElementById("board");
const passNotice = document.getElementById("pass-notice");
const spellNotices = {
  N: document.getElementById("spell-notice-north"),
  S: document.getElementById("spell-notice-south"),
};
const statusEl = document.getElementById("status");
const turnIndicator = document.getElementById("turn-indicator");
const passBtn = document.getElementById("btn-pass");
const redoBtn = document.getElementById("btn-redo");
const effectControls = document.getElementById("effect-controls");
const redoSpellBtn = document.getElementById("btn-redo-spell");
const launchSpellBtn = document.getElementById("btn-launch-spell");
const abortSpellBtn = document.getElementById("btn-abort-spell");
const spellControls = document.getElementById("spell-controls");
const chooseWord = document.getElementById("choose-word");
const newWord = document.getElementById("new-word");
const salusValues = document.querySelectorAll('[data-k="salus"]');
let aiTimer = null;
let removalTimer = null;
let startingAiWord = null;
let startingHumanWord = null;
let setupSide = "S";
let highlightViable = true;
let initialSalus = 100;

const boardDividers = document.querySelectorAll(".board-divider");
const boardGoals = {
  N: document.getElementById("north-goal"),
  S: document.getElementById("south-goal"),
};
boardDividers.forEach((divider, index) => {
  const multiplier = Math.min(index + 1, boardDividers.length - index);
  const label = divider.querySelector("span");
  const attacker = index < boardDividers.length / 2 ? "South" : "North";
  const defender = attacker === "South" ? "North" : "South";
  label.textContent = `-${DIVIDER_VALUE_STEP * multiplier}`;
  label.title = `Defensa subtracts ${DIVIDER_VALUE_STEP * multiplier} from ${attacker}'s Impetus when their foremost corpusculum is ${multiplier} ${multiplier === 1 ? "row" : "rows"} from ${defender}'s starting row.`;
  label.tabIndex = 0;
  label.setAttribute("aria-label", label.title);
});

const LETTER_REFERENCE = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "V", "X"];
const ALTERNATE_LETTERS = { C: "K", I: "J Y", S: "Z", V: "U W" };
const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BORDER = [
  ...Array.from({ length: SIZE }, (_, c) => ({ r: 0, c })),
  ...Array.from({ length: SIZE - 1 }, (_, i) => ({ r: i + 1, c: SIZE - 1 })),
  ...Array.from({ length: SIZE - 1 }, (_, i) => ({ r: SIZE - 1, c: SIZE - 2 - i })),
  ...Array.from({ length: SIZE - 2 }, (_, i) => ({ r: SIZE - 2 - i, c: 0 })),
];
const MOVE_EFFECTS = new Set(["G", "H", "L", "M", "N", "P", "Q", "S", "?"]);
const SEQUENCE_FIELDS = { B: ["first", "remove1", "remove2"], D: ["from1", "to1", "from2", "to2"] };
const DEFAULT_LETTER_DESCRIPTION = "Move one corpusculum one locus in any orthogonal direction.";
const LETTER_EFFECTS = {
  A: { impetus: 5, description: "Grow a campus twice, recalculating it each time, then remove a pre-existing corpusculum from it." },
  B: { impetus: 25, description: "Grow a campus once, then remove two pre-existing corpuscula from it." },
  C: { impetus: 5, description: "Remove an enemy corpusculum beside or behind one of yours." },
  D: { impetus: 5, description: "Move two distinct corpuscula one locus each in any orthogonal direction." },
  E: { impetus: 10, description: "With three in a row or column, add one perpendicular to the line." },
  F: { impetus: 15, description: "Clear a column containing more of your corpuscula than the enemy's." },
  G: { impetus: 15, description: "Jump a contiguous line of corpuscula to the first empty locus beyond it." },
  H: { impetus: 15, description: "Move a corpusculum to an empty locus beside or immediately beyond an enemy." },
  I: { impetus: 10, description: "Extend a line of two consecutive corpuscula by one at either end." },
  L: { impetus: 10, description: "Move one corpusculum forward, then sideways." },
  M: { impetus: 15, description: "Move one corpusculum one locus forward." },
  N: { impetus: 25, description: "Move one corpusculum at least two loci diagonally along an empty path." },
  O: { impetus: 20, description: "Add a corpusculum on an empty locus adjacent to exactly two of your own." },
  P: { impetus: 20, description: "Move a corpusculum along the board border in either direction without passing occupied loci." },
  Q: { impetus: 30, description: "Move a fully surrounded corpusculum to a locus next to another friendly campus." },
  R: { impetus: 5, description: "Shoot a corpusculum in any of eight directions, removing it and the first corpusculum hit." },
  S: { impetus: 10, description: "Move one corpusculum to the left or right of another from its original campus." },
  T: { impetus: -10, description: "Grow one corpusculum horizontally on both sides; grow two on both sides when possible." },
  V: { impetus: -10, description: "Sacrifice one corpusculum to fill all empty loci around it, including diagonals." },
  X: { impetus: 25, description: "Sacrifice a friendly campus to remove one enemy corpusculum without disconnecting others." },
};

function letterBase(letter) {
  return normalizeLetterSet(letter.normalize("NFD").replace(/\p{M}/gu, ""));
}

function hasDefinedEffect(letter) {
  return Object.hasOwn(LETTER_EFFECTS, letterBase(letter));
}

function letterDescription(letter) {
  return LETTER_EFFECTS[letterBase(letter)]?.description ?? DEFAULT_LETTER_DESCRIPTION;
}

function letterImpetus(letter) {
  return LETTER_EFFECTS[letterBase(letter)]?.impetus ?? DEFAULT_LETTER_IMPETUS;
}

function signedImpetus(value) {
  return value >= 0 ? `+${value}` : String(value);
}

function romanNumeral(number) {
  const numerals = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let result = "";
  for (const [value, numeral] of numerals) {
    while (number >= value) {
      result += numeral;
      number -= value;
    }
  }
  return result;
}

function addLetterTooltip(tile, letter, id) {
  tile.tabIndex = 0;
  tile.setAttribute("aria-describedby", id);
  const tooltip = document.createElement("span");
  tooltip.className = `letter-tooltip${hasDefinedEffect(letter) ? "" : " temporary"}`;
  tooltip.id = id;
  tooltip.setAttribute("role", "tooltip");
  tooltip.textContent = letterDescription(letter);
  tile.append(tooltip);
}

function buildLetterReference() {
  const reference = document.getElementById("letter-reference");
  reference.replaceChildren(...LETTER_REFERENCE.map((letter) => {
    const impetus = letterImpetus(letter);
    const row = document.createElement("div");
    row.className = "letter-reference-row";
    const bonus = document.createElement("span");
    bonus.className = `letter-bonus${impetus < 0 ? " negative" : ""}`;
    bonus.textContent = signedImpetus(impetus);
    bonus.setAttribute("aria-label", `${signedImpetus(impetus)} Impetus`);
    const tile = document.createElement("span");
    tile.className = `letter-tile${"AEIOV".includes(letter) ? " vowel" : ""}`;
    tile.textContent = letter;
    if (ALTERNATE_LETTERS[letter]) {
      const alternate = document.createElement("span");
      alternate.className = "alternate-letter";
      alternate.textContent = ALTERNATE_LETTERS[letter];
      tile.append(alternate);
    }
    const description = document.createElement("span");
    description.className = `letter-description${hasDefinedEffect(letter) ? "" : " temporary"}`;
    description.textContent = letterDescription(letter);
    addLetterTooltip(tile, letter, `letter-description-${letter}`);
    row.append(bonus, tile, description);
    return row;
  }));
}

buildLetterReference();

function logEvent(message) {
  state.log.push(message);
  const list = document.getElementById("game-log");
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 10;
  const item = document.createElement("li");
  item.textContent = message;
  list.append(item);
  if (nearBottom) list.scrollTop = list.scrollHeight;
}

function recordSpell(side, word, damage, status = damage === null ? "aborted" : "launched") {
  state.grimoire.push({ side, word, damage, status });
  const list = document.getElementById("grimoire");
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 10;
  const item = document.createElement("li");
  const outcome = status === "launched" ? `${damage} damage` : status;
  const mage = side === "N" ? "North" : "South";
  item.className = side === "N" ? "north" : "south";
  item.textContent = `${mage} · ${word} · ${outcome}`;
  item.setAttribute("aria-label", `${mage}: ${word}, ${outcome}`);
  list.append(item);
  if (nearBottom) list.scrollTop = list.scrollHeight;
  const count = state.grimoire.length;
  document.getElementById("spell-count").textContent = `${count} ${count === 1 ? "spell" : "spells"}`;
}

function logSide(side) {
  if (state.hotseat) return side === "S" ? "South" : "North";
  if (state.aiVsAi) return side === "S" ? "South AI" : "North AI";
  return side === "S" ? "Tu (South)" : "Hostis (North)";
}

function isAi(side) {
  return !state.hotseat && (side === "N" || (side === "S" && state.aiVsAi));
}

function logLocus({ r, c }) {
  return `row ${r + 1}, column ${c + 1}`;
}

function logCalculation(side) {
  const defense = defensa(side === "N" ? "S" : "N");
  const result = modifiedImpetus(side);
  return `${state.impetus[side]} - ${formatDefensa(defense)} = ${Number.isFinite(result) ? result : "-∞"}`;
}

function chooseAiWord() {
  const available = AI_WORDS.filter((word) =>
    !state.usedWords.some((used) => wordOrder.compare(normalizeLetterSet(word), normalizeLetterSet(used)) === 0));
  return available.length ? available[Math.floor(Math.random() * available.length)] : null;
}

function newGame(aiVsAi = false, hotseat = false) {
  clearTimeout(aiTimer);
  clearTimeout(removalTimer);
  if (Array.from(salusValues).includes(document.activeElement)) document.activeElement.blur();
  state.aiVsAi = aiVsAi;
  state.hotseat = hotseat;
  state.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (let c = Math.floor(SIZE / 2) - 1; c <= Math.floor(SIZE / 2) + 1; c++) {
    state.grid[0][c] = "N";
    state.grid[SIZE - 1][c] = "S";
  }
  state.turn = null;
  state.setup = true;
  state.blocked = false;
  state.pendingEffect = null;
  state.spawnSelection = false;
  state.currentBonus = 0;
  state.moveSelection = null;
  state.growthSelection = [];
  state.sequenceSelection = [];
  state.spellPath = [];
  state.spellOrigin = null;
  state.removing = [];
  state.removalKind = null;
  state.incantamenta = { N: null, S: null };
  state.pronouncedIndex = { N: -1, S: -1 };
  state.spellPhase = { N: "waiting", S: "choosing" };
  state.usedWords = [];
  state.log = [];
  state.grimoire = [];
  state.initialWordsLogged = false;
  state.launchWord = null;
  state.spellNumber = { N: 1, S: 1 };
  state.turnsPlayed = 0;
  document.getElementById("game-log").replaceChildren();
  document.getElementById("grimoire").replaceChildren();
  document.getElementById("spell-count").textContent = "0 spells";
  startingAiWord = null;
  startingHumanWord = null;
  setupSide = "S";
  chooseWord.reset();
  newWord.setCustomValidity("");
  state.impetus = { N: 0, S: 0 };
  state.salus = { N: initialSalus, S: initialSalus };
  state.over = false;
  state.winner = null;
  logEvent("New game started.");
  if (state.aiVsAi) {
    const northWord = chooseAiWord();
    if (northWord !== null) state.usedWords.push(northWord);
    const southWord = chooseAiWord();
    if (northWord === null || southWord === null) {
      state.setup = false;
      state.blocked = true;
      render();
      say("The AIs need two unused words to start a match.");
      return;
    }
    state.usedWords.push(southWord);
    state.incantamenta = { N: northWord, S: southWord };
    state.spellPhase = { N: "pronouncing", S: "pronouncing" };
    state.turn = wordOrder.compare(southWord, northWord) < 0 ? "S" : "N";
    state.setup = false;
    beginTurn();
    return;
  }
  if (!state.hotseat) startingAiWord = chooseAiWord();
  render();
  say(state.hotseat ? "South: choose your secret starting word." : "Choose your secret starting word. The AI has chosen its word.");
}

function startSpell(side, word) {
  state.incantamenta[side] = word;
  state.pronouncedIndex[side] = 0;
  state.spellPhase[side] = "pronouncing";
  state.usedWords.push(word);
  state.impetus[side] = 0;
  logEvent(`${logSide(side)} chose ${word}.`);
}

function setSalus(side, value) {
  if ((side !== "N" && side !== "S") || !Number.isFinite(value)) {
    throw new TypeError("Salus requires a valid side and a finite value.");
  }
  if (state.over) return;
  const previous = state.salus[side];
  state.salus[side] = Math.max(0, value);
  if (state.salus[side] !== previous) {
    logEvent(`${logSide(side)} Salus: ${previous} → ${state.salus[side]}.`);
  }
  if (state.salus[side] === 0) {
    state.over = true;
    state.winner = side === "S" ? "N" : "S";
    for (const player of ["N", "S"]) {
      if (state.incantamenta[player] !== null) {
        recordSpell(player, state.incantamenta[player], null, "incomplete");
      }
    }
    state.pendingEffect = null;
    state.spawnSelection = false;
    state.currentBonus = 0;
    state.moveSelection = null;
    state.growthSelection = [];
    state.sequenceSelection = [];
    state.spellPath = [];
    clearTimeout(aiTimer);
    clearTimeout(removalTimer);
    removeDetachedCampuses();
  }
  render();
  if (state.over) {
    logEvent(`${logSide(state.winner)} wins.`);
    say(state.aiVsAi || state.hotseat ? `${logSide(state.winner)} wins.` :
      state.winner === "S" ? "Victoria! · You win." : "Victus es. · The AI wins.");
  }
}

function lettersFor(word) {
  const normalized = normalizeLetterSet(word);
  return Array.from(normalized.matchAll(/\p{Script=Latin}\p{M}*/gu), (match) => match[0]);
}

function normalizeLetterSet(word) {
  return word
    .normalize("NFD")
    .toUpperCase()
    .replace(/[K]/gu, "C")
    .replace(/[JY]/gu, "I")
    .replace(/[Z]/gu, "S")
    .replace(/[UW]/gu, "V")
    .normalize("NFC");
}

function startTurn(side) {
  const word = state.incantamenta[side];
  if (word === null) {
    if (isAi(side)) {
      const word = chooseAiWord();
      if (word === null) {
        state.blocked = true;
        state.spellPhase[side] = "blocked";
        logEvent(`${logSide(side)} has no unused words; the game is blocked.`);
      } else {
        startSpell(side, word);
      }
    } else {
      state.spellPhase[side] = "choosing";
    }
  } else if (state.pronouncedIndex[side] === lettersFor(word).length - 1) {
    state.launchWord = word;
    state.incantamenta[side] = null;
    state.pronouncedIndex[side] = -1;
    state.spellPhase[side] = "launched";
  } else {
    state.pronouncedIndex[side]++;
  }
}

function activateLetter(side) {
  const word = state.incantamenta[side];
  const index = state.pronouncedIndex[side];
  const letter = word !== null && index >= 0 ? lettersFor(word)[index] : "";
  state.pendingEffect = letter ? (hasDefinedEffect(letter) ? letterBase(letter) : "?") : null;
  state.spawnSelection = false;
  state.currentBonus = letter ? letterImpetus(letter) : 0;
  if (letter) {
    const bonus = state.currentBonus;
    state.impetus[side] += bonus;
    logEvent(`${logSide(side)} pronounced ${letter}: ${signedImpetus(bonus)} Impetus (total ${state.impetus[side]}).`);
  }
  state.moveSelection = null;
  state.growthSelection = [];
  state.sequenceSelection = [];
}

function emptyLocus(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE && state.grid[r][c] === null;
}

function defensa(side) {
  const opponent = side === "N" ? "S" : "N";
  for (let distance = 0; distance <= Math.floor(SIZE / 2); distance++) {
    const row = side === "N" ? distance : SIZE - 1 - distance;
    if (state.grid[row].includes(opponent)) return distance * DIVIDER_VALUE_STEP;
  }
  return Infinity;
}

function formatDefensa(value) {
  return Number.isFinite(value) ? String(value) : "∞";
}

function campusAt(r, c, visited = new Set(), grid = state.grid) {
  const side = grid[r][c];
  const campus = [{ r, c }];
  visited.add(`${r},${c}`);
  for (let i = 0; i < campus.length; i++) {
    const locus = campus[i];
    for (const [dr, dc] of DIRECTIONS) {
      const nr = locus.r + dr, nc = locus.c + dc;
      const key = `${nr},${nc}`;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE &&
          grid[nr][nc] === side && !visited.has(key)) {
        visited.add(key);
        campus.push({ r: nr, c: nc });
      }
    }
  }
  return campus;
}

function placementTargets(side, effect) {
  const targets = new Set();
  const add = (r, c) => {
    if (emptyLocus(r, c)) targets.add(`${r},${c}`);
  };
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (effect === "O") {
        if (DIRECTIONS.filter(([dr, dc]) => state.grid[r + dr]?.[c + dc] === side).length === 2) add(r, c);
      } else if (state.grid[r][c] === side) {
        for (const [dr, dc] of [[1, 0], [0, 1]]) {
          if (state.grid[r + dr]?.[c + dc] !== side) continue;
          if (effect === "I") {
            add(r - dr, c - dc);
            add(r + 2 * dr, c + 2 * dc);
          } else if (effect === "E" && state.grid[r + 2 * dr]?.[c + 2 * dc] === side) {
            for (let i = 0; i < 3; i++) {
              for (const [nr, nc] of [[-dc, dr], [dc, -dr]]) {
                add(r + i * dr + nr, c + i * dc + nc);
              }
            }
          }
        }
      }
    }
  }
  return targets;
}

function sTargets(from) {
  const targets = new Set();
  for (const locus of campusAt(from.r, from.c)) {
    if (locus.r === from.r && locus.c === from.c) continue;
    for (const dc of [-1, 1]) {
      const r = locus.r, c = locus.c + dc;
      if (emptyLocus(r, c)) targets.add(`${r},${c}`);
    }
  }
  return targets;
}

function hTargets(side) {
  const targets = new Set();
  const opponent = side === "N" ? "S" : "N";
  const forward = side === "N" ? 1 : -1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.grid[r][c] !== opponent) continue;
      for (const [dr, dc] of [[forward, 0], [0, -1], [0, 1]]) {
        if (emptyLocus(r + dr, c + dc)) targets.add(`${r + dr},${c + dc}`);
      }
    }
  }
  return targets;
}

function growthNeighbors(grid, campus) {
  const targets = new Set();
  for (const { r, c } of campus) {
    for (const [dr, dc] of DIRECTIONS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && grid[nr][nc] === null) {
        targets.add(`${nr},${nc}`);
      }
    }
  }
  return targets;
}

function growthActions(side) {
  const initialCampus = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.grid[r][c] === side) initialCampus.push({ r, c });
    }
  }
  const actions = [];
  for (const key of growthNeighbors(state.grid, initialCampus)) {
    const [r, c] = key.split(",").map(Number);
    const first = { r, c };
    const afterFirst = state.grid.map((row) => row.slice());
    afterFirst[r][c] = side;
    const campus = campusAt(r, c, new Set(), afterFirst);
    for (const secondKey of growthNeighbors(afterFirst, campus)) {
      const [sr, sc] = secondKey.split(",").map(Number);
      const second = { r: sr, c: sc };
      const afterSecond = afterFirst.map((row) => row.slice());
      afterSecond[sr][sc] = side;
      for (const remove of campusAt(sr, sc, new Set(), afterSecond)) {
        if (state.grid[remove.r][remove.c] === side) {
          actions.push({ type: "grow", first, second, remove });
        }
      }
    }
  }
  return actions;
}

function pruningActions(side) {
  const friendly = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.grid[r][c] === side) friendly.push({ r, c });
    }
  }
  const actions = [];
  for (const key of growthNeighbors(state.grid, friendly)) {
    const [r, c] = key.split(",").map(Number);
    const grown = state.grid.map((row) => row.slice());
    grown[r][c] = side;
    const originals = campusAt(r, c, new Set(), grown).filter((point) => state.grid[point.r][point.c] === side);
    for (const remove1 of originals) {
      for (const remove2 of originals) {
        if (remove1 !== remove2) actions.push({ type: "prune", first: { r, c }, remove1, remove2 });
      }
    }
  }
  return actions;
}

function doubleMoveActions(side) {
  const actions = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.grid[r][c] !== side) continue;
      for (const [dr, dc] of DIRECTIONS) {
        const tr = r + dr, tc = c + dc;
        if (!emptyLocus(tr, tc)) continue;
        const afterFirst = state.grid.map((row) => row.slice());
        afterFirst[r][c] = null;
        afterFirst[tr][tc] = side;
        for (let sr = 0; sr < SIZE; sr++) {
          for (let sc = 0; sc < SIZE; sc++) {
            if (state.grid[sr][sc] !== side || (sr === r && sc === c)) continue;
            for (const [dr2, dc2] of DIRECTIONS) {
              const nr = sr + dr2, nc = sc + dc2;
              if (afterFirst[nr]?.[nc] === null) {
                actions.push({ type: "double-move", from1: { r, c }, to1: { r: tr, c: tc },
                  from2: { r: sr, c: sc }, to2: { r: nr, c: nc } });
              }
            }
          }
        }
      }
    }
  }
  return actions;
}

function emptySurroundingLoci(grid, from) {
  const targets = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr || dc) && grid[from.r + dr]?.[from.c + dc] === null) {
        targets.push({ r: from.r + dr, c: from.c + dc });
      }
    }
  }
  return targets;
}

function radiateActions(side) {
  return state.grid.flatMap((row, r) => row.flatMap((piece, c) =>
    piece === side ? [{ type: "radiate", from: { r, c } }] : []));
}

function sequenceFields(effect) {
  return SEQUENCE_FIELDS[effect] || [];
}

function matchingSequenceActions(actions, effect, selection) {
  const fields = sequenceFields(effect);
  const type = effect === "B" ? "prune" : "double-move";
  return actions.filter((action) => action.type === type &&
    selection.every((point, i) => point.r === action[fields[i]].r && point.c === action[fields[i]].c));
}

function findDetachedCampuses(grid = state.grid) {
  const visited = new Set();
  const detached = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const side = grid[r][c];
      const key = `${r},${c}`;
      if (!side || visited.has(key)) continue;
      const campus = campusAt(r, c, visited, grid);
      const anchored = campus.some((locus) => locus.r === (side === "N" ? 0 : SIZE - 1));
      if (!anchored) detached.push(...campus);
    }
  }
  return detached;
}

function resolveDetachedCampuses(grid = state.grid, deferRemoval = false) {
  const removed = [];
  const swapped = [];
  const original = grid.map((row) => row.slice());
  const detached = new Set(findDetachedCampuses(original).map(({ r, c }) => `${r},${c}`));
  const visited = new Set();
  for (const key of detached) {
    if (visited.has(key)) continue;
    const [r, c] = key.split(",").map(Number);
    const side = original[r][c];
    const campus = campusAt(r, c, visited, original);
    const enemy = side === "N" ? "S" : "N";
    const adjacentEnemy = campus.some(({ r: cr, c: cc }) =>
      DIRECTIONS.some(([dr, dc]) => original[cr + dr]?.[cc + dc] === enemy));
    for (const point of campus) {
      if (!detached.has(`${point.r},${point.c}`)) continue;
      if (adjacentEnemy) {
        grid[point.r][point.c] = enemy;
        swapped.push({ ...point, from: side, to: enemy });
      } else {
        removed.push(point);
        if (!deferRemoval) grid[point.r][point.c] = null;
      }
    }
  }
  return { removed, swapped };
}

function removeDetachedCampuses() {
  if (state.removing.length) {
    for (const side of ["N", "S"]) {
      const loci = state.removing.filter(({ r, c }) => state.grid[r][c] === side);
      if (loci.length) {
        const cause = state.removalKind === "spell" ? "Spell path and explosion" :
          state.removalKind === "shot" ? "Shot" : "Unanchored campi";
        logEvent(`${cause} removed ${logSide(side)} corpuscula at ${loci.map(logLocus).join("; ")}.`);
      }
    }
  }
  for (const { r, c } of state.removing) state.grid[r][c] = null;
  state.removing = [];
  state.removalKind = null;
  state.spellOrigin = null;
}

function modifiedImpetus(side) {
  return state.impetus[side] - defensa(side === "N" ? "S" : "N");
}

function foremostRow(side) {
  const rows = side === "N" ? [...Array(SIZE).keys()].reverse() : [...Array(SIZE).keys()];
  return rows.find((r) => state.grid[r].includes(side));
}

function shortestSpellPath(side, path = []) {
  const targetRow = foremostRow(side);
  if (targetRow === undefined) return null;
  const visited = new Set(path.map(({ r, c }) => `${r},${c}`));
  const home = side === "N" ? 0 : SIZE - 1;
  const queue = path.length ? [[path[path.length - 1]]] :
    state.grid[home].flatMap((piece, c) => piece === side ? [[{ r: home, c }]] : []);
  for (const route of queue) visited.add(`${route[0].r},${route[0].c}`);
  for (let i = 0; i < queue.length; i++) {
    const route = queue[i], last = route[route.length - 1];
    if (last.r === targetRow) return path.length ? route.slice(1) : route;
    for (const [dr, dc] of DIRECTIONS) {
      const r = last.r + dr, c = last.c + dc, key = `${r},${c}`;
      if (state.grid[r]?.[c] === side && !visited.has(key)) {
        visited.add(key);
        queue.push([...route, { r, c }]);
      }
    }
  }
  return null;
}

function spellActions(side) {
  if (modifiedImpetus(side) <= 0) return [{ type: "abort-spell" }];
  const path = state.spellPath;
  const last = path[path.length - 1];
  const actions = path.length ? [{ type: "cancel-spell" }] : [];
  if (last && last.r === foremostRow(side)) {
    actions.push({ type: "launch-spell" });
    return actions;
  }
  const candidates = last ? DIRECTIONS.map(([dr, dc]) => ({ r: last.r + dr, c: last.c + dc })) :
    state.grid[side === "N" ? 0 : SIZE - 1].map((_, c) => ({ r: side === "N" ? 0 : SIZE - 1, c }));
  for (const candidate of candidates) {
    if (state.grid[candidate.r]?.[candidate.c] !== side ||
        path.some(({ r, c }) => r === candidate.r && c === candidate.c)) continue;
    if (shortestSpellPath(side, [...path, candidate]) !== null) {
      actions.push({ type: "spell-select", to: candidate });
    }
  }
  return actions;
}

function launchSpell(side) {
  const damage = modifiedImpetus(side);
  const defender = side === "N" ? "S" : "N";
  const origin = state.spellPath[state.spellPath.length - 1];
  state.spellNumber[side]++;
  recordSpell(side, state.launchWord || "a spell", damage);
  logEvent(`${logSide(side)} launched ${state.launchWord || "a spell"}: Impetus ${logCalculation(side)}. Path: ${state.spellPath.map(logLocus).join(" → ")}. Explosion: ${logLocus(origin)}.`);
  state.removing = state.spellPath.slice();
  for (const [dr, dc] of DIRECTIONS) {
    const r = origin.r + dr, c = origin.c + dc;
    if (state.grid[r]?.[c] && !state.removing.some((locus) => locus.r === r && locus.c === c)) {
      state.removing.push({ r, c });
    }
  }
  state.spellOrigin = origin;
  state.removalKind = "spell";
  state.spellPath = [];
  render();
  say("The spell is unleashed!");
  removalTimer = setTimeout(() => {
    removeDetachedCampuses();
    state.removing = findDetachedCampuses();
    const finish = () => {
      removeDetachedCampuses();
      state.impetus[side] = 0;
      state.spellPhase[side] = "waiting";
      logEvent(`${logSide(side)} Impetus reset to 0.`);
      setSalus(defender, state.salus[defender] - damage);
      if (!state.over) {
        endTurn(side);
      } else {
        state.turnsPlayed++;
        render();
      }
    };
    if (state.removing.length) {
      state.removalKind = "detached";
      render();
      removalTimer = setTimeout(finish, 400);
    } else {
      finish();
    }
  }, 900);
}

function completeMove(side, from, to) {
  logEvent(`${logSide(side)} moved a corpusculum from ${logLocus(from)} to ${logLocus(to)}.`);
  state.grid[to.r][to.c] = state.grid[from.r][from.c];
  state.grid[from.r][from.c] = null;
  finishBoardChange(side);
}

function finishBoardChange(side) {
  state.pendingEffect = null;
  state.moveSelection = null;
  state.growthSelection = [];
  state.sequenceSelection = [];
  const { removed, swapped } = resolveDetachedCampuses(state.grid, true);
  for (const point of swapped) {
    logEvent(`${logSide(point.from)} corpusculum at ${logLocus(point)} was captured by ${logSide(point.to)} because it became unanchored beside an enemy campus.`);
  }
  state.removing = removed;
  state.removalKind = state.removing.length ? "detached" : null;
  if (!state.removing.length) {
    endTurn(side);
    return;
  }
  render();
  say("Unanchored campi vanish.");
  removalTimer = setTimeout(() => {
    removeDetachedCampuses();
    endTurn(side);
  }, 400);
}

function legalActions(side) {
  if ((side !== "N" && side !== "S") || state.over || state.setup || state.blocked ||
      state.removing.length || state.turn !== side || state.spellPhase[side] === "choosing") return [];
  if (state.spellPhase[side] === "launched") return spellActions(side);
  if (!state.pendingEffect) return [];
  const home = side === "N" ? 0 : SIZE - 1;
  const actions = state.grid[home].flatMap((piece, c) =>
    piece === null ? [{ type: "spawn", to: { r: home, c } }] : []);
  if (!actions.length) actions.push({ type: "pass" });
  if (state.spawnSelection) return actions;
  const effect = state.pendingEffect;
  if (effect === "A") return actions.concat(growthActions(side));
  if (effect === "B") return actions.concat(pruningActions(side));
  if (effect === "D") return actions.concat(doubleMoveActions(side));
  if (effect === "T") {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.grid[r][c] !== side) continue;
        if (emptyLocus(r, c - 1) && emptyLocus(r, c + 1)) {
          const additions = [
            { r, c: c - 1 },
            { r, c: c + 1 },
          ];
          if (emptyLocus(r, c - 2) && emptyLocus(r, c + 2)) {
            additions.unshift({ r, c: c - 2 });
            additions.push({ r, c: c + 2 });
          }
          actions.push({ type: "grow-t", center: { r, c }, additions });
        }
      }
    }
    return actions;
  }
  if (effect === "V") return actions.concat(radiateActions(side));
  if (effect === "R") {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.grid[r][c] !== side) continue;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            let nr = r + dr, nc = c + dc;
            while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
              if (state.grid[nr][nc]) {
                actions.push({ type: "shoot", from: { r, c }, to: { r: nr, c: nc } });
                break;
              }
              nr += dr;
              nc += dc;
            }
          }
        }
      }
    }
    return actions;
  }
  if (effect === "F") {
    const opponent = side === "N" ? "S" : "N";
    for (let c = 0; c < SIZE; c++) {
      let friendly = 0, enemy = 0;
      for (let r = 0; r < SIZE; r++) {
        if (state.grid[r][c] === side) friendly++;
        if (state.grid[r][c] === opponent) enemy++;
      }
      if (friendly > enemy) actions.push({ type: "clear-column", column: c });
    }
    return actions;
  }
  if (effect === "X") {
    const opponent = side === "N" ? "S" : "N";
    const visited = new Set();
    const campi = [];
    const targets = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.grid[r][c] === side && !visited.has(`${r},${c}`)) {
          campi.push(campusAt(r, c, visited)[0]);
        } else if (state.grid[r][c] === opponent) {
          const after = state.grid.map((row) => row.slice());
          after[r][c] = null;
          if (!findDetachedCampuses(after).some((point) => after[point.r][point.c] === opponent)) {
            targets.push({ r, c });
          }
        }
      }
    }
    for (const from of campi) {
      for (const to of targets) actions.push({ type: "sacrifice", from, to });
    }
    return actions;
  }
  if (effect === "C") {
    const opponent = side === "N" ? "S" : "N";
    const targets = new Set();
    const behind = side === "N" ? -1 : 1;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.grid[r][c] !== side) continue;
        for (const [dr, dc] of [[0, -1], [0, 1], [behind, 0]]) {
          if (state.grid[r + dr]?.[c + dc] === opponent) targets.add(`${r + dr},${c + dc}`);
        }
      }
    }
    for (const key of targets) {
      const [r, c] = key.split(",").map(Number);
      actions.push({ type: "capture", to: { r, c } });
    }
    return actions;
  }
  if (MOVE_EFFECTS.has(effect)) {
    const forward = side === "N" ? 1 : -1;
    const hDestinations = effect === "H" ? hTargets(side) : null;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.grid[r][c] !== side) continue;
        const from = { r, c };
        if ((effect === "L" || effect === "M") && emptyLocus(r + forward, c)) {
          if (effect === "M") {
            actions.push({ type: "move", from, to: { r: r + forward, c } });
          } else {
            for (const dc of [-1, 1]) {
              if (emptyLocus(r + forward, c + dc)) {
                actions.push({ type: "move", from, to: { r: r + forward, c: c + dc } });
              }
            }
          }
        } else if (effect === "?") {
          for (const [dr, dc] of DIRECTIONS) {
            if (emptyLocus(r + dr, c + dc)) {
              actions.push({ type: "move", from, to: { r: r + dr, c: c + dc } });
            }
          }
        } else if (effect === "G") {
          for (const dr of [-1, 0, 1]) {
            for (const dc of [-1, 0, 1]) {
              if (!dr && !dc) continue;
              let nr = r + dr, nc = c + dc;
              if (!state.grid[nr]?.[nc]) continue;
              while (state.grid[nr]?.[nc]) {
                nr += dr;
                nc += dc;
              }
              if (emptyLocus(nr, nc)) actions.push({ type: "move", from, to: { r: nr, c: nc } });
            }
          }
        } else if (effect === "H") {
          for (const target of hDestinations) {
            const [tr, tc] = target.split(",").map(Number);
            actions.push({ type: "move", from, to: { r: tr, c: tc } });
          }
        } else if (effect === "P") {
          const index = BORDER.findIndex((point) => point.r === r && point.c === c);
          if (index < 0) continue;
          const targets = new Set();
          for (const step of [-1, 1]) {
            for (let distance = 1; distance < BORDER.length; distance++) {
              const target = BORDER[(index + step * distance + BORDER.length) % BORDER.length];
              if (state.grid[target.r][target.c]) break;
              const key = `${target.r},${target.c}`;
              if (!targets.has(key)) {
                targets.add(key);
                actions.push({ type: "move", from, to: target });
              }
            }
          }
        } else if (effect === "N") {
          for (const dr of [-1, 1]) {
            for (const dc of [-1, 1]) {
              for (let distance = 1; emptyLocus(r + distance * dr, c + distance * dc); distance++) {
                if (distance >= 2) {
                  actions.push({ type: "move", from, to: { r: r + distance * dr, c: c + distance * dc } });
                }
              }
            }
          }
        } else if (effect === "Q") {
          const enclosed = DIRECTIONS.every(([dr, dc]) => {
            const nr = r + dr, nc = c + dc;
            return nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || state.grid[nr][nc] === side;
          });
          if (!enclosed) continue;
          const ownCampus = new Set(campusAt(r, c).map((point) => `${point.r},${point.c}`));
          const others = [];
          for (let sr = 0; sr < SIZE; sr++) {
            for (let sc = 0; sc < SIZE; sc++) {
              if (state.grid[sr][sc] === side && !ownCampus.has(`${sr},${sc}`)) others.push({ r: sr, c: sc });
            }
          }
          for (const key of growthNeighbors(state.grid, others)) {
            const [tr, tc] = key.split(",").map(Number);
            actions.push({ type: "move", from, to: { r: tr, c: tc } });
          }
        } else if (effect === "S") {
          for (const target of sTargets(from)) {
            const [tr, tc] = target.split(",").map(Number);
            actions.push({ type: "move", from, to: { r: tr, c: tc } });
          }
        }
      }
    }
  } else if (effect) {
    for (const target of placementTargets(side, effect)) {
      const [r, c] = target.split(",").map(Number);
      actions.push({ type: "place", to: { r, c } });
    }
  }
  return actions;
}

function executeAction(side, action) {
  if (!action || typeof action !== "object") return false;
  const sameLocus = (a, b) => a && b && a.r === b.r && a.c === b.c;
  const legal = legalActions(side).find((candidate) =>
    candidate.type === action.type &&
    (candidate.type !== "clear-column" || candidate.column === action.column) &&
    (!candidate.to || sameLocus(candidate.to, action.to)) &&
    (!["move", "sacrifice", "shoot", "radiate"].includes(candidate.type) || sameLocus(candidate.from, action.from)) &&
    (candidate.type !== "grow" || (sameLocus(candidate.first, action.first) &&
      sameLocus(candidate.second, action.second) && sameLocus(candidate.remove, action.remove))) &&
    (candidate.type !== "grow-t" || (sameLocus(candidate.center, action.center) &&
      candidate.additions?.length === action.additions?.length &&
      candidate.additions.every((point, i) => sameLocus(point, action.additions[i])))) &&
    (candidate.type !== "prune" || sequenceFields("B").every((field) => sameLocus(candidate[field], action[field]))) &&
    (candidate.type !== "double-move" || sequenceFields("D").every((field) => sameLocus(candidate[field], action[field]))));
  if (!legal) return false;
  if (legal.type === "spell-select") {
    state.spellPath.push(legal.to);
    render();
    if (!isAi(side)) say("Select the next highlighted corpusculum, or launch when the path is complete.");
  } else if (legal.type === "cancel-spell") {
    state.spellPath = [];
    logEvent(`${logSide(side)} restarted the spell path.`);
    render();
    say("Select a corpusculum on your first row to trace a spell path.");
  } else if (legal.type === "launch-spell") {
    launchSpell(side);
  } else if (legal.type === "abort-spell") {
    logEvent(`${logSide(side)} aborted ${state.launchWord || "a spell"}: Impetus ${logCalculation(side)} is not positive; Impetus reset to 0.`);
    recordSpell(side, state.launchWord || "a spell", null);
    state.spellNumber[side]++;
    state.impetus[side] = 0;
    state.spellPhase[side] = "waiting";
    endTurn(side);
  } else if (legal.type === "spawn" || legal.type === "pass") {
    state.impetus[side] -= state.currentBonus;
    logEvent(state.currentBonus < 0 ?
      `${logSide(side)} avoided the ${-state.currentBonus} Impetus penalty from the current letter.` :
      `${logSide(side)} forfeited ${state.currentBonus} Impetus from the current letter.`);
    if (legal.type === "spawn") {
      state.grid[legal.to.r][legal.to.c] = side;
      logEvent(`${logSide(side)} spawned a corpusculum at ${logLocus(legal.to)}.`);
    } else {
      logEvent(`${logSide(side)} passed because the starting row is full.`);
    }
    endTurn(side);
  } else if (legal.type === "move") {
    completeMove(side, legal.from, legal.to);
  } else if (legal.type === "grow") {
    state.grid[legal.first.r][legal.first.c] = side;
    state.grid[legal.second.r][legal.second.c] = side;
    state.grid[legal.remove.r][legal.remove.c] = null;
    logEvent(`${logSide(side)} grew a campus at ${logLocus(legal.first)} and ${logLocus(legal.second)}, then removed a corpusculum at ${logLocus(legal.remove)}.`);
    finishBoardChange(side);
  } else if (legal.type === "capture") {
    state.grid[legal.to.r][legal.to.c] = null;
    logEvent(`${logSide(side)} removed an enemy corpusculum at ${logLocus(legal.to)}.`);
    finishBoardChange(side);
  } else if (legal.type === "shoot") {
    const targetSide = state.grid[legal.to.r][legal.to.c];
    logEvent(`${logSide(side)} shot a corpusculum from ${logLocus(legal.from)}, removing it and ${logSide(targetSide)} at ${logLocus(legal.to)}.`);
    state.pendingEffect = null;
    state.moveSelection = null;
    state.removing = [legal.from, legal.to];
    state.removalKind = "shot";
    render();
    say("The shot explodes!");
    removalTimer = setTimeout(() => {
      removeDetachedCampuses();
      finishBoardChange(side);
    }, 900);
  } else if (legal.type === "clear-column") {
    const removed = [];
    for (let r = 0; r < SIZE; r++) {
      if (state.grid[r][legal.column]) {
        removed.push(`${logSide(state.grid[r][legal.column])} at ${logLocus({ r, c: legal.column })}`);
        state.grid[r][legal.column] = null;
      }
    }
    logEvent(`${logSide(side)} cleared column ${legal.column + 1}, removing ${removed.join("; ")}.`);
    finishBoardChange(side);
  } else if (legal.type === "sacrifice") {
    const campus = campusAt(legal.from.r, legal.from.c);
    for (const { r, c } of campus) state.grid[r][c] = null;
    state.grid[legal.to.r][legal.to.c] = null;
    logEvent(`${logSide(side)} sacrificed a campus at ${campus.map(logLocus).join("; ")} to remove an enemy corpusculum at ${logLocus(legal.to)}.`);
    finishBoardChange(side);
  } else if (legal.type === "prune") {
    state.grid[legal.first.r][legal.first.c] = side;
    state.grid[legal.remove1.r][legal.remove1.c] = null;
    state.grid[legal.remove2.r][legal.remove2.c] = null;
    logEvent(`${logSide(side)} grew a campus at ${logLocus(legal.first)}, then removed corpuscula at ${logLocus(legal.remove1)} and ${logLocus(legal.remove2)}.`);
    finishBoardChange(side);
  } else if (legal.type === "grow-t") {
    for (const point of legal.additions) state.grid[point.r][point.c] = side;
    logEvent(`${logSide(side)} grew ${legal.additions.length} corpuscula automatically beside ${logLocus(legal.center)}.`);
    finishBoardChange(side);
  } else if (legal.type === "double-move") {
    state.grid[legal.from1.r][legal.from1.c] = null;
    state.grid[legal.to1.r][legal.to1.c] = side;
    state.grid[legal.from2.r][legal.from2.c] = null;
    state.grid[legal.to2.r][legal.to2.c] = side;
    logEvent(`${logSide(side)} moved corpuscula from ${logLocus(legal.from1)} to ${logLocus(legal.to1)} and from ${logLocus(legal.from2)} to ${logLocus(legal.to2)}.`);
    finishBoardChange(side);
  } else if (legal.type === "radiate") {
    const targets = emptySurroundingLoci(state.grid, legal.from);
    state.grid[legal.from.r][legal.from.c] = null;
    for (const { r, c } of targets) state.grid[r][c] = side;
    logEvent(`${logSide(side)} sacrificed a corpusculum at ${logLocus(legal.from)} and filled ${targets.length ? targets.map(logLocus).join("; ") : "no surrounding loci"}.`);
    finishBoardChange(side);
  } else {
    state.grid[legal.to.r][legal.to.c] = side;
    logEvent(`${logSide(side)} placed a corpusculum at ${logLocus(legal.to)}.`);
    endTurn(side);
  }
  return true;
}

function positionAfterAction(grid, side, action) {
  const result = grid.map((row) => row.slice());
  if (action.type === "move") {
    result[action.from.r][action.from.c] = null;
    result[action.to.r][action.to.c] = side;
    resolveDetachedCampuses(result);
  } else if (action.type === "place" || action.type === "spawn") {
    result[action.to.r][action.to.c] = side;
  } else if (action.type === "grow") {
    result[action.first.r][action.first.c] = side;
    result[action.second.r][action.second.c] = side;
    result[action.remove.r][action.remove.c] = null;
    resolveDetachedCampuses(result);
  } else if (action.type === "grow-t") {
    for (const point of action.additions) result[point.r][point.c] = side;
    resolveDetachedCampuses(result);
  } else if (action.type === "capture" || action.type === "shoot" || action.type === "clear-column" || action.type === "sacrifice" || action.type === "prune" || action.type === "double-move" || action.type === "radiate") {
    if (action.type === "capture") {
      result[action.to.r][action.to.c] = null;
    } else if (action.type === "shoot") {
      result[action.from.r][action.from.c] = null;
      result[action.to.r][action.to.c] = null;
    } else if (action.type === "clear-column") {
      for (const row of result) row[action.column] = null;
    } else if (action.type === "sacrifice") {
      for (const { r, c } of campusAt(action.from.r, action.from.c, new Set(), result)) result[r][c] = null;
      result[action.to.r][action.to.c] = null;
    } else if (action.type === "prune") {
      result[action.first.r][action.first.c] = side;
      result[action.remove1.r][action.remove1.c] = null;
      result[action.remove2.r][action.remove2.c] = null;
    } else if (action.type === "radiate") {
      const targets = emptySurroundingLoci(result, action.from);
      result[action.from.r][action.from.c] = null;
      for (const { r, c } of targets) result[r][c] = side;
    } else {
      result[action.from1.r][action.from1.c] = null;
      result[action.to1.r][action.to1.c] = side;
      result[action.from2.r][action.from2.c] = null;
      result[action.to2.r][action.to2.c] = side;
    }
    resolveDetachedCampuses(result);
  }
  return result;
}

function positionQuality(grid, side) {
  const opponent = side === "N" ? "S" : "N";
  const progress = (r, player) => player === "N" ? r : SIZE - 1 - r;
  const opponentAdvance = Array(SIZE).fill(0);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === opponent) {
        opponentAdvance[c] = Math.max(opponentAdvance[c], progress(r, opponent));
      }
    }
  }
  let score = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== side) continue;
      const advance = progress(r, side);
      const threat = opponentAdvance[c] / (SIZE - 1);
      const attack = 3 * (advance / (SIZE - 1)) ** 2 * (1 - threat);
      const defense = 2 * threat;
      score += 12 + advance + attack + defense;
    }
  }
  return score;
}

function chooseAiAction(actions, side = "N") {
  const opponent = side === "N" ? "S" : "N";
  if (state.spellPhase[side] === "launched") {
    const finished = actions.find((action) => action.type === "abort-spell" || action.type === "launch-spell");
    if (finished) return finished;
    const next = shortestSpellPath(side, state.spellPath)?.[0];
    return actions.find((action) => action.type === "spell-select" && action.to.r === next?.r && action.to.c === next?.c) || null;
  }
  let bestScore = -Infinity;
  let best = [];
  for (const action of actions) {
    const position = positionAfterAction(state.grid, side, action);
    const score = positionQuality(position, side) -
      (["C", "F", "R", "X"].includes(state.pendingEffect) ? positionQuality(position, opponent) : 0) -
      (["spawn", "pass"].includes(action.type) ? state.currentBonus * AI_IMPETUS_SCORE_WEIGHT : 0) -
      (position.some((row) => row.includes(side)) ? 0 : AI_EMPTY_BOARD_PENALTY);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = [action];
    } else if (Math.abs(score - bestScore) < 1e-9) {
      best.push(action);
    }
  }
  const effects = best.filter((action) => action.type !== "pass" && action.type !== "spawn");
  const choices = effects.length ? effects : best;
  return choices.length ? choices[Math.floor(Math.random() * choices.length)] : null;
}

function effectPrompt() {
  if (state.pendingEffect === "A") return "A: select an empty locus next to a campus, then grow it again and remove a pre-existing corpusculum.";
  if (state.pendingEffect === "B") return "B: grow a campus once, then select two pre-existing corpuscula in it to remove.";
  if (state.pendingEffect === "C") return "C: select a highlighted enemy corpusculum beside or behind one of yours.";
  if (state.pendingEffect === "D") return "D: select and move two distinct corpuscula one locus each.";
  if (state.pendingEffect === "F") return "F: select a column with more of your corpuscula than the enemy's.";
  if (state.pendingEffect === "G") return "G: select a corpusculum, then jump a contiguous line to the first empty locus beyond it.";
  if (state.pendingEffect === "H") return "H: select a corpusculum, then an empty locus beside or immediately beyond an enemy.";
  if (state.pendingEffect === "X") return "X: select a friendly campus to sacrifice, then an enemy corpusculum that will not disconnect others.";
  if (state.pendingEffect === "L") return "L: select one of your corpuscula, then move forward and sideways.";
  if (state.pendingEffect === "N") return "N: select one of your corpuscula, then a highlighted diagonal destination.";
  if (state.pendingEffect === "P") return "P: select one of your corpuscula on the board border, then a reachable empty border locus.";
  if (state.pendingEffect === "Q") return "Q: select a fully surrounded corpusculum, then a locus beside another campus.";
  if (state.pendingEffect === "R") return "R: select a corpusculum to shoot, then the first highlighted corpusculum in a direction.";
  if (state.pendingEffect === "M") return "M: select one of your corpuscula, then an empty locus forward.";
  if (state.pendingEffect === "S") return "S: select one of your corpuscula, then an empty locus to the left or right of another in its campus.";
  if (state.pendingEffect === "T") return "T: select a friendly central corpusculum; growth on both sides is automatic.";
  if (state.pendingEffect === "V") return "V: select a corpusculum to sacrifice and fill the empty loci around it.";
  if (state.pendingEffect === "?") return "Select one of your corpuscula, then an adjacent empty locus.";
  return `${state.pendingEffect}: select a highlighted empty locus.`;
}

function selectLocus(r, c) {
  const side = state.turn;
  if (state.over || state.setup || state.blocked || state.removing.length || !side || isAi(side)) return;
  if (state.spellPhase[side] === "launched") {
    executeAction(side, { type: "spell-select", to: { r, c } });
    return;
  }
  if (!state.pendingEffect) return;
  if (state.spawnSelection) {
    executeAction(side, { type: "spawn", to: { r, c } });
    return;
  }
  const effect = state.pendingEffect;
  if (effect === "V") {
    executeAction(side, { type: "radiate", from: { r, c } });
    return;
  }
  if (effect === "F") {
    executeAction(side, { type: "clear-column", column: c });
    return;
  }
  if (effect === "C") {
    executeAction(side, { type: "capture", to: { r, c } });
    return;
  }
  if (effect === "R") {
    const actions = legalActions(side).filter((action) => action.type === "shoot");
    const selection = state.moveSelection;
    if (selection && executeAction(side, { type: "shoot", from: selection.from, to: { r, c } })) return;
    if (state.grid[r][c] === side && actions.some((action) => action.from.r === r && action.from.c === c)) {
      state.moveSelection = { from: { r, c } };
      say("R: select a highlighted corpusculum to hit, or redo.");
      render();
    }
    return;
  }
  if (effect === "X") {
    if (state.grid[r][c] === side) {
      const campus = campusAt(r, c);
      const action = legalActions(side).find((candidate) => candidate.type === "sacrifice" &&
        campus.some((point) => point.r === candidate.from.r && point.c === candidate.from.c));
      if (!action) return;
      state.moveSelection = { from: action.from };
      say("X: select a highlighted enemy corpusculum, or redo.");
      render();
    } else if (state.moveSelection) {
      executeAction(side, { type: "sacrifice", from: state.moveSelection.from, to: { r, c } });
    }
    return;
  }
  if (sequenceFields(effect).length) {
    const selection = state.sequenceSelection;
    const fields = sequenceFields(effect);
    const action = matchingSequenceActions(legalActions(side), effect, selection)
      .find((candidate) => candidate[fields[selection.length]].r === r && candidate[fields[selection.length]].c === c);
    if (!action) return;
    if (selection.length === fields.length - 1) {
      executeAction(side, action);
      return;
    }
    selection.push({ r, c });
    const prompts = effect === "B" ?
      ["Select a pre-existing corpusculum in the grown campus to remove.", "Select a second corpusculum to remove."] :
      ["Select an adjacent empty locus for the first corpusculum.", "Select a different corpusculum to move.", "Select an adjacent empty locus for the second corpusculum."];
    say(`${effect}: ${prompts[selection.length - 1]} Redo to cancel.`);
    render();
    return;
  }
  if (effect === "A") {
    const selection = state.growthSelection;
    const index = selection.findIndex((point) => point.r === r && point.c === c);
    if (index !== -1) {
      state.growthSelection = selection.slice(0, index);
    } else {
      const step = ["first", "second", "remove"][selection.length];
      const action = legalActions(side).find((candidate) =>
        candidate.type === "grow" &&
        selection.every((point, i) => point.r === candidate[["first", "second"][i]].r &&
          point.c === candidate[["first", "second"][i]].c) &&
        candidate[step].r === r && candidate[step].c === c);
      if (!action) return;
      if (step === "remove") {
        executeAction(side, action);
        return;
      }
      selection.push({ r, c });
    }
    say(state.growthSelection.length === 2 ? "A: select a pre-existing corpusculum in the grown campus to remove." :
      state.growthSelection.length === 1 ? "A: select a second empty locus next to the grown campus." :
      effectPrompt());
    render();
    return;
  }
  if (effect === "T") {
    if (state.grid[r][c] !== side) return;
    const action = legalActions(side).find((candidate) =>
      candidate.type === "grow-t" &&
      candidate.center.r === r && candidate.center.c === c);
    if (action) executeAction(side, action);
    return;
  }
  const selection = state.moveSelection;
  if (!MOVE_EFFECTS.has(effect)) {
    executeAction(side, { type: "place", to: { r, c } });
    return;
  }
  if (state.grid[r][c] === side) {
    state.moveSelection = { from: { r, c }, forward: false };
    say(effect === "L" || effect === "M" ? `${effect}: select the empty locus immediately forward, or choose another corpusculum.` :
      effect === "N" ? "N: select a highlighted diagonal destination, or choose another corpusculum." :
      effect === "G" ? "G: select a highlighted locus beyond a line of corpuscula, or choose another corpusculum." :
      effect === "H" ? "H: select a highlighted locus beside or immediately beyond an enemy, or choose another corpusculum." :
      effect === "P" ? "P: select a reachable highlighted border locus, or choose another corpusculum." :
      effect === "Q" ? "Q: select a highlighted locus beside another campus, or choose another corpusculum." :
      effect === "?" ? "Select an adjacent empty locus, or choose another corpusculum." :
      "S: select a highlighted locus to the left or right of another corpusculum in its campus, or choose another corpusculum.");
  } else if ((effect === "G" || effect === "H" || effect === "N" || effect === "P" || effect === "Q" || effect === "M" || effect === "S" || effect === "?") && selection &&
      executeAction(side, { type: "move", from: selection.from, to: { r, c } })) {
    return;
  } else if (effect === "L" && selection && !selection.forward && r === selection.from.r + (side === "S" ? -1 : 1) &&
      c === selection.from.c && emptyLocus(r, c)) {
    selection.forward = true;
    say("L: select an empty locus to the left or right, or choose another corpusculum.");
  } else if (effect === "L" && selection && selection.forward && r === selection.from.r + (side === "S" ? -1 : 1) &&
      Math.abs(c - selection.from.c) === 1 && emptyLocus(r, c)) {
    executeAction(side, { type: "move", from: selection.from, to: { r, c } });
    return;
  } else {
    say(`${effect}: choose an available locus or another corpusculum.`);
  }
  render();
}

function beginTurn() {
  if (!state.initialWordsLogged && state.incantamenta.N && state.incantamenta.S) {
    logEvent(`${logSide("N")} chose ${state.incantamenta.N}; ${logSide("S")} chose ${state.incantamenta.S}.`);
    state.initialWordsLogged = true;
  }
  logEvent(`${logSide(state.turn)}'s turn.`);
  startTurn(state.turn);
  activateLetter(state.turn);
  render();
  if (state.over) return;
  if (state.blocked) {
    say("The AI has no unused words remaining. Start a new game to continue.");
    return;
  }
  if (isAi(state.turn)) {
    const side = state.turn;
    say(state.aiVsAi ? `${logSide(side)} is thinking…` : "Adversarius cogitat… · The foe ponders…");
    const act = () => {
      if (!state.over && !state.setup && !state.blocked && state.turn === side && isAi(side)) {
        const action = chooseAiAction(legalActions(side), side);
        if (!action || !executeAction(side, action)) throw new Error(`${logSide(side)} has no valid action.`);
        if (action.type === "spell-select" && !state.over && state.turn === side) {
          aiTimer = setTimeout(act, 150);
        }
      }
    };
    aiTimer = setTimeout(act, 600);
  } else if (state.spellPhase[state.turn] === "launched") {
    say(modifiedImpetus(state.turn) > 0 ? "Select a corpusculum on your first row to trace a spell path." :
      "The spell has no effect. Abort it to end your turn.");
  } else if (state.pendingEffect) {
    say(effectPrompt());
  } else {
    if (state.spellPhase[state.turn] === "choosing") {
      say("Choose a Latin word for your next incantamentum.");
      newWord.focus();
    } else {
      say("Tua vice est. · Your turn.");
    }
  }
}

function endTurn(side) {
  if (state.over) return;
  state.turnsPlayed++;
  state.pendingEffect = null;
  state.spawnSelection = false;
  state.currentBonus = 0;
  state.moveSelection = null;
  state.growthSelection = [];
  state.sequenceSelection = [];
  state.spellPath = [];
  state.launchWord = null;
  state.turn = side === "S" ? "N" : "S";
  beginTurn();
}

function say(msg) {
  statusEl.textContent = msg;
}

function render() {
  document.getElementById("turn-count").textContent =
    `${state.turnsPlayed} ${state.turnsPlayed === 1 ? "turn" : "turns"} played`;
  turnIndicator.textContent = state.over ? (state.aiVsAi || state.hotseat ? `Game over · ${logSide(state.winner)} wins` : state.winner === "S" ? "Game over · You win" : "Game over · AI wins") : state.setup ? "Choose starting words" :
    state.blocked ? "AI has no unused words" :
    state.aiVsAi || state.hotseat ? `${logSide(state.turn)}'s turn` : state.turn === "S" ? "Your turn" : "AI's turn";
  turnIndicator.className = `turn-indicator ${state.over || state.setup || state.blocked ? "over" : state.turn === "N" ? "north" : "south"}`;
  boardEl.replaceChildren();
  const humanSide = state.turn && !isAi(state.turn) ? state.turn : null;
  const effect = humanSide && !state.over && !state.setup && !state.blocked && !state.removing.length && !state.spawnSelection
    ? state.pendingEffect : null;
  const selection = state.moveSelection;
  const actions = humanSide ? legalActions(humanSide) : [];
  const growthSelection = state.growthSelection;
  const growthStep = ["first", "second", "remove"][growthSelection.length];
  const growthTargets = new Set(actions.filter((action) => action.type === "grow" &&
    growthSelection.every((point, i) => point.r === action[["first", "second"][i]].r &&
      point.c === action[["first", "second"][i]].c))
    .map((action) => `${action[growthStep].r},${action[growthStep].c}`));
  const sequenceSelection = state.sequenceSelection;
  const sequenceStep = sequenceFields(effect)[sequenceSelection.length];
  const sequenceTargets = new Set(sequenceStep ?
    matchingSequenceActions(actions, effect, sequenceSelection).map((action) => `${action[sequenceStep].r},${action[sequenceStep].c}`) : []);
  const preview = state.grid.map((row) => row.slice());
  if (effect === "B" && sequenceSelection.length) {
    const [first, remove1] = sequenceSelection;
    preview[first.r][first.c] = humanSide;
    if (remove1) preview[remove1.r][remove1.c] = null;
  } else if (effect === "D" && sequenceSelection.length >= 2) {
    const [from, to] = sequenceSelection;
    preview[from.r][from.c] = null;
    preview[to.r][to.c] = humanSide;
  }
  const spellSelections = new Set(actions.filter((action) => action.type === "spell-select")
    .map((action) => `${action.to.r},${action.to.c}`));
  const clearColumns = new Set(actions.filter((action) => action.type === "clear-column").map((action) => action.column));
  const tracingSpell = humanSide && state.spellPhase[humanSide] === "launched" && !state.removing.length;
  const viable = new Set();
  const selectedCampus = effect === "X" && selection ?
    new Set(campusAt(selection.from.r, selection.from.c).map((point) => `${point.r},${point.c}`)) : new Set();
  if (highlightViable && !selection) {
    for (const action of actions) {
      if (action.type === "move" || action.type === "shoot" || action.type === "radiate") viable.add(`${action.from.r},${action.from.c}`);
      if (action.type === "grow-t") viable.add(`${action.center.r},${action.center.c}`);
      if (action.type === "sacrifice" && !viable.has(`${action.from.r},${action.from.c}`)) {
        for (const point of campusAt(action.from.r, action.from.c)) viable.add(`${point.r},${point.c}`);
      }
    }
  }
  const targets = new Set(actions.filter((action) =>
    (state.spawnSelection && action.type === "spawn") || action.type === "place" || action.type === "capture" || ((action.type === "move" || action.type === "shoot") && selection &&
      action.from.r === selection.from.r && action.from.c === selection.from.c) ||
      (action.type === "sacrifice" && selection && action.from.r === selection.from.r && action.from.c === selection.from.c))
    .map((action) => `${action.to.r},${action.to.c}`));
  const foremostRows = {
    S: state.grid.findIndex((row) => row.includes("S")),
    N: state.grid.reduce((last, row, r) => row.includes("N") ? r : last, -1),
  };
  boardGoals.N.classList.toggle("foremost", foremostRows.S === 0);
  boardGoals.S.classList.toggle("foremost", foremostRows.N === SIZE - 1);
  boardDividers.forEach((divider, index) => {
    const southReached = foremostRows.S >= 1 && foremostRows.S <= 3 && index === foremostRows.S - 1;
    const northReached = foremostRows.N >= 3 && foremostRows.N <= 5 && index === foremostRows.N;
    divider.querySelector("span").classList.toggle("foremost", southReached || northReached);
  });
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const locus = document.createElement("div");
      locus.className = "locus " + ((r + c) % 2 ? "dark" : "light");
      locus.setAttribute("role", "gridcell");
      const side = preview[r][c];
      const provisional = (effect === "A" && growthSelection.some((point) => point.r === r && point.c === c)) ||
        (side === humanSide && humanSide && state.grid[r][c] === null);
      const growthTarget = effect === "A" && growthTargets.has(`${r},${c}`);
      const sequenceTarget = sequenceTargets.has(`${r},${c}`);
      if (state.grid[r][c] && !side) locus.classList.add("provisional-vacancy");
      if (viable.has(`${r},${c}`)) locus.classList.add("viable");
      if (state.removing.some((locus) => locus.r === r && locus.c === c)) {
        locus.classList.add(state.removalKind === "spell" || state.removalKind === "shot" ? "spell-burst" : "vanishing");
        if (state.removalKind === "shot") locus.classList.add("spell-origin");
      }
      if (state.spellOrigin?.r === r && state.spellOrigin.c === c) locus.classList.add("spell-origin");
      const pathIndex = state.spellPath.findIndex((point) => point.r === r && point.c === c);
      if (pathIndex !== -1) {
        locus.classList.add("spell-selected");
        locus.dataset.pathIndex = String(pathIndex + 1);
      }
      const spellTarget = tracingSpell && spellSelections.has(`${r},${c}`);
      if (spellTarget && (state.spellPath.length || highlightViable)) locus.classList.add("viable");
      const sequenceSource = effect === "D" && sequenceSelection.length % 2 === 1 ?
        sequenceSelection[sequenceSelection.length - 1] : null;
      const selected = (selection && r === selection.from.r && c === selection.from.c) ||
        (sequenceSource && r === sequenceSource.r && c === sequenceSource.c) || selectedCampus.has(`${r},${c}`);
      const forward = effect === "L" && selection && r === selection.from.r + (humanSide === "S" ? -1 : 1) && c === selection.from.c;
      const target = effect === "L" ? selection &&
        (selection.forward ? targets.has(`${r},${c}`) : forward && emptyLocus(r, c)) :
        targets.has(`${r},${c}`) || growthTarget || sequenceTarget || clearColumns.has(c);
      if (selected) locus.classList.add("selected");
      if (effect === "L" && selection && selection.forward && forward) locus.classList.add("forward");
      if (target) locus.classList.add("target");
      if (clearColumns.has(c)) locus.classList.add("column-target");
      if (humanSide && !state.over && !state.setup && !state.blocked &&
          (((effect || state.spawnSelection) && (((MOVE_EFFECTS.has(effect) || effect === "T" || effect === "X" || effect === "R" || effect === "V") && side === humanSide) || target || provisional)) || spellTarget)) {
        locus.classList.add("interactive");
        locus.tabIndex = 0;
        locus.setAttribute("aria-label", clearColumns.has(c) ? `Clear column ${c + 1}` :
          `Row ${r + 1}, column ${c + 1}: ${provisional ? "provisional corpusculum" : side === humanSide ? "your corpusculum" : side ? "enemy corpusculum" : "available locus"}`);
        locus.addEventListener("click", () => selectLocus(r, c));
        locus.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectLocus(r, c);
            const next = boardEl.querySelector(".locus.target") || boardEl.querySelector(".locus.viable") ||
              boardEl.querySelector(".locus.selected") ||
              (!spellControls.hidden && !launchSpellBtn.disabled ? launchSpellBtn : null);
            if (next) next.focus();
          }
        });
      }
      if (side || provisional) {
        const corpusculum = document.createElement("span");
        corpusculum.className = "corpusculum " + (side || humanSide) + (provisional ? " provisional" : "");
        if (side && !provisional && r === foremostRows[side]) corpusculum.classList.add("foremost");
        corpusculum.textContent = CORPUSCULUM_GLYPH;
        locus.append(corpusculum);
      }
      boardEl.append(locus);
    }
  }
  for (const side of ["N", "S"]) {
    const draftSide = state.setup ? (state.hotseat ? setupSide : "S") : humanSide;
    const draft = side === draftSide && (state.setup || state.spellPhase[side] === "choosing")
      ? normalizeLetterSet(newWord.value.trim())
      : "";
    const launched = state.turn === side && state.spellPhase[side] === "launched";
    const word = draft || state.incantamenta[side] || (launched ? state.launchWord : null);
    const letters = word === null ? [] : lettersFor(word);
    const current = launched && letters.length ? letters.length - 1 : state.pronouncedIndex[side];
    const progress = launched ? "all letters pronounced; spell ready to launch" : current < 0 ? "not yet started" :
      `current letter ${letters[current]}, position ${current + 1} of ${letters.length}`;
    const tiles = document.getElementById(side === "N" ? "incantamentum-north" : "incantamentum-south");
    if (word && !(state.hotseat && state.setup)) tiles.dataset.lastWord = word;
    const placeholders = !word ? lettersFor(tiles.dataset.lastWord || "") : [];
    const sideName = side === "N" ? "North" : "South";
    const phaseMessage = state.setup ? "Starting words are secret until both are chosen." :
      state.spellPhase[side] === "blocked" ? "No unused AI words remain." :
      state.spellPhase[side] === "choosing" ? "Choose a new word." : "";
    document.getElementById(side === "N" ? "spell-message-north" : "spell-message-south").textContent = phaseMessage;
    spellNotices[side].hidden = !launched || state.over || state.setup || state.blocked || state.removing.length > 0;
    tiles.setAttribute("aria-label", word ?
      `${sideName} incantamentum: ${word}; ${progress}` :
      `${sideName} incantamentum: ${phaseMessage}`);
    tiles.replaceChildren(...letters.map((letter, index) => {
      const tile = document.createElement("span");
      const phase = index < current ? "past" : index === current ? "current" : "future";
      const impetus = letterImpetus(letter);
      tile.className = `letter-tile ${phase}`;
      tile.setAttribute("aria-label", `${letter}, ${signedImpetus(impetus)} Impetus`);
      tile.textContent = letter;
      const value = document.createElement("span");
      value.className = `letter-value${impetus < 0 ? " negative" : ""}`;
      value.textContent = signedImpetus(impetus);
      tile.append(value);
      addLetterTooltip(tile, letter, `spell-description-${side}-${index}`);
      return tile;
    }), ...placeholders.map(() => {
      const placeholder = document.createElement("span");
      placeholder.className = "letter-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      return placeholder;
    }));
    const el = document.getElementById(side === "N" ? "stats-north" : "stats-south");
    el.querySelector('[data-k="spell-number"]').textContent = romanNumeral(state.spellNumber[side]);
    const name = el.querySelector(".stat-name");
    name.firstChild.textContent = state.aiVsAi || state.hotseat ? (side === "N" ? "North " : "South ") : (side === "N" ? "Hostis " : "Tu ");
    name.querySelector("small").textContent = state.hotseat ? "Player" : state.aiVsAi || side === "N" ? "AI" : "You";
    el.querySelector('[data-k="impetus"]').textContent = state.impetus[side];
    const modifier = el.querySelector(".impetus-modifier");
    const opposingDefensa = defensa(side === "N" ? "S" : "N");
    modifier.querySelector('[data-k="impetus-modifier"]').textContent = formatDefensa(opposingDefensa);
    modifier.title = Number.isFinite(opposingDefensa) ?
      `The opponent's Defensa subtracts ${opposingDefensa} from this spell's Impetus, based on your foremost corpusculum.` :
      "The opponent's Defensa is infinite until your foremost corpusculum reaches the middle row.";
    modifier.setAttribute("aria-label", modifier.title);
    modifier.tabIndex = 0;
    modifier.hidden = opposingDefensa === 0;
    modifier.classList.toggle("infinite", !Number.isFinite(opposingDefensa));
    const salus = el.querySelector('[data-k="salus"]');
    if (!state.setup || document.activeElement !== salus) salus.textContent = state.salus[side];
    if (state.setup) {
      salus.setAttribute("contenteditable", "plaintext-only");
      salus.setAttribute("role", "textbox");
      salus.setAttribute("aria-label", "Initial Salus for both players");
      salus.setAttribute("inputmode", "numeric");
    } else {
      for (const attr of ["contenteditable", "role", "aria-label", "inputmode", "aria-invalid", "title"]) salus.removeAttribute(attr);
    }
    el.classList.toggle("active", !state.over && state.turn === side);
  }
  const choosing = !state.aiVsAi && !state.over && !state.blocked &&
    (state.setup || (humanSide && state.spellPhase[humanSide] === "choosing"));
  chooseWord.hidden = !choosing;
  chooseWord.querySelector("label").textContent = state.hotseat ?
    `${state.setup ? (setupSide === "S" ? "South" : "North") : logSide(humanSide)}: ${state.setup ? "choose your secret starting word" : "choose a Latin word"}` :
    state.setup ? "Choose your secret starting word" : "Choose a Latin word";
  chooseWord.querySelector("button").textContent = state.setup ? "Choose word" : "Pronounce";
  const canSpawn = actions.some((action) => action.type === "spawn");
  const canPass = actions.some((action) => action.type === "pass");
  passBtn.querySelector("span").textContent = canPass ? "Praetermitte" : "Crea corpusculum";
  passBtn.querySelector("small").textContent = canPass ? "pass turn" : "spawn a corpuscule";
  passBtn.title = state.currentBonus < 0 ?
    `Avoid the ${-state.currentBonus} Impetus penalty from this letter.` :
    `Forfeit ${state.currentBonus} Impetus from this letter.`;
  passBtn.setAttribute("aria-description", passBtn.title);
  passBtn.disabled = state.spawnSelection || (!canSpawn && !canPass);
  const spellTurn = !state.over && !state.setup && state.turn && state.spellPhase[state.turn] === "launched";
  passBtn.hidden = Boolean(spellTurn);
  effectControls.hidden = state.aiVsAi || Boolean(spellTurn);
  redoBtn.disabled = state.spawnSelection || passBtn.disabled || !(state.moveSelection || state.growthSelection.length || state.sequenceSelection.length);
  const humanSpell = humanSide && spellTurn && !state.removing.length;
  const hasEffect = humanSpell && modifiedImpetus(humanSide) > 0;
  spellControls.hidden = !hasEffect;
  abortSpellBtn.hidden = !humanSpell || hasEffect;
  redoSpellBtn.disabled = !actions.some((action) => action.type === "cancel-spell");
  launchSpellBtn.disabled = !actions.some((action) => action.type === "launch-spell");
  abortSpellBtn.disabled = !actions.some((action) => action.type === "abort-spell");
  passNotice.hidden = state.spawnSelection || !(canSpawn || canPass) ||
    actions.some((action) => action.type !== "spawn" && action.type !== "pass");
}

const gameMenu = document.getElementById("game-menu");
const highlightButton = document.getElementById("btn-highlight");
salusValues.forEach((value) => {
  value.addEventListener("input", () => {
    if (!state.setup) return;
    const text = value.textContent.trim();
    const amount = Number(text);
    const valid = /^\d+$/.test(text) && Number.isSafeInteger(amount) && amount > 0;
    if (!valid) {
      value.setAttribute("aria-invalid", "true");
      value.title = "Enter a positive whole number.";
      return;
    }
    value.removeAttribute("aria-invalid");
    value.removeAttribute("title");
    initialSalus = amount;
    state.salus = { N: amount, S: amount };
    salusValues.forEach((other) => {
      if (other !== value) other.textContent = amount;
    });
  });
  value.addEventListener("blur", () => {
    value.textContent = state.salus[value.closest(".stats").dataset.side];
    value.removeAttribute("aria-invalid");
    value.removeAttribute("title");
  });
  value.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      value.blur();
    }
  });
});
highlightButton.addEventListener("click", () => {
  highlightViable = !highlightViable;
  highlightButton.setAttribute("aria-pressed", String(highlightViable));
  highlightButton.querySelector(".menu-check").textContent = highlightViable ? "✓" : "";
  render();
});
document.getElementById("btn-new").addEventListener("click", () => {
  newGame();
  gameMenu.open = false;
});
document.getElementById("btn-ai-match").addEventListener("click", () => {
  newGame(true);
  gameMenu.open = false;
});
document.getElementById("btn-hotseat").addEventListener("click", () => {
  newGame(false, true);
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
  const side = state.turn;
  if (!side || isAi(side)) return;
  const actions = legalActions(side);
  if (actions.some((action) => action.type === "spawn")) {
    state.spawnSelection = true;
    state.moveSelection = null;
    state.growthSelection = [];
    state.sequenceSelection = [];
    say(state.currentBonus < 0 ?
      "Select an empty locus on your starting row to spawn; the current letter's Impetus penalty is avoided." :
      "Select an empty locus on your starting row to spawn; the current letter's Impetus bonus is forfeited.");
    render();
  } else {
    executeAction(side, { type: "pass" });
  }
});
redoBtn.addEventListener("click", () => {
  if (redoBtn.disabled) return;
  state.moveSelection = null;
  state.growthSelection = [];
  state.sequenceSelection = [];
  logEvent(`${logSide(state.turn)} restarted the ${state.pendingEffect} effect.`);
  say(effectPrompt());
  render();
});
redoSpellBtn.addEventListener("click", () => { if (state.turn && !isAi(state.turn)) executeAction(state.turn, { type: "cancel-spell" }); });
launchSpellBtn.addEventListener("click", () => { if (state.turn && !isAi(state.turn)) executeAction(state.turn, { type: "launch-spell" }); });
abortSpellBtn.addEventListener("click", () => { if (state.turn && !isAi(state.turn)) executeAction(state.turn, { type: "abort-spell" }); });
newWord.addEventListener("input", () => {
  newWord.value = newWord.value.normalize("NFC").toUpperCase();
  newWord.setCustomValidity("");
  render();
});
chooseWord.addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.aiVsAi || state.over || state.blocked || (!state.setup && (!state.turn || isAi(state.turn) || state.spellPhase[state.turn] !== "choosing"))) return;
  const word = newWord.value.trim().normalize("NFC").toUpperCase();
  if (!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u.test(word)) {
    newWord.setCustomValidity("Enter one word using Latin letters.");
    newWord.reportValidity();
    return;
  }
  if (state.setup && state.hotseat && setupSide === "S") {
    startingHumanWord = word;
    setupSide = "N";
    chooseWord.reset();
    render();
    say("Pass the device to North to choose a secret starting word.");
    newWord.focus();
    return;
  }
  const otherStartingWord = state.hotseat ? startingHumanWord : startingAiWord;
  if (state.setup && wordOrder.compare(normalizeLetterSet(word), normalizeLetterSet(otherStartingWord)) === 0) {
    if (state.hotseat) {
      startingHumanWord = null;
      setupSide = "S";
      chooseWord.reset();
      render();
      newWord.setCustomValidity("Both players chose the same word. Both must choose again.");
      newWord.reportValidity();
      say("Both players chose the same word. Both must choose again.");
      return;
    }
    startingAiWord = chooseAiWord();
    newWord.setCustomValidity("Both players chose the same word. Choose another starting word.");
    newWord.reportValidity();
    say("Both players chose the same word. Both must choose again.");
    return;
  }
  if (state.usedWords.some((used) => wordOrder.compare(normalizeLetterSet(word), normalizeLetterSet(used)) === 0)) {
    newWord.setCustomValidity("This word has already been used in this game.");
    newWord.reportValidity();
    return;
  }
  if (state.setup) {
    const northWord = state.hotseat ? word : startingAiWord;
    const southWord = state.hotseat ? startingHumanWord : word;
    state.incantamenta = { N: northWord, S: southWord };
    state.usedWords.push(northWord, southWord);
    state.spellPhase = { N: "pronouncing", S: "pronouncing" };
    state.turn = wordOrder.compare(southWord, northWord) < 0 ? "S" : "N";
    state.setup = false;
    startingAiWord = null;
    startingHumanWord = null;
    chooseWord.reset();
    beginTurn();
    return;
  }
  startSpell(state.turn, word);
  activateLetter(state.turn);
  chooseWord.reset();
  render();
  say(state.pendingEffect ? effectPrompt() : "Tua vice est. · Your turn.");
});

newGame();
