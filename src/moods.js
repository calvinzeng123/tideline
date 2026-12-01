// Time of day and weather for one island visit. Picked from the island seed so every
// client and every replay of the same visit agrees. The rescue outpost stays at noon.
const MOODS = Object.freeze([
  { id: "dawn", name: "清晨", sunY: 0.3, sun: 0xffc49a, sunGain: 0.82, hemi: 0.95, tint: [1.07, 0.92, 0.84], fog: 0xc7b6aa, density: 1.1, exposure: 0.98 },
  { id: "noon", name: "正午", sunY: null, sun: null, sunGain: 1, hemi: 1, tint: [1, 1, 1], fog: null, density: 1, exposure: 1 },
  { id: "dusk", name: "黄昏", sunY: 0.18, sun: 0xff9a58, sunGain: 0.78, hemi: 0.78, tint: [1.13, 0.8, 0.66], fog: 0xb18a76, density: 1.2, exposure: 0.95 },
  { id: "overcast", name: "阴天", sunY: 0.62, sun: 0xd8dfe2, sunGain: 0.68, hemi: 1.12, tint: [0.93, 0.97, 1.02], fog: 0x8d9ca1, density: 1.3, exposure: 1, storm: 0.42 },
  { id: "fog", name: "雾天", sunY: 0.55, sun: 0xe6e8e4, sunGain: 0.6, hemi: 1.08, tint: [0.97, 0.99, 1], fog: 0xb8c2c3, density: 2.7, exposure: 1.02, storm: 0.2 },
]);
export const MOOD_IDS = MOODS.map((m) => m.id);

export function moodFor(seed, mapKind = "field") {
  if (mapKind !== "field") return MOODS[1];
  const h = Math.imul((Number(seed) >>> 0) ^ 0x5bd1e995, 2654435761) >>> 0;
  return MOODS[(h >>> 7) % MOODS.length];
}
