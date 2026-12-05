import test from "node:test";
import assert from "node:assert/strict";
import { createSelfPredictor, machineryAt } from "../src/predict.js";
import { Room } from "../src/room.js";
import { CABIN_ID, newCabin } from "../src/cabin.js";
import { STEP, addPlayer, newGame, predictStep, stackCycleDeck, startFieldPractice, startRound, stepGame } from "../src/sim.js";
import { createInputSender, mergeState } from "../src/network.js";
import { obstaclePresent } from "../src/structures.js";
import { framedPanel, panelSurfaceAt, settleRubble, spawnPanel, stepPanel } from "../src/panels.js";

// The nearest solid, round obstacle to a point, away from the edge of the map.
function obstacleNear(game, x, z) {
  return (game.map.obstacles || [])
    .filter((o) => !o.bands && o.r >= 0.6 && (o.height ?? 3.1) > 2 && obstaclePresent(game, o) &&
      Math.hypot(o.x, o.z) < game.map.radius - 8)
    .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
}
function groundAt(game, x, z) {
  return game.map.walkHeight?.(x, z, 50, game.destroyed) ?? game.map.groundHeight(x, z);
}
function standAt(game, p, x, z) {
  Object.assign(p, { x, y: groundAt(game, x, z), z, vx: 0, vy: 0, vz: 0, grounded: true });
}
// A wall sheet dropped near the player, tumbling (each step handed to `watch`) until it lies
// still as rubble, on open ground with room to walk off it eastward.
function dropSlab(game, watch = () => {}) {
  const map = game.map, me = game.players[0];
  const clear = (x, z) =>
    Math.hypot(x, z) < map.radius - 6 && map.roofHeight(x, z, game.destroyed) == null &&
    !map.buildingAt?.(x, z, game.destroyed) &&
    (map.obstacles || []).every((o) => !obstaclePresent(game, o) || Math.hypot(o.x - x, o.z - z) > (o.r || 1) + 2.5);
  let spot = null;
  for (let r = 0; r < 40 && !spot; r += 2)
    for (let a = 0; a < 16 && !spot; a++) {
      const x = me.x + r * Math.cos((a * Math.PI) / 8), z = me.z + r * Math.sin((a * Math.PI) / 8);
      let open = true;
      for (let i = 0; i <= 12 && open; i += 0.5) open = clear(x + i, z) && Math.abs(groundAt(game, x + i, z) - groundAt(game, x, z)) < 1;
      if (open) spot = { x: x + 6, z };
    }
  assert.ok(spot, "open ground for the slab");
  game.cargo.length = 0;
  spawnPanel(game, { id: 7, rot: 0.6, width: 3.2, height: 2.4, depth: 0.3, mass: 160, x: spot.x,
    y: groundAt(game, spot.x, spot.z) + 2.2, z: spot.z, role: "wall", material: "concrete" }, 7);
  const slab = game.debris.pop();
  for (let i = 0; i < 2400 && slab.restTime < 0.7; i++) {
    stepPanel(game, map, slab, STEP);
    watch(slab);
  }
  assert.ok(slab.restTime >= 0.7, "the slab came to rest");
  settleRubble(game, slab);
  return slab;
}

test("a client's own footwork matches the room's step for step, on open ground, against a wall and in the air", () => {
  const harbor = newGame("", 4242);
  addPlayer(harbor, "me", "甲");
  const field = newGame("", 977);
  addPlayer(field, "me", "甲");
  stackCycleDeck(field, ["hail"]);
  startRound(field, "me");
  for (let i = 0; i < 4000 && field.phase !== "warning"; i++) stepGame(field, new Map());
  assert.equal(field.mapKind, "field");
  for (const game of [harbor, field]) {
    game.cargo.length = 0;
    const me = game.players[0], o = obstacleNear(game, me.x, me.z);
    // Off-centre into a pillar, so the walk slides round it.
    standAt(game, me, o.x - o.r - 2, o.z + 0.3);
    const twin = { ...me };
    const plan = [[45, { x: 1, z: 0 }], [30, { x: 1, z: 0, sprint: true }], [1, { x: 0, z: 1, jump: true }],
      [50, { x: 0, z: 1 }], [25, { x: -1, z: 0.4 }], [40, { x: 0, z: 0 }]];
    const inputs = new Map();
    let worst = 0, jumped = false;
    for (const [steps, input] of plan)
      for (let i = 0; i < steps; i++) {
        inputs.set("me", { ...input });
        stepGame(game, inputs);
        predictStep(game, twin, { ...input });
        jumped ||= me.vy > 2;
        for (const k of ["x", "y", "z", "vx", "vy", "vz"]) worst = Math.max(worst, Math.abs(me[k] - twin[k]));
        assert.equal(twin.grounded, me.grounded);
        assert.equal(twin.yaw, me.yaw);
      }
    assert.ok(jumped, "the plan includes a jump");
    assert.ok(worst < 1e-9, game.mapKind + " differs by " + worst);
  }
});

test("in a lurching cabin the client's footwork feels the same pose and draught as the room's", () => {
  const game = newGame("", 31, "expedition");
  addPlayer(game, "me", "甲");
  assert.ok(startFieldPractice(game, "me", CABIN_ID));
  game.cabin = newCabin(26, Math.imul(31, 98312419));
  game.elapsed = game.duration - 0.001;
  stepGame(game, new Map());
  assert.equal(game.phase, "impact");
  // Loose luggage strikes are the room's alone.
  game.cabin.loose = [];
  const me = game.players[0], twin = { ...me };
  const inputs = new Map();
  let worst = 0, drift = 0;
  for (let i = 0; i < 240; i++) {
    const input = i < 120 ? { x: 0, z: -1 } : { x: 0.3, z: 1 };
    const elapsed = game.elapsed;
    inputs.set("me", { ...input });
    stepGame(game, inputs);
    predictStep(game, twin, { ...input }, STEP, machineryAt(game, elapsed + STEP));
    drift = Math.max(drift, Math.hypot(me.driftX || 0, me.driftZ || 0));
    for (const k of ["x", "y", "z", "vx", "vz"]) worst = Math.max(worst, Math.abs(me[k] - twin[k]));
  }
  assert.ok(drift > 0.05, "the cabin did push: " + drift);
  assert.ok(worst < 1e-6, "differs by " + worst);
});

// A room and one client joined by a delayed line, on a virtual clock: the client's frame
// loop, its sender and the room's interval all run as they do in the browser and the worker.
function laggyRoom({ oneWay = 100, seed = 4242, place } = {}) {
  let now = 1_000_000;
  const realNow = Date.now;
  Date.now = () => now;
  const room = new Room("LAGGY", "k", () => {});
  room.game = newGame("LAGGY", seed);
  const toClient = [], toRoom = [];
  const socket = {
    readyState: 1, listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    send(text) { toClient.push([now + oneWay, text]); },
    close() {},
  };
  room.attach(socket);
  socket.listeners.message({ data: JSON.stringify({ type: "hello", ownerKey: "k", name: "甲" }) });
  room.stop();
  room.previous = now;
  const game = room.game, me = game.players[0];
  place?.(game, me);
  room.broadcast();
  const sender = createInputSender((payload) => toRoom.push([now + oneWay, JSON.stringify({ type: "input", ...payload })]));
  const predictor = createSelfPredictor();
  let state = null, keys = { x: 0, z: 0 }, nextTick = now + 67, nextFrame = now, shown = null;
  const frames = [];
  return {
    game, me,
    press(next) { keys = next; },
    run(ms) {
      const end = now + ms;
      while (now < end) {
        now += 1;
        while (toRoom.length && toRoom[0][0] <= now) socket.listeners.message({ data: toRoom.shift()[1] });
        while (toClient.length && toClient[0][0] <= now) {
          const packet = JSON.parse(toClient.shift()[1]);
          if (packet.type === "welcome") state = packet.state;
          else if (packet.type === "state") {
            state = mergeState(state, packet.state);
            if (packet.ack) state.ack = packet.ack;
          }
        }
        if (now >= nextTick) {
          nextTick += 67;
          room.tick();
        }
        if (state && now >= nextFrame) {
          nextFrame += 1000 / 60;
          sender.set(keys);
          sender.flush(now);
          const view = predictor.apply(state, me.id, { sent: sender.log, now, rtt: 2 * oneWay, map: game.map }, 1 / 60);
          shown = view.players.find((p) => p.id === me.id);
          frames.push({ t: now, x: shown.x, y: shown.y, z: shown.z, roomX: me.x, roomY: me.y, roomZ: me.z, predicted: shown.predicted });
        }
      }
      return shown;
    },
    frames,
    close() { Date.now = realNow; },
  };
}

test("over a 200 ms round trip your character moves at once, keeps a steady pace and stops where you let go", () => {
  const line = laggyRoom();
  try {
    line.run(400);
    const start = { x: line.me.x, z: line.me.z }, from = line.frames.length;
    line.press({ x: 0, z: 1 });
    // The room hears of the key 100 ms later; on screen the walk has already begun.
    const early = line.run(90);
    assert.ok(early.predicted, "your own character is predicted");
    assert.ok(early.z - start.z > 0.02, "moving 90 ms after the key: " + (early.z - start.z));
    assert.ok(Math.abs(line.me.z - start.z) < 1e-9, "while the room has not heard of it yet");
    line.run(1110);
    line.press({ x: 0, z: 0 });
    line.run(1500);
    const walk = line.frames.slice(from);
    for (let i = 1; i < walk.length; i++)
      assert.ok(walk[i].z - walk[i - 1].z > -0.002, "never pulled back: " + (walk[i].z - walk[i - 1].z) + " at frame " + i);
    // At a steady walk the pace holds: no surges from corrections (metres per second).
    const pace = walk.slice(30, 70).map((f, i, a) => (i ? ((f.z - a[i - 1].z) * 1000) / (f.t - a[i - 1].t) : null)).slice(1);
    assert.ok(Math.max(...pace) - Math.min(...pace) < 0.1, "steady pace " + Math.min(...pace) + ".." + Math.max(...pace));
    const end = line.frames.at(-1);
    assert.ok(Math.hypot(end.x - end.roomX, end.z - end.roomZ) < 0.02, "settles where the room has you");
  } finally {
    line.close();
  }
});

test("over a 200 ms round trip a wall stops your character where the room stops it", () => {
  const line = laggyRoom({
    place(game, me) {
      game.cargo.length = 0;
      const o = obstacleNear(game, me.x, me.z);
      standAt(game, me, o.x - o.r - 1.5, o.z);
    },
  });
  try {
    line.run(400);
    const from = line.frames.length;
    line.press({ x: 1, z: 0 });
    line.run(2500);
    const push = line.frames.slice(from);
    for (let i = 1; i < push.length; i++)
      assert.ok(push[i].x - push[i - 1].x > -0.002, "never bounces off the wall: " + (push[i].x - push[i - 1].x));
    const late = push.slice(-60);
    for (const f of late) assert.ok(Math.hypot(f.x - f.roomX, f.z - f.roomZ) < 0.05, "held at the wall with the room: " + f.x + " vs " + f.roomX);
  } finally {
    line.close();
  }
});

test("a client rebuilds a fallen panel's frame from the angles and size the room sends", () => {
  const game = newGame("", 4242);
  addPlayer(game, "me", "甲");
  let worst = 0, steps = 0;
  const slab = dropSlab(game, (b) => {
    steps++;
    const copy = framedPanel(JSON.parse(JSON.stringify(b)));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) worst = Math.max(worst, Math.abs(copy.axes[i][j] - b.axes[i][j]));
    assert.deepEqual(copy.half, b.half);
  });
  assert.ok(steps > 30, "it tumbled a while: " + steps);
  assert.ok(worst < 1e-12, "frame differs by " + worst);
  // Through the room's packed centimetres, as a client really receives a falling panel.
  const room = new Room("SLAB", "k", () => {});
  room.stop();
  room.game.debris.push(slab);
  let packet = null;
  room.peers.set("watcher", (text) => (packet = JSON.parse(text)));
  room.broadcast();
  const copy = framedPanel(mergeState(null, packet.state).debris.find((b) => b.id === slab.id));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(copy.axes[i][j] - slab.axes[i][j]) < 0.01);
  assert.ok(Math.abs(panelSurfaceAt(copy, slab.x, slab.z) - panelSurfaceAt(slab, slab.x, slab.z)) < 0.02);
  // A copy missing its size is left out rather than guessed.
  assert.equal(framedPanel({ id: 1, kind: "panel", x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }), null);
});

test("a client stands on, walks off and jumps back onto rubble just as the room does", () => {
  const game = newGame("", 4242);
  addPlayer(game, "me", "甲");
  const slab = dropSlab(game);
  // The client's copy of the rubble, as JSON carries it: no frames until it rebuilds them.
  const client = { ...game, map: game.map, debris: [], rubble: JSON.parse(JSON.stringify(game.rubble)).map(framedPanel) };
  const me = game.players[0];
  Object.assign(me, { x: slab.x, y: panelSurfaceAt(slab, slab.x, slab.z), z: slab.z, vx: 0, vy: 0, vz: 0, grounded: true });
  const twin = { ...me }, inputs = new Map();
  const plan = [[90, { x: 1, z: 0 }], [30, { x: 0, z: 0 }], [25, { x: -1, z: 0 }], [1, { x: -1, z: 0, jump: true }],
    [60, { x: -1, z: 0 }], [20, { x: 0, z: 0 }]];
  let worst = 0, onSlab = 0, offSlab = 0;
  for (const [steps, input] of plan)
    for (let i = 0; i < steps; i++) {
      inputs.set("me", { ...input });
      stepGame(game, inputs);
      predictStep(client, twin, { ...input });
      for (const k of ["x", "y", "z", "vx", "vy", "vz"]) worst = Math.max(worst, Math.abs(me[k] - twin[k]));
      assert.equal(twin.grounded, me.grounded);
      if (me.grounded) me.y - groundAt(game, me.x, me.z) > 0.2 ? onSlab++ : offSlab++;
    }
  assert.ok(onSlab > 20 && offSlab > 20, "stood on the slab and beside it: " + onSlab + ", " + offSlab);
  assert.ok(me.y - groundAt(game, me.x, me.z) > 0.2, "jumped back on");
  assert.ok(worst < 1e-9, "differs by " + worst);
});

test("over a 200 ms round trip your character stands on rubble where the room has it", () => {
  let slab = null;
  const line = laggyRoom({
    place(game, me) {
      slab = dropSlab(game);
      Object.assign(me, { x: slab.x, y: panelSurfaceAt(slab, slab.x, slab.z), z: slab.z, vx: 0, vy: 0, vz: 0, grounded: true });
    },
  });
  try {
    line.run(400);
    const from = line.frames.length;
    line.press({ x: 1, z: 0 });
    line.run(1500);
    line.press({ x: 0, z: 0 });
    line.run(500);
    line.press({ x: -1, z: 0 });
    line.run(417);
    line.press({ x: -1, z: 0, jump: true });
    line.run(17);
    line.press({ x: -1, z: 0 });
    line.run(1000);
    line.press({ x: 0, z: 0 });
    line.run(1500);
    const { me, game } = line;
    assert.ok(me.y - groundAt(game, me.x, me.z) > 0.2, "the room has you back on the slab");
    const walk = line.frames.slice(from), still = walk.slice(-30);
    assert.ok(walk.every((f) => f.predicted), "predicted throughout");
    for (const f of still)
      assert.ok(Math.hypot(f.x - f.roomX, f.y - f.roomY, f.z - f.roomZ) < 0.02, "on the slab with the room: " + f.y + " vs " + f.roomY);
    // Standing on the slab at the start, the prediction kept you up there rather than dropping through.
    const before = walk.slice(0, 12);
    for (const f of before) assert.ok(Math.abs(f.y - f.roomY) < 0.01, "up on the slab from the first frame: " + f.y + " vs " + f.roomY);
  } finally {
    line.close();
  }
});

test("the room plays each movement message from the moment it arrived and reports the last one played", () => {
  let now = 1_000_000;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    const room = new Room("ACKS", "k", () => {});
    const packets = [];
    const socket = {
      readyState: 1, listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
      send(text) { packets.push(JSON.parse(text)); },
      close() {},
    };
    const say = (message) => socket.listeners.message({ data: JSON.stringify(message) });
    room.attach(socket);
    say({ type: "hello", ownerKey: "k" });
    room.stop();
    room.previous = now;
    const me = room.game.players[0], x0 = me.x, z0 = me.z;
    // Steps of the next interval stand for +0, +16.7, +33.3 and +50 ms.
    now += 10;
    say({ type: "input", x: 1, z: 0, seq: 1 });
    now += 30;
    say({ type: "input", x: 0, z: 1, seq: 2 });
    now += 27;
    room.tick();
    assert.ok(me.x > x0 && me.z > z0, "both messages were played, each for its share of the interval");
    assert.deepEqual(packets.at(-1).ack.slice(0, 2), [2, 1]);
    // ...with where that left the player, finer than the shared centimetres.
    const [, , x, y, z, vx, vy, vz] = packets.at(-1).ack;
    for (const [sent, exact] of [[x, me.x], [y, me.y], [z, me.z], [vx, me.vx], [vy, me.vy], [vz, me.vz]])
      assert.ok(Math.abs(sent - exact) <= 0.00005, sent + " vs " + exact);
    // A heartbeat repeating the held direction keeps the receipt where the movement began.
    now += 20;
    say({ type: "input", x: 0, z: 1, seq: 3 });
    now += 47;
    room.tick();
    assert.deepEqual(packets.at(-1).ack.slice(0, 2), [2, 5]);
    now += 5;
    say({ type: "input", x: -1, z: 0, seq: 4 });
    now += 62;
    room.tick();
    assert.equal(packets.at(-1).ack[0], 4);
  } finally {
    Date.now = realNow;
  }
});
