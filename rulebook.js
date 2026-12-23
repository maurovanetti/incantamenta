"use strict";

// Keep confirmed rules here; the panel and Markdown download use the same entries.
const rulebook = [
  {
    heading: "The game",
    entries: [
      "A player-versus-player board game about magic spells in Latin.",
      "The board is a 7 by 7 checkerboard of loci (singular: locus), or places.",
      "By default the human plays South and the AI plays North. The game menu can start a two-human hotseat game or an AI-vs-AI match.",
    ],
  },
  {
    heading: "Terminology",
    entries: [
      "The pawns on the loci are corpuscula (singular: corpusculum), or magic particles.",
      "Adjacency, neighboring and closeness are orthogonal, not diagonal, unless an effect explicitly says otherwise.",
      "A campus (plural: campi), or magic field, is a set of transitively adjacent loci.",
      "A campus contains only one player's corpuscula, connected orthogonally.",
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
      "For now, each AI chooses from a fixed set of 400 Latin words, while each human can choose any Latin word.",
      "The prototype does not check Latin spelling. For comparison, it ignores case and accents.",
    ],
  },
  {
    heading: "Pronunciation",
    entries: [
      "Each turn, a mage pronounces (activates) one letter of their incantamentum, from left to right.",
      "On that mage's next turn after the final letter, the letters are cleared and the mage launches or aborts the spell.",
      "On the mage's following turn, they choose a new word and immediately pronounce its first letter. The human cannot act until a word is chosen.",
    ],
  },
  {
    heading: "Letter effects",
    entries: [
      "The vowels are A, E, I, O and V.",
      "A grows a friendly campus by adding a corpusculum on an empty orthogonally adjacent locus, then grows the resulting campus again on another empty adjacent locus. Recalculate the campus after each addition, including any joined campi; then remove a corpusculum from the resulting campus that existed before this effect.",
      "B grows a friendly campus once, including any joined campi, then removes two distinct pre-existing corpuscula from that grown campus.",
      "C removes an enemy corpusculum immediately left, right, or behind a friendly corpusculum, never directly in front.",
      "D moves two distinct friendly corpuscula one locus each in any orthogonal direction. The second move uses the board after the first.",
      "E adds a corpusculum on an empty locus perpendicular to any of three consecutive friendly corpuscula in a horizontal or vertical line: above or below a row, or left or right of a column.",
      "F removes every friendly and enemy corpusculum in one column containing more friendly than enemy corpuscula. Remove any campi disconnected as a consequence; the board's loci remain.",
      "G moves one friendly corpusculum by jumping a contiguous line of one or more friendly or enemy corpuscula immediately beside it, in a row, column or diagonal. It lands on the first empty locus beyond the line.",
      "H moves a friendly corpusculum from anywhere to an empty locus immediately left or right of an enemy, or immediately beyond it toward the enemy's starting row. The intervening path does not matter.",
      "I adds a corpusculum at either end of two consecutive friendly corpuscula in a horizontal or vertical line.",
      "L moves one of the mage's corpuscula one locus forward, then one locus sideways. Both loci must be empty.",
      "M moves one of the mage's corpuscula one locus forward, into an empty locus.",
      "N moves one corpusculum at least two loci diagonally in one direction; every locus along the path must be empty.",
      "O adds a corpusculum on an empty locus orthogonally adjacent to exactly two friendly corpuscula.",
      "P moves a friendly corpusculum already on the board's border any positive number of loci along the border, clockwise or counterclockwise, including around corners. It cannot enter or pass an occupied locus.",
      "Q moves a friendly corpusculum surrounded orthogonally by friendly corpuscula or the board edge to an empty locus adjacent to a different friendly campus.",
      "R shoots a friendly corpusculum in any of the eight orthogonal or diagonal directions. Remove the shot corpusculum and the first corpusculum hit, friendly or enemy; a direction with no corpusculum to hit cannot be chosen.",
      "S moves a corpusculum any distance to an empty locus immediately left or right of another corpusculum in its original campus.",
      "T adds one corpusculum on each side of a selected friendly corpusculum. If both positions two loci away on the left and right are also empty, it instead adds two corpuscula on each side.",
      "When a letter effect disconnects a corpusculum from every campus, it swaps to the enemy if an enemy campus is adjacent; otherwise it is removed.",
      "V sacrifices one friendly corpusculum and fills every empty locus around its original position, including diagonals, up to eight loci. Existing corpuscula are unaffected.",
      "X sacrifices an entire friendly campus to remove one enemy corpusculum anywhere on the board. The enemy's remaining corpuscula must all stay connected to their starting row.",
      "Other letters temporarily move one friendly corpusculum one locus in any orthogonal direction, to an empty locus.",
      "Instead of a letter effect, a mage may spawn one corpusculum on an empty locus of their starting row, forfeiting that letter's Impetus bonus or avoiding its penalty. Once chosen, the mage must select the spawn locus.",
      "If the starting row is full, the mage may pass instead, forfeiting the bonus or avoiding the penalty even when the letter effect is legal.",
      "Redo clears any selections made for the current effect or spell path without ending the turn.",
      "Choosing the fallback before an effect is complete cancels all provisional changes. Remove unanchored campi only after the whole effect is complete.",
      "After every complete board-changing effect, remove each campus that has no corpusculum on its owner's starting row.",
    ],
  },
  {
    heading: "Impetus, Defensa and Salus",
    entries: [
      "Each player has three stats: Impetus, Defensa and Salus.",
      "Salus starts at 100 and is depleted by successful enemy attacks.",
      "A player whose Salus reaches 0 loses immediately; the other player wins.",
      "Spells are Latin words. Impetus starts at 0 for each spell and changes for every letter deployed.",
      "Each pronounced letter modifies Impetus according to its effect's strength: stronger effects generally add less or impose a penalty. The current values are provisional.",
      ...[...new Set(LETTER_REFERENCE.map(letterImpetus))].sort((a, b) => a - b)
        .map(value => `${signedImpetus(value)} Impetus: ${LETTER_REFERENCE.filter(letter => letterImpetus(letter) === value).join(", ")}.`),
      "Other unsupported letters use a temporary effect worth +5 Impetus.",
      `A player's Defensa is a positive value subtracted from the opponent's Impetus, based on the opponent's most advanced corpusculum. On the defender's starting row Defensa is 0; on the second, third or fourth row it is ${DIVIDER_VALUE_STEP}, ${2 * DIVIDER_VALUE_STEP} or ${3 * DIVIDER_VALUE_STEP}, respectively. Otherwise Defensa is ∞, including when the opponent has no corpuscula.`,
      "Modified Impetus is the attacker's accumulated Impetus minus the defender's Defensa. The display shows the subtraction rather than its result.",
      "If modified Impetus is positive, trace a path of distinct, orthogonally adjacent friendly corpuscula from the attacker's starting row to the foremost row reached by any of their corpuscula. The whole path belongs to one campus.",
      "On launch, the path's foremost corpusculum explodes, destroying any friendly and enemy corpuscula in the four orthogonally adjacent loci. The selected path and any campi left disconnected from their starting row are also removed.",
      "The attacker's Impetus resets to zero and the defender loses Salus equal to the modified Impetus at launch.",
      "If modified Impetus is zero or less, abort the spell: no corpuscula or Salus are lost, and the attacker's Impetus resets to zero.",
    ],
  },
  {
    heading: "Rules to come",
    entries: [
      "The remaining rules have not been specified yet.",
      "The precise word-selection rules remain to be defined.",
      "Final effects for the other letters and shields have not been implemented yet.",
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
