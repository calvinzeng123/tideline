import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, startFieldPractice, setOpeningField, startRound, stepGame, placeTrap, fireTrap, STEP } from "../src/sim.js";
import { RACE_ID, CASTLE_ID, courseLayout, courseFloor, trapById, ENERGY_MAX, FIRE_COST, TRAPS } from "../src/course.js";

const idle = new Map();
function next(g) { g.elapsed = g.duration - 0.001; stepGame(g, idle); }
function put(p, L, x, z) { Object.assign(p, { x, z, y: L.floorY, vx: 0, vy: 0, vz: 0, driftX: 0, driftZ: 0, grounded: true, grace: 0 }); }
function castleRoom(names = ["a", "b", "c"]) {
  const g = newGame("ABCDEF", 77);
  for (const n of names) addPlayer(g, n, n.toUpperCase());
  assert.ok(setOpeningField(g, names[0], CASTLE_ID));
  assert.ok(startRound(g, names[0]));
  next(g);
  return g;
}

test("the race opens behind a shut gate, saves checkpoints, respawns from them and ends after the first finish", () => {
  const g = newGame("", 11), p = addPlayer(g, "p", "P");
  assert.ok(startFieldPractice(g, "p", RACE_ID));
  const L = courseLayout(RACE_ID);
  assert.equal(g.flight, RACE_ID);
  assert.equal(g.phase, "warning");
  // The gate holds until the start.
  for (let i = 0; i < 90; i++) stepGame(g, new Map([["p", { x: 0, z: -1, sprint: true }]]));
  assert.ok(p.z > L.gateZ, "gate held");
  next(g);
  assert.equal(g.phase, "impact");
  const rec = g.course.runners.p;
  put(p, L, L.checkpoints[0].x, L.checkpoints[0].z - 1);
  stepGame(g, idle);
  assert.equal(rec.cp, 1);
  // A dunk sends the runner back to the checkpoint, with no life lost.
  p.y = L.killY - 0.5; p.grounded = false;
  stepGame(g, idle);
  assert.equal(rec.falls, 1);
  assert.equal(rec.out, false);
  assert.ok(Math.abs(p.z - L.checkpoints[0].z) < 3 && p.grace > 0);
  put(p, L, 0, L.finishZ - 1.5);
  stepGame(g, idle);
  assert.ok(rec.finishedAt != null && rec.place === 1);
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.phase, "intermission");
  assert.equal(g.lastOutcome.course.verdict, "race");
  assert.deepEqual(g.lastOutcome.survivors, ["p"]);
  // The course comes round again.
  next(g);
  assert.equal(g.flight, RACE_ID);
});

test("the castle warden alone may place and spring traps, within energy, spacing and the protected areas", () => {
  const g = castleRoom();
  const c = g.course, L = courseLayout(CASTLE_ID);
  assert.equal(g.phase, "warning");
  assert.equal(c.warden, "c", "the last joiner guards the first castle");
  assert.equal(c.runners.c, undefined);
  assert.equal(c.energy, ENERGY_MAX);
  assert.equal(placeTrap(g, "a", "punch", 0, -30), false, "runners cannot build");
  assert.equal(placeTrap(g, "c", "punch", 0, L.gateZ - 1), false, "not in the start pen");
  assert.ok(c.notice?.text);
  assert.equal(placeTrap(g, "c", "punch", 0, L.checkpoints[0].z), false, "not on a checkpoint");
  assert.ok(placeTrap(g, "c", "punch", 0, -30));
  assert.equal(c.energy, ENERGY_MAX - trapById.punch.cost);
  assert.equal(placeTrap(g, "c", "spikes", 0.5, -31), false, "too close to the last");
  assert.equal(placeTrap(g, "c", "nonsense", 0, -40), false);
  const id = c.traps[0].id;
  assert.equal(fireTrap(g, "c", id), false, "nothing fires in the build phase");
  next(g);
  assert.equal(g.phase, "impact");
  const before = c.energy;
  assert.ok(fireTrap(g, "c", id));
  assert.equal(c.energy, before - FIRE_COST);
  assert.equal(fireTrap(g, "c", id), false, "cooling down");
  assert.equal(fireTrap(g, "a", id), false);
  // Energy runs out.
  c.energy = 1;
  assert.equal(placeTrap(g, "c", "darts", 0, -60), false);
  assert.equal(c.notice.text, "能量不足");
  assert.ok(TRAPS.length === 9);
});

test("a sprung trapdoor opens a hole in the floor, then shuts", () => {
  const g = castleRoom();
  const c = g.course, L = courseLayout(CASTLE_ID);
  assert.ok(placeTrap(g, "c", "trapdoor", 0, -30));
  const t = c.traps[0];
  next(g);
  assert.equal(courseFloor(g, t.x, t.z, L.floorY), L.floorY);
  assert.ok(fireTrap(g, "c", t.id));
  const def = trapById.trapdoor;
  for (let i = 0; i < (def.warn + 0.3) / STEP; i++) stepGame(g, idle);
  assert.equal(courseFloor(g, t.x, t.z, L.floorY), -Infinity);
  for (let i = 0; i < (def.run + 0.5) / STEP; i++) stepGame(g, idle);
  assert.equal(courseFloor(g, t.x, t.z, L.floorY), L.floorY);
});

test("castle runners have three lives; when all are out the warden wins and the post passes on", () => {
  const g = castleRoom();
  const L = courseLayout(CASTLE_ID);
  next(g);
  for (const id of ["a", "b"]) {
    const p = g.players.find((q) => q.id === id), rec = g.course.runners[id];
    for (let life = 3; life > 0; life--) {
      assert.equal(rec.lives, life);
      put(p, L, 0, -30);
      p.y = L.killY - 0.5; p.grounded = false;
      stepGame(g, idle);
    }
    assert.equal(rec.out, true);
    assert.equal(p.elimination?.cause, "course-splash");
    assert.equal(p.space, "safe");
  }
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.phase, "intermission");
  assert.equal(g.lastOutcome.course.verdict, "warden");
  assert.deepEqual(g.lastOutcome.survivors, ["c"]);
  assert.equal(g.players.find((p) => p.id === "c").wins, 1);
  next(g);
  assert.equal(g.flight, CASTLE_ID);
  assert.equal(g.course.warden, "a", "the next in join order takes the tower");
});

test("the first runner home wins the castle and guards it next", () => {
  const g = castleRoom();
  const L = courseLayout(CASTLE_ID);
  next(g);
  const b = g.players.find((q) => q.id === "b");
  put(b, L, 0, L.finishZ - 1.5);
  stepGame(g, idle);
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.lastOutcome.course.verdict, "runners");
  assert.deepEqual(g.lastOutcome.survivors, ["b"]);
  next(g);
  assert.equal(g.course.warden, "b");
  assert.ok(g.course.runners.c && !g.course.runners.b);
});

test("walls stop runners and a lone castle runner gets a castle that plays itself", () => {
  const g = newGame("", 23), p = addPlayer(g, "p", "P");
  assert.ok(startFieldPractice(g, "p", CASTLE_ID));
  const L = courseLayout(CASTLE_ID);
  assert.equal(g.course.warden, null);
  next(g);
  // Run sideways into the hall wall.
  put(p, L, 0, -30);
  for (let i = 0; i < 120; i++) stepGame(g, new Map([["p", { x: 1, z: 0, sprint: true }]]));
  const wall = L.blocks.filter((b) => b.kind === "wall" && b.x0 > 0 && b.z0 < -30 && b.z1 > -30).map((b) => b.x0);
  assert.ok(wall.length && p.x < Math.min(...wall), "held by the wall");
  for (let i = 0; i < 20 / STEP; i++) stepGame(g, new Map([["p", { x: 0, z: 0 }]]));
  assert.ok(g.course.traps.length > 0, "the castle builds its own traps");
});
