import test from "node:test";
import assert from "node:assert/strict";
import { addPlayer, newGame, setOpeningField, startRound, stepGame } from "../src/sim.js";
import { getMap, FIELD_IDS } from "../src/terrain.js";
import {
  advanceCollapse,
  cellCenter,
  tileIndex,
  failureAt,
  planCollapse,
  visibleGround,
  CELL,
  CRACK_LEAD,
  STANDING,
  WARNING_TIME,
} from "../src/ground-collapse.js";
import { FAULT_COLLAPSE, practiceFields } from "../src/practice-fields.js";
import { Room } from "../src/room.js";

function beginChallenge(g, salt = 101, choice = 0xffffffff) {
  assert.ok(setOpeningField(g, g.hostId, FAULT_COLLAPSE));
  const draw = crypto.getRandomValues.bind(crypto),
    numbers = [0, salt, choice];
  try {
    crypto.getRandomValues = (a) => {
      if (numbers.length) {
        a[0] = numbers.shift();
        return a;
      }
      return draw(a);
    };
    startRound(g, g.hostId);
    while (g.phase !== "unknown") stepGame(g, new Map());
  } finally {
    crypto.getRandomValues = draw;
  }
  assert.equal(g.seed, practiceFields.quake.seed);
}
function advance(g, n, inputs = new Map()) {
  for (let i = 0; i < n; i++) stepGame(g, inputs);
}

test("the optional ground challenge on any field in either mode ends on one walkable slab, with four seconds of public warning for every loss", () => {
  const themes = new Set();
  for (let seed = 2800; seed < 2842; seed++)
    for (const mode of ["classic", "expedition"]) {
      const map = getMap(seed),
        salt = seed * 317,
        plan = planCollapse(map, mode, salt, 0.2);
      const otherChoice = planCollapse(map, mode, salt, 0.8);
      themes.add(map.id);
      assert.deepEqual(
        plan.groups.slice(0, -1),
        otherChoice.groups.slice(0, -1),
      );
      assert.notEqual(
        plan.fails.indexOf(STANDING),
        otherChoice.fails.indexOf(STANDING),
      );
      const pair = plan.finalPair;
      const a = cellCenter(plan, pair[0]),
        b = cellCenter(plan, pair[1]);
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= CELL + 1);
      for (let i = 0; i <= 10; i++) {
        const x = a.x + ((b.x - a.x) * i) / 10,
          z = a.z + ((b.z - a.z) * i) / 10;
        assert.ok(map.groundHeight(x, z) > 1.15 && !map.buildingAt(x, z));
        assert.ok(
          map
            .nearbyObstacles(x, z, 1.5)
            .every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 0.32),
        );
      }
      const game = { groundPlan: plan, groundNotices: [] };
      let previous = 0,
        losing = 0;
      for (let t = 0; t <= plan.duration; t += 0.25) {
        advanceCollapse(game, t);
        assert.deepEqual(Object.keys(game.collapse).sort(), ["duration", "t"]);
        for (const batch of game.groundNotices.slice(previous)) {
          assert.equal(batch[0] - t, CRACK_LEAD);
          losing += batch.length - 1;
        }
        previous = game.groundNotices.length;
      }
      const last = plan.groups.at(-1),
        prior = plan.groups.at(-2),
        view = visibleGround(map, game);
      assert.equal(last.length, 2);
      assert.ok(last[0] - prior[0] >= CRACK_LEAD + 2);
      assert.equal(plan.duration - last[0], 4.5);
      assert.equal(losing, plan.fails.length - 1);
      assert.equal(view.fails.filter((v) => v === STANDING).length, 1);
      assert.deepEqual(view.fails, plan.fails);
    }
  assert.equal(themes.size, FIELD_IDS.length);
  assert.equal(planCollapse(getMap(75, "safe"), "classic", 87), null);
});
test("the terrain seed does not fix the outcome and both last tiles look identical until an actual warning", () => {
  const map = getMap(2),
    finals = new Set();
  for (let salt = 10; salt < 35; salt++) {
    const p = planCollapse(map, "classic", salt, 0.25),
      alternate = planCollapse(map, "classic", salt, 0.75);
    const g = { groundPlan: p, groundNotices: [] },
      h = { groundPlan: alternate, groundNotices: [] };
    const t = p.groups.at(-1)[0] - CRACK_LEAD;
    advanceCollapse(g, t - 0.01);
    advanceCollapse(h, t - 0.01);
    assert.deepEqual(g.groundNotices, h.groundNotices);
    const view = visibleGround(map, g);
    assert.equal(view.fails.filter((x) => x === STANDING).length, 2);
    for (const i of p.finalPair) assert.equal(view.fails[i], STANDING);
    advanceCollapse(g, t);
    advanceCollapse(h, t);
    assert.equal(visibleGround(map, g), view);
    assert.notDeepEqual(g.groundNotices.at(-1), h.groundNotices.at(-1));
    finals.add(view.fails.indexOf(STANDING));
  }
  assert.ok(finals.size >= 12);
});
test("indoors and rooftop occupants lose support, fall through the former floor, and spectators stay on their safe gallery", () => {
  const game = newGame("BEDROCK", 82, "classic");
  const a = addPlayer(game, "inside", "屋内"),
    b = addPlayer(game, "roof", "屋顶");
  beginChallenge(game, 1);
  const plan = game.groundPlan,
    m = game.map,
    h = m.landmark;
  const visitor = addPlayer(game, "watch", "塔台");
  const homeY = visitor.y;
  const point = m.worldPoint(h, h.w * 0.1, -h.d * 0.22);
  assert.equal(m.buildingAt(point.x, point.z), h);
  const ground = m.groundHeight(point.x, point.z),
    roof = m.roofHeight(point.x, point.z);
  assert.ok(roof > ground + 3);
  const dropped = { inside: [], roof: [] };
  advance(game, 15 * 60);
  const at = failureAt(plan, point.x, point.z);
  assert.ok(at > WARNING_TIME + 0.8 && at < plan.duration - 4);
  Object.assign(a, { x: point.x, z: point.z, y: ground, grace: 90 });
  Object.assign(b, { x: point.x + 0.48, z: point.z, y: roof, grace: 90 });
  const inputs = new Map();
  for (let n = 0; n < (at + 5) * 60; n++) {
    stepGame(game, inputs);
    for (const p of [a, b])
      if (p.space === "field" && p.dropFrom != null) dropped[p.id].push(p.y);
    assert.equal(visitor.space, "safe");
    assert.ok(Math.abs(visitor.y - homeY) < 0.05);
    if (a.spectating && b.spectating) break;
  }
  for (const p of [a, b]) {
    assert.equal(p.space, "safe");
    assert.equal(p.elimination.cause, "collapse");
    assert.ok(
      dropped[p.id].length > 25 && Math.min(...dropped[p.id]) < ground - 5,
    );
  }
  const footingRelease = plan.buildings.get(h.id);
  advance(
    game,
    Math.ceil(Math.max(0, footingRelease - game.collapse.t) * 60) + 2,
  );
  assert.ok(game.destroyed[h.id]);
  assert.equal(game.groundPlan, plan);
});

test("players on either of the last two slabs can wait for the warning and cross under ordinary movement in each mode", () => {
  for (const mode of ["classic", "expedition"]) {
    const g = newGame("TWINS", 82, mode),
      p = addPlayer(g, "a", "过桥"),
      camper = addPlayer(g, "still", "原地");
    beginChallenge(g);
    const plan = g.groundPlan,
      last = plan.groups.at(-1),
      home = g.map;
    const origin = cellCenter(plan, last[1]);
    const finalWarning = last[0] - CRACK_LEAD;
    advance(g, 15 * 60);
    // Keep unrelated storm injuries out of this test of ground supports and movement.
    const put = (q, x, z) =>
      Object.assign(q, { x, z, y: home.groundHeight(x, z), grace: 150 });
    put(p, origin.x, origin.z);
    put(camper, origin.x + 0.9, origin.z);
    const inputs = new Map();
    while (g.collapse.t < finalWarning - 0.3) stepGame(g, inputs);
    assert.equal(p.hp, 100);
    assert.equal(camper.hp, 100);
    assert.equal(
      visibleGround(home, g).fails.filter((t) => t === STANDING).length,
      2,
    );
    while (
      visibleGround(home, g).fails.filter((t) => t === STANDING).length === 2
    )
      stepGame(g, inputs);
    const publicView = visibleGround(home, g),
      known = cellCenter(publicView, publicView.fails.indexOf(STANDING));
    assert.ok(Math.abs(g.collapse.t - finalWarning) < 1 / 60 + 0.00001);
    let enteredAt = Infinity,
      drop = 0;
    while (g.mapKind === "field" && !["recovery", "result"].includes(g.phase)) {
      const dx = known.x - p.x,
        dz = known.z - p.z,
        len = Math.hypot(dx, dz);
      inputs.set(p.id, len > 0.22 ? { x: dx / len, z: dz / len } : {}); // Walking is sufficient.
      // Full-pressure shaking in the classic cycle can shove a motionless player; pin the camper until its slab goes.
      if (g.collapse && g.collapse.t < last[0]) Object.assign(camper, { x: origin.x + 0.9, z: origin.z, vx: 0, vz: 0 });
      stepGame(g, inputs);
      if (g.collapse && failureAt(publicView, p.x, p.z) === STANDING)
        enteredAt = Math.min(enteredAt, g.collapse.t);
      if (camper.space === "field" && camper.dropFrom != null)
        drop = Math.max(drop, camper.dropFrom - camper.y);
    }
    assert.ok(enteredAt < last[0] - 1.5, mode);
    assert.ok(drop > 5);
    if (mode === "classic") {
      assert.deepEqual(g.lastOutcome.survivors, ["a"]);
      assert.ok(
        g.lastOutcome.knockouts.some(
          (k) => k.id === camper.id && k.cause === "collapse",
        ),
      );
    } else {
      assert.equal(g.phase, "recovery");
      assert.equal(p.alive, true);
      assert.equal(camper.lost, true);
      const late = addPlayer(g, "late", "增援");
      assert.equal(
        tileIndex(plan, late.x, late.z),
        plan.fails.indexOf(STANDING),
      );
    }
  }
});
test("room welcome, incremental batches and map changes disclose only imminent or past tile failures", () => {
  const room = new Room("PUBLIC", "key", () => {}),
    g = room.game,
    frames = [];
  addPlayer(g, "p", "队员");
  room.peers.set("p", (s) => frames.push(JSON.parse(s).state));
  beginChallenge(g);
  room.broadcast();
  assert.equal(frames.at(-1).collapse, null);
  assert.deepEqual(frames.at(-1).groundNotices, []);
  advance(g, 17 * 60);
  room.broadcast();
  const first = frames.at(-1);
  assert.ok(first.groundAdds.length);
  assert.equal(first.groundFrom, 0);
  assert.equal(first.groundNotices, undefined);
  room.broadcast();
  assert.equal(frames.at(-1).groundAdds, undefined);
  advance(g, 90);
  const pair = new EventTarget(),
    packets = [];
  pair.readyState = 1;
  pair.send = (s) => packets.push(JSON.parse(s));
  pair.close = () => pair.dispatchEvent(new Event("close"));
  room.attach(pair);
  pair.dispatchEvent(
    new MessageEvent("message", {
      data: JSON.stringify({ type: "hello", name: "旁观" }),
    }),
  );
  room.stop();
  const welcome = packets.find((p) => p.type === "welcome").state;
  const delta = packets.find((p) => p.type === "state").state;
  assert.ok(welcome.players.find((p) => p.name === "旁观").spectating);
  assert.deepEqual(welcome.groundNotices, [
    ...first.groundAdds,
    ...delta.groundAdds,
  ]);
  assert.equal(delta.groundFrom, first.groundAdds.length);
  for (const s of [first, delta, welcome]) {
    assert.deepEqual(Object.keys(s.collapse).sort(), ["duration", "t"]);
    for (const batch of s.groundNotices || s.groundAdds)
      assert.ok(batch[0] <= s.collapse.t + CRACK_LEAD + 0.001);
    for (const k of [
      "groundPlan",
      "finalPair",
      "spine",
      "route",
      "fails",
      "finalDraw",
      "zone",
      "zonePlan",
    ])
      assert.equal(s[k], undefined);
  }
  while (g.mapKind !== "safe") stepGame(g, new Map());
  room.broadcast();
  assert.equal(frames.at(-1).collapse, null);
  assert.deepEqual(frames.at(-1).groundNotices, []);
  pair.close();
});
