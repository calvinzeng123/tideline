// The lookout where knocked-out players wait out a field round: the safe island's tower,
// its rooms and floors, standing on a small platform. Spectators walk it freely.
export function lookoutPad(map) {
  const b = map?.landmark;
  if (!b) return null;
  return { x: b.x, z: b.z, floor: b.floor, r: Math.hypot(b.w, b.d) / 2 + 3.5 };
}

// Keep a spectator on the platform: the rest of the island is out of the picture.
export function keepOnLookout(map, p) {
  const pad = lookoutPad(map);
  if (!pad) return;
  const dx = p.x - pad.x, dz = p.z - pad.z, d = Math.hypot(dx, dz);
  if (d <= pad.r) return;
  p.x = pad.x + (dx / d) * pad.r;
  p.z = pad.z + (dz / d) * pad.r;
  const out = (p.vx * dx + p.vz * dz) / d;
  if (out > 0) { p.vx -= (out * dx) / d; p.vz -= (out * dz) / d; }
}
