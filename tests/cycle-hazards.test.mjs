import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer } from "../src/sim.js";
import { updateHazard, waterHeightAt } from "../src/disasters.js";
import { updateLocalWeather } from "../src/evolving-hazards.js";
import { getMap } from "../src/terrain.js";
import { makeCargo } from "../src/salvage.js";
import { pressureAt } from "../src/pressure.js";

const DURATION = 42;
// One impact snapshot of a cycle round at `t` seconds.
function at(kind, t, seed = 7, stage = 1) {
  const g = newGame("TEST", seed, "classic");
  const map = getMap(seed, "field");
  Object.defineProperty(g, "map", { value: map, configurable: true });
  g.cargo = makeCargo(map);
  g.mapKind = "field";
  const p = addPlayer(g, "a", "甲");
  Object.assign(p, { spectating: false, space: "field", x: map.SPAWN.x, z: map.SPAWN.z, y: map.groundHeight(map.SPAWN.x, map.SPAWN.z) });
  Object.assign(g, { phase: "impact", disaster: kind, stage, duration: DURATION, cycle: true });
  g.elapsed = t;
  g.remaining = DURATION - t;
  g.pressure = pressureAt(t, DURATION, stage);
  g.hazard.variant = null;
  updateHazard(g, map);
  return g;
}

test("pressured force keeps climbing to the final seconds instead of fading out", () => {
  for (const kind of ["tsunami", "tornado", "quake", "hail", "landslide", "wildfire"]) {
    const early = at(kind, 6).hazard.intensity,
      mid = at(kind, 20).hazard.intensity,
      late = at(kind, 41.9).hazard.intensity;
    assert.ok(mid > early && late > mid, kind);
    assert.ok(late > 1.05, kind);
  }
});

test("tsunami floodwater keeps rising and new crests keep arriving", () => {
  const spawn = at("tsunami", 0).map.SPAWN;
  const level = (t) => at("tsunami", t).hazard.water;
  assert.ok(level(40) > level(20) && level(20) > level(8));
  const late = at("tsunami", 38).hazard;
  assert.ok(late.trailCrest > 0 && Number.isFinite(late.trailFront));
  assert.ok(!late.backwash);
  assert.ok(waterHeightAt(late, spawn.x, spawn.z) > waterHeightAt(at("tsunami", 12).hazard, spawn.x, spawn.z));
});

test("tornado grows a second core, widens and stays over the island", () => {
  const early = at("tornado", 3).hazard,
    late = at("tornado", 40).hazard;
  assert.equal(early.satellite, undefined);
  assert.ok(late.satellite);
  assert.ok(late.radius > early.radius);
  for (let t = 0; t <= 42; t += 1) {
    const h = at("tornado", t).hazard;
    assert.ok(Math.hypot(h.twisterX - h.x, h.twisterZ - h.z) < 1e-9);
    const s = at("tornado", t).map.SPAWN;
    assert.ok(Math.hypot(h.x - s.x, h.z - s.z) < 60, "core left the island at " + t);
  }
});

test("lightning strikes come faster and wider as pressure builds", () => {
  const strikes = (from, to) => {
    const g = at("lightning", from);
    const ids = new Set();
    for (let t = from; t < to; t += 1 / 30) {
      g.elapsed = t;
      g.remaining = DURATION - t;
      g.pressure = pressureAt(t, DURATION, 1);
      updateHazard(g, g.map);
      if (g.hazard.strike && g.hazard.strike.time >= 0 && g.hazard.strike.time < 1 / 30) ids.add(g.hazard.strike.id);
    }
    return { count: ids.size, radius: g.hazard.strike.radius };
  };
  const early = strikes(0, 10),
    late = strikes(32, 42);
  assert.ok(late.count >= early.count * 2, `${early.count} -> ${late.count}`);
  assert.ok(late.radius > early.radius);
});

test("hail, quake, landslide and wildfire all escalate", () => {
  const hail = (t) => at("hail", t).hazard;
  assert.ok(hail(40).hailRadius > hail(4).hailRadius && hail(40).hailFlux > hail(4).hailFlux);
  assert.ok(at("quake", 40).hazard.quake.cycle < at("quake", 4).hazard.quake.cycle);
  const slide = (t, seed) => at("landslide", t, seed).hazard.slide;
  assert.ok(slide(40, 23).width > slide(4, 23).width);
  assert.ok(slide(40, 23).branch, "second chute opens");
  const fire = (t) => at("wildfire", t, 8).hazard.fire;
  assert.ok(fire(40).length - fire(30).length > fire(12).length - fire(2).length);
  assert.ok(fire(40).spot && !fire(5).spot);
});

test("local danger cells come more often late in a round", () => {
  const cells = (from, to) => {
    const g = at("hail", from);
    const ids = new Set();
    for (let t = from; t < to; t += 0.25) {
      g.elapsed = t;
      g.pressure = pressureAt(t, DURATION, 1);
      updateLocalWeather(g, g.map);
      for (const e of g.hazard.localEvents ?? []) ids.add(e.id);
    }
    return ids.size;
  };
  assert.ok(cells(27, 42) > cells(3, 18), `${cells(3, 18)} -> ${cells(27, 42)}`);
});

test("rounds outside the cycle keep their original tuning", () => {
  const g = at("tsunami", 20);
  const legacy = newGame("TEST", 7, "expedition");
  assert.equal(legacy.pressure, null);
  assert.ok(g.hazard.intensity !== undefined);
});
