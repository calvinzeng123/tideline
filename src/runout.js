// Survey fixed release lanes before the shaking starts. Their geometry never follows a player.
const surveys = new WeakMap();
const GRAVITY = 9.81;

function launchSpeed(map, x, z, dx, dz, drop) {
  const upstream =
    map.groundHeight(x - dx * 8, z - dz * 8) - map.groundHeight(x, z);
  // The leading blocks carry momentum from collapse of the head scarp above the release point.
  const head = 4.5 + Math.max(0, upstream) + Math.max(0, drop) * 0.5;
  return Math.min(16, Math.sqrt(2 * GRAVITY * head));
}
function openLaneScore(map, source, target) {
  let x = source.x,
    z = source.z,
    y = source.height + 1.55;
  let vx = source.dx * source.speed,
    vz = source.dz * source.speed,
    vy = -0.7;
  let best = Infinity,
    obstruction = 0;
  // A coarse probe of the actual rolling / ballistic path favours rockfalls that reach the
  // settlement. No body is constrained to this path after release.
  const dt = 0.14,
    radius = 1;
  for (let t = 0; t < 4.4; t += dt) {
    vy -= GRAVITY * dt;
    x += vx * dt;
    z += vz * dt;
    y += vy * dt;
    const height = map.groundHeight(x, z);
    if (y <= height + radius) {
      y = height + radius;
      const gx = (map.groundHeight(x + 0.3, z) - height) / 0.3;
      const gz = (map.groundHeight(x, z + 0.3) - height) / 0.3;
      const inv = 1 / Math.hypot(gx, 1, gz);
      const nx = -gx * inv,
        nz = -gz * inv,
        vn = vx * nx + vy * inv + vz * nz;
      if (vn < 0) {
        const bounce = vn < -1.5 ? 0.13 : 0;
        const friction = Math.max(
          0,
          1 + (0.095 * vn) / Math.max(0.5, Math.hypot(vx, vz)),
        );
        vx = (vx - vn * nx) * friction - bounce * vn * nx;
        vy = (vy - vn * inv) * friction - bounce * vn * inv;
        vz = (vz - vn * nz) * friction - bounce * vn * nz;
      }
    }
    for (const o of map.nearbyObstacles?.(x, z, 1.3) || []) {
      if (Math.hypot(x - o.x, z - o.z) >= o.r + 0.94) continue;
      const base = map.groundHeight(o.x, o.z);
      if (
        y - 1 > base + (o.height ?? 3.1) ||
        (o.bands &&
          !o.bands.some(([lo, hi]) => y + 1 > base + lo && y - 1 < base + hi))
      )
        continue;
      obstruction = 9;
      break;
    }
    const miss = Math.hypot(x - target.x, z - target.z);
    if (miss + obstruction < best) best = miss + obstruction;
    if (
      miss < 1 ||
      (x - target.x) * source.dx + (z - target.z) * source.dz > 4 ||
      height < -0.2
    )
      break;
  }
  return best;
}

export function surveyRunout(map, fallback) {
  if (surveys.has(map)) return surveys.get(map) ?? fallback;
  const candidates = [],
    target = map.SPAWN;
  const high = map.LIGHTHOUSE ?? target;
  const direction = Math.atan2(high.z - target.z, high.x - target.x);
  for (let i = 0; i < 36; i++) {
    const angle = direction + (i * Math.PI) / 18,
      ux = Math.cos(angle),
      uz = Math.sin(angle);
    for (const run of [11, 16, 21, 28, 38, 51]) {
      const x = target.x + ux * run,
        z = target.z + uz * run;
      const height = map.groundHeight(x, z);
      if (height < 1.25 || map.roofHeight?.(x, z) != null) continue;
      for (const drift of [0, -0.13, 0.13]) {
        const dx = -Math.cos(angle + drift),
          dz = -Math.sin(angle + drift);
        const near = map.groundHeight(x + dx * 6, z + dz * 6);
        const far = map.groundHeight(x + dx * 18, z + dz * 18);
        const drop = height - far;
        if (drop < 0.25 || near > height + 0.12 || far < 0.35) continue;
        const grade =
          Math.min(5, drop) + Math.min(2, Math.max(0, height - near));
        const speed = launchSpeed(map, x, z, dx, dz, drop);
        const probe = { x, z, dx, dz, speed, height, width: 5.6 };
        probe.score =
          openLaneScore(map, probe, target) + run * 0.018 - grade * 0.06;
        candidates.push(probe);
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  const first = candidates[0];
  const branch =
    first &&
    candidates.find(
      (p) =>
        Math.hypot(p.x - first.x, p.z - first.z) > 18 &&
        p.dx * first.dx + p.dz * first.dz < 0.49,
    );
  const clean = (p) => ({
    x: p.x,
    z: p.z,
    dx: p.dx,
    dz: p.dz,
    speed: p.speed,
    width: p.width,
    run: Math.hypot(p.x - target.x, p.z - target.z),
  });
  const result = first
    ? { ...clean(first), ...(branch ? { branch: clean(branch) } : {}) }
    : null;
  surveys.set(map, result);
  return result ?? fallback;
}
