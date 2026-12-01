// Distances in metres, elapsed times in simulation seconds. The same fields drive the room and both views.
export function nearestVortex(h, x, z) {
  const other = h.satellite;
  const mainDistance = Math.hypot(x - h.twisterX, z - h.twisterZ);
  if (other && Math.hypot(x - other.x, z - other.z) < mainDistance)
    return { x: other.x, z: other.z, radius: other.radius, label: "卫星风柱" };
  return { x: h.twisterX, z: h.twisterZ, radius: h.radius, label: "主风柱" };
}

// A finite wave packet starts at the mapped hypocentre projection and decays after passage.
// Directivity concentrates the later rupture's shaking along strike. The rendering uses the same envelope.
export function quakeMotionAt(q, elapsed, x, z) {
  const a = q.aftershock;
  const d = Math.hypot(x - q.x, z - q.z);
  const originAge = elapsed - d / q.speed;
  const main =
    originAge < 0
      ? 0
      : Math.exp(-Math.max(0, originAge - 1.2) * 0.68) / (1 + d * 0.018);
  const dx = x - a.x,
    dz = z - a.z,
    r = Math.hypot(dx, dz);
  const age = elapsed - a.onset - r / q.speed;
  const ahead = r > 0.01 ? (dx * a.dx + dz * a.dz) / r : 1;
  const after =
    age < 0
      ? 0
      : (a.peak *
          (1 - Math.exp(-age * 6)) *
          Math.exp(-age * 0.84) *
          (0.45 + 0.55 * Math.max(0, ahead))) /
        (1 + r * 0.024);
  const base = Math.sin(originAge * 11.2) * main;
  const local = Math.sin(age * 13) * after;
  return {
    level: main + after,
    after,
    ax: ((x - q.x) / (d || 1)) * base + a.dx * local,
    az: ((z - q.z) / (d || 1)) * base + a.dz * local,
  };
}
export function aftershockSource(spawn, direction, range, elapsed, delay) {
  const turn = elapsed > delay + 14.5 ? 2 : elapsed > delay + 5.8 ? 1 : 0;
  const fault = direction + Math.PI * 1.12;
  const strike = fault + 0.11 * turn;
  const dx = Math.cos(strike),
    dz = Math.sin(strike);
  const offset = turn * 13 - (8 + range * 0.25);
  return {
    x: spawn.x + Math.cos(fault) * offset + Math.sin(fault) * 8,
    z: spawn.z + Math.sin(fault) * offset - Math.cos(fault) * 8,
    dx,
    dz,
    onset: delay + turn * 8.7,
    peak: 2.35 * Math.pow(0.82, turn),
    index: turn + 1,
  };
}

export const VOLLEY_SECONDS = 1.22;
export function slideLane(volley) {
  return Math.floor(volley / 3) % 2;
}
export function releasingChute(slide, volley) {
  return slide.branch && slideLane(volley) ? slide.branch : slide;
}
