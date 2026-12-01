import test from "node:test";
import assert from "node:assert/strict";
import { createSelfPredictor } from "../src/predict.js";

const state = (x, vx = 0) => ({ seed: 1, phase: "impact", players: [{ id: "me", x, z: 0, vx, vz: 0, alive: true, grounded: true, intent: vx ? 4.5 : 0 }, { id: "o", x: 5, z: 5 }] });

test("own character responds to input before the room confirms it", () => {
  const p = createSelfPredictor();
  let shown = p.apply(state(0), "me", { x: 0, z: 0 }, 1 / 60, 0.1);
  for (let i = 0; i < 12; i++) shown = p.apply(state(0), "me", { x: 1, z: 0 }, 1 / 60, 0.1);
  assert.ok(shown.players[0].x > 0.25, "moved ahead " + shown.players[0].x);
  assert.equal(shown.players[1].x, 5, "others untouched");
});

test("prediction settles on the room's position and snaps after a teleport", () => {
  const p = createSelfPredictor();
  let shown;
  for (let i = 0; i < 240; i++) shown = p.apply(state(2), "me", { x: 0, z: 0 }, 1 / 60, 0.1);
  assert.ok(Math.abs(shown.players[0].x - 2) < 0.01);
  shown = p.apply(state(40), "me", { x: 0, z: 0 }, 1 / 60, 0.1);
  assert.ok(Math.abs(shown.players[0].x - 40) < 0.01);
});

test("held against a wall the prediction does not push through it", () => {
  const p = createSelfPredictor();
  let shown;
  // The room keeps you still (blocked) while the key is held for two seconds.
  for (let i = 0; i < 120; i++) shown = p.apply(state(0), "me", { x: 1, z: 0 }, 1 / 60, 0.1);
  assert.ok(shown.players[0].x < 0.25, "stays near the wall: " + shown.players[0].x);
});
