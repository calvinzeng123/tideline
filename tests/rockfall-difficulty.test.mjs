import {evacuationInput} from "./field-evacuation.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  addPlayer,
  newGame,
  startFieldPractice,
  stepGame,
  STEP,
} from "../src/sim.js";
import { getMap } from "../src/terrain.js";
import { surveyRunout } from "../src/runout.js";

function play(kind, form, mode, move) {
  const game = newGame("", 201, mode);
  const player = addPlayer(game, "runner", "队员");
  assert.ok(startFieldPractice(game, player.id, kind, form));
  const spawn = { ...game.map.SPAWN };
  const input = new Map();
  const memory={};
  let warnings = 0,
    rocks = 0,
    minimumHP = player.hp;
  for (
    let frame = 0;
    ["warning", "impact"].includes(game.phase) && frame < 3700;
    frame++
  ) {
    if (frame < 165 && move) input.set(player.id, { ...move, sprint: true });
    else if (move?.x) evacuationInput(game,player,memory,input);
    else input.clear();
    assert.equal(game.collapse, null);
    if (game.hazard.events?.some((e) => e.type === "rock" && e.time < -0.6))
      warnings++;
    if (game.debris.some((b) => b.kind === "slide" || b.kind === "quake"))
      rocks++;
    stepGame(game, input, STEP);
    if (player.space === "field") minimumHP = Math.min(minimumHP, player.hp);
    if (player.elimination || !player.alive) break;
  }
  return {
    eliminated: !!player.elimination || !player.alive,
    cause: player.elimination?.cause,
    minimumHP,
    warnings,
    rocks,
    run: Math.hypot(player.x - spawn.x, player.z - spawn.z),
    phase: game.phase,
  };
}

test("ordinary and split hillside runouts punish waiting or running upstream and permit a lateral escape", () => {
  for (const [form, mode] of [
    ["standard", "classic"],
    ["variant", "expedition"],
  ]) {
    const wait = play("landslide", form, mode);
    const upstream = play("landslide", form, mode, { x: 0, z: 1 });
    const escape = play("landslide", form, mode, { x: 1, z: 0 });
    assert.ok(wait.eliminated && upstream.eliminated && wait.rocks > 0);
    assert.equal(escape.eliminated, false);
    assert.ok(escape.minimumHP > 65 && escape.rocks > 0);
    assert.ok(escape.phase === "intermission" || escape.phase === "recovery");
  }
});

test("both earthquake forms release warned secondary rockfalls while the stable clearing side is traversable", () => {
  for (const [form, mode] of [
    ["standard", "classic"],
    ["variant", "expedition"],
  ]) {
    const wait = play("quake", form, mode),
      escape = play("quake", form, mode, { x: 1, z: 0 });
    assert.ok(wait.eliminated && wait.warnings > 0 && wait.rocks > 0);
    if (mode === "classic") assert.equal(wait.cause, "debris");
    assert.ok(
      !escape.eliminated && escape.minimumHP > 65 && escape.warnings > 0,
    );
    assert.ok(escape.phase === "intermission" || escape.phase === "recovery");
  }
});

test("rockfall sources are unroofed downhill sites and a flat field has no invented mountain", () => {
  for (const seed of [2, 5, 6, 11, 23, 38, 59]) {
    const m = getMap(seed),
      lane = surveyRunout(m, m.SPAWN);
    assert.equal(surveyRunout(m, { x: 0, z: 0 }), lane);
    assert.ok(
      lane.branch &&
        Math.hypot(lane.x - lane.branch.x, lane.z - lane.branch.z) > 18,
    );
    for (const s of [lane, lane.branch]) {
      assert.equal(m.roofHeight(s.x, s.z), null);
      assert.ok(
        m.groundHeight(s.x, s.z) >
          m.groundHeight(s.x + 18 * s.dx, s.z + 18 * s.dz) + 0.25,
      );
    }
  }
  const flat = { SPAWN: { x: 0, z: 0 }, groundHeight: () => 2 };
  for (const fallback of [
    { x: 3, z: 1 },
    { x: 9, z: 2 },
  ])
    assert.equal(surveyRunout(flat, fallback), fallback);
});
