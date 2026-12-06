import {
  CABIN_PANELS, CABIN_PARTITIONS, cabinAirflow, cabinHandleAt, cabinHandlePoint, cabinPose, cabinSection, railDoomed,
} from "./cabin.js";

// How hard the draught would pull at a rail once every warned door has also blown.
function draughtAt(cabin, point) {
  const soon = { ...cabin, open: [...cabin.open, ...cabin.warnings.map((w) => ({ id: w.id, at: cabin.t }))] };
  return cabinAirflow(soon, point.x, point.y, point.z).strength;
}

// Pick the calmest free rail, preferring nearby ones a little.
function chooseRail(game, cabin, p) {
  let best = null, cost = Infinity;
  for (const panel of CABIN_PANELS) {
    if (game.players.some((q) => q !== p && q.alive && q.space === p.space && q.holdPanel === panel.id)) continue;
    if (railDoomed(cabin, panel.id)) continue;
    const rail = cabinHandlePoint(panel.id);
    const c = draughtAt(cabin, rail) * 3 + Math.hypot(rail.x - p.x, rail.z - p.z) * 0.15;
    if (c < cost) { cost = c; best = panel.id; }
  }
  return best;
}

const still = { x: 0, z: 0, jump: false, sprint: false };
const plans = new WeakMap();

export function cabinBotInput(game, p, toggleHold) {
  const cabin = game.cabin;
  if (!cabin) return still;
  if (!plans.has(p)) plans.set(p, {});
  const memory = plans.get(p);
  // Re-plan when a door warning or opening changes the draught.
  const key = cabin.open.length + "/" + cabin.warnings.map((w) => w.id).join(",") + "/" + (cabin.holes?.length || 0);
  // Keep a rail that stays calm; move only when a warned door would put it in the stream.
  if (memory.key !== key || memory.rail == null) {
    memory.key = key;
    if (memory.rail == null || draughtAt(cabin, cabinHandlePoint(memory.rail)) > 4 || railDoomed(cabin, memory.rail)) memory.rail = chooseRail(game, cabin, p);
  }
  if (memory.rail == null) return still;
  if (Number.isInteger(p.holdPanel)) {
    // Letting go inside a strong stream is fatal: keep holding and wait it out.
    if (p.holdPanel === memory.rail || cabinAirflow(cabin, p.x, p.y, p.z).strength > 5) return still;
    toggleHold(game, p.id, false);
  }
  const rail = cabinHandlePoint(memory.rail);
  if (cabinHandleAt(cabin, p, game.players) === memory.rail && !(p.gripRest > 0) && toggleHold(game, p.id, true)) return still;
  const spot = { x: rail.x * 0.82, z: rail.z };
  const here = cabinSection(p.z), there = cabinSection(rail.z);
  if (here !== there) {
    // Cross one bulkhead at a time through its aisle opening.
    const wall = CABIN_PARTITIONS[there > here ? here : here - 1];
    spot.x = 0;
    spot.z = wall + (there > here ? 0.9 : -0.9);
  } else if (Math.abs(p.z - rail.z) > 0.34 && Math.abs(p.x) < 1.65) {
    // First walk the aisle to the rail's row, then cross between the seats.
    spot.x = 0;
  }
  const force = game.phase === "impact" ? cabinPose(game.seed, cabin.t, cabin.kind) : { ax: 0, az: 0 };
  const air = cabinAirflow(cabin, p.x, p.y, p.z);
  const vx = (spot.x - p.x) * 2.05 - (p.driftX || 0) - (force.ax + air.ax) * 0.14;
  const vz = (spot.z - p.z) * 2.05 - (p.driftZ || 0) - (force.az + air.az) * 0.14;
  const norm = Math.max(6.2, Math.hypot(vx, vz));
  return { x: vx / norm, z: vz / norm, jump: false, sprint: true };
}
