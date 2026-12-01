import {evacuationInput} from "./field-evacuation.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { addPlayer, newGame, operateDoor, startFieldPractice, stepGame } from "../src/sim.js";

// Actual unobstructed paths from the three drill spawn points to their refuges.
const paths = {
  tornado: [[1.51, -10.82]],
  lightning: [[16.52, 5.21], [23.56, -0.51], [26.20, -1.83]],
  hail: [[30.38, 0.62]],
};

test("normal storms eliminate an idle responder while a player who runs to cover and moves between warned bays survives", () => {
  for (const [kind, path] of Object.entries(paths)) {
    const game = newGame("", 123, "expedition");
    const mover = addPlayer(game, "first", "避险");
    const idle = addPlayer(game, "second", "留守");
    assert.ok(startFieldPractice(game, mover.id, kind, "standard"));
    const inputs = new Map();
    let waypoint = 0;
    const memory={};
    for (let frames = 0; frames < 3000 && ["warning", "impact"].includes(game.phase); frames++) {
      assert.equal(game.collapse, null);
      const target = path[waypoint];
      if (target) {
        const dx = target[0] - mover.x, dz = target[1] - mover.z;
        const distance = Math.hypot(dx, dz);
        if (distance < .28) waypoint++;
        inputs.set(mover.id, { x: dx / Math.max(distance, .01), z: dz / Math.max(distance, .01), sprint: true });
        const door = game.map.nearestDoor(mover.x, mover.z, 2.7);
        if (door) operateDoor(game, mover.id, door.id, true);
      } else {
        inputs.clear();
        for (const id of Object.keys(game.doors)) operateDoor(game, mover.id, id, false);
        evacuationInput(game,mover,memory,inputs);
      }
      stepGame(game, inputs);
    }
    assert.equal(waypoint, path.length, kind + " accessible refuge");
    assert.ok(mover.alive && mover.hp > 80, kind + " sheltered responder");
    assert.ok(!idle.alive && idle.hp === 0, kind + " idle responder");
  }
});

test("a player can run out of the warned lightning footprint before both discharges", () => {
  const game = newGame("", 9, "expedition");
  const mover = addPlayer(game, "one", "跑开");
  startFieldPractice(game, mover.id, "lightning", "variant");
  const inputs = new Map();
  while (game.phase === "warning") stepGame(game, inputs);
  const { x, z, radius } = game.hazard.strike;
  const dx = mover.x - x, dz = mover.z - z, length = Math.hypot(dx, dz);
  inputs.set(mover.id, { x: dx / length, z: dz / length, sprint: true });
  let sawFirst = false, sawSecond = false;
  while (game.elapsed < 3.15 && game.phase === "impact") {
    stepGame(game, inputs);
    const strike = game.hazard.strike;
    assert.equal(strike.x, x);
    assert.equal(strike.z, z);
    if (strike.time >= 0) {
      assert.ok(Math.hypot(mover.x - x, mover.z - z) >= radius);
      if (strike.sequence === 0) sawFirst = true;
      else sawSecond = true;
    }
  }
  assert.ok(sawFirst && sawSecond);
  assert.equal(mover.hp, 100);
});
