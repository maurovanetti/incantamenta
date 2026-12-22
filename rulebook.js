"use strict";

// Keep confirmed rules here; the panel and Markdown download use the same entries.
const rulebook = [
  {
    heading: "The game",
    entries: [
      "A player-versus-player board game about magic spells in Latin.",
      "The board is a 7 by 7 checkerboard.",
      "The human plays South and the AI plays North, taking turns.",
    ],
  },
  {
    heading: "Rules to come",
    entries: [
      "The remaining rules have not been specified yet.",
      "The current movement, captures, victory conditions and statistics are placeholders, not established rules.",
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
