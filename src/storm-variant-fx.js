import { quakeMotionAt } from "./storm-variants.js";
import { failureAt } from "./ground-collapse.js";

// Reuse each scene's existing atlas and instance budget; no new draw calls per vortex.
export function drawSatellite(
  clouds,
  map,
  satellite,
  time,
  low,
  distant = false,
) {
  const { x, z, radius } = satellite,
    base = Math.max(0.06, map.groundHeight(x, z));
  const count = distant ? 22 : low ? 34 : 56;
  const height = 30 + radius * 1.34;
  for (let i = 0; i < count; i++) {
    const v = (i + 0.5) / count,
      angle = i * 2.4 + time * (3.12 - v) + 4 * v;
    const orbit = radius * (0.065 + 0.7 * v * v);
    const width = radius * (0.32 + 0.92 * v);
    clouds.add(
      x + Math.cos(angle) * orbit + v * v * radius * 0.72,
      base + height * v,
      z +
        Math.sin(angle) * orbit +
        Math.sin(3 * v + time * 0.36) * v * radius * 0.72,
      width,
      width * 1.14,
      (i * 0.37) % 1,
      0.72,
      i % 4 ? 0x76818d : 0x53626d,
    );
  }
  const feet = distant ? 5 : low ? 9 : 16;
  for (let i = 0; i < feet; i++) {
    const angle = i * 2.4 + time * 2.1,
      reach = radius * (0.3 + 0.52 * ((i * 0.618) % 1));
    const px = x + Math.cos(angle) * reach,
      pz = z + Math.sin(angle) * reach;
    clouds.add(
      px,
      Math.max(0.06, map.groundHeight(px, pz)) + 1.1,
      pz,
      3.4,
      2.7,
      (i * 0.37) % 1,
      0.51,
      0x988778,
    );
  }
}

export function drawAftershockDust(clouds, map, h, state, plan, low) {
  if (state.phase !== "impact" || !h?.quake?.aftershock) return;
  const a = h.quake.aftershock;
  if (state.elapsed < a.onset || state.elapsed > a.onset + 4.4) return;
  const count = low ? 12 : 24;
  for (let i = 0; i < count; i++) {
    const along = ((i + 0.5) / count) * 45,
      side = Math.sin(i * 9.7) * 4.2;
    const x = a.x + a.dx * along - a.dz * side,
      z = a.z + a.dz * along + a.dx * side;
    if (plan && failureAt(plan, x, z) <= state.collapse.t) continue;
    const ground = map.groundHeight(x, z);
    if (ground < 0.2) continue;
    const hit = quakeMotionAt(h.quake, state.elapsed, x, z).after;
    if (hit < 0.14) continue;
    const lift = Math.min(1, state.elapsed - a.onset) * 1.3;
    clouds.add(
      x,
      ground + 0.2 + lift,
      z,
      1.8 + hit * 2.9,
      0.7 + hit * 2.8,
      (i * 0.31) % 1,
      Math.min(0.65, hit * 0.54),
      0xb8ab98,
    );
  }
}
