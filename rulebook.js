"use strict";

// Keep confirmed rules here; the panel and Markdown download use the same entries.
const rulebook = [
  {
    heading: "The game",
    entries: [
      "A player-versus-player board game about magic spells in Latin.",
      "The board is a 7 by 7 checkerboard of loci (singular: locus), or places.",
      "The human plays South and the AI plays North, taking turns.",
    ],
  },
  {
    heading: "Terminology",
    entries: [
      "The pawns on the loci are corpuscula (singular: corpusculum), or magic particles.",
      "Adjacency, neighboring and closeness are always orthogonal, not diagonal.",
      "A campus (plural: campi), or magic field, is a set of transitively adjacent loci.",
      "Each mage always has an active incantamentum (plural: incantamenta), a Latin magic word.",
    ],
  },
  {
    heading: "Starting position",
    entries: [
      "Each wizard starts with 3 corpuscula in the three middle loci of their first row.",
      "At the start, both players secretly choose a Latin word. The player whose word comes first alphabetically goes first.",
      "If both choose the same starting word, both choose again.",
    ],
  },
  {
    heading: "Choosing words",
    entries: [
      "A word may be used only once per game, by either player.",
      "For now, the AI chooses from a fixed set of 200 Latin words, while the human can choose any Latin word.",
      "The prototype does not check Latin spelling. For comparison, it ignores case and accents.",
    ],
  },
  {
    heading: "Pronunciation",
    entries: [
      "Each turn, a mage pronounces (activates) one letter of their incantamentum, from left to right.",
      "On that mage's next turn after the final letter, the spell is launched and its letters are cleared.",
      "On the mage's following turn, they choose a new word and immediately pronounce its first letter. The human cannot pass until a word is chosen.",
    ],
  },
  {
    heading: "Impetus and Salus",
    entries: [
      "Each player has two stats: Impetus and Salus.",
      "Salus starts at 100 and is depleted by successful enemy attacks.",
      "Spells are Latin words. Impetus starts at 0 for each spell and grows for every letter deployed.",
      "Each letter has an Impetus value; for now, every letter is worth +10.",
      "The attacker's Impetus is zeroed after an attack is landed.",
      "The defender's Impetus is halved if the attack is shielded.",
    ],
  },
  {
    heading: "Rules to come",
    entries: [
      "The remaining rules have not been specified yet.",
      "The current movement, captures and victory conditions are placeholders, not established rules.",
      "The precise word-selection rules remain to be defined.",
      "The effects of launching a spell, letter deployment, attacks and shields have not been implemented yet.",
    ],
  },
];

const rulebookContent = document.getElementById("rulebook-content");
for (const section of rulebook) {
  const heading = document.createElement("h3");
  heading.textContent = section.heading;
  const list = document.createElement("ul");
  for (const entry of section.entries) {
    const item = document.createElement("li");
    item.textContent = entry;
    list.append(item);
  }
  rulebookContent.append(heading, list);
}

const markdown = [
  "# Incantamenta rulebook",
  ...rulebook.flatMap((section) => [
    "",
    `## ${section.heading}`,
    "",
    ...section.entries.map((entry) => `- ${entry}`),
  ]),
  "",
].join("\n");
document.getElementById("download-rulebook").href =
  `data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`;
