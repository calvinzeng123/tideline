// A point-and-stick ragdoll (Verlet integration). Pure maths, no rendering: points are
// joints, sticks keep segment lengths, `support(x, z, y)` gives the floor under a point
// (-Infinity over a hole or off a wing). Metres and seconds.
const G = 9.81;
const SUBSTEP = 1 / 120;
const ITERATIONS = 8;
const RADIUS = 0.07;

export function createRagdollBody(points, sticks, { damping = 0.995, friction = 0.55 } = {}) {
  const n = points.length;
  const pos = new Float64Array(n * 3),
    prev = new Float64Array(n * 3);
  points.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    // Seed the previous position from the joint's velocity at the moment of the fall.
    prev.set([p.x - (p.vx || 0) * SUBSTEP, p.y - (p.vy || 0) * SUBSTEP, p.z - (p.vz || 0) * SUBSTEP], i * 3);
  });
  const links = sticks.map(([a, b, slack = 0]) => ({
    a, b, slack,
    length: Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]),
  }));
  let carry = 0;

  function substep(support) {
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const x = pos[k], y = pos[k + 1], z = pos[k + 2];
      pos[k] += (x - prev[k]) * damping;
      pos[k + 1] += (y - prev[k + 1]) * damping - G * SUBSTEP * SUBSTEP;
      pos[k + 2] += (z - prev[k + 2]) * damping;
      prev[k] = x;
      prev[k + 1] = y;
      prev[k + 2] = z;
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (const l of links) {
        const a = l.a * 3, b = l.b * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        // Slack lets a joint fold (a knee or elbow) without stretching past its length.
        const target = d < l.length - l.slack ? l.length - l.slack : d > l.length ? l.length : d;
        const f = (d - target) / d / 2;
        pos[a] += dx * f; pos[a + 1] += dy * f; pos[a + 2] += dz * f;
        pos[b] -= dx * f; pos[b + 1] -= dy * f; pos[b + 2] -= dz * f;
      }
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const floor = support(pos[k], pos[k + 2], pos[k + 1] + 0.35);
        if (Number.isFinite(floor) && pos[k + 1] < floor + RADIUS) {
          pos[k + 1] = floor + RADIUS;
          // Ground contact: kill the bounce and drag the slide.
          prev[k + 1] = Math.max(prev[k + 1], pos[k + 1] - 0.0005);
          prev[k] += (pos[k] - prev[k]) * friction;
          prev[k + 2] += (pos[k + 2] - prev[k + 2]) * friction;
        }
      }
    }
  }

  return {
    step(dt, support) {
      carry = Math.min(carry + dt, 0.1);
      while (carry >= SUBSTEP) {
        substep(support);
        carry -= SUBSTEP;
      }
    },
    point(i, out = { x: 0, y: 0, z: 0 }) {
      out.x = pos[i * 3];
      out.y = pos[i * 3 + 1];
      out.z = pos[i * 3 + 2];
      return out;
    },
    speed(i) {
      const k = i * 3;
      return Math.hypot(pos[k] - prev[k], pos[k + 1] - prev[k + 1], pos[k + 2] - prev[k + 2]) / SUBSTEP;
    },
    links,
    count: n,
  };
}

// The joints every humanoid rig maps onto, and how they are tied together.
export const JOINTS = ["pelvis", "chest", "head", "shoulderL", "elbowL", "handL", "shoulderR", "elbowR", "handR", "hipL", "kneeL", "footL", "hipR", "kneeR", "footR"];
const J = Object.fromEntries(JOINTS.map((name, i) => [name, i]));
const torso = ["pelvis", "chest", "shoulderL", "shoulderR", "hipL", "hipR"];
export const STICKS = [
  // A rigid torso: every pair of torso joints.
  ...torso.flatMap((a, i) => torso.slice(i + 1).map((b) => [J[a], J[b]])),
  [J.chest, J.head], [J.shoulderL, J.head], [J.shoulderR, J.head],
  // Limbs fold at elbows and knees but never stretch.
  [J.shoulderL, J.elbowL], [J.elbowL, J.handL], [J.shoulderL, J.handL, 0.45],
  [J.shoulderR, J.elbowR], [J.elbowR, J.handR], [J.shoulderR, J.handR, 0.45],
  [J.hipL, J.kneeL], [J.kneeL, J.footL], [J.hipL, J.footL, 0.5],
  [J.hipR, J.kneeR], [J.kneeR, J.footR], [J.hipR, J.footR, 0.5],
];
export { J as JOINT_INDEX };
