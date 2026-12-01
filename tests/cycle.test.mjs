import test from "node:test";
import assert from "node:assert/strict";
import {
  FINAL_SECONDS,
  pressureAt,
  roundBase,
  severity,
  tempo,
  warpedTime,
  cycleWarning,
} from "../src/pressure.js";
import { CYCLE_POOL, drawCycleStage, newCycleDeck } from "../src/cycle-deck.js";
import { DISASTERS } from "../src/disasters.js";
import { FLIGHT_CHALLENGES, CABIN_CHALLENGE, SUBWAY_CHALLENGE } from "../src/flight.js";
import { FAULT_COLLAPSE } from "../src/practice-fields.js";
import { SUITABLE_THEMES } from "../src/campaign.js";

test("pressure never drops within a round and peaks for the final ten seconds", () => {
  const duration = 42;
  let last = -1;
  for (let t = 0; t <= duration; t += 0.25) {
    const p = pressureAt(t, duration, 1);
    assert.ok(p >= last - 1e-12, `pressure fell at ${t}`);
    assert.ok(p >= 0 && p <= 1);
    last = p;
  }
  assert.equal(pressureAt(0, duration, 1), 0);
  assert.equal(pressureAt(duration - FINAL_SECONDS, duration, 1), 1);
  assert.equal(pressureAt(duration, duration, 1), 1);
  assert.ok(pressureAt(16, duration, 1) > 0.4 && pressureAt(16, duration, 1) < 0.6);
});

test("later rounds start under more pressure, capped", () => {
  assert.equal(roundBase(1), 0);
  assert.ok(roundBase(3) > roundBase(2));
  assert.ok(roundBase(40) <= 0.36);
  assert.equal(pressureAt(0, 42, 4), roundBase(4));
  assert.ok(pressureAt(10, 42, 5) > pressureAt(10, 42, 1));
});

test("severity and tempo scale with pressure; machine clock speeds up", () => {
  assert.ok(severity(1) > 1.05 && severity(0) < 0.6);
  assert.equal(tempo(0), 1);
  assert.ok(Math.abs(tempo(1) - 1.8) < 1e-9);
  assert.equal(warpedTime(0, 42, 1), 0);
  assert.ok(Math.abs(warpedTime(5, 42, 1) - 5) < 0.6);
  let last = 0;
  for (let t = 0.5; t <= 42; t += 0.5) {
    const w = warpedTime(t, 42, 1);
    const rate = (w - last) / 0.5;
    assert.ok(rate >= 0.99 && rate <= 1.81, `rate ${rate} at ${t}`);
    last = w;
  }
  assert.ok(Math.abs(warpedTime(42, 42, 1) - warpedTime(41, 42, 1) - 1.8) < 1e-9);
});

test("warnings shorten as the cycle goes on", () => {
  assert.equal(cycleWarning(1), 8);
  assert.equal(cycleWarning(3), 7);
  assert.equal(cycleWarning(50), 4);
});

test("the pool mixes every disaster, flight machine, cabin breakup and collapse", () => {
  const expected = [...DISASTERS, ...FLIGHT_CHALLENGES.map((f) => f.id), CABIN_CHALLENGE.id, SUBWAY_CHALLENGE.id, FAULT_COLLAPSE];
  assert.deepEqual([...CYCLE_POOL].sort(), expected.sort());
  assert.equal(CYCLE_POOL.length, 19);
});

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

test("each shuffled deck deals every item once, never repeating across a reshuffle", () => {
  const random = seeded(7);
  const deck = newCycleDeck();
  const dealt = [];
  const n = CYCLE_POOL.length;
  for (let i = 0; i < n * 4; i++) dealt.push(drawCycleStage(deck, random));
  for (let k = 0; k < 4; k++) {
    const pass = dealt.slice(k * n, k * n + n).map((s) => s.pick);
    assert.deepEqual([...pass].sort(), [...CYCLE_POOL].sort());
  }
  for (let i = 1; i < dealt.length; i++) assert.notEqual(dealt[i].pick, dealt[i - 1].pick);
  const firsts = new Set();
  for (let seed = 0; seed < 30; seed++) firsts.add(drawCycleStage(newCycleDeck(), seeded(seed)).pick);
  assert.ok(firsts.size > 8);
});

test("stages carry a playable field and never revisit the previous map", () => {
  const random = seeded(3);
  const deck = newCycleDeck();
  let previous = null;
  for (let i = 0; i < 60; i++) {
    const stage = drawCycleStage(deck, random);
    if (stage.pick === FAULT_COLLAPSE) {
      assert.equal(stage.kind, "quake");
      assert.equal(stage.collapse, true);
      assert.ok(SUITABLE_THEMES.quake.includes(stage.theme));
    } else if (DISASTERS.includes(stage.pick)) {
      assert.equal(stage.kind, stage.pick);
      assert.ok(SUITABLE_THEMES[stage.kind].includes(stage.theme));
    } else assert.equal(stage.theme, "flight");
    if (stage.theme !== "flight" && previous !== "flight") assert.notEqual(stage.theme, previous);
    previous = stage.theme;
  }
});

import { machineTime, pulseClock, timeAtPressure } from "../src/pressure.js";

test("pulse launches come closer together as the round goes on", () => {
  const launches = [];
  let last = -1;
  for (let t = 0; t <= 42; t += 0.05) {
    const c = pulseClock(t, 42, 1, 9, 4);
    if (c.last !== last) launches.push((last = c.last));
  }
  const gaps = launches.slice(1).map((v, i) => v - launches[i]);
  assert.ok(gaps[0] > 8);
  assert.ok(gaps.at(-1) < 4.2);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] <= gaps[i - 1] + 1e-9);
});

test("pressure thresholds invert the curve; only cycle impact clocks warp", () => {
  for (const target of [0.3, 0.55, 0.9]) {
    const t = timeAtPressure(target, 42, 2);
    assert.ok(Math.abs(pressureAt(t, 42, 2) - target) < 1e-9);
  }
  assert.equal(machineTime({ cycle: false, phase: "impact", duration: 42, stage: 1 }, 30), 30);
  assert.equal(machineTime({ cycle: true, phase: "warning", duration: 42, stage: 1 }, 3), 3);
  assert.ok(machineTime({ cycle: true, phase: "impact", duration: 42, stage: 1 }, 30) > 40);
});

import { newGame, addPlayer, startRound, stepGame, stackCycleDeck, STEP } from "../src/sim.js";

function advanceTo(g, phase, limit = 200000) {
  const inputs = new Map();
  for (let i = 0; i < limit && g.phase !== phase; i++) {
    if (g.phase !== "impact" && g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, inputs);
  }
  assert.equal(g.phase, phase);
}

test("classic rooms keep cycling random rounds with rising pressure and stage counts", () => {
  const g = newGame("", 11, "classic");
  addPlayer(g, "a", "甲");
  startRound(g, "a");
  const seen = [];
  for (let round = 1; round <= 3; round++) {
    advanceTo(g, "impact");
    assert.equal(g.cycle, true);
    assert.equal(g.stage, round);
    seen.push(g.flight || (g.groundPlan ? "fault-collapse" : g.disaster));
    const early = g.pressure;
    g.elapsed = g.duration - 5;
    g.players[0].hp = 100000;
    stepGame(g, new Map());
    if (g.phase === "impact") assert.ok(g.pressure === 1 && g.pressure >= early);
    advanceTo(g, "intermission");
  }
  assert.equal(new Set(seen).size, 3);
});

test("a round ends early only when every entrant is out; a last survivor plays on to the bell", () => {
  const solo = newGame("", 5, "classic");
  addPlayer(solo, "a", "甲");
  startRound(solo, "a");
  advanceTo(solo, "impact");
  solo.players[0].alive = false;
  stepGame(solo, new Map());
  assert.equal(solo.phase, "impact");
  for (let i = 0; i < 2.6 / STEP; i++) stepGame(solo, new Map());
  assert.equal(solo.phase, "intermission");
  assert.equal(solo.lastOutcome.survivors.length, 0);

  const duo = newGame("", 6, "classic");
  addPlayer(duo, "a", "甲");
  addPlayer(duo, "b", "乙");
  // A mild card and a sturdy survivor: this checks the rule, not the storm.
  stackCycleDeck(duo, ["hail"]);
  startRound(duo, "a");
  advanceTo(duo, "impact");
  duo.players[0].hp = 1e6;
  duo.players[1].alive = false;
  for (let i = 0; i < 4 / STEP; i++) stepGame(duo, new Map());
  assert.equal(duo.phase, "impact", "the last survivor keeps playing");
  duo.elapsed = duo.duration - STEP / 2;
  stepGame(duo, new Map());
  assert.equal(duo.phase, "intermission");
  assert.deepEqual(duo.lastOutcome.survivors, ["a"]);
});

test("players publish their walking intent separately from being pushed", () => {
  const g = newGame("", 21, "expedition");
  const p = addPlayer(g, "a", "甲");
  assert.equal(p.intent, 0);
  stepGame(g, new Map([["a", { x: 1, z: 0 }]]));
  assert.ok(Math.abs(p.intent - 4.5) < 0.01);
  stepGame(g, new Map([["a", { x: 0.5, z: 0, sprint: true }]]));
  assert.ok(Math.abs(p.intent - 3.1) < 0.01);
  p.vx = 8;
  stepGame(g, new Map());
  assert.equal(p.intent, 0);
  assert.ok(Math.hypot(p.vx, p.vz) > 1);
});

import { moodFor, MOOD_IDS } from "../src/moods.js";
test("each island visit gets a stable, varied time of day; the outpost stays at noon", () => {
  const seen = new Set();
  for (let seed = 0; seed < 200; seed++) {
    assert.equal(moodFor(seed).id, moodFor(seed).id);
    seen.add(moodFor(seed).id);
  }
  assert.deepEqual([...seen].sort(), [...MOOD_IDS].sort());
  assert.equal(moodFor(5, "safe").id, "noon");
  const sameTheme = new Set([12, 24, 36, 48, 60, 72].map((s) => moodFor(s).id));
  assert.ok(sameTheme.size >= 3);
});

import { getMap, SURVEYED_SEEDS } from "../src/terrain.js";
test("random visits turn each region's landform; spawns stay walkable and landmarks still fit", () => {
  const facing = new Set();
  for (let k = 0; k < 6; k++) {
    // Same region (seed % 12), different visit seeds.
    const seed = SURVEYED_SEEDS * 12 + 1 + k * 12 * 977;
    const m = getMap(seed, "field");
    assert.equal(m.id, getMap(1, "field").id);
    const s = m.SPAWN;
    assert.ok(m.groundHeight(s.x, s.z) > 1.5);
    assert.ok(m.landmark && m.buildings.some((b) => b.hero));
    let best = -Infinity, dir = 0;
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2;
      const h = m.groundHeight(Math.sin(t) * 95, Math.cos(t) * 95);
      if (h > best) { best = h; dir = a; }
    }
    facing.add(dir);
  }
  assert.ok(facing.size >= 3, "high ground faces " + [...facing]);
});

import { flightTime, flightRate } from "../src/pressure.js";
test("wing machinery keeps speeding up through the final ten seconds", () => {
  const state = { cycle: true, phase: "impact", duration: 42, stage: 1 };
  let last = flightTime(state, 0), lastRate = 0;
  for (let t = 0.5; t <= 42; t += 0.5) {
    const now = flightTime(state, t), rate = (now - last) / 0.5;
    assert.ok(rate >= lastRate - 1e-6, "never slows at " + t);
    last = now;
    lastRate = rate;
  }
  assert.ok(Math.abs(flightRate(state, 32) - 1.8) < 0.02, "1.8x as the final stretch begins");
  assert.ok(flightRate(state, 37) > 2.2);
  assert.ok(flightRate(state, 42) > 3.1, "over 3x at the bell");
  assert.equal(flightTime({ ...state, cycle: false }, 20), 20);
});
