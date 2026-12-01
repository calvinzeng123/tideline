import test from "node:test";
import assert from "node:assert/strict";
import { createRagdollBody, JOINTS, STICKS, JOINT_INDEX as J } from "../src/ragdoll-body.js";

// A standing figure 1.8 m tall, feet on y = 0.
function standing(vx = 0) {
  const at = {
    pelvis: [0, 1.0, 0], chest: [0, 1.45, 0], head: [0, 1.72, 0],
    shoulderL: [-0.2, 1.45, 0], elbowL: [-0.22, 1.18, 0], handL: [-0.23, 0.92, 0],
    shoulderR: [0.2, 1.45, 0], elbowR: [0.22, 1.18, 0], handR: [0.23, 0.92, 0],
    hipL: [-0.1, 0.95, 0], kneeL: [-0.1, 0.5, 0.02], footL: [-0.1, 0.08, 0],
    hipR: [0.1, 0.95, 0], kneeR: [0.1, 0.5, 0.02], footR: [0.1, 0.08, 0],
  };
  return JOINTS.map((name) => {
    const [x, y, z] = at[name];
    // Topple: the upper body is moving forward faster than the feet.
    return { x, y, z, vx, vy: 0, vz: name === "head" || name === "chest" ? 2.2 : 0.3 };
  });
}
const flat = () => 0;

test("a ragdoll crumples onto the ground and comes to rest without stretching", () => {
  const body = createRagdollBody(standing(), STICKS);
  for (let t = 0; t < 3; t += 1 / 60) body.step(1 / 60, flat);
  const head = body.point(J.head), pelvis = body.point(J.pelvis);
  assert.ok(head.y < 0.4, "head down: " + head.y);
  assert.ok(pelvis.y < 0.35, "pelvis down: " + pelvis.y);
  for (let i = 0; i < body.count; i++) {
    const p = body.point(i);
    assert.ok(Number.isFinite(p.x + p.y + p.z));
    assert.ok(p.y >= 0.06, "never under the floor");
    assert.ok(body.speed(i) < 0.6, "settled");
  }
  for (const l of body.links) {
    const a = body.point(l.a), b = body.point(l.b);
    const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    assert.ok(d <= l.length * 1.06, "no stretch");
    assert.ok(d >= (l.length - l.slack) * 0.94, "no collapse");
  }
});

test("over a hole the ragdoll keeps falling", () => {
  const body = createRagdollBody(standing(), STICKS);
  const hole = (x, z) => (Math.hypot(x, z) < 3 ? -Infinity : 0);
  for (let t = 0; t < 1.5; t += 1 / 60) body.step(1 / 60, hole);
  assert.ok(body.point(J.pelvis).y < -5);
});

test("momentum at the fall carries the body", () => {
  const body = createRagdollBody(standing(4), STICKS);
  for (let t = 0; t < 1.5; t += 1 / 60) body.step(1 / 60, flat);
  assert.ok(body.point(J.pelvis).x > 0.8, "slid " + body.point(J.pelvis).x);
});
