import test from "node:test";
import assert from "node:assert/strict";
import { scenarios } from "../src/catalog.js";
import { hazardTitle, hazardTip, mapHazardKeys, hazardAdvice } from "../src/field-guidance.js";

const scene = { mapKind: "field", phase: "impact", destroyed: {} };
const ground = {
  protectedAt: () => false,
  groundHeight: () => 2,
  roofHeight: () => null,
  ceilingHeight: () => null,
};
const player = { x: 0, y: 2, z: 0 };
function keys(s) {
  return mapHazardKeys(s).map(([, label]) => label);
}
test("each revealed hazard has a distinct action and a legend, and concealed islands have no hazard legend", () => {
  for (const { id, action } of scenarios) {
    const revealed = { ...scene, disaster: id, collapse: {} };
    assert.ok(action.length > 4);
    assert.ok(keys(revealed).length);
    assert.equal(keys(revealed).includes("即将塌落"), id === "quake");
    assert.deepEqual(keys({ ...revealed, phase: "unknown" }), []);
    assert.deepEqual(keys({ ...revealed, mapKind: "safe" }), []);
  }
  assert.deepEqual(
    keys({ ...scene, disaster: "wildfire", secondaryDisaster: "quake", collapse: {} }),
    ["燃烧区", "火线", "震源"],
  );
  assert.deepEqual(keys({ ...scene, disaster: "tsunami", secondaryDisaster: "lightning" }), [
    "受淹陆地",
    "浪脊",
    "落雷点",
  ]);
});
test("variant names and guidance match the active hazard and safely omit an unrevealed secondary", () => {
  assert.equal(hazardTitle("tsunami", { variant: "wave-train" }), "后续浪列");
  assert.match(hazardTip("tsunami", { variant: "wave-train" }), /洪峰/);
  assert.equal(hazardTitle("wildfire", { variant: "wave-train" }), "山火蔓延");
  assert.equal(hazardTitle("quake", {variant:"aftershock-sequence"}), "迁移余震");
  assert.equal(hazardTitle("quake", {}, {t:0}), "地块塌陷挑战");
  assert.doesNotMatch(hazardTip("quake", {variant:"aftershock-sequence"}), /变虚|塌落的地块/);
  assert.doesNotMatch(hazardTip("quake", {}), /变虚|塌陷/);
  assert.match(hazardTip("quake", {}, false, {t:0}), /变虚/);
  assert.deepEqual(keys({...scene, disaster:"quake"}), ["震源"]);
  assert.equal(hazardTitle(), "");
  assert.equal(hazardTip(), "");
  assert.doesNotMatch(hazardTip("quake", {}, true), /变虚/);
});
test("the same wave and fire produce different guidance depending on elevation and local exposure", () => {
  const water = { dirX: 1, dirZ: 0, width: 9, front: 0, water: 4, crest: 6 };
  assert.equal(hazardAdvice("tsunami", water, player, ground, scene).urgent, true);
  assert.equal(
    hazardAdvice("tsunami", water, { ...player, y: 10 }, ground, scene).urgent,
    false,
  );
  const fire = { fire: { x: 0, z: 0, dx: 1, dz: 0, length: 8, spread: 6 } };
  assert.equal(hazardAdvice("wildfire", fire, player, ground, scene).urgent, true);
  const band = { ...ground, protectedAt: () => true };
  const refuge = hazardAdvice("wildfire", fire, player, band, scene);
  assert.equal(refuge.urgent, false);
  assert.match(refuge.text, /已到防火带/);
});
test("cover and a local countdown apply only where the relevant hazard reaches the player", () => {
  const cover = { ...ground, ceilingHeight: () => 5 };
  assert.equal(hazardAdvice("hail", {}, player, cover, scene).urgent, false);
  assert.equal(hazardAdvice("hail", {}, player, ground, scene).urgent, true);
  assert.equal(
    hazardAdvice(
      "quake",
      {},
      player,
      ground,
      { ...scene, disaster: "quake", collapse: {} },
      2.1,
    ).countdown,
    "3 秒",
  );
  assert.equal(
    hazardAdvice(
      "quake",
      {},
      player,
      ground,
      { ...scene, disaster: "tsunami", collapse: {} },
      2.1,
    ).countdown,
    "",
  );
});
