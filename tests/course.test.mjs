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
  for (let i = 0; i < 40 / STEP && !g.course.traps.length; i++) stepGame(g, new Map([["p", { x: 0, z: 0 }]]));
  assert.ok(g.course.traps.length > 0, "the castle builds its own traps");
});

import { WALL_ID, LAST_ID, WAVES, wallAt, wallPieces, wallPush, tileGone, RINGS, STAGE_BACK } from "../src/course.js";

test("hole in the wall: a wall carries a misplaced player off the stage, a door hole lets one through", () => {
  const g = newGame("ABCDEF", 41);
  for (const n of ["a", "b"]) addPlayer(g, n, n.toUpperCase());
  assert.ok(setOpeningField(g, "a", WALL_ID));
  assert.ok(startRound(g, "a"));
  next(g);
  const c = g.course, L = courseLayout(WALL_ID);
  assert.equal(c.plan.waves.length, WAVES);
  assert.equal(c.warden, null);
  next(g);
  assert.equal(g.phase, "impact");
  const w = c.plan.waves[0], door = w.holes.find((h) => h.kind === "door");
  assert.ok(door, "the first walls have doors");
  const [a, b] = ["a", "b"].map((id) => g.players.find((p) => p.id === id));
  // a stands in the door's line, b squarely in front of solid wall.
  const solid = wallPieces(w).find((q) => q.y0 < 0 && q.x1 - q.x0 > 2);
  for (let i = 0; i < 40 / STEP && ((c.wave || 0) < 1 || !c.runners.b.out); i++) {
    for (const [p, x] of [[a, door.x], [b, (solid.x0 + solid.x1) / 2]]) if (!c.runners[p.id].out) Object.assign(p, { x, vx: 0, driftX: 0 });
    stepGame(g, idle);
  }
  assert.equal(c.wave, 1);
  assert.equal(c.runners.a.out, false);
  assert.equal(c.runners.a.cp, 1);
  assert.equal(c.runners.b.out, true, "pushed into the sea");
  assert.equal(b.elimination?.cause, "course-splash");
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.phase, "intermission", "one left standing ends it");
  assert.equal(g.lastOutcome.course.verdict, "survive");
  assert.deepEqual(g.lastOutcome.survivors, ["a"]);
});

test("a window hole needs a jump; jumping into a door hits its lintel", () => {
  const L = courseLayout(WALL_ID), course = { plan: { waves: [{ n: 1, at: 0, speed: 4, holes: [{ x: -3, w: 1.8, kind: "window" }, { x: 3, w: 1.8, kind: "door" }] }] } };
  const z = wallAt(course.plan.waves[0], 9);
  const at = (x, y) => ({ x, y: L.floorY + y, z: z + 0.1 });
  for (const [p, pushed] of [[at(-3, 0), true], [at(-3, 1.2), false], [at(3, 0), false], [at(3, 1.2), true], [at(0, 0), true]])
    assert.equal(wallPush(course, L, 9, p), pushed, JSON.stringify(p));
  assert.equal(wallAt(course.plan.waves[0], 100), null);
});

test("last stand: rings fall from the outside in, the centre stays, and Q shoves a rival", async () => {
  const g = newGame("", 7), a = addPlayer(g, "p", "P"), b = addPlayer(g, "q", "Q");
  assert.ok(startFieldPractice(g, "p", LAST_ID));
  const c = g.course, L = courseLayout(LAST_ID);
  const drops = c.plan.drops;
  const ringOf = (i) => L.tiles[i].ring;
  const byRing = [1, 2, 3].map((r) => drops.filter((_, i) => ringOf(i) === r));
  assert.equal(drops[0], null, "the centre never falls");
  assert.ok(Math.max(...byRing[2]) < Math.min(...byRing[1]) && Math.max(...byRing[1]) < Math.min(...byRing[0]));
  assert.equal(tileGone(c, L, 0, 10, 0), false);
  assert.equal(tileGone(c, L, 1e4, 10, 0), true);
  assert.equal(tileGone(c, L, 1e4, 1, 1), false);
  next(g);
  assert.equal(g.phase, "impact");
  Object.assign(a, { x: 0, z: 0, y: L.floorY, yaw: 0, vx: 0, vz: 0, grounded: true });
  Object.assign(b, { x: 0, z: 1.2, y: L.floorY, vx: 0, vz: 0, grounded: true, driftX: 0, driftZ: 0 });
  stepGame(g, new Map([["p", { x: 0, z: 0, use: true }]]));
  assert.ok(b.driftZ > 5 && !b.grounded, "shoved away");
  const again = { x: 0, z: 1, use: true };
  stepGame(g, new Map([["p", again]]));
  assert.equal(c.events.filter((e) => e.kind === "shove").length, 1, "a second shove waits for the cooldown");
  // Standing on an outer tile when it falls is the end.
  Object.assign(b, { x: 10.4, z: 0, y: L.floorY, vx: 0, vz: 0, driftX: 0, driftZ: 0, grounded: true, stun: 0 });
  c.t = 1e3;
  for (let i = 0; i < 3 / STEP && !c.runners.q.out; i++) stepGame(g, idle);
  assert.equal(c.runners.q.out, true);
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.phase, "intermission");
  assert.deepEqual(g.lastOutcome.survivors, ["p"]);
  void RINGS; void STAGE_BACK;
});

import { COLOR_ID, HEX_ID, HILL_ID, TAG_ID, colorBoard, cellCenter, CRACK, hillZone, HILL_SPOTS } from "../src/course.js";
function arena(id, names = ["p", "q"]) {
  const g = newGame("", 11), players = names.map((n) => addPlayer(g, n, n.toUpperCase()));
  assert.ok(startFieldPractice(g, names[0], id));
  next(g);
  assert.equal(g.phase, "impact");
  return { g, c: g.course, L: courseLayout(id), players };
}

test("color rush: when the board drops the floor, only the called colour holds", () => {
  const { g, c, L, players: [a, b] } = arena(COLOR_ID);
  const r = c.plan.rounds[0];
  assert.ok(c.plan.rounds.length >= 10 && r.show > 1);
  const cells = [...r.cells].map(Number), safe = cells.indexOf(r.safe), bad = cells.findIndex((k) => k !== r.safe);
  assert.ok(safe >= 0 && bad >= 0);
  c.t = r.at + r.show + 0.05;
  assert.equal(colorBoard(c.plan, c.t).phase, "drop");
  const s = cellCenter(safe), u = cellCenter(bad);
  put(a, L, s.x, s.z);
  put(b, L, u.x, u.z);
  for (let i = 0; i < 2 / STEP && !c.runners.q.out; i++) stepGame(g, idle);
  assert.equal(c.runners.q.out, true, "the wrong colour fell away");
  assert.equal(c.runners.p.out, false);
  assert.ok(Math.abs(a.y - L.floorY) < 0.05, "the right colour held");
});

test("ice layers: a floe cracks underfoot, breaks, and drops you to the layer below", () => {
  const { g, c, L, players: [a, b] } = arena(HEX_ID);
  put(a, L, 0, 0);
  put(b, L, L.cells.at(-1).x, L.cells.at(-1).z);
  stepGame(g, idle);
  const mid = L.index.get("0,0");
  assert.ok(c.cracked["0:" + mid] != null, "the floe under a cracked");
  for (let i = 0; i < (CRACK + 1.4) / STEP; i++) stepGame(g, idle);
  assert.ok(Math.abs(a.y - L.layers[1]) < 0.05, "landed on the middle layer");
  assert.ok(c.cracked["1:" + mid] != null, "and cracked that one too");
  assert.equal(c.runners.p.out, false);
});

test("king of the hill: the circle pays a lone holder a point a second and splits it when shared", () => {
  const { g, c, L, players: [a, b] } = arena(HILL_ID);
  c.t = c.plan.zones[0].at + 0.05;
  const zone = hillZone(L, c.plan, c.t);
  assert.ok(zone && HILL_SPOTS.some(([x, z]) => x === zone.x && z === zone.z));
  Object.assign(a, { x: zone.x, z: zone.z, y: zone.y, vx: 0, vy: 0, vz: 0, grounded: true });
  Object.assign(b, { x: zone.x + 12, z: zone.z, y: L.floorY, vx: 0, vy: 0, vz: 0, grounded: true });
  if (Math.abs(b.x) > 12) b.x = zone.x - 12;
  for (let i = 0; i < 1 / STEP; i++) stepGame(g, idle);
  assert.ok(Math.abs(c.runners.p.score - 1) < 0.1 && c.runners.q.score === 0);
  assert.equal(c.hold, "p");
  Object.assign(b, { x: zone.x + 1.2, z: zone.z, y: zone.y, vx: 0, vy: 0, vz: 0, grounded: true });
  Object.assign(a, { x: zone.x - 1.2 });
  for (let i = 0; i < 1 / STEP; i++) stepGame(g, idle);
  assert.equal(c.hold, "contested");
  assert.ok(Math.abs(c.runners.p.score - 1.5) < 0.12 && Math.abs(c.runners.q.score - 0.5) < 0.12);
});

test("shark tag: one shark is picked and penned, a touch turns a runner, and all caught means the sharks win", () => {
  const { g, c, L, players } = arena(TAG_ID);
  stepGame(g, idle);
  const sharks = Object.keys(c.sharks);
  assert.equal(sharks.length, 1);
  const shark = players.find((p) => p.id === sharks[0]), prey = players.find((p) => p.id !== sharks[0]);
  assert.deepEqual([shark.x, shark.z], [L.sharkSpawn.x, L.sharkSpawn.z]);
  put(prey, L, shark.x + 0.6, shark.z);
  stepGame(g, idle);
  assert.equal(c.sharks[prey.id], undefined, "penned sharks catch nobody");
  c.t = c.release + 0.1;
  put(prey, L, shark.x + 0.6, shark.z);
  stepGame(g, idle);
  assert.ok(c.sharks[prey.id] != null, "caught");
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.phase, "intermission");
  assert.equal(g.lastOutcome.course.verdict, "sharks");
  assert.deepEqual(g.lastOutcome.survivors, [shark.id]);
});
