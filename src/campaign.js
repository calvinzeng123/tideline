import { disasterOrder, randomAt } from "./disasters.js";

// Several natural risks fit each landscape. A theme is public scenery, while this itinerary stays in the authority.
export const SUITABLE_THEMES = {
  tsunami: ["harbor", "freight", "research", "downtown", "tramway", "shipyard"],
  tornado: ["farm", "freight", "harbor", "tramway", "shipyard"],
  quake: ["quarry", "gorge", "research", "downtown", "oldtown", "shipyard", "hillside"],
  hail: ["farm", "research", "freight", "oldtown", "downtown", "hillside"],
  lightning: ["research", "harbor", "forest", "downtown", "tramway", "shipyard"],
  landslide: ["quarry", "gorge", "forest", "hillside"],
  wildfire: ["forest", "farm", "gorge", "oldtown", "hillside"],
};

export function planCampaign(seed, previous, previousTheme, opening = null) {
  const kinds = disasterOrder(seed);
  if (opening) {
    const at=kinds.indexOf(opening.kind);
    [kinds[0],kinds[at]]=[kinds[at],kinds[0]];
  } else if (kinds[0] === previous) [kinds[0], kinds[1]] = [kinds[1], kinds[0]];
  const options = kinds.map((kind, i) =>
    SUITABLE_THEMES[kind]
      .filter(theme => !opening || i !== 0 || opening.theme === theme)
      .map((theme, j) => ({ theme, priority: randomAt(seed, 321 + i * 7 + j) }))
      .sort((a, b) => a.priority - b.priority),
  );
  const stages = [],
    used = new Set();
  function assign(index) {
    if (index === kinds.length) return true;
    for (const { theme } of options[index]) {
      if (used.has(theme) || (index === 0 && !opening && theme === previousTheme)) continue;
      used.add(theme);
      stages.push({ kind: kinds[index], theme });
      if (assign(index + 1)) return true;
      stages.pop();
      used.delete(theme);
    }
    return false;
  }
  if (!assign(0)) throw new Error("No compatible field for campaign");
  return stages;
}

export function assignCompanions(stages, seed) {
  const electrical = {
    hail: "lightning",
    lightning: "hail",
    tornado: randomAt(seed, 51) < 0.5 ? "hail" : "lightning",
  };
  const compatible = stages
    .map((stage, i) => ({ stage, priority: randomAt(seed, 61 + i) }))
    .filter(
      ({ stage }) =>
        electrical[stage.kind] &&
        SUITABLE_THEMES[stage.kind].includes(stage.theme) &&
        ["harbor", "farm", "freight", "research", "forest", "downtown", "oldtown", "tramway", "shipyard", "hillside"].includes(
          stage.theme,
        ),
    )
    .sort((a, b) => a.priority - b.priority);
  for (const { stage } of compatible.slice(0, 2))
    stage.secondary = electrical[stage.kind];
}
