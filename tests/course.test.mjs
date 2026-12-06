import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, startFieldPractice, setOpeningField, startRound, stepGame, placeTrap, fireTrap, firePusher, STEP } from "../src/sim.js";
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
  assert.ok(TRAPS.length === 10);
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
  for (let i = 0; i < 70 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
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

import { WALL_ID, PLANK_ID, WAVES, wallAt, wallPieces, wallPush, STAGE_BACK, padState, plankState, plankSpan, padHalf, PAD_WARN, RETRACT, RISE, courseFloor as floorAt } from "../src/course.js";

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
  for (let i = 0; i < 40 / STEP && g.phase === "impact" && ((c.wave || 0) < 1 || !c.runners.b.out); i++) {
    for (const [p, x] of [[a, door.x], [b, (solid.x0 + solid.x1) / 2]]) if (!c.runners[p.id].out) Object.assign(p, { x, vx: 0, driftX: 0 });
    stepGame(g, idle);
  }
  // b can reach the water before the wall has fully passed, which ends the round first.
  assert.ok((c.wave || 0) <= 1);
  assert.equal(c.runners.a.out, false);
  if (c.wave === 1) assert.equal(c.runners.a.cp, 1);
  assert.equal(c.runners.b.out, true, "pushed into the sea");
  if (g.phase === "impact") assert.equal(b.elimination?.cause, "course-splash");
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  if (!c.runners.a.out) assert.equal(g.phase, "impact", "one left standing plays on to the clock");
  for (let i = 0; i < 70 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  assert.equal(g.lastOutcome.course.verdict, "survive");
});

test("a window hole needs a jump; jumping into a door hits its lintel", () => {
  const L = courseLayout(WALL_ID), course = { plan: { waves: [{ n: 1, at: 0, speed: 4, holes: [{ x: -3, w: 1.8, kind: "window" }, { x: 3, w: 1.8, kind: "door" }] }] } };
  const z = wallAt(course.plan.waves[0], 9);
  const at = (x, y) => ({ x, y: L.floorY + y, z: z + 0.1 });
  for (const [p, pushed] of [[at(-3, 0), true], [at(-3, 1.2), false], [at(3, 0), false], [at(3, 1.2), true], [at(0, 0), true]])
    assert.equal(wallPush(course, L, 9, p), pushed, JSON.stringify(p));
  assert.equal(wallAt(course.plan.waves[0], 100), null);
});

test("plank bridges: neighbouring pads never sink together, planks stay out while a pad warns, and the floor follows both", () => {
  const g = newGame("", 7), a = addPlayer(g, "p", "P"), b = addPlayer(g, "q", "Q");
  assert.ok(startFieldPractice(g, "p", PLANK_ID));
  const c = g.course, L = courseLayout(PLANK_ID), plan = c.plan;
  const near = (x, y) => L.planks.some((k) => (k.a === x && k.b === y) || (k.a === y && k.b === x));
  const temp = plan.sinks.filter((e) => e.back !== Infinity);
  for (const e of temp) for (const f of temp) if (e !== f && (e.pad === f.pad || near(e.pad, f.pad)))
    assert.ok(e.back + RISE <= f.at - PAD_WARN || f.back + RISE <= e.at - PAD_WARN, "neighbours overlap");
  L.planks.forEach((k) => {
    for (const s of plan.slides[k.i]) if (s.back !== Infinity)
      for (const e of temp) if (e.pad === k.a || e.pad === k.b)
        assert.ok(s.back + RETRACT <= e.at - PAD_WARN || s.at - 1.5 >= e.back + RISE, "a plank slid while its pad warned");
  });
  assert.equal(plan.sinks.filter((e) => e.back === Infinity).length, 8, "all but the centre go for good");
  assert.ok(Math.abs(padHalf(plan, 4, plan.shrink.to) - 0.3) < 1e-9 && padHalf(plan, 3, plan.shrink.to) === 1.6);
  // A plank pulling in leaves the far end open first.
  const k = L.planks.find((q) => plan.slides[q.i].some((s) => s.back !== Infinity && s.at > 10));
  const slide = plan.slides[k.i].find((s) => s.back !== Infinity && s.at > 10), home = plan.anchor[k.i];
  const [lo, hi] = plankSpan(L, plan, k, 0.5), nearHome = home === k.a ? k.from + 0.3 : k.to - 0.3, farEnd = home === k.a ? k.to - 0.3 : k.from + 0.3;
  assert.ok(nearHome >= lo && nearHome <= hi && !(farEnd >= lo && farEnd <= hi));
  const pt = (u) => k.axis === "x" ? [u, k.at] : [k.at, u];
  c.t = slide.at + RETRACT / 2;
  assert.ok(Math.abs(plankState(plan, k.i, c.t).extent - 0.5) < 1e-6);
  assert.equal(floorAt(g, ...pt(nearHome), L.floorY), L.floorY);
  assert.equal(floorAt(g, ...pt(farEnd), L.floorY), -Infinity);
  // Standing on a pad when it sinks is the end.
  next(g);
  const e = temp[0], safe = L.pads.find((q) => q.i !== e.pad && !near(q.i, e.pad) && !temp.some((f) => f.pad === q.i && f.at < e.at + 3 && f.back > e.at - 3));
  put(a, L, L.pads[e.pad].x, L.pads[e.pad].z);
  put(b, L, safe.x, safe.z);
  c.t = e.at - 0.05;
  assert.ok(padState(plan, e.pad, c.t).warn > 0.9);
  for (let i = 0; i < 2 / STEP && !c.runners.p.out; i++) stepGame(g, idle);
  assert.equal(c.runners.p.out, true);
  for (let i = 0; i < 4 / STEP && g.phase === "impact"; i++) stepGame(g, idle);
  // Unless the survivor's own pad happened to sink too, the round goes on to the clock.
  if (!c.runners.q.out) assert.equal(g.phase, "impact", "the last one standing plays on to the clock");
  void STAGE_BACK;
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
  // Q shoves whoever stands in front, then waits a second.
  Object.assign(a, { x: zone.x, z: zone.z, y: zone.y, yaw: 0, vx: 0, vz: 0, grounded: true });
  Object.assign(b, { x: zone.x, z: zone.z + 1.2, y: zone.y, vx: 0, vz: 0, grounded: true, driftX: 0, driftZ: 0 });
  stepGame(g, new Map([["p", { x: 0, z: 0, use: true }]]));
  assert.ok(b.driftZ > 5 && !b.grounded, "shoved away");
  stepGame(g, new Map([["p", { x: 0, z: 1, use: true }]]));
  assert.equal(c.events.filter((e) => e.kind === "shove").length, 1, "a second shove waits for the cooldown");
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

test("the dragon takes a full charge, burns the whole corridor strip and costs a life inside it", () => {
  const g = castleRoom();
  const c = g.course, L = courseLayout(CASTLE_ID);
  c.energy = ENERGY_MAX - 1;
  assert.equal(placeTrap(g, "c", "dragon", 0, -40), false, "needs a full charge");
  c.energy = ENERGY_MAX;
  assert.ok(placeTrap(g, "c", "dragon", 0, -40));
  assert.equal(c.energy, 0);
  const trap = c.traps.at(-1);
  next(g);
  const a = g.players.find((q) => q.id === "a"), b = g.players.find((q) => q.id === "b");
  c.energy = trapById.dragon.fire - 1;
  assert.equal(fireTrap(g, "c", trap.id), false, "firing it costs more than a light trap");
  c.energy = ENERGY_MAX;
  assert.ok(fireTrap(g, "c", trap.id));
  assert.equal(c.energy, ENERGY_MAX - trapById.dragon.fire);
  const livesA = c.runners.a.lives, livesB = c.runners.b.lives;
  for (let i = 0; i < (trapById.dragon.warn + 1) / STEP; i++) {
    if (c.runners.a.lives === livesA) { put(a, L, trap.cx + trap.side * (trap.hw - 0.8), trap.z + 2); a.grace = 0; }
    put(b, L, trap.cx, trap.z + 6); b.grace = 0;
    stepGame(g, new Map());
  }
  assert.equal(c.runners.a.lives, livesA - 1, "burnt in the strip");
  assert.equal(c.runners.b.lives, livesB, "safe just outside it");
  for (let i = 0; i < 4 / STEP; i++) stepGame(g, new Map());
  assert.equal(fireTrap(g, "c", trap.id), false, "a long rest after the blast");
});

test("an automatic trap fires itself when a runner walks into its range; a manual one waits", () => {
  const g = castleRoom();
  const c = g.course, L = courseLayout(CASTLE_ID);
  assert.ok(placeTrap(g, "c", "punch", 0, -40, true));
  assert.ok(placeTrap(g, "c", "punch", 0, -70));
  const [auto, manual] = c.traps.slice(-2);
  assert.equal(auto.auto, true); assert.equal(manual.auto, false);
  next(g);
  const a = g.players.find((q) => q.id === "a"), b = g.players.find((q) => q.id === "b");
  const energy = c.energy;
  for (let i = 0; i < 0.5 / STEP; i++) { put(a, L, auto.cx, auto.z + 2.5); put(b, L, manual.cx, manual.z + 2.5); stepGame(g, new Map()); }
  assert.ok(auto.firedAt != null, "auto trap fired");
  assert.equal(manual.firedAt, null, "manual trap waits for the warden");
  assert.ok(c.energy < energy + 6, "it paid for the shot");
});

test("the big pusher takes a full charge and carries runners from the throne end back to the gate", () => {
  const g = castleRoom();
  const c = g.course, L = courseLayout(CASTLE_ID);
  next(g);
  const a = g.players.find((q) => q.id === "a");
  c.energy = 99;
  assert.equal(firePusher(g, "c"), false, "needs a full charge");
  assert.equal(firePusher(g, "a"), false, "only the warden");
  c.energy = 100;
  assert.ok(firePusher(g, "c"));
  assert.equal(c.energy, 0);
  c.runners.a.cp = 2;
  put(a, L, 0, -150);
  let carried = false;
  for (let i = 0; i < 16 / STEP; i++) {
    Object.assign(a, { hp: 100 });
    stepGame(g, new Map());
    if (a.z > -150 + 5) carried = true;
  }
  assert.ok(carried, "carried along");
  assert.ok(a.z > L.gateZ - 6, "back by the gate at z " + a.z.toFixed(1));
  assert.equal(c.runners.a.out, false, "it does not cost a life");
  assert.equal(c.runners.a.cp, 0);
  c.energy = 100;
  assert.equal(firePusher(g, "c"), false, "long rest before the next");
});
