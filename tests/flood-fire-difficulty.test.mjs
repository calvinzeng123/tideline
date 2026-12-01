import {evacuationInput} from "./field-evacuation.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { addPlayer, newGame, startFieldPractice, stepGame } from "../src/sim.js";
import { citySurfaceFuelAt, fireHeatAt, smokeDensityAt, wildfireExposureAt } from "../src/disasters.js";

function trial(kind, form, mode, evacuate) {
  const game = newGame("", 123, mode);
  addPlayer(game, "local", "队员");
  const player = addPlayer(game, "guest", "队友");
  assert.ok(startFieldPractice(game, "local", kind, form));
  const map = game.map;
  // In the tramway field the station is between the landing and the high point.
  // Take the western alley and switch back up the exposed slope.
  const route = evacuate ? (kind === "tsunami"
    ? [{ x: -7, z: 5 }, { x: -15, z: 9 }, map.LIGHTHOUSE]
    : [map.FIREBREAK]) : [];
  const inputs = new Map();
  let lowest = 100;
  const memory={};
  while (game.phase === "warning" || game.phase === "impact") {
    if (route.length) {
      const dx = route[0].x - player.x;
      const dz = route[0].z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.65) {
        inputs.clear();
        route.shift();
      } else {
        inputs.set(player.id, { x: dx / distance, z: dz / distance, sprint: true });
      }
    }
    if (!route.length && evacuate) evacuationInput(game,player,memory,inputs);
    stepGame(game, inputs);
    if (player.elimination || !player.alive) return { escaped: false, lowest: 0 };
    lowest = Math.min(lowest, player.hp);
  }
  assert.equal(game.collapse, null);
  return { escaped: true, lowest };
}

for (const kind of ["tsunami", "wildfire"]) {
  test(kind + " punishes idling and allows evacuation under ordinary player controls", () => {
    for (const [form, mode] of [["standard","classic"], ["variant","expedition"]]) {
      assert.equal(trial(kind, form, mode, false).escaped, false, mode);
      const safe = trial(kind, form, mode, true);
      assert.ok(safe.escaped && safe.lowest > (kind==="tsunami" ? 50 : 65), mode);
    }
  });
}

test("the wind carries a harmful plume onto nonflammable pavement while a crosswind escape keeps the same footing", () => {
  const game = newGame("", 123);
  addPlayer(game, "local", "队员");
  startFieldPractice(game, "local", "wildfire", "standard");
  while (game.phase === "warning" || game.elapsed < 7.5) stepGame(game, new Map());
  const { map } = game;
  const { x, z } = map.SPAWN;
  const fire = game.hazard.fire;
  assert.equal(citySurfaceFuelAt(map, x, z, game.destroyed), 0);
  assert.equal(fireHeatAt(map, fire, x, z, game.destroyed), 0);
  assert.ok(smokeDensityAt(fire, x, z) > .4);
  assert.ok(smokeDensityAt(fire, x - 26*fire.dz, z + 26*fire.dx) < .01);
  assert.ok(game.players[0].hp < 100 || game.players[0].elimination);
  assert.equal(game.collapse, null);
});

test("wind carries smoke under an open canopy and through an open street-level door", () => {
  const street = {protectedAt: () => false, groundHeight: () => 1, roofHeight: () => 4,
    buildingAt: () => undefined};
  const timberless = { ...street, buildingAt: () => ({style: "masonry", door: {id: "entry"}}) };
  const fire = {x: 0, z: 0, dx: 1, dz: 0, length: 4, spread: 2, smokeReach: 40};
  assert.equal(fireHeatAt(street, fire, 16, 0, {}), 0);
  const openAir = wildfireExposureAt(street, fire, 16, 0, 1);
  const ajar = wildfireExposureAt(timberless, fire, 16, 0, 1, {}, {entry: true});
  assert.ok(openAir > ajar && ajar > .15);
  assert.equal(wildfireExposureAt(timberless, fire, 16, 0, 1), 0);
});
