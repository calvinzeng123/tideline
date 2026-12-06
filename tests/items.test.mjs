import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, startRound, stepGame, stackCycleDeck, setLoadout, STEP } from "../src/sim.js";
import { ITEMS, ITEM_COOLDOWN } from "../src/items.js";

function arena(item = null, others = 1) {
  const g = newGame("", 77, "classic");
  const a = addPlayer(g, "a", "甲");
  for (let i = 0; i < others; i++) addPlayer(g, "o" + i, "乙" + i);
  stackCycleDeck(g, ["quake"]);
  setLoadout(g, "a", { item, skin: "dawn" });
  startRound(g, "a");
  for (let i = 0; i < 100000 && g.phase !== "impact"; i++) {
    if (g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, new Map());
  }
  g.elapsed = 1;
  for (const p of g.players) Object.assign(p, { hp: 100, grace: 99 });
  return { g, a };
}
const step = (g, inputs = new Map(), n = 1) => { for (let i = 0; i < n; i++) stepGame(g, inputs); };

test("loadouts are validated and survive respawns", () => {
  const { g, a } = arena("shield");
  assert.equal(a.skin, "dawn");
  assert.equal(a.item, "shield");
  setLoadout(g, "a", { skin: "nope", item: "rocket" });
  assert.equal(a.skin, "rescuer");
  assert.equal(a.item, null);
  assert.equal(ITEMS.length, 16);
});

test("an item fires once per press, then waits out a cooldown, while any are left", () => {
  const { g, a } = arena("dash");
  setLoadout(g, "a", { item: "dash", stock: 2 });
  step(g, new Map([["a", { x: 1, z: 0, use: true }]]));
  assert.equal(a.itemStock, 1);
  assert.ok(a.effects.dash > 5);
  step(g, new Map([["a", { x: 1, z: 0, use: true }]]));
  assert.equal(g.itemEvents.filter((e) => e.kind === "dash").length, 1, "cooldown holds the second");
  step(g, new Map([["a", { x: 1, z: 0 }]]), 60);
  assert.ok(a.intent > 6.5, "dash raises running speed: " + a.intent);
  step(g, new Map([["a", { x: 1, z: 0 }]]), Math.ceil(ITEM_COOLDOWN / STEP));
  step(g, new Map([["a", { x: 1, z: 0, use: true }]]));
  assert.equal(g.itemEvents.filter((e) => e.kind === "dash").length, 2);
  assert.equal(a.itemStock, 0);
  assert.equal(a.itemUses, 2);
  assert.equal(a.itemUsed, true);
  step(g, new Map([["a", { x: 1, z: 0 }]]), Math.ceil(ITEM_COOLDOWN / STEP));
  step(g, new Map([["a", { x: 1, z: 0, use: true }]]));
  assert.equal(g.itemEvents.filter((e) => e.kind === "dash").length, 2, "none left");
});

test("a shield turns one lethal blow into a close call", () => {
  const { g, a } = arena("shield");
  step(g, new Map([["a", { use: true }]]));
  assert.equal(a.shield, true);
  a.grace = 0;
  a.hp = -5;
  a.alive = true;
  step(g);
  assert.equal(a.alive, true);
  assert.equal(a.shield, false);
  assert.ok(a.hp >= 39);
});

test("spring shoes jump higher and the glider caps the fall", () => {
  const { g, a } = arena("spring");
  step(g, new Map([["a", { use: true }]]));
  step(g, new Map([["a", { jump: true }]]));
  assert.ok(a.vy > 8, "vy " + a.vy);
  const { g: g2, a: b } = arena("glider");
  step(g2, new Map([["a", { use: true }]]));
  Object.assign(b, { y: b.y + 30, vy: -12, grounded: false });
  step(g2);
  assert.ok(b.vy >= -2.21);
});

test("banana peels slip someone else; the boxing glove pushes neighbours away", () => {
  const { g, a } = arena("banana");
  step(g, new Map([["a", { use: true }]]));
  const peel = g.traps.find((t) => t.kind === "banana");
  assert.ok(peel);
  const o = g.players.find((p) => p.id === "o0");
  Object.assign(o, { x: peel.x, z: peel.z, y: g.map.groundHeight(peel.x, peel.z), vx: 2, vz: 0, grounded: true });
  step(g);
  assert.ok(o.stun > 0.5);
  assert.equal(g.traps.some((t) => t.kind === "banana"), false);

  const { g: g2, a: boxer } = arena("boxing");
  const near = g2.players.find((p) => p.id === "o0");
  Object.assign(near, { x: boxer.x + 1.5, z: boxer.z, vx: 0, vz: 0 });
  step(g2, new Map([["a", { use: true }]]));
  assert.ok(near.vx > 5, "pushed away " + near.vx);
});

test("glue slows other players who walk through it", () => {
  const { g, a } = arena("glue");
  step(g, new Map([["a", { use: true }]]));
  const o = g.players.find((p) => p.id === "o0");
  Object.assign(o, { x: a.x, z: a.z + 0.5 });
  step(g, new Map([["o0", { x: 1, z: 0 }]]));
  assert.ok(o.intent < 2.5, "slowed " + o.intent);
});
