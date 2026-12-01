import test from "node:test";
import assert from "node:assert/strict";
import { floodMarks } from "../src/flood-marks.js";
import { calmHazard, updateHazard, waterHeightAt } from "../src/disasters.js";
const map = { radius: 132, SPAWN: { x: 0, z: 0 } };
function at(time) {
  const s = {
    round: 1,
    stage: 1,
    seed: 9,
    mode: "classic",
    phase: "impact",
    mapKind: "field",
    disaster: "tsunami",
    hazard: calmHazard(),
    elapsed: time,
    duration: 42,
    remaining: 42 - time,
  };
  updateHazard(s, map);
  return s;
}
test("receding waves wet surfaces up to the previous high water level, including for late arrivals", () => {
  const early = floodMarks(map),
    late = floodMarks(map),
    state = at(38);
  for (let i = 0; i < 38 * 5; i++) early.update(at(i / 5));
  early.update(state);
  late.update(state);
  const a = early.uniforms.dampFloodLine.value.image.data,
    b = late.uniforms.dampFloodLine.value.image.data;
  assert.deepEqual(a, b);
  const level = (a[Math.floor(a.length * 0.5)] / 255) * 24;
  assert.ok(level > waterHeightAt(state.hazard, 0, 0) + 2.0);
  assert.ok(level < 20);
  late.update({ ...state, phase: "warning" });
  assert.equal(late.uniforms.dampEnabled.value, 0);
  late.update(at(0.2));
  assert.ok(b[Math.floor(b.length / 2)] < 3);
  early.dispose();
  late.dispose();
});
