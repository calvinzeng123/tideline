import { KNOCKDOWN_SECONDS } from "../src/sim.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  DISASTERS,
  STEP,
  newGame,
  addPlayer,
  removePlayer,
  startRound,
  setMode,
  setDoubleHazards,
  stackCycleDeck,
  operateDoor,
  stepGame,
} from "../src/sim.js";
import {
  disasterOrder,
  updateHazard,
  waterHeightAt,
  vortexAt,
  weatherForces,
} from "../src/disasters.js";
import { stepDebris } from "../src/debris.js";
import { planCampaign, SUITABLE_THEMES } from "../src/campaign.js";
import { openSession, mergeState } from "../src/network.js";
import { Room } from "../src/room.js";
import { panelSurfaceAt, spawnPanel, settleRubble } from "../src/panels.js";
import { makeCargo, stepCargo, contactCargo } from "../src/salvage.js";
import { getMap } from "../src/terrain.js";
import { calmHazard } from "../src/disasters.js";

import { damageProp, obstaclePresent, stepDamage } from "../src/structures.js";

function host() {
  const g = newGame("TEST", 42, "expedition");
  addPlayer(g, "a", "甲");
  return g;
}
function tick(g, n, input = new Map()) {
  for (let i = 0; i < n; i++) stepGame(g, input);
}
function finishPhase(g) {
  g.elapsed = g.duration - STEP;
  stepGame(g, new Map());
}
function hidden(g) {
  assert.equal(g.disaster, null);
  assert.equal(g.collapse, null);
  assert.equal(g.objective, null);
  assert.equal(g.sequence, undefined);
  assert.equal(g.secondaryDisaster, null);
  assert.equal(g.secondaryHazard, null);
  assert.deepEqual(g.hazard, calmHazard());
}
test("private deck is a seeded shuffle of all seven hazards", () => {
  for (const seed of [0, 1, 2, 3, 4, 5]) {
    assert.deepEqual(disasterOrder(seed), disasterOrder(seed));
    assert.deepEqual([...disasterOrder(seed)].sort(), [...DISASTERS].sort());
  }
  assert.ok(
    new Set(Array.from({ length: 24 }, (_, i) => disasterOrder(i)[0])).size > 4,
  );
});
test("private itineraries match seven different neutral themes to suitable hazards, with diverse alternatives across campaigns", () => {
  const seen = Object.fromEntries(DISASTERS.map((id) => [id, new Set()]));
  let last;
  for (let seed = 0; seed < 180; seed++) {
    const plan = planCampaign(seed, last?.kind, last?.theme);
    assert.equal(new Set(plan.map((x) => x.theme)).size, 7);
    assert.equal(new Set(plan.map((x) => x.kind)).size, 7);
    assert.notEqual(plan[0].kind, last?.kind);
    assert.notEqual(plan[0].theme, last?.theme);
    for (const stage of plan) {
      assert.ok(SUITABLE_THEMES[stage.kind].includes(stage.theme));
      seen[stage.kind].add(stage.theme);
    }
    last = plan.at(-1);
  }
  for (const [kind, choices] of Object.entries(seen))
    assert.deepEqual(choices, new Set(SUITABLE_THEMES[kind]));
});
test("safe island is playable, transport is shared, every new island has exactly 15 playable unknown seconds", () => {
  const g = host(),
    p = g.players[0],
    friend = addPlayer(g, "b", "乙");
  hidden(g);
  assert.equal(g.mapKind, "safe");
  const old = p.x;
  tick(g, 45, new Map([["a", { x: 1, z: 0 }]]));
  assert.ok(p.x - old > 1);
  assert.equal(startRound(g, "b"), false);
  assert.ok(startRound(g, "a", "hail"));
  hidden(g);
  assert.equal(g.phase, "ready");
  tick(g, 239);
  assert.equal(g.phase, "ready");
  tick(g, 1);
  assert.equal(g.phase, "unknown");
  assert.equal(g.mapKind, "field");
  hidden(g);
  const seeds = [],
    themes = [],
    deck = [];
  for (let n = 1; n <= 7; n++) {
    assert.equal(g.stage, n);
    assert.equal(g.round, n);
    hidden(g);
    seeds.push(g.seed);
    themes.push(g.map.id);
    assert.ok(Math.hypot(p.x - friend.x, p.z - friend.z) < 4);
    assert.deepEqual(g.destroyed, {});
    assert.deepEqual(g.doors, {});
    const before = { x: p.x, z: p.z };
    tick(g, 120, new Map([["a", { x: 0, z: 1 }]]));
    assert.ok(Math.hypot(p.x - before.x, p.z - before.z) > 1);
    tick(g, 779);
    assert.equal(g.phase, "unknown");
    hidden(g);
    tick(g, 1);
    assert.equal(g.phase, "warning");
    deck.push(g.disaster);
    assert.ok(SUITABLE_THEMES[g.disaster].includes(g.map.id));
    assert.deepEqual(g.history, deck);
    assert.equal(g.collapse, null);
    assert.deepEqual(g.groundNotices, []);
    assert.equal(g.objective, null);
    g.doors.temp = true;
    g.destroyed.temp = true;
    finishPhase(g);
    assert.equal(g.phase, "impact");
    const end = g.map.SPAWN;
    for (const [i, p] of g.players.entries())
      Object.assign(p, {
        x: end.x + i * 0.75,
        z: end.z,
        y: g.map.groundHeight(end.x, end.z),
      });
    finishPhase(g);
    if (n < 7) {
      assert.equal(g.phase, "recovery");
      finishPhase(g);
    }
  }
  assert.equal(new Set(seeds).size, 7);
  assert.equal(new Set(themes).size, 7);
  assert.equal(new Set(deck).size, 7);
  assert.equal(g.phase, "result");
  assert.equal(g.nextCycleIn, 12);
  tick(g, 719);
  assert.equal(g.phase, "result");
  tick(g, 1);
  hidden(g);
  assert.equal(g.stage, 1);
  assert.equal(g.round, 8);
  assert.equal(g.phase, "unknown");
  assert.deepEqual(
    g.players.map((p) => p.id),
    ["a", "b"],
  );
});
test("team revival, early loss and replay share ordinary phase rules", () => {
  const g = host(),
    friend = addPlayer(g, "b", "乙");
  startRound(g, "a");
  finishPhase(g);
  finishPhase(g);
  friend.alive = false;
  friend.hp = 0;
  tick(g, 185);
  assert.ok(friend.alive);
  assert.ok(g.players[0].rescues);
  finishPhase(g);
  for (const p of g.players) {
    p.hp = 0;
    p.alive = false;
  }
  tick(g, 1);
  assert.equal(g.phase, "result");
  assert.equal(g.nextCycleIn, null);
  assert.ok(startRound(g, "a"));
  assert.equal(g.phase, "ready");
  assert.equal(g.mapKind, "safe");
  hidden(g);
});
class Peer extends EventTarget {
  readyState = 1;
  latest = null;
  last = null;
  welcome = null;
  send(text) {
    const packet = JSON.parse(text);
    if (!packet.state) return;
    if (packet.type === "welcome") {
      this.id = packet.id;
      this.welcome = packet.state;
    }
    this.last = packet.state;
    // Rebuild the full state exactly as the browser client does.
    this.latest = packet.type === "welcome" ? { ...packet.state } : mergeState(this.latest, structuredClone(packet.state));
  }
  action(obj) {
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(obj) }),
    );
  }
  close() {
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
}
test("unknown welcome and hot-join have no hidden event, public transforms and changed structures survive reconnect", () => {
  const r = new Room("ABCDEF", "secret", () => {}),
    a = new Peer(),
    b = new Peer(),
    c = new Peer();
  try {
    r.attach(a);
    a.action({
      type: "hello",
      ownerKey: "secret",
      name: "甲",
      disaster: "hail",
    });
    hidden(a.welcome);
    stackCycleDeck(r.game, DISASTERS);
    a.action({ type: "start", disaster: "tsunami" });
    r.stop();
    finishPhase(r.game);
    r.broadcast();
    r.attach(b);
    b.action({ type: "hello", name: "乙" });
    r.stop();
    hidden(b.welcome);
    assert.equal(a.latest.seed, b.latest.seed);
    assert.equal(a.latest.map, undefined);
    const d = r.game.map.doors?.[0];
    if (d) {
      const p = r.game.players.find((p) => p.id === a.id);
      Object.assign(p, {
        x: d.x,
        z: d.z + 1,
        y: r.game.map.groundHeight(d.x, d.z),
      });
      a.action({ type: "door", id: d.id, open: true });
      assert.equal(b.latest.doors[d.id], true);
    }
    finishPhase(r.game);
    const item = r.game.map.props?.find((p) => p.destructible);
    if (item) damageProp(r.game, item, 1e5);
    r.broadcast();
    r.attach(c);
    c.action({ type: "hello", name: "丙" });
    r.stop();
    assert.deepEqual(c.welcome.destroyed, b.latest.destroyed);
    assert.deepEqual(c.welcome.doors, b.latest.doors);
    assert.equal(c.welcome.disaster, r.game.disaster);
    a.close();
    assert.equal(b.latest.hostId, b.id);
  } finally {
    for (const p of [a, b, c]) p.close();
    r.stop();
  }
});
test("closed and open doors control passage and the authority checks distance", () => {
  const g = host();
  startRound(g, "a");
  finishPhase(g);
  const d = g.map.doors[0],
    p = g.players[0];
  assert.ok(d);
  const wall = g.map.obstacles.find((o) => o.doorId === d.id);
  assert.ok(wall);
  p.x = d.x + 15;
  p.z = d.z;
  assert.equal(operateDoor(g, p.id, d.id, true), false);
  const nx = Math.sin(d.rot ?? 0),
    nz = Math.cos(d.rot ?? 0);
  p.x = d.x + nx * 1.85;
  p.z = d.z + nz * 1.85;
  p.y = g.map.groundHeight(p.x, p.z);
  p.vx = p.vz = 0;
  const input = new Map([[p.id, { x: -nx, z: -nz }]]);
  tick(g, 65, input);
  assert.ok((p.x - d.x) * nx + (p.z - d.z) * nz > -0.25);
  assert.equal(obstaclePresent(g, wall), true);
  assert.equal(operateDoor(g, p.id, d.id, true), true);
  assert.equal(obstaclePresent(g, wall), false);
  tick(g, 50, input);
  assert.ok((p.x - d.x) * nx + (p.z - d.z) * nz < -0.65);
});
function hazardGame(kind, seed = 7) {
  const g = newGame("TEST", seed, "expedition");
  const map = getMap(seed, "field");
  Object.defineProperty(g, "map", { value: map, configurable: true });
  g.cargo = makeCargo(map);
  g.mapKind = "field";
  addPlayer(g, "a", "甲");
  g.phase = "impact";
  g.disaster = kind;
  g.stage = 1;
  g.duration = 26;
  g.remaining = 26;
  return g;
}
test("surge direction, speed, crest, vortex path and scale vary with island seed", () => {
  const headings = new Set(),
    speeds = new Set(),
    radii = new Set();
  for (const seed of [1, 32, 12, 37, 124, 234, 84]) {
    const g = hazardGame("tsunami", seed);
    g.elapsed = 8;
    g.remaining = 18;
    updateHazard(g, g.map);
    const h = g.hazard;
    headings.add(Math.round(Math.atan2(h.dirZ, h.dirX)));
    speeds.add(h.speed.toFixed(1));
    assert.ok(Math.abs(Math.hypot(h.dirX, h.dirZ) - 1) < 1e-6);
    assert.ok(h.speed > 7 && h.speed < 14);
    assert.ok(h.crest > 7);
    assert.ok(
      waterHeightAt(h, h.dirX * h.front, h.dirZ * h.front) >
        waterHeightAt(h, h.dirX * (h.front + 25), h.dirZ * (h.front + 25)) + 3,
    );
    g.disaster = "tornado";
    updateHazard(g, g.map);
    const x = h.x,
      z = h.z;
    radii.add(h.radius.toFixed(1));
    assert.ok(h.radius > 11);
    assert.ok(vortexAt(h, x + 2, z).up > 20);
    g.elapsed += 5;
    updateHazard(g, g.map);
    assert.ok(Math.hypot(x - h.x, z - h.z) > 3);
  }
  assert.ok(headings.size >= 3 && speeds.size >= 3 && radii.size >= 3);
});
test("earthquake warns before multi-origin rolling rocks and structure failures", () => {
  const g = hazardGame("quake");
  let warned = false,
    fragments = false,
    rock = false;
  const origins = new Set();
  for (let i = 0; i < 60 * 13; i++) {
    g.elapsed = i * STEP;
    g.remaining = 26 - g.elapsed;
    updateHazard(g, g.map);
    stepDamage(g, STEP, false);
    stepDebris(g, g.map, STEP);
    for (const e of g.hazard.events) {
      assert.ok(Number.isFinite(e.time));
      if (e.time < -1) {
        warned = true;
        origins.add(e.sourceX.toFixed(1) + ":" + e.sourceZ.toFixed(1));
      }
    }
    if (g.debris.some((b) => b.kind === "fragment")) fragments = true;
    if (g.debris.some((b) => b.kind === "quake")) rock = true;
  }
  assert.ok(warned && rock && fragments && origins.size >= 3);
  assert.ok(Object.keys(g.destroyed).length);
});
test("rubble loses energy on impact and collision momentum depends on mass", () => {
  const map = {
    radius: 48,
    groundHeight: () => 0,
    obstacles: [],
    protectedAt: () => false,
  };
  const rock = (x, vx, mass) => ({
    kind: "slide",
    id: x,
    x,
    y: 8,
    z: 0,
    vx,
    vy: 0,
    vz: 0,
    radius: 0.65,
    mass,
    age: 0,
    bounces: 0,
  });
  const light = rock(0, 8, 150),
    heavy = rock(1.24, -1, 2500);
  const game = {
    phase: "impact",
    disaster: "landslide",
    falls: 99,
    elapsed: 0,
    debris: [light, heavy],
  };
  const momentum = light.mass * light.vx + heavy.mass * heavy.vx;
  stepDebris(game, map, STEP);
  assert.ok(light.vx < 0);
  assert.ok(
    Math.abs(light.mass * light.vx + heavy.mass * heavy.vx - momentum) < 0.001,
  );
  for (let i = 0; i < 450; i++) stepDebris(game, map, STEP);
  assert.ok(Math.abs(heavy.vy) < 0.15 && Math.abs(heavy.vx) < 0.25);
});

function cargoTrial(kind, id, steps) {
  const island = getMap(0),
    c = makeCargo(island)[id];
  const flat = {
    ...island,
    groundHeight: () => (kind === "tsunami" ? -10 : 0),
    roofHeight: () => null,
    nearbyObstacles: undefined,
    obstacles: [],
  };
  Object.assign(c, {
    x: kind === "tsunami" ? 0 : 3,
    y: kind === "tsunami" ? 0.15 : 0.53,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
  });
  const hazard = {
    ...calmHazard(),
    water: kind === "tsunami" ? 1 : 0,
    frontZ: 120,
    front: 120,
    dirX: 0,
    dirZ: 1,
    width: 11,
    radius: 16,
    peakWind: 45,
    updraft: 45,
    twisterX: 0,
    twisterZ: 0,
    intensity: 1,
  };
  const game = { phase: "impact", disaster: kind, hazard, cargo: [c] };
  for (let i = 0; i < steps; i++) stepCargo(game, flat, STEP);
  return c;
}
test("equal-size crates with different ballast float at different drafts and respond differently to the same current", () => {
  const light = cargoTrial("tsunami", 0, 660),
    loaded = cargoTrial("tsunami", 1, 660);
  assert.ok(light.y > loaded.y + 0.19);
  const hydrostaticDifference = (loaded.mass - light.mass) / (1025 * 1.16);
  assert.ok(Math.abs(light.y - loaded.y - hydrostaticDifference) < 0.08);
  assert.ok(light.z > loaded.z + 1.2);
});
test("the same vortex lifts and rolls an empty drum more than its ballasted counterpart", () => {
  const light = cargoTrial("tornado", 2, 45),
    loaded = cargoTrial("tornado", 3, 45);
  assert.ok(light.y > 1.5 && loaded.y < 0.68);
  assert.ok(
    Math.abs(light.rx) + Math.abs(light.rz) >
      Math.abs(loaded.rx) + Math.abs(loaded.rz) + 0.2,
  );
  assert.ok(
    Math.hypot(light.x - 3, light.z) > Math.hypot(loaded.x - 3, loaded.z) + 2,
  );
});
test("ground friction and walls resist freight, and a player receives only bounded impact momentum", () => {
  const map = getMap(0),
    c = makeCargo(map)[0],
    wall = { x: 1, z: 0, r: 0.5, height: 2.5 };
  const flat = {
    ...map,
    groundHeight: () => 0,
    roofHeight: () => null,
    nearbyObstacles: undefined,
    obstacles: [wall],
  };
  Object.assign(c, { x: -2, z: 0, y: 0.46, rx: 0, ry: 0, rz: 0, vx: 9 });
  const g = {
    phase: "warning",
    disaster: "quake",
    hazard: calmHazard(),
    cargo: [c],
  };
  let furthest = c.x;
  for (let i = 0; i < 200; i++) {
    stepCargo(g, flat, STEP);
    furthest = Math.max(furthest, c.x);
  }
  assert.ok(furthest < 0);
  assert.ok(Math.abs(c.vx) < 0.01);
  c.vx = 24;
  const p = { alive: true, x: c.x + 0.8, y: 0, z: c.z, vx: 0, vz: 0 };
  contactCargo(g, p);
  assert.ok(p.vx > 0 && p.vx <= 1.5);
  assert.ok(c.vx < 24);
});
test("stationary cargo consumes no recurring snapshot array, movement is sent as a new snapshot", () => {
  const room = new Room("TESTIJ", "secret", () => {}),
    host = new Peer();
  room.attach(host);
  host.action({ type: "hello", ownerKey: "secret" });
  assert.equal(room.game.cargo.length, 5);
  room.lastCargoAt = -Infinity;
  room.broadcast();
  assert.equal(host.last.cargo, undefined);
  room.game.cargo[0].x += 1.3;
  room.lastCargoAt = -Infinity;
  room.broadcast();
  assert.equal(host.last.cargo.length, 5);
  assert.ok(Math.abs(host.last.cargo[0].x - room.game.cargo[0].x) < 0.011);
  host.close();
});

test("every base hazard damages island props and its first refuge offers time to react to the next cell", () => {
  const seeds = {
    tsunami: 0,
    tornado: 1,
    quake: 2,
    hail: 3,
    lightning: 4,
    landslide: 5,
    wildfire: 6,
  };
  for (const [kind, seed] of Object.entries(seeds)) {
    const g = hazardGame(kind, seed),
      p = g.players[0],
      t = g.map.targets[kind];
    Object.assign(p, { x: t.x, z: t.z, y: g.map.groundHeight(t.x, t.z) });
    const inputs = new Map();
    let impacts = 0, refugeAtWarning = null;
    for (let i = 0; i < 26 * 60; i++) {
      stepGame(g, inputs);
      if (g.hazard.impacts?.length) impacts++;
      if (refugeAtWarning==null && g.hazard.localEvents?.length) {
        refugeAtWarning=p.hp;
        // Keep the inspection round alive through late structural failures.
        // Separate evacuation replays exercise responder injury and elimination.
        p.grace=30;
      }
    }
    assert.ok(
      Object.keys(g.destroyed).length > 0,
      kind + " must damage its setting",
    );
    assert.ok(impacts > 0, kind + " must report an impact");
    assert.ok(refugeAtWarning > 50, kind + " initial shelter");
  }
});

test("loose players and cargo get advected by a surge and ejected by a vortex", () => {
  for (const kind of ["tsunami", "tornado"]) {
    const g = hazardGame(kind, 3),
      p = g.players[0],
      start = { x: p.x, z: p.z };
    const cargo = g.cargo.map((c) => ({ x: c.x, z: c.z, y: c.y }));
    let ejected = false,
      drift = 0,
      lift = 0,
      props = 0;
    const inputs = new Map();
    for (let i = 0; i < 26 * 60; i++) {
      stepGame(g, inputs);
      if (p.ejectCooldown > 0) ejected = true;
      drift = Math.max(drift, Math.hypot(p.x - start.x, p.z - start.z));
      lift = Math.max(lift, p.y - g.map.groundHeight(p.x, p.z));
      g.cargo.forEach((c, i) => {
        props = Math.max(props, Math.hypot(c.x - cargo[i].x, c.z - cargo[i].z));
      });
    }
    assert.ok(drift > 3 && props > 5, kind + " horizontal transport");
    if (kind === "tornado")
      assert.ok(ejected && lift > 10, "airborne ejection");
  }
});

test("closing the shelter door stops wind pressure on a responder inside its doorway", () => {
  const g = hazardGame("tornado", 21),
    map = g.map,
    p = g.players[0];
  const shelter = map.buildingAt(map.SHELTER.x, map.SHELTER.z);
  const d = shelter.door;
  p.x = d.x - Math.sin(d.rot) * 1.1;
  p.z = d.z - Math.cos(d.rot) * 1.1;
  const ground = map.groundHeight(p.x, p.z);
  p.y = ground;
  Object.assign(g.hazard, {
    x: p.x - 3,
    z: p.z,
    twisterX: p.x - 3,
    twisterZ: p.z,
    radius: 18,
    peakWind: 49,
    updraft: 43,
    intensity: 1,
  });
  assert.ok(map.protectedAt("tornado", p.x, p.z));
  const closed = weatherForces(g, map, p, 0, ground, STEP, false);
  assert.equal(closed, 0);
  assert.equal(p.vx, 0);
  assert.ok(operateDoor(g, p.id, d.id, true));
  const open = weatherForces(g, map, p, 0, ground, STEP, false);
  assert.ok(open > 18 && Math.hypot(p.vx, p.vz) > 0.04);
});

test("classic is the default; only the private room owner may change rules in its lobby", () => {
  const g = newGame("CLASSIC", 19),
    a = addPlayer(g, "a", "甲");
  addPlayer(g, "b", "乙");
  assert.equal(g.mode, "classic");
  assert.equal(setMode(g, "b", "expedition"), false);
  assert.equal(setMode(g, a.id, "expedition"), true);
  assert.equal(g.mode, "expedition");
  assert.equal(setMode(g, a.id, "classic"), true);
  g.publicMatch = true;
  assert.equal(setMode(g, a.id, "expedition"), false);
  g.publicMatch = false;
  assert.ok(startRound(g, a.id));
  assert.equal(setMode(g, a.id, "expedition"), false);
});
test("one-life rounds exclude mid-round spectators, tally only survivors, and return everyone to the same playable outpost", () => {
  const g = newGame("CLASSIC", 77),
    a = addPlayer(g, "a", "甲"),
    b = addPlayer(g, "b", "乙");
  const outpost = g.seed;
  stackCycleDeck(g, DISASTERS);
  startRound(g, a.id);
  finishPhase(g);
  const c = addPlayer(g, "c", "丙");
  assert.ok(c.spectating && c.alive && c.space === "safe");
  assert.ok(a.alive);
  finishPhase(g);
  assert.equal(g.objective, null);
  finishPhase(g);
  assert.equal(g.duration, 42);
  a.grace = 60; // Isolate scoring from the randomly drawn storm in this rules test.
  b.hp = 0;
  tick(g, 1);
  assert.ok(!b.alive && b.space === "field", "slumps where they fell");
  tick(g, Math.ceil(KNOCKDOWN_SECONDS / STEP) + 1);
  assert.ok(b.spectating && b.alive && b.space === "safe");
  // A last survivor plays on: the round is not settled early.
  tick(g, 20);
  assert.equal(g.phase, "impact");
  assert.equal(b.hp, 100);
  const name = g.map.name,
    kind = g.disaster;
  const end = g.map.SPAWN;
  Object.assign(a, { x: end.x, z: end.z, y: g.map.groundHeight(end.x, end.z) });
  finishPhase(g);
  assert.equal(g.phase, "intermission");
  assert.equal(g.mapKind, "safe");
  assert.equal(g.duration, 9);
  // A late, high-pressure finish may also have brought in a paired storm.
  const { secondaryDisaster: _storm, ...outcome } = g.lastOutcome;
  assert.deepEqual(outcome, {
    round: 1,
    stage: 1,
    sceneName: name,
    disaster: kind,
    total: 2,
    knockouts: [{ id: "b", name: "乙", cause: kind, elapsed: 0 }],
    survivors: ["a"],
    survivorNames: ["甲"],
  });
  assert.deepEqual(
    g.players.map((p) => p.wins),
    [1, 0, 0],
  );
  assert.equal(g.seed, outpost);
  const before = a.x;
  tick(g, 40, new Map([["a", { x: 1, z: 0 }]]));
  assert.ok(Math.abs(a.x - before) > 0.75);
  finishPhase(g);
  assert.equal(g.phase, "unknown");
  assert.ok(g.players.every((p) => p.alive && !p.spectating));
  assert.equal(a.wins, 1);
  finishPhase(g);
  finishPhase(g);
  for (const p of g.players) p.hp = 0;
  tick(g, Math.ceil(KNOCKDOWN_SECONDS / STEP) + 2);
  assert.ok(g.players.every((p) => p.spectating));
  assert.equal(g.phase, "impact");
  finishPhase(g);
  assert.deepEqual(g.lastOutcome.survivors, []);
  finishPhase(g);
  assert.equal(g.stage, 3);
  assert.ok(a.alive);
});
test("a failed wall or column has an independent collision identity and the unsupported roof fails progressively", () => {
  const g = hazardGame("hail", 14),
    map = g.map;
  const house = map.buildings.find((b) => b.parts && b.hero),
    parts = map.parts.filter((p) => p.buildingId === house.id);
  const part = (k) => parts.find((p) => p.id === house.parts[k]);
  // Release an upper wall so its fragments have an unobstructed drop.
  const front = part("front1"),
    roof = part("roof");
  const wall = map.obstacles.find((o) => o.partId === front.id);
  assert.ok(wall);
  damageProp(g, front, 9999);
  assert.equal(obstaclePresent(g, wall), false);
  assert.equal(g.destroyed[roof.id], undefined);
  // The centre may be an open stairwell. Follow one actual piece of the roof.
  const slab = house.layout.levels[house.stories].slabs.reduce((best, block) =>
    (block.u1-block.u0)*(block.v1-block.v0) > (best.u1-best.u0)*(best.v1-best.v0) ? block : best);
  const at = map.worldPoint(house, (slab.u0+slab.u1)/2, (slab.v0+slab.v1)/2);
  assert.ok(map.roofHeight(at.x, at.z, g.destroyed) > 0);
  const first = g.debris.find((b) => b.kind === "panel");
  const start = { x: first.x, y: first.y, z: first.z };
  for (const k of ["supportFL", "supportFR", "supportRL"]) {
    g.elapsed += 0.5;
    damageProp(g, part(k), 9999);
  }
  let lastRoof = 0;
  for (let i = 0; i < 540; i++) {
    g.elapsed += STEP;
    g.remaining = 42 - g.elapsed;
    updateHazard(g, map);
    stepDamage(g, STEP, false);
    stepDebris(g, map, STEP);
    if (!g.destroyed[roof.id]) lastRoof = g.elapsed;
  }
  assert.ok(g.destroyed[roof.id]);
  assert.ok(lastRoof > 1.5);
  assert.equal(map.roofHeight(at.x, at.z, g.destroyed), null);
  assert.ok(!g.destroyed[house.id]);
  assert.ok(
    g.debris
      .filter((b) => b.kind === "panel")
      .every((b) => Number.isFinite(b.rx + b.ry + b.rz + b.vx + b.vy + b.vz)),
  );
  assert.ok(
    Math.hypot(first.x - start.x, first.y - start.y, first.z - start.z) > 0.25,
  );
  assert.ok(first.width > 0 && first.height > 0 && first.depth > 0);
});

test("a classic spectator-only earthquake keeps simulating finite physical bodies", () => {
  const g = hazardGame("quake", 2);
  g.mode = "classic";
  for (const p of g.players) {
    p.hp = 0;
    p.spectating = true;
    p.alive = false;
  }
  tick(g, 240);
  assert.equal(g.phase, "impact");
  assert.ok(g.debris.length);
  assert.ok(
    g.debris.every((b) =>
      Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz),
    ),
  );
});
test("tsunami injury uses water above the responder's head, including responders on upper floors", () => {
  const g = hazardGame("tsunami", 0),
    p = g.players[0],
    ground = 1;
  Object.assign(g.hazard, {
    front: 0,
    dirX: 1,
    dirZ: 0,
    width: 10,
    water: 6,
    crest: 5,
    intensity: 1,
    amplitude: 7,
  });
  p.x = 0;
  p.z = 0;
  const surface = waterHeightAt(g.hazard, p.x, p.z);
  p.y = surface - 0.45;
  weatherForces(g, g.map, p, 0.32, ground, 1, false);
  assert.equal(p.hp, 100);
  p.y = surface - 3;
  weatherForces(g, g.map, p, 1, ground, 1, false);
  assert.ok(p.hp < 100);
});

test("cycle rounds hide every storm until arrival, then add a paired storm only once pressure builds", async () => {
  const solo = await openSession({ mode: "solo", name: "甲" });
  solo.close();
  const room = new Room("PAIR", "secret", () => {}),
    hostPeer = new Peer(),
    guest = new Peer();
  room.attach(hostPeer);
  hostPeer.action({ type: "hello", ownerKey: "secret" });
  room.attach(guest);
  guest.action({ type: "hello" });
  try {
    let storms = 0;
    for (const g of [solo.state, room.game]) {
      // Tornado, hail and lightning all admit a companion on these fields.
      stackCycleDeck(g, ["tornado", "hail", "lightning", "tornado", "hail", "lightning"]);
      if (g === room.game) hostPeer.action({ type: "start" });
      else solo.start();
      if (g === room.game) room.stop();
      finishPhase(g);
      for (let n = 1; n <= 6; n++) {
        hidden(g);
        finishPhase(g);
        assert.equal(g.phase, "warning");
        assert.equal(g.secondaryDisaster, null);
        finishPhase(g);
        assert.equal(g.phase, "impact");
        for (const p of g.players) p.grace = 999;
        g.elapsed = 1;
        tick(g, 2);
        assert.equal(g.secondaryDisaster, null);
        g.elapsed = g.duration - 12;
        tick(g, 2);
        if (g.secondaryDisaster) {
          storms++;
          assert.notEqual(g.disaster, g.secondaryDisaster);
          assert.ok(["hail", "lightning"].includes(g.secondaryDisaster));
          assert.equal(g.secondaryHistory[n], g.secondaryDisaster);
          if (g === room.game) {
            room.broadcast();
            assert.equal(guest.latest.secondaryDisaster, g.secondaryDisaster);
          }
        }
        const companion = g.secondaryDisaster;
        finishPhase(g);
        assert.equal(g.lastOutcome.secondaryDisaster, companion ?? undefined);
        finishPhase(g);
      }
    }
    assert.ok(storms >= 6, "storms " + storms);
  } finally {
    hostPeer.close();
    guest.close();
    room.stop();
  }
});
test("secondary lightning strikes and hail independently damage exposed responders and spare indoor responders", () => {
  function trial(main, companion, safe, n) {
    const g = hazardGame(main, 31),
      p = g.players[0],
      map = g.map;
    g.mode = "classic";
    g.hazard.variant = null;
    if (companion) {
      g.secondaryDisaster = companion;
      g.secondaryHazard = calmHazard();
      g.secondaryHazard.variant = null;
    }
    const pos = safe ? map.SHELTER : map.SPAWN;
    Object.assign(p, { x: pos.x, z: pos.z, y: map.groundHeight(pos.x, pos.z) });
    tick(g, n);
    // An eliminated classic competitor respawns on the spectator island with full health.
    return { hp: p.spectating ? 0 : p.hp, aux: g.secondaryHazard };
  }
  const single = trial("hail", null, false, 125),
    storm = trial("hail", "lightning", false, 125);
  assert.ok(storm.aux.strike);
  assert.ok(single.hp - storm.hp > 10, "independent electrical discharge");
  const calm = trial("lightning", null, false, 108),
    ice = trial("lightning", "hail", false, 108);
  assert.ok(ice.aux.hailSpeed > 15);
  assert.ok(calm.hp - ice.hp > 0.4, "independent ice energy flux");
  assert.equal(trial("hail", "lightning", true, 125).hp, 100);
  assert.equal(trial("lightning", "hail", true, 108).hp, 100);
});

test("the public room clock launches with silent clients, also after host migration; private lobbies do not auto-start", () => {
  const g = newGame("PUBLIC", 16);
  g.publicMatch = true;
  stackCycleDeck(g, DISASTERS);
  tick(g, 600);
  assert.equal(g.departureIn, null);
  const a = addPlayer(g, "a", "甲");
  assert.equal(g.departureIn, 9);
  assert.equal(startRound(g, a.id), false);
  tick(g, 270);
  const b = addPlayer(g, "b", "乙");
  assert.ok(Math.abs(g.departureIn - 4.5) < 0.00001);
  removePlayer(g, a.id);
  assert.equal(g.hostId, b.id);
  tick(g, 269);
  assert.equal(g.phase, "lobby");
  tick(g, 1);
  assert.equal(g.phase, "ready");
  assert.equal(g.departureIn, null);
  tick(g, 240);
  assert.equal(g.phase, "unknown");
  const custom = newGame("PRIVATE", 8);
  addPlayer(custom, "a", "甲");
  tick(custom, 610);
  assert.equal(custom.phase, "lobby");
  assert.equal(custom.departureIn, null);
});

test("full cargo manifests spawn on level, clear footprints on both the outpost and every field theme", () => {
  for (let seed = 0; seed < 21; seed++)
    for (const region of ["safe", "field"]) {
      const map = getMap(seed, region),
        cargo = makeCargo(map);
      assert.equal(cargo.length, 5);
      for (const c of cargo) {
        const { span } = map.groundRange(
          c.x,
          c.z,
          c.kind === "crate" ? 0.58 : 0.38,
          c.kind === "crate" ? 0.5 : 0.38,
          c.ry,
        );
        assert.ok(
          span <= (c.kind === "crate" ? 0.1 : 0.13),
          map.id + " " + seed + " " + c.kind + " " + span,
        );
        assert.equal(map.roofHeight(c.x, c.z), null);
      }
    }
});

test("classic admits twelve unique spawns, while an expedition admits at most four", () => {
  const game = newGame("SEATS", 52);
  for (let i = 0; i < 12; i++) addPlayer(game, "p" + i, "队员" + i);
  assert.equal(game.capacity, 12);
  assert.equal(new Set(game.players.map((p) => p.slot)).size, 12);
  for (const p of game.players) {
    assert.ok(Number.isFinite(p.x + p.y + p.z));
    for (const other of game.players)
      if (other !== p)
        assert.ok(Math.hypot(p.x - other.x, p.z - other.z) > 0.68);
  }
  assert.throws(() => addPlayer(game, "overflow", "满员"), /满/);
  assert.equal(setMode(game, "p0", "expedition"), false);
  for (let i = 1; i <= 8; i++) removePlayer(game, "p" + i);
  assert.equal(setMode(game, "p0", "expedition"), true);
  assert.equal(game.capacity, 4);
  assert.throws(() => addPlayer(game, "overflow", "满员"), /满/);
  removePlayer(game, "p11");
  assert.equal(addPlayer(game, "replacement", "补位").slot, 1);
  assert.equal(setMode(game, "p0", "classic"), true);
  assert.equal(game.capacity, 12);
});

test("outpost doors, cargo and player collisions stay local while the field is active", () => {
  const g = newGame("ISLANDS", 117),
    a = addPlayer(g, "a", "参赛者");
  const home = g.safeWorld;
  const d = home.map.doors[0],
    atDoor = { x: d.x, z: d.z, y: home.map.groundHeight(d.x, d.z) };
  Object.assign(a, atDoor);
  assert.ok(operateDoor(g, "a", d.id, true));
  stackCycleDeck(g, DISASTERS);
  startRound(g, "a");
  finishPhase(g);
  const b = addPlayer(g, "b", "队员"),
    c = addPlayer(g, "c", "队员");
  assert.strictEqual(g.safeWorld, home);
  assert.equal(home.doors[d.id], true);
  assert.equal(g.doors[d.id], undefined);
  assert.notStrictEqual(home.cargo, g.cargo);
  const nx = Math.sin(d.rot),
    nz = Math.cos(d.rot);
  Object.assign(b, { ...atDoor, x: d.x + nx * 1.25, z: d.z + nz * 1.25 });
  Object.assign(a, atDoor);
  // Same coordinates but the entrant stands on a physically separate island.
  assert.ok(operateDoor(g, "b", d.id, false));
  Object.assign(c, atDoor);
  assert.ok(operateDoor(g, "b", d.id, true));
  assert.equal(operateDoor(g, "b", d.id, false), false);
  assert.equal(g.doors[d.id], undefined);
  const homeStart = { x: b.x, z: b.z };
  Object.assign(a, {
    ...g.map.SPAWN,
    y: g.map.groundHeight(g.map.SPAWN.x, g.map.SPAWN.z),
  });
  const before = { x: a.x, z: a.z };
  const inputs = new Map([["b", { x: nx, z: nz, sprint: true }]]);
  tick(g, 45, inputs);
  assert.ok(Math.hypot(b.x - homeStart.x, b.z - homeStart.z) > 1);
  assert.ok(Math.hypot(a.x - before.x, a.z - before.z) < 0.01);
  const outpostPosition = { x: b.x, z: b.z };
  finishPhase(g);
  finishPhase(g);
  finishPhase(g);
  assert.equal(g.seed, g.safeSeed);
  assert.strictEqual(g.doors, home.doors);
  assert.strictEqual(g.cargo, home.cargo);
  assert.ok(Math.hypot(b.x - outpostPosition.x, b.z - outpostPosition.z) < 0.5);
  finishPhase(g);
  assert.ok(
    g.players.every((p) => p.space === "field" && p.alive && !p.spectating),
  );
});

test("an overloaded bay provides a real escape interval before an opening appears", () => {
  const g = hazardGame("quake", 2),
    map = g.map;
  const wall = map.parts.find((p) => p.role === "wall"),
    obstacle = map.obstacles.find((o) => o.partId === wall.id);
  g.elapsed = 3;
  updateHazard(g, map);
  damageProp(g, wall, wall.hp * 1.2, true);
  assert.equal(g.strain[wall.id], 2);
  assert.ok(obstaclePresent(g, obstacle));
  const crack = g.fractures.find(
    (e) => e.partId === wall.id && e.stage === "crack",
  );
  assert.ok(crack);
  damageProp(g, wall, 9999); // A secondary impact cannot cancel the announced evacuation window.
  assert.ok(obstaclePresent(g, obstacle));
  for (let i = 1; i < 82; i++) {
    g.elapsed = 3 + i * STEP;
    g.remaining = 26 - g.elapsed;
    updateHazard(g, map);
    stepDamage(g, STEP, false);
    if (i <= 80) assert.ok(obstaclePresent(g, obstacle));
  }
  const broken = g.fractures.find(
    (e) => e.partId === wall.id && e.stage === "break",
  );
  assert.ok(broken && broken.at - crack.at >= 1.34);
  assert.equal(obstaclePresent(g, obstacle), false);
  assert.equal(g.strain[wall.id], undefined);
  assert.ok(g.debris.some((b) => b.partId === wall.id));
});

test("structural panels land before sleeping, support a responder and obstruct a standing route", () => {
  const g = newGame("", 82, "expedition"),
    m = g.map,
    p = addPlayer(g, "a", "a");
  g.phase = "impact";
  g.disaster = "hail";
  g.duration = g.remaining = 42;
  g.elapsed = 3;
  g.cargo = [];
  const x = m.SPAWN.x,
    z = m.SPAWN.z,
    y = m.groundHeight(x, z);
  const shape = {
    id: "test:deck",
    buildingId: "test",
    role: "floor",
    x,
    y: y + 3.6,
    z,
    width: 3,
    height: 0.28,
    depth: 3,
    rot: 0,
    mass: 210,
    material: "metal",
  };
  spawnPanel(g, shape, 100);
  const source = g.debris[0];
  source.omega.fill(0);
  for (let i = 0; i < 24; i++) {
    g.elapsed += 1 / 60;
    stepDebris(g, m, 1 / 60);
    assert.equal(g.rubble.length, 0);
  }
  for (let i = 0; i < 360 && !g.rubble.length; i++) {
    g.elapsed += 1 / 60;
    stepDebris(g, m, 1 / 60);
  }
  assert.equal(g.rubble.length, 1);
  const landed = g.rubble[0];
  const top = panelSurfaceAt(landed, landed.x, landed.z);
  Object.assign(p, {
    x: landed.x,
    z: landed.z,
    y: top + 1.1,
    vy: 0,
    vx: 0,
    vz: 0,
  });
  g.phase = "unknown";
  g.elapsed = 0;
  g.duration = 40;
  for (let i = 0; i < 80; i++) stepGame(g, new Map());
  assert.ok(Math.abs(p.y - top) < 0.03);
  assert.equal(p.grounded, true);
  const box = {
    ...shape,
    id: "test:box",
    role: "wall",
    x: x + 3.2,
    z,
    y: y + 0.95,
    width: 1.4,
    height: 1.9,
    depth: 2.4,
  };
  spawnPanel(g, box, 101);
  const upright = g.debris.pop();
  upright.omega.fill(0);
  settleRubble(g, upright);
  Object.assign(p, { x: x + 1.5, y: y + 0.3, z, vx: 0, vy: 0, vz: 0 });
  for (let i = 0; i < 90; i++)
    stepGame(g, new Map([["a", { x: 1, z: 0, sprint: true }]]));
  assert.ok(p.x < box.x - box.width / 2 + 0.1);
});

test("fallen slabs no higher than a step are walked onto from any side; higher ones still stop you", () => {
  const g = newGame("", 7),
    m = g.map,
    p = addPlayer(g, "a", "a");
  g.cargo = [];
  const ground = (x, z) => m.walkHeight?.(x, z, 50, g.destroyed) ?? m.groundHeight(x, z);
  // Open, nearly level ground with five metres to spare all round the slab.
  const clear = (x, z) =>
    !m.buildingAt?.(x, z, g.destroyed) && m.roofHeight(x, z, g.destroyed) == null &&
    m.obstacles.every((o) => !obstaclePresent(g, o) || Math.hypot(o.x - x, o.z - z) > o.r + 1.5);
  let spot = null;
  for (let r = 0; r < 40 && !spot; r += 2)
    for (let a = 0; a < 16 && !spot; a++) {
      const x = p.x + r * Math.cos((a * Math.PI) / 8),
        z = p.z + r * Math.sin((a * Math.PI) / 8);
      let open = Math.hypot(x, z) < m.radius - 10;
      for (let dx = -5; dx <= 5 && open; dx += 0.5)
        for (let dz = -5; dz <= 5 && open; dz += 0.5)
          open = clear(x + dx, z + dz) && Math.abs(ground(x + dx, z + dz) - ground(x, z)) < 0.3;
      if (open) spot = { x, z };
    }
  assert.ok(spot, "level open ground");
  const walk = (thick, heading) => {
    g.rubble = [];
    spawnPanel(g, { id: "test:slab", role: "floor", material: "concrete", x: spot.x, y: ground(spot.x, spot.z) + thick / 2,
      z: spot.z, width: 3, height: thick, depth: 2.4, rot: 0.4, mass: 200 }, 300);
    const slab = g.debris.pop();
    slab.omega.fill(0);
    settleRubble(g, slab);
    const top = panelSurfaceAt(slab, slab.x, slab.z),
      dx = Math.sin(heading),
      dz = Math.cos(heading),
      along = () => (p.x - spot.x) * dx + (p.z - spot.z) * dz;
    Object.assign(p, { x: spot.x - dx * 4.5, z: spot.z - dz * 4.5, vx: 0, vy: 0, vz: 0, grounded: true });
    p.y = ground(p.x, p.z);
    let onTop = 0,
      slowest = Infinity;
    for (let i = 0; i < 100; i++) {
      const before = along();
      stepGame(g, new Map([["a", { x: dx, z: dz }]]));
      if (i > 30) slowest = Math.min(slowest, (along() - before) / STEP);
      if (p.grounded && panelSurfaceAt(slab, p.x, p.z) != null && Math.abs(p.y - top) < 0.03) onTop++;
    }
    return { onTop, slowest, along: along(), side: Math.abs((p.x - spot.x) * dz - (p.z - spot.z) * dx) };
  };
  for (const thick of [0.12, 0.3])
    for (const heading of [Math.PI / 2, Math.PI / 4, 0]) {
      const { onTop, slowest, side } = walk(thick, heading);
      const label = thick + " m slab, heading " + heading.toFixed(2) + ": ";
      assert.ok(onTop > 10, label + "walked across its top (" + onTop + " steps)");
      assert.ok(slowest > 4, label + "without being held up (" + slowest + " m/s)");
      assert.ok(side < 0.05, label + "or steered round it (" + side + " m)");
    }
  const high = walk(0.6, Math.PI / 2);
  assert.equal(high.onTop, 0);
  assert.ok(high.along < -1, "a knee-high slab still stops you: " + high.along);
});

test("all twelve classic spectator slots stand on the seaward rooftop gallery and reenter the field", () => {
  for (const seed of [4, 11, 82, 159]) {
    const g = newGame("ROOFTOP", seed);
    const host = addPlayer(g, "host", "领队");
    assert.equal(host.y, g.map.groundHeight(host.x, host.z));
    stackCycleDeck(g, DISASTERS);
    startRound(g, host.id);
    finishPhase(g);
    for (let i = 1; i < 12; i++) addPlayer(g, "s" + i, "观察员" + i);
    finishPhase(g);
    finishPhase(g);
    host.hp = 0;
    for (let i = 0; i < KNOCKDOWN_SECONDS / STEP + 2; i++) stepGame(g, new Map());
    const m = g.safeWorld.map,
      h = m.landmark,
      roof = h.floor + h.h;
    for (const p of g.players) {
      assert.ok(p.space === "safe" && p.spectating && p.alive);
      assert.ok(Math.abs(p.y - roof) < 0.02);
      assert.ok(Math.abs(m.walkHeight(p.x, p.z, p.y) - roof) < 0.05);
      for (const q of g.players)
        if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.8);
    }
    tick(g, 120);
    assert.ok(g.players.every((p) => Math.abs(p.y - roof) < 0.04));
    finishPhase(g);
    finishPhase(g);
    assert.ok(
      g.players.every(
        (p) => p.space === "field" && !p.spectating && p.hp === 100,
      ),
    );
  }
});

test("a client rebuilding state from delta broadcasts matches the room throughout a busy round", async () => {
  const { setBotCount, createBotController } = await import("../src/bots.js");
  const r = new Room("DELTA", "k", () => {}), host = new Peer(), guest = new Peer();
  try {
    r.attach(host);
    host.action({ type: "hello", ownerKey: "k", name: "甲" });
    r.attach(guest);
    guest.action({ type: "hello", name: "乙" });
    r.stop();
    const g = r.game;
    setBotCount(g, g.hostId, 6);
    stackCycleDeck(g, ["tornado"]);
    startRound(g, g.hostId);
    const drive = createBotController(g), inputs = new Map();
    const round = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v);
    let checks = 0;
    for (let i = 0; i < 60 * 60; i++) {
      if (g.phase !== "impact" && g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
      if (g.phase === "impact" && g.elapsed < 20) g.elapsed = 20;
      drive(inputs);
      stepGame(g, inputs);
      if (i % 4) continue;
      r.broadcast();
      checks++;
      const seen = guest.latest;
      assert.deepEqual(seen.players.map((p) => p.id), g.players.map((p) => p.id));
      for (const p of g.players) {
        const q = seen.players.find((x) => x.id === p.id);
        for (const k of ["x", "y", "z", "hp", "alive", "space", "skin", "item", "name", "spectating"])
          assert.ok(Math.abs((round(p[k]) ?? 0) - (q[k] ?? 0)) < 0.02 || round(p[k]) === q[k], `${p.id}.${k}: ${p[k]} vs ${q[k]}`);
      }
      assert.deepEqual(Object.keys(seen.destroyed).filter((k) => seen.destroyed[k]).sort(), Object.keys(g.destroyed).filter((k) => g.destroyed[k]).sort());
      // Debris refreshes on the room's wall clock (~9 Hz); compare when this broadcast carried one.
      const refreshed = guest.last.debrisPacked !== undefined || guest.last.debris !== undefined;
      if (refreshed) assert.deepEqual(seen.debris.map((b) => b.id), g.debris.map((b) => b.id));
      for (const b of refreshed ? g.debris : []) {
        const c = seen.debris.find((x) => x.id === b.id);
        // Debris transforms refresh at ~9 Hz; between refreshes the client extrapolates.
        const drift = 0.05;
        assert.ok(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) < drift, "debris " + b.id + " server " + [b.x, b.y, b.z, b.vx, b.vy, b.vz].map((v) => v?.toFixed(2)) + " client " + [c.x, c.y, c.z].map((v) => v?.toFixed(2)) + " kind " + b.kind + " i " + i);
      }
      const wire = (v) => JSON.stringify(v ?? null, (_, x) => (typeof x === "number" ? Math.round(x * 1000) / 1000 : x));
      assert.equal(wire(seen.hazard.localEvents), wire(g.hazard.localEvents));
    }
    assert.ok(checks > 500);
  } finally {
    host.close();
    guest.close();
    r.stop();
  }
});
