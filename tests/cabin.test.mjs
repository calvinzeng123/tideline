import test from "node:test";
import assert from "node:assert/strict";
import {
  CABIN_ID, CABIN_DOORS, CABIN_LENGTH, CABIN_PANELS, CABIN_PARTITIONS, CABIN_SEATS, CABIN_Y, CABIN_LOOSE_SHAPES,
  GRIP_SECONDS, cabinAirflow, cabinArrival, cabinBodyContact, cabinConstrain, cabinDoorOpen, cabinFloorAt,
  cabinHandleAt, cabinHandlePoint, cabinSection, cabinWalkHeight, newCabin, updateCabin, railDoomed,
} from "../src/cabin.js";
import {
  STEP, addPlayer, newGame, removePlayer, setOpeningField, startFieldPractice, startRound, stepGame, toggleCabinHold,
} from "../src/sim.js";
import { FLIGHT_CHALLENGES } from "../src/flight.js";

function impact(seed, mode = "expedition") {
  const game = newGame("", seed, mode);
  const player = addPlayer(game, "pilot", "Pilot");
  assert.ok(startFieldPractice(game, "pilot", CABIN_ID));
  assert.equal(game.map.id, "cabin"); assert.equal(game.groundPlan, null);
  game.seed = seed;
  game.cabin = newCabin(mode === "classic" ? 42 : 26, Math.imul(seed, 98312419));
  game.elapsed = game.duration - .001;
  stepGame(game, new Map());
  return { game, player };
}
// An opened-door cabin for checking the draught directly.
function openCabin(...ids) {
  const c = newCabin(26, 5);
  c.t = 20; c.open = ids.map((id) => ({ id, at: 10 }));
  return c;
}
// The calmest rail, as a passenger reading the warnings would choose it.
function calmRail(cabin, taken = new Set()) {
  const soon = { ...cabin, open: [...cabin.open, ...cabin.warnings.map((w) => ({ id: w.id, at: cabin.t - 5 }))] };
  let best = null, cost = Infinity;
  for (const panel of CABIN_PANELS) {
    if (taken.has(panel.id) || railDoomed(cabin, panel.id)) continue;
    const r = cabinHandlePoint(panel.id), s = cabinAirflow(soon, r.x, r.y, r.z).strength;
    if (s < cost) { cost = s; best = panel.id; }
  }
  return best;
}
function park(player, id) {
  const r = cabinHandlePoint(id);
  Object.assign(player, { x: r.x - Math.sign(r.x) * .45, y: CABIN_Y, z: r.z, vx: 0, vy: 0, vz: 0, driftX: 0, driftZ: 0, grounded: true });
}

test("a long airliner cabin: the floor is whole everywhere, the skin holds until a door blows", () => {
  const c = newCabin(26, 193);
  assert.ok(CABIN_LENGTH >= 36);
  assert.equal(CABIN_PARTITIONS.length, 3);
  assert.equal(CABIN_DOORS.length, 6);
  for (const panel of CABIN_PANELS) assert.equal(cabinFloorAt(c, panel.x, panel.z), CABIN_Y);
  assert.equal(cabinFloorAt(c, -5, -9), -Infinity);
  const s = CABIN_SEATS[0];
  assert.equal(cabinWalkHeight(c, s.x, s.z, 13.25), 13.24);
  // A closed door is part of the wall; an open one lets a body through.
  const door = CABIN_DOORS[0];
  const p = { x: door.side * 3.2, y: CABIN_Y, z: door.z };
  assert.ok(Math.abs(cabinConstrain(c, p, door.side * 4.2, door.z).x) < 3.6);
  c.t = 9; c.open.push({ id: door.id, at: 8 });
  assert.ok(cabinDoorOpen(c, door.id));
  assert.equal(cabinConstrain(c, p, door.side * 4.2, door.z).x, door.side * 4.2);
  // Every door sits in a section other than the boarding one.
  const boarding = cabinSection(cabinArrival(null, 0).z);
  assert.ok(CABIN_DOORS.every((d) => cabinSection(d.z) !== boarding));
});

test("an open door pulls hard in its own section, while the lee of a bulkhead stays nearly calm", () => {
  assert.equal(cabinAirflow(newCabin(26, 1), 0, CABIN_Y, 0).strength, 0);
  const door = CABIN_DOORS[0], c = openCabin(door.id);
  const near = cabinAirflow(c, door.x * .5, CABIN_Y, door.z);
  assert.ok(near.strength > 8, "near " + near.strength);
  assert.ok(Math.sign(near.ax) === door.side);
  const threshold = cabinAirflow(c, door.side * 3.1, CABIN_Y, door.z);
  assert.ok(threshold.strength > 25);
  // Two bulkheads away, by the window, the air barely moves.
  const far = cabinAirflow(c, 3.1, CABIN_Y, 4.8);
  assert.ok(far.strength < 1, "far " + far.strength);
  // The aisle gap in a bulkhead funnels the stream.
  const gap = cabinAirflow(c, 0, CABIN_Y, CABIN_PARTITIONS[0] + .6);
  assert.ok(gap.strength > far.strength * 4);
});

test("only current threats are public; every door is warned in time and the floor never drops", () => {
  for (const duration of [26, 42]) for (let seed = 1; seed <= 20; seed++) {
    const cabin = newCabin(duration, Math.imul(seed, 98312419)), game = { seed: 33, cabin, phase: "impact", elapsed: 0, players: [] };
    const blank = JSON.parse(JSON.stringify(cabin));
    assert.deepEqual(Object.keys(blank).sort(), ["kind", "t", "warnings", "open", "suction", "loose"].sort());
    assert.deepEqual(blank.warnings, []); assert.deepEqual(blank.open, []);
    const warned = new Map();
    for (let tick = 0; tick <= duration * 10; tick++) {
      game.elapsed = tick * .1; updateCabin(game, .1);
      const snap = JSON.parse(JSON.stringify(cabin));
      for (const e of snap.warnings) {
        assert.ok(e.at <= cabin.t + 1e-6 && e.fall > cabin.t);
        assert.ok(e.fall - e.at >= 4.399);
        if (!warned.has(e.id)) warned.set(e.id, cabin.t);
      }
      for (const o of snap.open) assert.ok(warned.has(o.id) && o.at - warned.get(o.id) >= 4.29);
      for (const panel of CABIN_PANELS) assert.equal(cabinFloorAt(snap, panel.x, panel.z), CABIN_Y);
    }
    assert.equal(cabin.open.length, 3);
  }
  assert.ok(!FLIGHT_CHALLENGES.some((c) => c.id === CABIN_ID));
});

test("a rail holds the passenger against the stream; letting go there means being sucked out", () => {
  const { game, player } = impact(2);
  player.x = 0; player.z = 0;
  assert.equal(toggleCabinHold(game, player.id, true), false, "no rail within reach");
  const door = CABIN_DOORS[0];
  const id = CABIN_PANELS.find((p) => p.row === door.row && Math.sign(p.x) === door.side).id;
  park(player, id);
  assert.equal(cabinHandleAt(game.cabin, player), id);
  assert.ok(toggleCabinHold(game, player.id, true));
  game.cabin.open.push({ id: door.id, at: game.cabin.t });
  const reference = { x: player.x, z: player.z };
  for (let i = 0; i < 3 * 60; i++) stepGame(game, new Map());
  assert.equal(player.holdPanel, id);
  assert.ok(player.alive);
  assert.ok(Math.hypot(player.x - reference.x, player.z - reference.z) < .2);
  stepGame(game, new Map([[player.id, { jump: true }]]));
  assert.equal(player.holdPanel, undefined);
  for (let i = 0; i < 4 * 60 && player.alive && !player.lost; i++) stepGame(game, new Map());
  assert.ok(Math.abs(player.x) > 3.6 || !player.alive || player.lost, "carried out through the door");
});

test("loose luggage rides the turbulence and shoves people it hits", () => {
  const { game, player } = impact(13), c = game.cabin;
  const cart = c.loose[0], initial = { ...cart }; let amplitude = 0;
  for (let i = 0; i < 200; i++) {
    game.elapsed += STEP; const pose = updateCabin(game, STEP);
    amplitude = Math.max(amplitude, Math.abs(pose.roll));
  }
  assert.ok(amplitude > .16);
  assert.ok(Math.hypot(initial.x - cart.x, initial.z - cart.z) > .4);
  const r = (CABIN_LOOSE_SHAPES.cart.w + CABIN_LOOSE_SHAPES.cart.d) / 4;
  Object.assign(cart, { x: -.5, y: 12.525, z: 0, vx: 3.8, vy: 0, vz: 0 });
  Object.assign(player, { x: cart.x + r + .16, y: 12, z: 0, vx: 0, vz: 0 });
  assert.ok(cabinBodyContact(c, player).vx > 2.5);
});

test("standing still dies once the doors blow; a passenger who reads the warnings and holds a calm rail usually lives", () => {
  // The finale's breaking floor and flying trolleys can still take a careful passenger: most survive, not all.
  let careful = 0, rides = 0;
  for (const mode of ["expedition", "classic"]) for (const seed of [1, 2, 3, 12]) {
    for (const active of [false, true]) {
      const { game, player } = impact(seed, mode);
      let rail = null;
      for (let i = 0; i < 42 * 60 + 2 && game.phase === "impact"; i++) {
        if (active && player.alive) {
          const want = calmRail(game.cabin);
          // Off the rail (resting, or knocked loose) they get back beside it, off the breaking floor.
          if (want !== rail || player.holdPanel == null) { rail = want; toggleCabinHold(game, player.id, false); park(player, rail); toggleCabinHold(game, player.id, true); }
        }
        stepGame(game, new Map());
        if (player.elimination) break;
      }
      const survived = mode === "classic" ? !!game.lastOutcome?.survivors.includes(player.id) : game.completed === 1 && player.alive;
      if (!active) {
        assert.equal(survived, false, `${mode} ${seed}: standing still survived`);
        if (mode === "classic") assert.equal(player.elimination.cause, "cabin-fall");
      } else { rides++; careful += survived; }
    }
  }
  assert.ok(careful >= rides / 2, `careful passengers survived ${careful} of ${rides}`);
});

test("a private room honors explicit cabin choice and late joiners board in the doorless section", () => {
  for (const mode of ["classic", "expedition"]) {
    const g = newGame("ABCDEF", 81, mode), host = addPlayer(g, "h", "H");
    addPlayer(g, "g", "G");
    assert.equal(setOpeningField(g, "g", CABIN_ID), false); assert.ok(setOpeningField(g, "h", CABIN_ID));
    assert.ok(startRound(g, "h"));
    g.elapsed = g.duration - .001; stepGame(g, new Map()); g.elapsed = g.duration - .001; stepGame(g, new Map());
    assert.equal(g.phase, "impact");
    for (let i = 0; i < 10 * 60; i++) stepGame(g, new Map());
    const late = addPlayer(g, "l", "Late");
    if (mode === "classic") {
      assert.equal(late.spectating, true); assert.equal(late.space, "safe");
    } else {
      assert.equal(late.spectating, false); assert.equal(late.y, CABIN_Y);
      assert.ok(CABIN_DOORS.every((d) => cabinSection(d.z) !== cabinSection(late.z)));
    }
    removePlayer(g, late.id);
    void host;
  }
});

async function hardRide(card = "flight-cabin", players = ["a"], seed = 71) {
  const { stackCycleDeck } = await import("../src/sim.js");
  const g = newGame("", seed, "classic");
  for (const id of players) addPlayer(g, id, id);
  stackCycleDeck(g, [card]);
  startRound(g, players[0]);
  for (let i = 0; i < 100000 && g.phase !== "impact"; i++) {
    if (g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, new Map());
  }
  return g;
}
const keep = (g) => { for (const p of g.players) Object.assign(p, { hp: 1e6, grace: 99, alive: true, vx: 0, vy: 0, vz: 0, driftX: 0, driftZ: 0, y: CABIN_Y }); };

test("in the cycle each door blows in the section where the crowd is, so nobody can camp", async () => {
  const g = await hardRide("flight-cabin", ["a", "b", "c"], 64);
  const sections = [0, 3];
  const seen = [];
  for (const section of sections) {
    const z = section === 0 ? -14 : 14;
    let id = null;
    for (let i = 0; i < 30 / STEP && id == null && g.phase === "impact"; i++) {
      for (const p of g.players) Object.assign(p, { x: 0, z });
      keep(g);
      stepGame(g, new Map());
      id = g.cabin.warnings.find((w) => !seen.includes(w.id))?.id ?? null;
    }
    assert.ok(id != null);
    seen.push(id);
    assert.equal(cabinSection(CABIN_DOORS[id].z), section);
  }
});

test("the subway car rides with hard surges along the car rather than an aircraft roll", async () => {
  const { cabinPose, SUBWAY_ID, isCabinRide } = await import("../src/cabin.js");
  assert.ok(isCabinRide(SUBWAY_ID));
  let maxSurge = 0, maxRoll = 0, planeRoll = 0;
  for (let t = 0; t < 30; t += 0.05) {
    const s = cabinPose(9, t, "subway"), p = cabinPose(9, t);
    maxSurge = Math.max(maxSurge, Math.abs(s.az));
    maxRoll = Math.max(maxRoll, Math.abs(s.roll));
    planeRoll = Math.max(planeRoll, Math.abs(p.roll));
  }
  assert.ok(maxSurge > 3.5, "surge " + maxSurge);
  assert.ok(maxRoll < planeRoll * 0.6);
});

test("cycle rides warn later, pull harder and keep throwing luggage", async () => {
  const g = await hardRide("subway-car");
  assert.equal(g.cabin.hard, true);
  const leads = new Map(), thrown = new Set();
  let early = 0, late = 0;
  for (let i = 0; i < g.duration / STEP && g.phase === "impact" && g.cabin; i++) {
    for (const p of g.players) Object.assign(p, { x: 3, z: 4.6 });
    keep(g);
    stepGame(g, new Map());
    if (!g.cabin) break;
    for (const w of g.cabin.warnings) if (!leads.has(w.id)) leads.set(w.id, w.fall - w.at);
    for (const o of g.cabin.loose) thrown.add(o.id);
    if (g.elapsed < 6) early = Math.max(early, g.cabin.suction);
    if (g.remaining < 8) late = Math.max(late, g.cabin.suction);
  }
  const all = [...leads.values()];
  assert.equal(all.length, 5);
  assert.ok(all[0] > 3.9 && all.at(-1) < 3.1, "leads " + all.map((v) => v.toFixed(2)));
  assert.ok(late > early * 1.4, `suction ${early} -> ${late}`);
  assert.ok(thrown.size >= 12, "luggage " + thrown.size);
});

test("a grip lasts five seconds anywhere, then the hand needs three seconds before it grabs again", async () => {
  const { GRIP_REST_SECONDS } = await import("../src/cabin.js");
  assert.equal(GRIP_SECONDS, 5); assert.equal(GRIP_REST_SECONDS, 3);
  const g = await hardRide();
  const p = g.players[0];
  const calm = CABIN_PANELS.find((q) => q.row === 4 && q.x > 0).id;
  park(p, calm); keep(g);
  assert.ok(toggleCabinHold(g, "a", true));
  let held = 0;
  for (let i = 0; i < 8 / STEP && p.holdPanel != null; i++) {
    Object.assign(p, { hp: 1e6, grace: 99 });
    stepGame(g, new Map()); held += STEP;
  }
  assert.ok(Math.abs(held - 5) < 0.1, "held " + held.toFixed(2));
  assert.equal(toggleCabinHold(g, "a", true), false, "cannot regrab at once");
  for (let i = 0; i < 2.8 / STEP; i++) { park(p, calm); keep(g); stepGame(g, new Map()); }
  assert.equal(toggleCabinHold(g, "a", true), false, "still resting at 2.8 s");
  for (let i = 0; i < 0.3 / STEP; i++) { park(p, calm); keep(g); stepGame(g, new Map()); }
  assert.ok(toggleCabinHold(g, "a", true), "grabs again after 3 s");
});

test("letting go and grabbing again does not refresh a tired grip; time off the rail does", async () => {
  const g = await hardRide();
  const p = g.players[0];
  const door = CABIN_DOORS[0];
  const windy = CABIN_PANELS.find((q) => q.row === door.row && Math.sign(q.x) === door.side).id;
  g.cabin.open.push({ id: door.id, at: g.cabin.t });
  park(p, windy); keep(g);
  assert.ok(toggleCabinHold(g, "a", true));
  // Release and re-grab every 2.5 s right beside the open door: the hand still gives out.
  let held = 0, since = 0, slipped = false;
  for (let i = 0; i < 20 / STEP && !slipped; i++) {
    Object.assign(p, { hp: 1e6, grace: 99 });
    if (since >= 2.5) { toggleCabinHold(g, "a", false); toggleCabinHold(g, "a", true); since = 0; }
    stepGame(g, new Map()); held += STEP; since += STEP;
    slipped = p.gripRest > 0;
  }
  assert.ok(slipped && held < GRIP_SECONDS + 0.1, "regrabbing kept the hand fresh for " + held.toFixed(2) + " s");
  // Off the rail the hand recovers.
  park(p, CABIN_PANELS.find((q) => q.row === 4 && q.x > 0).id); keep(g);
  p.gripTime = GRIP_SECONDS * 0.8;
  for (let i = 0; i < 2 / STEP; i++) { keep(g); stepGame(g, new Map()); }
  assert.ok(p.gripTime < GRIP_SECONDS * 0.8 - 1.5, "recovered to " + p.gripTime.toFixed(2));
});

test("in the last ten seconds overhead lockers rain down, more and more, and tear a held hand off the rail", async () => {
  const { RUSH_SECONDS } = await import("../src/cabin.js");
  const g = await hardRide("subway-car");
  const p = g.players[0];
  const door = CABIN_DOORS[0];
  const windy = CABIN_PANELS.find((q) => q.row === door.row && Math.sign(q.x) === door.side).id;
  g.cabin.open.push({ id: door.id, at: g.cabin.t });
  g.elapsed = g.duration - RUSH_SECONDS - 0.5;
  const launched = [];
  let torn = false;
  for (let i = 0; i < (RUSH_SECONDS + 0.4) / STEP && g.phase === "impact" && g.cabin; i++) {
    if (p.holdPanel == null) { park(p, windy); p.gripTime = 0; p.gripRest = 0; toggleCabinHold(g, "a", true); }
    Object.assign(p, { hp: 1e6, grace: 99, alive: true });
    const before = p.holdPanel;
    stepGame(g, new Map());
    if (!g.cabin) break;
    for (const b of g.cabin.loose) if (b.kind === "bin" && !launched.some((l) => l.id === b.id)) launched.push({ id: b.id, left: g.remaining });
    if (before != null && p.holdPanel == null && p.lastHit?.startsWith("loose-")) torn = true;
  }
  assert.equal(launched.filter((l) => l.left > RUSH_SECONDS).length, 0, "no lockers before the finale");
  const early = launched.filter((l) => l.left > RUSH_SECONDS / 2).length, late = launched.length - early;
  assert.ok(launched.length >= 8 && late > early, `lockers ${early} then ${late}`);
  assert.ok(torn, "a locker never tore the hand off the rail");
});

test("one hand per rail, and the floor breaks up through the last ten seconds", async () => {
  const { RUSH_SECONDS, FLOOR_COLS, FLOOR_ROWS, FLOOR_CRACK, floorTileCenter } = await import("../src/cabin.js");
  const { game, player } = impact(5);
  const other = addPlayer(game, "b", "B");
  const id = CABIN_PANELS[4].id;
  park(player, id); park(other, id);
  assert.ok(toggleCabinHold(game, player.id, true));
  assert.equal(cabinHandleAt(game.cabin, other, game.players), null, "a held rail is not free");
  assert.equal(toggleCabinHold(game, other.id, true), false);
  toggleCabinHold(game, player.id, false);
  assert.ok(toggleCabinHold(game, other.id, true), "free again once let go");
  // Before the finale the floor is whole; through it a growing share drops away.
  assert.ok(!game.cabin.holes?.length);
  game.elapsed = game.duration - RUSH_SECONDS - .2;
  for (let i = 0; i < (RUSH_SECONDS - .05) / STEP && game.phase === "impact"; i++) {
    Object.assign(player, { hp: 1e6, alive: true }); Object.assign(other, { hp: 1e6, alive: true });
    stepGame(game, new Map());
  }
  const holes = game.cabin.holes;
  assert.ok(holes.length >= FLOOR_COLS * FLOOR_ROWS * .3, `${holes.length} tiles gone`);
  const [i, at] = holes[holes.length - 1], c = floorTileCenter(i);
  const t = game.cabin.t;
  game.cabin.t = at - FLOOR_CRACK / 2;
  assert.equal(cabinFloorAt(game.cabin, c.x, c.z), CABIN_Y, "a cracking tile still holds");
  game.cabin.t = at;
  assert.equal(cabinFloorAt(game.cabin, c.x, c.z), -Infinity, "then it drops away");
  game.cabin.t = t;
});
