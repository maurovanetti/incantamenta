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
    ],
  },
  {
    heading: "Starting position",
    entries: [
      "Each wizard starts with 3 corpuscula in the three middle loci of their first row.",
    ],
  },
  {
    heading: "Impetus and Salus",
    entries: [
      "Each player has two stats: Impetus and Salus.",
      "Salus starts at 100 and is depleted by successful enemy attacks.",
      "Spells are Latin words. Impetus starts at 0 for each spell and grows for every letter deployed.",
      "The attacker's Impetus is zeroed after an attack is landed.",
      "The defender's Impetus is halved if the attack is shielded.",
    ],
  },
  {
    heading: "Rules to come",
    entries: [
      "The remaining rules have not been specified yet.",
      "The current movement, captures and victory conditions are placeholders, not established rules.",
      "Spell deployment, attacks and shields are not implemented yet.",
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
