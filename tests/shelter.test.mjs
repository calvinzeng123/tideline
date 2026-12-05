import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, startRound, stepGame, stackCycleDeck, shelteredIndoors, intactShelter, STEP } from "../src/sim.js";
import { SPARE_SHELTER_UNTIL } from "../src/evolving-hazards.js";

// The cycle draws each stage's map from crypto randomness; pin it so every run checks the
// same houses. Each test restarts the sequence.
let state = 0;
globalThis.crypto.getRandomValues = (array) => {
  for (let i = 0; i < array.length; i++) array[i] = state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return array;
};
const reseed = (seed) => { state = seed >>> 0; };

// Hiding indoors in the cycle buys time: until the final stretch no storm cell is aimed at a
// responder under an intact roof, and lightning neither hunts nor hurts them there.
for (const kind of ["hail", "lightning", "wildfire", "landslide", "quake", "tornado"]) {
  test(`${kind}: a responder sheltering indoors is not targeted before the final stretch`, () => {
    reseed(7919);
    const g = newGame("", 7919, "classic");
    addPlayer(g, "a", "a");
    stackCycleDeck(g, [kind]);
    startRound(g, "a");
    for (let i = 0; i < 1e5 && !(g.phase === "warning" && g.disaster === kind); i++) stepGame(g, new Map());
    const p = g.players[0];
    const house = g.map.buildings.find((b) => {
      Object.assign(p, { x: b.x, z: b.z, y: b.floor });
      return !b.role && shelteredIndoors(g, g.map, p);
    });
    assert.ok(house, "an ordinary house to hide in");
    for (const id of Object.keys(g.doors)) g.doors[id] = false;
    let checked = 0, lightningLoss = 0;
    for (let i = 0; i < 1e5 && g.phase !== "intermission"; i++) {
      Object.assign(p, { x: house.x, z: house.z, vx: 0, vz: 0, hp: 100 });
      const indoors = shelteredIndoors(g, g.map, p);
      stepGame(g, new Map());
      if (g.phase !== "impact" || !(g.pressure < SPARE_SHELTER_UNTIL - 0.05) || !indoors) continue;
      checked++;
      const aimed = (g.hazard.localEvents || []).filter((e) => Math.hypot(e.x - house.x, e.z - house.z) < 0.5);
      assert.equal(aimed.length, 0, "no storm cell is centred on the sheltered responder");
      if (kind === "lightning" && g.hazard.strike?.time >= 0 && g.hazard.strike.time < 0.05) {
        lightningLoss += 100 - p.hp;
        assert.ok(Math.hypot(g.hazard.strike.x - house.x, g.hazard.strike.z - house.z) > 3.05,
          "the strike is not drawn to the sheltered responder");
      }
    }
    assert.ok(checked > 60, "the responder stayed sheltered for part of the round");
    assert.equal(lightningLoss, 0);
  });
}

// Blows never reach someone inside an undamaged shell, at any pressure: the roof (or the wall
// at their level) has to be torn off first. Rising water is a different matter and is excluded.
for (const kind of ["hail", "lightning", "tornado", "quake", "landslide"]) {
  test(`${kind}: no blow lands on a responder under an intact roof, even in the final stretch`, () => {
    reseed(3);
    const g = newGame("", 104729, "classic");
    addPlayer(g, "a", "a");
    stackCycleDeck(g, [kind]);
    startRound(g, "a");
    for (let i = 0; i < 1e5 && !(g.phase === "warning" && g.disaster === kind); i++) stepGame(g, new Map());
    const p = g.players[0];
    const house = g.map.buildings.find((b) => {
      Object.assign(p, { x: b.x, z: b.z, y: b.floor });
      return !b.role && intactShelter(g, g.map, p);
    });
    assert.ok(house);
    for (const id of Object.keys(g.doors)) g.doors[id] = false;
    let covered = 0, late = 0;
    for (let i = 0; i < 1e5 && g.phase !== "intermission"; i++) {
      Object.assign(p, { x: house.x, z: house.z, vx: 0, vz: 0, hp: 100, alive: true });
      const intact = g.phase === "impact" && intactShelter(g, g.map, p);
      stepGame(g, new Map());
      if (g.phase !== "impact") continue;
      // Risen sea water seeping in drowns slowly (10 HP/s); that is allowed, blows are not.
      const seep = g.hazard.seaRise > 0 ? 10 * STEP + 1e-9 : 0;
      if (intact) {
        covered++;
        if (g.pressure >= SPARE_SHELTER_UNTIL) late++;
        assert.ok(100 - p.hp <= seep, `hurt ${(100 - p.hp).toFixed(2)} under an intact roof at ${g.elapsed.toFixed(2)} s`);
      }
    }
    // Twisters and quakes usually tear the house open before the final stretch.
    assert.ok(covered > 300 && (late > 60 || ["tornado", "quake"].includes(kind)), "sheltered through the final stretch too");
  });
}
