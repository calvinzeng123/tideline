import { DISASTERS } from "../src/disasters.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  newGame,
  addPlayer,
  startFieldPractice,
  setOpeningField,
  stackCycleDeck,
  startRound,
  stepGame,
} from "../src/sim.js";
import { FAULT_COLLAPSE, practiceFields } from "../src/practice-fields.js";
import { SUITABLE_THEMES } from "../src/campaign.js";
import { hazardVariant } from "../src/disasters.js";
import { cellCenter, STANDING } from "../src/ground-collapse.js";

test("all seven guide entries start their playable local exercise directly on a compatible field", () => {
  for (const [kind, exercise] of Object.entries(practiceFields)) {
    const g = newGame("", 123);
    addPlayer(g, "solo", "巡查员");
    assert.equal(startFieldPractice(g, "solo", kind), true);
    assert.equal(g.disaster, kind);
    assert.equal(g.seed, exercise.seed);
    assert.ok(SUITABLE_THEMES[kind].includes(g.map.id));
    assert.equal(g.phase, "warning");
    assert.equal(g.hazard.variant, hazardVariant(exercise.seed, 1, kind));
    assert.equal(g.groundPlan, null);
    assert.equal(g.players[0].space, "field");
    g.elapsed = g.duration - 0.001;
    stepGame(g, new Map());
    assert.equal(g.phase, "impact");
    g.elapsed = g.duration - 0.001;
    stepGame(g, new Map());
    assert.equal(g.phase, "intermission");
    g.elapsed = g.duration - 0.001;
    stepGame(g, new Map());
    assert.equal(g.phase, "warning");
    assert.equal(g.seed, exercise.seed);
    assert.equal(g.disaster, kind);
  }
});
test("a guide exercise cannot alter a multiplayer match or accept an invalid guide entry", () => {
  for (const [code, kind] of [
    ["ABC123", "hail"],
    ["", "constructor"],
  ]) {
    const g = newGame(code, 123);
    addPlayer(g, "a", "巡查员");
    assert.equal(startFieldPractice(g, "a", kind), false);
    assert.equal(g.phase, "lobby");
  }
});

test("guide offers regular and variant forms at identical field coordinates, including after replay", () => {
  for (const [kind, exercise] of Object.entries(practiceFields)) {
    for (const form of ["standard", "variant"]) {
      const game = newGame("", 139);
      addPlayer(game, "local", "队员");
      assert.ok(startFieldPractice(game, "local", kind, form));
      for (let i = 0; i < 2; i++) {
        assert.equal(game.map.name, exercise.mapName);
        assert.equal(game.seed, exercise.seed);
        assert.equal(game.groundPlan, null);
        assert.equal(game.collapse, null);
        assert.equal(
          game.hazard.variant,
          form === "standard" ? null : exercise.variant,
        );
        for (const phase of ["impact", "intermission", "warning"]) {
          game.elapsed = game.duration - 0.001;
          stepGame(game, new Map());
          assert.equal(game.phase, phase);
        }
      }
    }
  }
});

test("only a private room host can nominate its opening field, with the rest of the itinerary remaining random", async () => {
  const { planCampaign } = await import("../src/campaign.js");
  for (const [kind, field] of Object.entries(practiceFields)) {
    const game = newGame("QAONLY", 999);
    addPlayer(game, "host", "A");
    addPlayer(game, "guest", "B");
    assert.equal(setOpeningField(game, "guest", kind), false);
    assert.equal(setOpeningField(game, "host", "toString"), false);
    assert.ok(setOpeningField(game, "host", kind));
    assert.ok(setOpeningField(game, "host", null));
    game.publicMatch = true;
    assert.equal(setOpeningField(game, "host", kind), false);
    game.publicMatch = false;
    assert.ok(setOpeningField(game, "host", kind));
    assert.ok(startRound(game, "host"));
    assert.equal(setOpeningField(game, "host", null), false);
    game.elapsed = game.duration - 0.001;
    stepGame(game, new Map());
    assert.equal(game.phase, "unknown");
    assert.equal(game.seed, field.seed);
    assert.equal(game.disaster, null);
    assert.equal(game.openingField, null);
    game.elapsed = game.duration - 0.001;
    stepGame(game, new Map());
    assert.equal(game.disaster, kind);
    assert.equal(game.hazard.variant, field.variant);
    for (let seed = 0; seed < 40; seed++) {
      const deck = planCampaign(seed, null, null, { kind, theme: game.map.id });
      assert.deepEqual(deck[0], { kind, theme: game.map.id });
      assert.equal(new Set(deck.map((s) => s.theme)).size, 7);
      assert.equal(new Set(deck.map((s) => s.kind)).size, 7);
    }
  }
});

test("the separate local ground challenge repeats on demand and cannot be added to other disaster exercises", () => {
  const game = newGame("", 123);
  addPlayer(game, "solo", "A");
  for (const kind of Object.keys(practiceFields).filter(kind => kind !== "quake"))
    assert.equal(startFieldPractice(game, "solo", kind, "collapse"), false);
  assert.equal(startFieldPractice(game, "solo", FAULT_COLLAPSE), false);
  assert.ok(startFieldPractice(game, "solo", "quake", "collapse"));
  for (let round = 1; round <= 2; round++) {
    assert.equal(game.phase, "warning");
    assert.equal(game.round, round);
    assert.equal(game.disaster, "quake");
    assert.equal(game.hazard.variant, null);
    assert.equal(game.seed, practiceFields.quake.seed);
    assert.ok(game.groundPlan && game.collapse);
    for (const phase of ["impact", "intermission", "warning"]) {
      game.elapsed = game.duration - 0.001;
      stepGame(game, new Map());
      assert.equal(game.phase, phase);
    }
  }
});

test("a private host's collapse challenge is consumed by its first stop and never returned by the random rotation", () => {
  for (const mode of ["classic", "expedition"]) {
    const game = newGame("QAONLY", 246, mode);
    const player = addPlayer(game, "host", "A");
    assert.equal(setOpeningField(game, "guest", FAULT_COLLAPSE), false);
    game.publicMatch = true;
    assert.equal(setOpeningField(game, "host", FAULT_COLLAPSE), false);
    game.publicMatch = false;
    assert.ok(setOpeningField(game, "host", FAULT_COLLAPSE));
    assert.equal(game.openingField, FAULT_COLLAPSE);
    // The classic cycle may deal collapse again; stack natural cards to follow the regular quakes.
    if (mode === "classic") stackCycleDeck(game, [...DISASTERS, ...DISASTERS]);
    assert.ok(startRound(game, "host"));
    const finish = () => {
      game.elapsed = game.duration - 0.001;
      stepGame(game, new Map());
    };
    finish();
    // Play into the next seven-stop rotation so a new regular primary quake is covered.
    for (let stop = 1; stop <= 14; stop++) {
      assert.equal(game.phase, "unknown");
      assert.equal(game.openingField, null);
      assert.equal(Boolean(game.groundPlan), stop === 1);
      assert.equal(game.collapse, null);
      finish();
      assert.equal(Boolean(game.collapse), stop === 1);
      if (stop === 1) {
        assert.equal(game.seed, practiceFields.quake.seed);
        assert.equal(game.disaster, "quake");
        assert.equal(game.hazard.variant, null);
      }
      // Isolate itinerary semantics from incidental injuries and elimination.
      player.grace = 200;
      if (game.groundPlan) {
        const plan = game.groundPlan;
        const final = cellCenter(plan, plan.fails.indexOf(STANDING));
        Object.assign(player, final, { y: game.map.groundHeight(final.x, final.z) });
      }
      finish();
      finish();
      if (mode === "classic")
        assert.equal(game.lastOutcome.challenge, stop === 1 ? FAULT_COLLAPSE : undefined);
      if (stop < 14) {
        if (game.phase === "result") game.nextCycleIn = 0.001;
        finish();
      }
    }
  }
});

test("private standard openings retain natural terrain and only override the first form; regular warnings tighten through seven stops", () => {
  const finish = game => {game.elapsed = game.duration - .001; stepGame(game, new Map());};
  for (const kind of Object.keys(practiceFields)) {
    const game = newGame("CUSTOM", 91);
    addPlayer(game, "a", "A");
    addPlayer(game, "b", "B");
    assert.equal(setOpeningField(game, "b", "standard:" + kind), false);
    assert.equal(setOpeningField(game, "a", "standard:toString"), false);
    game.publicMatch = true;
    assert.equal(setOpeningField(game, "a", "standard:" + kind), false);
    game.publicMatch = false;
    assert.ok(setOpeningField(game, "a", "standard:" + kind));
    stackCycleDeck(game, DISASTERS);
    startRound(game, "a");
    finish(game);
    for (const [index, seconds] of [8,8,7,7,6,6,5].entries()) {
      assert.equal(game.disaster, null);
      finish(game);
      assert.equal(game.phase, "warning");
      assert.equal(game.duration, seconds);
      assert.equal(game.collapse, null);
      if (!index) {
        assert.equal(game.seed, practiceFields[kind].seed);
        assert.equal(game.disaster, kind);
        assert.equal(game.hazard.variant, null);
      } else {
        assert.equal(game.hazard.variant, hazardVariant(game.seed, game.stage, game.disaster));
      }
      finish(game);
      finish(game);
      finish(game);
    }
  }
  const challenge = newGame("", 91);
  addPlayer(challenge, "a", "A");
  startFieldPractice(challenge, "a", "quake", "collapse");
  assert.equal(challenge.duration, 12);
});
