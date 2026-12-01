import test from "node:test";
import assert from "node:assert/strict";
import { floodContactLines, floodContactOpen } from "../src/inundation.js";
import {
  calmHazard,
  updateHazard,
  waterHeightAt,
  weatherForces,
} from "../src/disasters.js";
import { getMap } from "../src/terrain.js";

const map = getMap(9);
const hall = map.landmark;

test("the hall entrance has separate foam along the jambs and the door below its lintel", () => {
  const edges = floodContactLines(map);
  const entrance = edges.filter((line) => line.part === hall.parts.front);
  const door = entrance.find((line) => line.door === hall.door.id);
  assert.equal(entrance.length, 3);
  assert.ok(
    Math.abs(
      Math.hypot(door.b.x - door.a.x, door.b.z - door.a.z) - hall.door.width,
    ) < 1e-6,
  );
  assert.equal(door.low, hall.floor);
  assert.equal(door.high, hall.floor + hall.door.height);
  assert.equal(floodContactOpen(door, {}, {}), false);
  assert.equal(floodContactOpen(door, {}, { [hall.door.id]: true }), true);
  assert.ok(
    entrance
      .filter((line) => !line.door)
      .every((line) => !floodContactOpen(line, {}, { [hall.door.id]: true })),
  );
  assert.ok(
    entrance.every((line) =>
      floodContactOpen(line, { [hall.parts.front]: true }, {}),
    ),
  );
  assert.ok(
    edges
      .filter((line) => line.owner === hall.propId)
      .every((line) => floodContactOpen(line, { [hall.propId]: true }, {})),
  );
  for (const edge of edges) {
    assert.ok(Number.isFinite(edge.low) && edge.high > edge.low);
    assert.ok(Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z) > 0.1);
  }
});

test("a real wave inundates the tramway hall ground floor while the upper hall remains dry in place", () => {
  const game = {
    seed: 9,
    round: 1,
    stage: 0,
    phase: "impact",
    mode: "classic",
    elapsed: 20.8,
    duration: 42,
    remaining: 21.2,
    disaster: "tsunami",
    hazard: { ...calmHazard(), variant: "wave-train" },
    destroyed: {},
    doors: {},
  };
  updateHazard(game, map);
  const h = game.hazard,
    water = waterHeightAt(h, hall.x, hall.z);
  const floor = hall.floor,
    upper = floor + hall.rise * 2;
  assert.ok(water > floor + 1.5 && water < upper);
  const wetPlayer = (y) => ({
    x: hall.x,
    z: hall.z,
    y,
    hp: 100,
    vx: 0,
    vz: 0,
    grace: 0,
  });
  const low = wetPlayer(floor),
    high = wetPlayer(upper);
  for (const p of [low, high]) {
    const wet = Math.max(0, Math.min(1, (water - p.y) / 1.4));
    weatherForces(game, map, p, wet, map.groundHeight(p.x, p.z), 0.25);
  }
  assert.ok(low.hp < 100 && Math.hypot(low.vx, low.vz) > 0);
  assert.equal(high.hp, 100);
  assert.equal(high.vx, 0);
  assert.equal(high.vz, 0);
  const ground = map.groundHeight(hall.x, hall.z);
  game.elapsed = 42;
  game.remaining = 0;
  updateHazard(game, map);
  assert.equal(waterHeightAt(h, hall.x, hall.z), 0);
  assert.equal(map.groundHeight(hall.x, hall.z), ground);
});
