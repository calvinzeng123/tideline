import test from "node:test";
import assert from "node:assert/strict";
import { addPlayer, newGame, STEP } from "../src/sim.js";
import { updateHazard, vortexAt, weatherForces } from "../src/disasters.js";
import { getMap } from "../src/terrain.js";
import { Room } from "../src/room.js";
import { damageProp, stepDamage } from "../src/structures.js";
import { stepDebris, collidePlayer } from "../src/debris.js";
import { hazardAdvice, mapHazardKeys } from "../src/field-guidance.js";
import { nearbyThreat } from "../src/threat-cues.js";
import { quakeMotionAt } from "../src/storm-variants.js";

function event(kind, seed, variant) {
  const game = newGame("", seed);
  const map = getMap(seed, "field");
  Object.defineProperty(game, "map", { configurable: true, value: map });
  Object.assign(game, {
    mapKind: "field",
    phase: "impact",
    stage: 1,
    disaster: kind,
    duration: 42,
    remaining: 42,
    cargo: [],
  });
  game.hazard.variant = variant;
  addPlayer(game, "a", "巡查员");
  return game;
}
function at(game, t) {
  game.elapsed = t;
  game.remaining = game.duration - t;
  updateHazard(game, game.map);
  return game.hazard;
}
test("the satellite vortex moves around its parent and exerts measurable lift and lateral force in its own core", () => {
  const g = event("tornado", 22, "satellite-vortex"),
    h = at(g, 8),
    s = h.satellite;
  const open = { roofHeight: () => null, protectedAt: () => false };
  const base = { ...h, satellite: undefined };
  const x = s.x + s.radius * 0.35,
    z = s.z;
  const testWind = (field) => {
    const p = { x, z, y: 3, vx: 0, vz: 0, vy: 0, hp: 100, grace: 0 };
    const ay = weatherForces(
      { ...g, hazard: field },
      open,
      p,
      0,
      3,
      0.1,
      false,
    );
    return { p, ay };
  };
  const twin = testWind(h),
    single = testWind(base);
  assert.ok(twin.ay > single.ay + 8);
  assert.ok(
    Math.hypot(twin.p.vx - single.p.vx, twin.p.vz - single.p.vz) > 0.15,
  );
  assert.ok(twin.p.hp < single.p.hp);
  const flow = vortexAt(h, x, z);
  assert.ok(Math.abs(flow.wind - Math.hypot(flow.ux, flow.uz)) < 1e-6);
  assert.equal(nearbyThreat(g, { x, z, y: 3 }).label, "卫星风柱");
  assert.ok(
    hazardAdvice("tornado", h, { x, y: 3, z }, open, g).reading.startsWith(
      "卫星风柱",
    ),
  );
  const angle = Math.atan2(s.z - h.z, s.x - h.x);
  at(g, 12);
  assert.ok(
    Math.cos(Math.atan2(h.satellite.z - h.z, h.satellite.x - h.x) - angle) <
      0.8,
  );
});
test("an aftershock travels from its own source with a directional envelope and a quiet interval", () => {
  const g = event("quake", 38, "aftershock-sequence"),
    q = at(g, 9).quake,
    a = q.aftershock;
  const x = a.x + 12 * a.dx,
    z = a.z + 12 * a.dz,
    reverse = { x: a.x - 12 * a.dx, z: a.z - 12 * a.dz };
  const crest = a.onset + 12 / q.speed + 0.32;
  assert.ok(quakeMotionAt(q, crest, x, z).after > 0.8);
  assert.ok(
    quakeMotionAt(q, crest, x, z).after >
      1.8 * quakeMotionAt(q, crest, reverse.x, reverse.z).after,
  );
  assert.equal(quakeMotionAt(q, a.onset + 0.01, x, z).after, 0);
  assert.ok(quakeMotionAt(q, a.onset - 1, x, z).level < 0.03);
  assert.ok(quakeMotionAt(q, a.onset + 5, x, z).after < 0.05);
  g.elapsed = crest;
  const p = () => ({
    x,
    z,
    y: 2,
    vx: 0,
    vz: 0,
    vy: 0,
    hp: 100,
    grace: 0,
    grounded: true,
  });
  const grounded = p(),
    airborne = { ...p(), grounded: false };
  for (const person of [grounded, airborne])
    weatherForces(g, g.map, person, 0, 2, 0.1, false);
  assert.ok(Math.hypot(grounded.vx, grounded.vz) > 0.3);
  assert.equal(Math.hypot(airborne.vx, airborne.vz), 0);
  assert.equal(nearbyThreat(g, grounded).label, "余震源");
  const next = at(g, a.onset + 7).quake.aftershock;
  assert.equal(next.index, 2);
  assert.ok(next.onset > a.onset + 5);
  assert.ok(Math.hypot(next.x - a.x, next.z - a.z) > 5);
});
test("an aftershock transfers load to a real column and the same column survives in the quiet interval", () => {
  function trial(during) {
    const g = event("quake", 38, "aftershock-sequence");
    const b = g.map.landmark,
      part = g.map.parts.find((p) => p.id === b.parts.supportFR);
    const h = at(g, 10),
      a = h.quake.aftershock;
    Object.assign(a, { x: part.x - 1, z: part.z, dx: 1, dz: 0 });
    damageProp(g, part, part.hp * 0.63);
    g.elapsed = a.onset + (during ? 0.48 : -1.22);
    stepDamage(g, STEP, false);
    return g.strain[part.id] || 0;
  }
  assert.equal(trial(true), 2);
  assert.equal(trial(false), 1);
});
test("both mapped chutes produce downhill collision bodies and alternate without doubling the rock budget", () => {
  const g = event("landslide", 23, "split-chute"),
    map = g.map;
  const releases = [],
    snapshots = new Map();
  let firstBounces = 0,
    maxActive = 0;
  for (let frame = 1; frame <= 610; frame++) {
    const t = frame * STEP,
      h = at(g, t);
    const last = g.falls;
    stepDebris(g, map, STEP);
    if (g.falls > last) {
      const pair = g.debris.filter(
        (b) => b.kind === "slide" && [last * 2, last * 2 + 1].includes(b.id),
      );
      const chute = h.slide.activeLane ? h.slide.branch : h.slide;
      assert.equal(pair.length, 2);
      for (const stone of pair) {
        assert.ok(Math.hypot(stone.x - chute.x, stone.z - chute.z) < 6.8);
        assert.ok(stone.vx * chute.dx + stone.vz * chute.dz > 0);
        assert.ok(stone.mass > 500);
        if (last === 3) snapshots.set(stone.id, { ...stone });
      }
      releases.push(h.slide.activeLane);
    }
    firstBounces = Math.max(
      firstBounces,
      ...g.debris.map((b) => b.bounces || 0),
    );
    maxActive = Math.max(
      maxActive,
      g.debris.filter((b) => b.kind === "slide").length,
    );
  }
  assert.deepEqual(releases.slice(0, 9), [0, 0, 0, 1, 1, 1, 0, 0, 0]);
  assert.ok(firstBounces > 0 && maxActive <= 20);
  const first = g.hazard.slide,
    second = first.branch;
  assert.ok(Math.hypot(first.x - second.x, first.z - second.z) > 18);
  for (const s of [first, second])
    assert.ok(
      map.groundHeight(s.x, s.z) >
        map.groundHeight(s.x + s.dx * 18, s.z + s.dz * 18) + 0.25,
    );
  const rock = snapshots.get(6),
    speed = Math.hypot(rock.vx, rock.vz);
  const p = {
    x: rock.x + (rock.vx / speed) * (rock.radius + 0.1),
    z: rock.z + (rock.vz / speed) * (rock.radius + 0.1),
    y: rock.y - 0.7,
    vy: 0,
    vx: 0,
    vz: 0,
    grace: 0,
    hp: 100,
  };
  g.debris = [rock];
  collidePlayer(g, p);
  assert.ok(p.hp < 100 && Math.hypot(p.vx, p.vz) > 1);
});
test("broadcasts preserve the second hazard and the correct active danger sources on both clients", () => {
  for (const [kind, seed, v] of [
    ["tornado", 22, "satellite-vortex"],
    ["quake", 38, "aftershock-sequence"],
    ["landslide", 23, "split-chute"],
  ]) {
    const g = event(kind, seed, v);
    at(g, 9.3);
    if (kind === "tornado") {
      g.secondaryDisaster = "hail";
      g.secondaryHazard = { intensity: 0.6, hailRadius: 0.022 };
    }
    const room = new Room("QA", "host");
    room.game = g;
    const received = [];
    for (const id of ["a", "b"])
      room.peers.set(id, (frame) => received.push(JSON.parse(frame).state));
    room.broadcast();
    assert.deepEqual(received[0], received[1]);
    const s = received[0];
    assert.equal(s.hazard.variant, v);
    const keys = mapHazardKeys(s).map((k) => k[1]);
    if (kind === "tornado") {
      assert.ok(keys.includes("卫星风柱"));
      assert.ok(keys.includes("露天降雹区"));
    }
    if (kind === "landslide") assert.ok(keys.includes("活跃沟口"));
    if (kind === "quake") assert.ok(keys.includes("余震来向"));
    assert.deepEqual(mapHazardKeys({ ...s, phase: "unknown" }), []);
  }
});

test("a rolling stone passes below an elevated railing and rebounds when it hits the same railing at deck height", () => {
  function trial(y) {
    const g = event("quake", 38, null),
      r = 0.35;
    const terrain = Object.create(g.map);
    Object.defineProperties(terrain, {
      groundHeight: { value: () => 0 },
      roofHeight: { value: () => null },
      nearbyObstacles: {
        value: () => [{ x: 0, z: 0, r: 0.6, height: 4.4, bands: [[3.2, 4.4]] }],
      },
    });
    Object.defineProperty(g, "map", { value: terrain, configurable: true });
    const b = {
      id: 0,
      kind: "slide",
      age: 0,
      bounces: 0,
      x: -0.88,
      y,
      z: 0,
      vx: 5,
      vy: 0,
      vz: 0,
      radius: r,
      mass: 465,
    };
    g.debris = [b];
    stepDebris(g, terrain, STEP);
    return b.vx;
  }
  assert.ok(trial(0.44) > 0);
  assert.ok(trial(3.6) < 0);
});
