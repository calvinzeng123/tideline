import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, startRound, stepGame, stackCycleDeck, STEP } from "../src/sim.js";
import { waterHeightAt } from "../src/disasters.js";
import { lostAt } from "../src/ground-collapse.js";
import { seaRiseFor, scheduledCollapses } from "../src/map-pressure.js";

function toImpact(card, seed = 31) {
  const g = newGame("", seed, "classic");
  addPlayer(g, "a", "甲");
  stackCycleDeck(g, [card]);
  startRound(g, "a");
  for (let i = 0; i < 100000 && g.phase !== "impact"; i++) {
    if (g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, new Map());
  }
  assert.equal(g.phase, "impact");
  const p = g.players[0];
  p.hp = 1e9;
  return { g, p };
}
// Step aside from any warned or open sinkhole, like a responder heeding the cracks.
function dodge(g, p) {
  const threatened = (x, z) => (g.sinkholes ?? []).some((s) => Math.hypot(x - s.x, z - s.z) <= s.r + 1);
  if (!threatened(p.x, p.z)) return;
  for (let r = 4; r < 60; r += 2)
    for (let a = 0; a < 16; a++) {
      const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (!threatened(x, z) && !g.map.buildingAt(x, z, g.destroyed) && g.map.groundHeight(x, z) > 1.5) {
        Object.assign(p, { x, z, y: g.map.groundHeight(x, z), vx: 0, vy: 0, vz: 0 });
        return;
      }
    }
}
// Run the round forward from `from` seconds for `seconds`, keeping the player alive.
function run(g, from, seconds, each) {
  g.elapsed = from;
  for (let i = 0; i < seconds / STEP && g.phase === "impact"; i++) {
    g.players[0].hp = Math.max(g.players[0].hp, 1e9);
    dodge(g, g.players[0]);
    stepGame(g, new Map());
    each?.();
  }
}

test("the sea rises with pressure only after a third of the curve", () => {
  assert.equal(seaRiseFor(0.2), 0);
  assert.ok(seaRiseFor(0.6) > 0.5 && seaRiseFor(0.6) < seaRiseFor(0.9));
  assert.ok(Math.abs(seaRiseFor(1) - 6.5) < 1e-9);
  const { g } = toImpact("hail");
  run(g, 1, 0.1);
  assert.ok(!(g.hazard.seaRise > 0));
  run(g, g.duration - 8, 0.1);
  assert.ok(g.hazard.seaRise > 6);
  const s = g.map.SPAWN;
  assert.ok(waterHeightAt(g.hazard, s.x + 50, s.z + 50) >= g.hazard.seaRise);
});

test("flooded low ground drowns a non-tsunami responder", () => {
  // A quake on a field with no paired storm: the floodwater is the only hazard to a swimmer.
  let g, p;
  for (let seed = 60; seed < 200; seed++) {
    ({ g, p } = toImpact("quake", seed));
    if (["quarry", "gorge"].includes(g.map.id)) break;
  }
  assert.ok(["quarry", "gorge"].includes(g.map.id));
  run(g, g.duration - 14, 0.05);
  // Find dry-at-start low ground now under the flood.
  let spot = null;
  for (let r = 10; r < 90 && !spot; r += 3)
    for (let a = 0; a < 24 && !spot; a++) {
      const x = Math.sin(a) * r, z = Math.cos(a) * r, y = g.map.groundHeight(x, z);
      if (y > 2 && y < g.hazard.seaRise - 2.5 && !g.map.buildingAt(x, z, g.destroyed)) spot = { x, z, y };
    }
  assert.ok(spot, "low ground exists");
  Object.assign(p, spot, { hp: 100, vx: 0, vy: 0, vz: 0, grace: 0 });
  let knockout = null;
  for (let i = 0; i < 13 / STEP && p.space === "field"; i++) {
    Object.assign(p, { x: spot.x, z: spot.z });
    // Only the flood is under test here: no sinkholes, no floating wreckage.
    g.sinkholes = [];
    g.debris = [];
    stepGame(g, new Map());
    knockout = p.elimination ?? knockout;
  }
  assert.equal(knockout?.cause, "flood");
  assert.equal(p.space, "safe");
});

test("flight rounds never flood", () => {
  const { g } = toImpact("flight-ball");
  run(g, g.duration - 5, 0.2);
  assert.ok(!(g.hazard.seaRise > 0));
  assert.ok(!(g.sinkholes?.length));
});

test("sinkholes open near players under pressure, after a warning, off building footprints", () => {
  const { g, p } = toImpact("hail", 44);
  run(g, 8, 2);
  assert.equal(g.sinkholes.length, 0);
  let first = null;
  run(g, 24, 10, () => {
    if (!first && g.sinkholes.length) first = { ...g.sinkholes[0], seen: g.elapsed };
  });
  assert.ok(first, "a sinkhole formed");
  assert.ok(Math.abs(first.at - first.warnAt - 2.5) < 1e-6);
  for (const s of g.sinkholes) assert.equal(g.map.buildingAt(s.x, s.z, g.destroyed), null);
  assert.ok(g.sinkholes.length <= 14);
  const fresh = { ...g, elapsed: first.warnAt + 0.5 };
  assert.equal(lostAt(fresh, first.x, first.z), false);
  assert.equal(lostAt({ ...g, elapsed: first.at + 0.01 }, first.x, first.z), true);
  // Stand in an open hole: the responder drops out of the round.
  const open = g.sinkholes.find((s) => s.at <= g.elapsed);
  Object.assign(p, { x: open.x, z: open.z, y: g.map.groundHeight(open.x, open.z), hp: 100, vy: 0 });
  for (let i = 0; i < 6 / STEP && p.space === "field"; i++) stepGame(g, new Map());
  assert.equal(p.space, "safe");
});

test("buildings fail one after another as pressure builds, not all at once", () => {
  const { g } = toImpact("hail", 52);
  const broken = () => Object.keys(g.destroyed).length;
  run(g, 10, 3);
  const calm = broken();
  run(g, 22, 4);
  const mid = broken();
  run(g, 26, 8);
  const late = broken();
  assert.ok(mid > calm, `${calm} -> ${mid}`);
  assert.ok(late > mid, `${mid} -> ${late}`);
  const standing = g.map.buildings.filter((b) => !g.destroyed[b.id] && g.map.parts.some((q) => q.buildingId === b.id && !g.destroyed[q.id]));
  assert.ok(standing.length > 0, "some buildings still stand");
});

import { shelteredIndoors } from "../src/sim.js";
test("an occupied building holds out until the last seconds; indoors counts as shelter", () => {
  const { g, p } = toImpact("hail", 52);
  const house = g.map.buildings.find((b) => !b.hero && g.map.buildingAt(b.x, b.z, g.destroyed) === b && g.map.parts.some((q) => q.buildingId === b.id));
  assert.ok(house, "a plain house");
  const spot = { x: house.x, z: house.z, y: g.map.walkHeight?.(house.x, house.z, house.floor ?? 0, g.destroyed) ?? g.map.groundHeight(house.x, house.z) };
  Object.assign(p, spot);
  assert.equal(shelteredIndoors(g, g.map, p), true);
  const outside = { ...p, x: house.x + house.w * 3, z: house.z + house.d * 3 };
  if (!g.map.buildingAt(outside.x, outside.z, g.destroyed)) assert.equal(shelteredIndoors(g, g.map, outside), false);
  // From mid-round to just before 85% pressure, when storm cells may go for occupied roofs.
  g.elapsed = 18;
  for (let i = 0; i < 9 / STEP && g.phase === "impact"; i++) {
    Object.assign(p, spot, { hp: 1e9, vx: 0, vz: 0 });
    g.sinkholes = [];
    stepGame(g, new Map());
  }
  assert.ok(g.remaining > 8);
  const picked = scheduledCollapses(g);
  assert.ok(!picked.has(house.id), "the sheltering house is not scheduled to fall");
  assert.ok(picked.size > 0, "other buildings were scheduled");
  assert.ok(Object.keys(g.destroyed).length > 0, "other buildings did fail");
});
