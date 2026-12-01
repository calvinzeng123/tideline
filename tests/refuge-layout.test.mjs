import test from "node:test";
import assert from "node:assert/strict";
import { getMap, FIELD_IDS } from "../src/terrain.js";
import { newGame, addPlayer, operateDoor, stepGame } from "../src/sim.js";

test("all regional refuges admit a player from their signed entrance and collide with their fittings", () => {
  const roomNames = new Set();
  for (let seed = 0; seed < FIELD_IDS.length; seed++) {
    const map = getMap(seed);
    for (const b of map.buildings.filter((b) => b.refuge)) {
      const game = newGame("ROOM", seed, "expedition");
      Object.defineProperty(game, "map", { value: map, configurable: true });
      game.cargo = [];
      const p = addPlayer(game, "p", "巡检");
      Object.assign(p, map.worldPoint(b, 0, b.d / 2 + 1.35), { y: b.floor });
      assert.ok(operateDoor(game, p.id, b.doorId, true));
      const direction = { x: -b.sn, z: -b.cs };
      const inputs = new Map([[p.id, direction]]);
      for (let tick = 0; tick < 180; tick++) {
        stepGame(game, inputs);
        if (Math.hypot(p.x - b.x, p.z - b.z) < 0.28) break;
      }
      assert.ok(Math.hypot(p.x - b.x, p.z - b.z) < 0.3, b.label);
      const hazard = b.role === "grounded" ? "lightning" : "tornado";
      assert.equal(map.targets[hazard].label, b.label);
      assert.ok(map.protectedAt(hazard, p.x, p.z, game.destroyed, p.y));
      for (const item of b.refuge.fixtures) {
        const q = map.worldPoint(b, item.u, item.v);
        assert.ok(
          map
            .nearbyObstacles(q.x, q.z)
            .some(
              (o) =>
                o.propId === b.id &&
                Math.hypot(q.x - o.x, q.z - o.z) <= o.r + 0.03,
            ),
          b.label + " / " + item.type,
        );
      }
      roomNames.add(b.label);
    }
  }
  assert.equal(roomNames.size, FIELD_IDS.length * 2);
});
