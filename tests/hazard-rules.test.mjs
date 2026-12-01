import test from "node:test";
import assert from "node:assert/strict";
import {
  DISASTERS,
  HAZARD_VARIANTS,
  calmHazard,
  citySurfaceFuelAt,
  fireHeatAt,
  fireSources,
  hailCoverageAt,
  hazardVariant,
  surgeAt,
  updateHazard,
  waterHeightAt,
  weatherForces,
  wildfireExposureAt,
} from "../src/disasters.js";
import { Room } from "../src/room.js";
import {
  addPlayer,
  newGame,
  setDoubleHazards,
  stackCycleDeck,
  startRound,
  stepGame,
  STEP,
} from "../src/sim.js";
import { FIELD_IDS, getMap } from "../src/terrain.js";

const flat = {
  SPAWN: { x: 0, z: 0 },
  LIGHTHOUSE: { x: 19, z: 17 },
  groundHeight: () => 2,
  protectedAt: () => false,
  roofHeight: () => null,
  ceilingHeight: () => null,
};

function responder(x = 0, z = 0, y = 2) {
  return {
    x,
    z,
    y,
    vx: 0,
    vy: 0,
    vz: 0,
    hp: 100,
    grace: 0,
    alive: true,
    grounded: true,
  };
}

function event(kind, variant, seed = 12) {
  return {
    hazard: { ...calmHazard(), variant },
    phase: "impact",
    mode: "classic",
    disaster: kind,
    elapsed: 0,
    remaining: 42,
    duration: 42,
    stage: 1,
    seed,
    destroyed: {},
    doors: {},
    players: [responder()],
  };
}

function at(game, time, map = flat) {
  game.elapsed = time;
  game.remaining = game.duration - time;
  return updateHazard(game, map);
}

function finish(game) {
  game.elapsed = game.duration - STEP;
  stepGame(game, new Map());
}

test("both game modes keep all seven natural disaster terrains walkable through warning, impact and settlement, including paired weather snapshots", () => {
  for (const mode of ["classic", "expedition"]) {
    const room = new Room("ABCDEF", "secret", () => {});
    const game = (room.game = newGame("ABCDEF", 42, mode));
    const player = addPlayer(game, "host", "队员");
    let state;
    room.peers.set("host", (packet) => {
      state = JSON.parse(packet).state;
    });
    // Classic rooms run the random cycle; stack the seven natural disasters to cover each terrain.
    if (mode === "classic") stackCycleDeck(game, DISASTERS);
    startRound(game, "host");
    finish(game);
    const seen = new Set();
    let pairs = 0;
    for (let stage = 1; stage <= 7; stage++) {
      assert.equal(game.phase, "unknown");
      room.broadcast();
      assert.equal(state.disaster, null);
      assert.deepEqual(state.hazard, calmHazard());
      assert.equal(state.secondaryHazard, null);
      assert.equal(state.groundPlan, undefined);
      assert.deepEqual(state.groundNotices, []);
      finish(game);
      const kind = game.disaster;
      seen.add(kind);
      assert.equal(game.phase, "warning");
      assert.equal(game.groundPlan, null);
      assert.equal(game.collapse, null);
      assert.equal(game.hazard.variant, hazardVariant(game.seed, stage, kind));
      const spawn = { x: player.x, z: player.z };
      finish(game);
      assert.equal(game.phase, "impact");
      if (kind === "lightning" || game.secondaryDisaster === "lightning") {
        const bunker = game.map.SHELTER;
        Object.assign(player, {
          x: bunker.x,
          z: bunker.z,
          y: game.map.groundHeight(bunker.x, bunker.z),
        });
        assert.ok(
          game.map.protectedAt("lightning", player.x, player.z, game.destroyed),
        );
      }
      game.elapsed = 15;
      stepGame(game, new Map());
      room.broadcast();
      assert.equal(state.disaster, kind);
      assert.equal(state.hazard.variant, game.hazard.variant);
      if (state.secondaryDisaster) {
        pairs++;
        assert.deepEqual(
          state.secondaryHazard.variant,
          game.secondaryHazard.variant,
        );
      }
      assert.equal(state.collapse, null);
      assert.equal(state.groundAdds, undefined);
      assert.deepEqual(game.groundNotices, []);
      assert.ok(game.map.groundHeight(spawn.x, spawn.z) > 0);
      assert.equal(player.lost, false);
      finish(game);
      if (mode === "classic") {
        assert.equal(game.phase, "intermission");
        assert.deepEqual(game.lastOutcome.survivors, ["host"], kind);
      } else {
        assert.equal(game.phase, stage === 7 ? "result" : "recovery");
        assert.equal(player.alive, true, kind);
      }
      if (stage < 7) finish(game);
    }
    assert.deepEqual(seen, new Set(DISASTERS));
    if (mode === "expedition") assert.equal(pairs, 0);
  }
});

test("variant choices replay deterministically and each alternate coexists with the original event", () => {
  for (const [id, { kind }] of Object.entries(HAZARD_VARIANTS)) {
    const seeds = Array.from({ length: 50 }, (_, seed) => seed);
    const variants = seeds.map((seed) => hazardVariant(seed, 1, kind));
    assert.deepEqual(new Set(variants), new Set([null, id]));
    assert.deepEqual(
      variants,
      seeds.map((seed) => hazardVariant(seed, 1, kind)),
    );
  }
  assert.deepEqual(new Set(Object.values(HAZARD_VARIANTS).map(v=>v.kind)),new Set(DISASTERS));
});

test("the delayed tsunami crest raises local water, pushes submerged responders and leaves a high floor dry", () => {
  const ordinary = event("tsunami", null);
  const train = event("tsunami", "wave-train");
  at(ordinary, 14);
  at(train, 14);
  const h = train.hazard;
  const x = h.dirX * h.trailFront,
    z = h.dirZ * h.trailFront;
  assert.ok(h.front - h.trailFront > 4 * h.width);
  const lowWater = waterHeightAt(ordinary.hazard, x, z);
  const highWater = waterHeightAt(h, x, z);
  assert.ok(highWater - lowWater > 5);
  assert.ok(surgeAt(h, x, z) > surgeAt(ordinary.hazard, x, z) + 5);
  const trial = (game, feet) => {
    const player = responder(x, z, feet);
    const wet = Math.min(
      1,
      Math.max(0, waterHeightAt(game.hazard, x, z) - feet),
    );
    weatherForces(game, flat, player, wet, feet, 1, false);
    return player;
  };
  assert.equal(trial(ordinary, lowWater + 0.3).hp, 100);
  const submerged = trial(train, lowWater + 0.3);
  assert.ok(submerged.hp < 94);
  assert.ok(submerged.vx * h.dirX + submerged.vz * h.dirZ > 4);
  assert.deepEqual(
    trial(train, highWater + 0.5),
    responder(x, z, highWater + 0.5),
  );
});

test("flying embers ignite a second downwind burn, respecting water, gravel breaks, elevation and intact floors", () => {
  const ordinary = event("wildfire", null),
    spot = event("wildfire", "spot-fire");
  at(spot, 8.49);
  assert.equal(fireSources(spot.hazard.fire).length, 1);
  at(spot, 9);
  at(ordinary, 9);
  const fire = spot.hazard.fire,
    landing = fire.spot;
  const x = landing.x + landing.dx,
    z = landing.z + landing.dz;
  assert.ok((x - fire.x) * fire.dx + (z - fire.z) * fire.dz > fire.length);
  assert.equal(fireSources(fire).length, 2);
  assert.equal(fireHeatAt(flat, ordinary.hazard.fire, x, z, {}), 0);
  assert.ok(fireHeatAt(flat, fire, x, z, {}) > 0.5);
  assert.equal(
    fireHeatAt({ ...flat, groundHeight: () => 0 }, fire, x, z, {}),
    0,
  );
  assert.equal(
    fireHeatAt({ ...flat, protectedAt: () => true }, fire, x, z, {}),
    0,
  );
  assert.equal(
    wildfireExposureAt({ ...flat, ceilingHeight: () => 7 }, fire, x, z, 2),
    0,
  );
  assert.ok(
    wildfireExposureAt(flat, fire, x, z, 12) <
      0.2 * wildfireExposureAt(flat, fire, x, z, 2),
  );
  for (const [game, burns] of [
    [ordinary, false],
    [spot, true],
  ]) {
    const player = responder(x, z);
    weatherForces(game, flat, player, 0, 2, 1, false);
    assert.equal(player.hp < 95, burns);
  }
  at(spot, 12);
  assert.equal(spot.hazard.fire.spot.x, landing.x);
  assert.ok(spot.hazard.fire.spot.length > landing.length);
});

test("embers land on dry combustible ground across field seeds", () => {
  const themes = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const map = getMap(seed),
      fire = event("wildfire", "spot-fire", seed);
    at(fire, 9, map);
    const site = fire.hazard.fire.spot;
    assert.ok(site, map.id + " " + seed);
    assert.ok(map.groundHeight(site.x, site.z) >= 0.45);
    assert.ok(citySurfaceFuelAt(map, site.x, site.z, {}) >= 0.4);
    assert.equal(map.protectedAt("wildfire", site.x, site.z, {}), false);
    themes.add(map.id);
  }
  assert.deepEqual(themes, new Set(FIELD_IDS));
});

test("city asphalt, crosswalks and stone markets do not burn without fuel, but nearby street cargo can ignite", () => {
  for (const seed of [7, 8, 9]) {
    const map = getMap(seed);
    const { x, z } = map.district;
    const fire = { x, z, dx: 1, dz: 0, length: 5, spread: 3 };
    assert.equal(citySurfaceFuelAt(map, x, z), 0, map.id);
    assert.equal(fireHeatAt(map, fire, x, z, {}, true), 0);
    const street = {
      ...map,
      props: [{ id: "crate", type: "crates" }],
      nearbyObstacles: () => [{ propId: "crate", x, z, r: 0.6 }],
    };
    assert.ok(fireHeatAt(street, fire, x, z, {}, true) > 0.6);
    assert.ok(citySurfaceFuelAt(street, x + 1.8, z) < 0.25);
    assert.equal(fireHeatAt(street, fire, x, z, { crate: true }, true), 0);
    const early = event("wildfire", "spot-fire", seed);
    at(early, 2, map);
    const source = early.hazard.fire;
    assert.ok(fireHeatAt(map, source, source.x, source.z, {}) > 0.3, map.id);
  }
});

test("moving hail bands transport the high energy flux across the map, and an intact floor shields the player", () => {
  const game = event("hail", "hail-squalls");
  at(game, 7);
  const h = game.hazard,
    axis = { ...h.squall };
  const x = axis.dx * axis.front,
    z = axis.dz * axis.front;
  const outside = {
    x: x + axis.dx * axis.width * 3,
    z: z + axis.dz * axis.width * 3,
  };
  const trial = (map, x, z) => {
    const p = responder(x, z);
    weatherForces(game, map, p, 0, 2, 1, false);
    return p.hp;
  };
  assert.ok(hailCoverageAt(h, x, z) > 0.99);
  assert.ok(hailCoverageAt(h, outside.x, outside.z) < 0.001);
  assert.ok(trial(flat, x, z) < 99.6);
  assert.ok(trial(flat, outside.x, outside.z) > 99.99);
  assert.equal(trial({ ...flat, ceilingHeight: () => 7 }, x, z), 100);
  at(game, 17);
  assert.ok(Math.abs(h.squall.front - axis.front) > axis.width);
  assert.ok(hailCoverageAt(h, x, z) < 0.1);
});

test("a double lightning discharge hits the same warned site twice with distinct timed impulses", () => {
  function discharges(variant) {
    const game = event("lightning", variant);
    const pulses = [];
    let secondWarning = 0;
    for (let frame = 0; frame < 192; frame++) {
      const time = frame * STEP,
        pulse = at(game, time);
      const strike = game.hazard.strike;
      if (strike.sequence === 1 && strike.time < 0) secondWarning++;
      if (!pulse) continue;
      const player = responder(strike.x, strike.z);
      weatherForces(game, flat, player, 0, 2, STEP, pulse);
      assert.equal(player.hp, 14);
      pulses.push({ id: strike.id, x: strike.x, z: strike.z, time });
    }
    return { pulses, secondWarning };
  }
  assert.equal(discharges(null).pulses.length, 1);
  const first = discharges("double-strike");
  assert.deepEqual(first, discharges("double-strike"));
  assert.ok(first.secondWarning >= 35);
  assert.equal(first.pulses.length, 2);
  const [one, two] = first.pulses;
  assert.notEqual(one.id, two.id);
  assert.equal(one.x, two.x);
  assert.equal(one.z, two.z);
  assert.ok(Math.abs(two.time - one.time - 0.95) <= STEP);
});
