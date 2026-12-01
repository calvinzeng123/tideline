import test from "node:test";
import assert from "node:assert/strict";
import { getMap, SURVEYED_SEEDS, FIELD_IDS } from "../src/terrain.js";
import { REGIONS } from "../src/regions.js";
import { islandThemes } from "../src/island-themes.js";
import { SUITABLE_THEMES } from "../src/campaign.js";

const bigSeed = (k, base) => {
  const offset = FIELD_IDS.indexOf(base);
  return SURVEYED_SEEDS * 12 + offset + 12 * k;
};

test("every new region appears on random visits of its base region, with a valid island", () => {
  for (const [id, region] of Object.entries(REGIONS)) {
    assert.ok(FIELD_IDS.includes(region.base), id);
    assert.ok(islandThemes[id], "theme for " + id);
    let found = null;
    for (let k = 0; k < 60 && !found; k++) {
      const m = getMap(bigSeed(k, region.base), "field");
      assert.equal(m.id, region.base);
      if (m.region === id) found = m;
    }
    assert.ok(found, id + " appears");
    assert.equal(found.name, region.name);
    const s = found.SPAWN;
    assert.ok(found.groundHeight(s.x, s.z) > 1.5, id + " spawn");
    assert.ok(found.buildings.some((b) => b.hero && b.label === region.hero), id + " landmark");
  }
});

test("roughly a third of visits to a base region become its new region; practice seeds never do", () => {
  const base = REGIONS.volcano.base;
  let hits = 0;
  for (let k = 0; k < 90; k++) if (getMap(bigSeed(k, base), "field").region) hits++;
  assert.ok(hits > 15 && hits < 50, "hits " + hits);
  for (let seed = 0; seed < 300; seed++) assert.equal(getMap(seed, "field").region ?? null, null);
});

test("regions keep their base region's disaster suitability", () => {
  for (const region of Object.values(REGIONS))
    assert.ok(Object.values(SUITABLE_THEMES).some((themes) => themes.includes(region.base)));
});

test("new regions reshape the land: the volcano rises, the lagoon sits low", () => {
  const mean = (m) => {
    let sum = 0, n = 0, top = -Infinity;
    for (let x = -90; x <= 90; x += 6) for (let z = -90; z <= 90; z += 6) {
      const h = m.groundHeight(x, z);
      if (h > 0) { sum += h; n++; top = Math.max(top, h); }
    }
    return { avg: sum / n, top };
  };
  const pick = (id, want) => {
    for (let k = 0; k < 80; k++) {
      const m = getMap(bigSeed(k, REGIONS[id].base), "field");
      if ((m.region ?? null) === want) return m;
    }
  };
  const volcano = mean(pick("volcano", "volcano")), quarry = mean(pick("volcano", null));
  assert.ok(volcano.top > quarry.top + 6, `${volcano.top} vs ${quarry.top}`);
  const lagoon = mean(pick("lagoon", "lagoon")), harbor = mean(pick("lagoon", null));
  assert.ok(lagoon.avg < harbor.avg - 0.6, `${lagoon.avg} vs ${harbor.avg}`);
});
