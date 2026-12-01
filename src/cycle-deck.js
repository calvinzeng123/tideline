import { DISASTERS } from "./disasters.js";
import { CABIN_CHALLENGE, FLIGHT_CHALLENGES, SUBWAY_CHALLENGE } from "./flight.js";
import { FAULT_COLLAPSE } from "./practice-fields.js";
import { SUITABLE_THEMES } from "./campaign.js";

// Every round of the cycle draws one of these. The room keeps the deck private.
export const CYCLE_POOL = Object.freeze([
  ...DISASTERS,
  ...FLIGHT_CHALLENGES.map((f) => f.id),
  CABIN_CHALLENGE.id,
  SUBWAY_CHALLENGE.id,
  FAULT_COLLAPSE,
]);

export function newCycleDeck() {
  return { cards: [], last: null, lastTheme: null };
}

function shuffle(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function fieldFor(kind, previousTheme, random) {
  const themes = SUITABLE_THEMES[kind].filter((t) => t !== previousTheme);
  return themes[Math.floor(random() * themes.length)];
}

export function drawCycleStage(deck, random = Math.random) {
  if (!deck.cards.length) {
    deck.cards = shuffle(CYCLE_POOL, random);
    if (deck.cards[0] === deck.last) [deck.cards[0], deck.cards[1]] = [deck.cards[1], deck.cards[0]];
  }
  const pick = deck.cards.shift();
  deck.last = pick;
  let stage;
  if (pick === FAULT_COLLAPSE)
    stage = { pick, kind: "quake", collapse: true, theme: fieldFor("quake", deck.lastTheme, random) };
  else if (DISASTERS.includes(pick)) stage = { pick, kind: pick, theme: fieldFor(pick, deck.lastTheme, random) };
  else stage = { pick, kind: pick, theme: "flight" };
  if (stage.theme !== "flight") deck.lastTheme = stage.theme;
  return stage;
}
