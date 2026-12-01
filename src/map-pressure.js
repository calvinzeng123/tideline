import { DISASTERS, randomAt } from "./disasters.js";
import { damageProp } from "./structures.js";

// The island itself gives way during cycle rounds of natural disasters: the sea rises,
// ground opens into sinkholes and buildings fail one after another. Pressure P (0–1)
// drives all three; the room is authoritative and replicates sinkholes and damage.

const SEA_MAX = 6.5;
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

export function seaRiseFor(p) {
  return SEA_MAX * smooth(0.3, 1, p) ** 1.2;
}

export const SINKHOLE_WARNING = 2.5;
export const MAX_SINKHOLES = 14;
const SINKHOLE_ONSET = 0.35;
const COLLAPSE_ONSET = 0.45;

const memories = new WeakMap();
function memoryOf(game) {
  let mem = memories.get(game);
  if (!mem || mem.round !== game.round) {
    mem = { round: game.round, nextSink: null, draws: 0, nextBuilding: null, chosen: new Set(), queue: [] };
    memories.set(game, mem);
  }
  return mem;
}

// Buildings the collapse sequence has picked this round (for tests and tools).
export function scheduledCollapses(game) {
  return new Set(memories.get(game)?.chosen ?? []);
}

export function livingMapActive(game) {
  return Boolean(game.cycle && game.phase === "impact" && !game.flight && !game.groundPlan && DISASTERS.includes(game.disaster));
}

export function stepMapPressure(game) {
  if (!livingMapActive(game)) return;
  const P = game.pressure ?? 0;
  game.hazard.seaRise = Math.round(seaRiseFor(P) * 1000) / 1000;
  const mem = memoryOf(game);
  openSinkholes(game, mem, P);
  failBuildings(game, mem, P);
}

const responders = (game) => game.players.filter((p) => p.alive && !p.spectating && p.space === "field");

function openSinkholes(game, mem, P) {
  if (P < SINKHOLE_ONSET) return;
  const t = game.elapsed;
  mem.nextSink ??= t;
  if (t < mem.nextSink) return;
  mem.nextSink = t + lerp(7, 3, (P - SINKHOLE_ONSET) / (1 - SINKHOLE_ONSET));
  game.sinkholes ??= [];
  const map = game.map;
  const r = 2.2 + 1.6 * P;
  for (const p of responders(game)) {
    if (game.sinkholes.length >= MAX_SINKHOLES) break;
    for (let tries = 0; tries < 12; tries++) {
      const k = ++mem.draws;
      // Aim where the responder is heading, with some scatter, so standing still is not safe either.
      const a = randomAt(game.seed ^ 0x51c4, k) * Math.PI * 2,
        d = 2 + 5 * randomAt(game.seed ^ 0x51c5, k);
      const x = p.x + (p.vx || 0) * 1.2 + Math.cos(a) * d,
        z = p.z + (p.vz || 0) * 1.2 + Math.sin(a) * d;
      if (Math.hypot(x, z) > 110) continue;
      if (map.buildingAt?.(x, z, game.destroyed)) continue;
      if (map.groundHeight(x, z) < 1.2) continue;
      if (game.sinkholes.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + r + 0.6)) continue;
      game.sinkholes.push({ id: game.round * 100 + game.sinkholes.length, x: round(x), z: round(z), r: round(r), warnAt: round(t), at: round(t + SINKHOLE_WARNING) });
      break;
    }
  }
}

function failBuildings(game, mem, P) {
  const t = game.elapsed;
  for (let i = 0; i < mem.queue.length; ) {
    const job = mem.queue[i];
    if (job.at > t) {
      i++;
      continue;
    }
    mem.queue.splice(i, 1);
    if (!game.destroyed[job.part.id]) damageProp(game, job.part, (job.part.hp ?? 50) * 3, true);
  }
  if (P < COLLAPSE_ONSET) return;
  mem.nextBuilding ??= t;
  if (t < mem.nextBuilding) return;
  mem.nextBuilding = t + lerp(6, 2.2, (P - COLLAPSE_ONSET) / (1 - COLLAPSE_ONSET));
  const map = game.map;
  const people = responders(game);
  const finale = game.remaining <= 12;
  // Occupied buildings hold out until the last seconds: sheltering indoors buys time.
  const occupied = new Set(people.map((p) => map.buildingAt?.(p.x, p.z, game.destroyed)?.id).filter(Boolean));
  const lastStand = game.remaining <= 8;
  const candidates = (map.buildings ?? [])
    .filter((b) => !mem.chosen.has(b.id) && !game.destroyed[b.id] && (finale || !b.hero) && (lastStand || !occupied.has(b.id)))
    .map((b) => ({ b, parts: (map.parts ?? []).filter((q) => q.buildingId === b.id && !game.destroyed[q.id]) }))
    .filter((c) => c.parts.length)
    .map((c) => ({ ...c, near: Math.min(Infinity, ...people.map((p) => Math.hypot(p.x - c.b.x, p.z - c.b.z))) }))
    .sort((a, b) => a.near - b.near);
  if (!candidates.length) return;
  const close = candidates.filter((c) => c.near < 40);
  const pool = (close.length ? close : candidates).slice(0, 3);
  const pick = pool[Math.floor(randomAt(game.seed ^ 0xb11d, ++mem.draws) * pool.length)];
  mem.chosen.add(pick.b.id);
  // Supports go first, then walls, floors and the roof, a beat apart.
  const order = { support: 0, wall: 1, floor: 2, roof: 3 };
  pick.parts.sort((a, b) => (order[a.role] ?? 2) - (order[b.role] ?? 2));
  pick.parts.forEach((part, i) => mem.queue.push({ part, at: t + i * 0.16 }));
}

const round = (v) => Math.round(v * 100) / 100;
