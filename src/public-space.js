import { cityStreet } from "./city-streets.js";
// All elevations are relative to the graded public space. Each ramp joins its deck at the exact elevation.
export function createPublicSpace(id, spec, spawn, hero, floor) {
  const rot = Math.atan2(hero.x - spawn.x, hero.z - spawn.z),
    cs = Math.cos(rot),
    sn = Math.sin(rot);
  const fixtures = [],
    surfaces = [],
    covers = [],
    obstacles = [];
  let current;
  const add = (kind, u, v, w, d, h, variant = 0) => {
    current = "civic-" + fixtures.length;
    fixtures.push({ id: current, kind, u, v, w, d, h, variant });
  };
  const solid = (u, v, w, d, h, base=0) =>
    obstacles.push({ id: current, u, v, w, d, h, base });
  const cover = (u,v,w,d,y) => covers.push({id:current,u,v,w,d,y});
  const deck = (u, v, w, d, low, high = low) =>
    surfaces.push({ id: current, u, v, w, d, low, high });
  function stand(u, v, n = 3) {
    for (let i = 0; i < n; i++) {
      const vv = v + i * 0.85,
        h = (i + 1) * 0.29;
      add("bleacher", u, vv, 5.4, 0.85, h, i);
      deck(u, vv, 5.4, 0.85, h);
    }
  }
  function ramp(u, v, w, d, low, high, material = 0) {
    add("ramp", u, v, w, d, high - low, material);
    fixtures.at(-1).base = low;
    deck(u, v, w, d, low, high);
  }
  function table(kind, u, v, w, d, h, variant = 0) {
    add(kind, u, v, w, d, h, variant);
    solid(u, v, w, d, h);
  }
  function lamp(u, v) {
    add("lamp", u, v, 0.24, 0.24, 4.4);
    solid(u, v, 0.27, 0.27, 4.4);
  }
  const court = { w: spec.w ?? 17.4, d: spec.d ?? 21.6 };
  if (cityStreet(id,{add,solid,deck,cover,ramp,lamp})) {
    // The city plan has supplied its routes and fixtures.
  } else if (id === "harbor") {
    for (const k of [-1, 1]) {
      table("fishstall", k * 6.6, 1.0, 2.65, 2.0, 1.02, k);
      table("fishstall", k * 6.6, 6.4, 2.65, 2, 1.02, -k);
      lamp(k * 7.6, -8.3);
    }
    table("parasol", -6, -5.3, 1.74, 1.74, 0.86);
    table("parasol", 6, -5.3, 1.74, 1.74, 0.86);
    add("quaygate", 0, 9.8, 8.9, 0.3, 4.7);
    for (const k of [-1, 1]) solid(k * 4.38, 9.8, 0.27, 0.27, 4.5);
  } else if (id === "farm") {
    for (const k of [-1, 1])
      for (const v of [-6, 5.3]) {
        table("hurdle", k * 5.6, v, 3.3, 0.46, 0.62 + (v > 0 ? 0.2 : 0), k);
      }
    for (const k of [-1, 1])
      for (const v of [-7, 0, 7]) {
        add("paddock", k * 8.55, v, 0.17, 4.1, 1.14);
        solid(k * 8.55, v, 0.16, 4.1, 1.12);
      }
    stand(-4, -9.3, 2);
  } else if (id === "quarry") {
    for (const k of [-1, 1]) {
      table("orecart", k * 6.2, -5.1, 2.0, 2.9, 1.59, k);
      add("rails", k * 6.2, 0.1, 1.23, 18.6, 0.1);
    }
    ramp(-5.8, 0.6, 2.72, 4.6, 0, 1.68);
    add("gantry", -5.8, 5.0, 3.05, 4.2, 1.68);
    deck(-5.8, 5.0, 3.05, 4.2, 1.68);
    table("crusher", 5.8, 5.0, 3.0, 4.1, 4.7);
    add("conveyor", 0, 6.25, 10.7, 1.42, 4.15);
  } else if (id === "freight") {
    for (const u of [-5.9, 6.0]) add("rails", u, 0.0, 1.435, 20.8, 0.1);
    table("locomotive", 6, -0.3, 2.8, 8.2, 3.68);
    table("wagon", 6, 6.8, 2.7, 4.55, 2.65);
    ramp(-5.9, -6.6, 2.5, 4.2, 0, 1.05, 1);
    add("flatcar", -5.9, -0.52, 2.64, 8, 1.05);
    deck(-5.9, -0.52, 2.64, 8, 1.05);
    add("flatcar", -5.9, 6.2, 2.64, 4.84, 1.05);
    deck(-5.9, 6.2, 2.64, 4.84, 1.05);
    add("signal", -8.1, 8.35, 0.3, 0.3, 5.5);
    solid(-8.1, 8.35, 0.3, 0.3, 5.5);
  } else if (id === "research") {
    for (const k of [-1, 1]) {
      add("hoop", 0, k * 9.1, 1.85, 0.42, 3.18, k);
      solid(0, k * 10.02, 0.23, 0.23, 3.2);
    }
    stand(-5.0, -10.0);
    stand(5.0, -10.0);
  } else if (id === "gorge") {
    add("stage", 0, 7.9, 10, 4.6, 1.14);
    deck(0, 7.9, 10, 4.6, 1.14);
    ramp(0, 3.86, 2.5, 3.5, 0, 1.14);
    for (const k of [-1, 1]) {
      stand(k * 4.8, -8.9, 4);
      add("sail", k * 3.98, 8.5, 4.5, 3.2, 5.5, k);
      solid(k * 4.55, 9.38, 0.25, 0.25, 5.4);
    }
  } else {
    ramp(-5.3, -6.8, 2.04, 4.8, 0, 1.8, 2);
    add("treehouse", -5.3, -2.97, 3.04, 2.86, 1.8);
    deck(-5.3, -2.97, 3.04, 2.86, 1.8);
    add("ropebridge", -5.3, 2.2, 1.69, 7.5, 1.8);
    deck(-5.3, 2.2, 1.69, 7.5, 1.8);
    add("treehouse", -5.3, 7.4, 3.1, 2.91, 1.8);
    deck(-5.3, 7.4, 3.1, 2.91, 1.8);
    for (let i = 0; i < 7; i++) {
      const u = 4.95 + (i % 2) * 1.28,
        v = -6.9 + i * 2.15,
        h = 0.37 + (i % 3) * 0.21;
      add("stump", u, v, 1.25, 1.25, h);
      deck(u, v, 0.94, 0.94, h);
    }
    for (const v of [-6.2, 7.3]) {
      add("trailarch", 5.5, v, 3, 0.35, 3.35);
      solid(4.05, v, 0.24, 0.24, 3.2);
      solid(6.95, v, 0.24, 0.24, 3.2);
    }
  }
  return {
    id,
    title: spec.title,
    code: spec.code,
    surface: spec.surface,
    ...spawn,
    rot,
    cs,
    sn,
    floor,
    ...court,
    fixtures,
    surfaces,
    covers,
    obstacles,
  };
}
export function publicHeight(s, x, z, feet, destroyed) {
  if (!s || !Number.isFinite(feet)) return -Infinity;
  const dx = x - s.x,
    dz = z - s.z,
    u = dx * s.cs - dz * s.sn,
    v = dx * s.sn + dz * s.cs;
  if (Math.abs(u) > s.w / 2 + 1 || Math.abs(v) > s.d / 2 + 1) return -Infinity;
  let level = -Infinity;
  for (const p of s.surfaces) {
    if (destroyed?.[p.id]) continue;
    if (Math.abs(u - p.u) > p.w / 2 || Math.abs(v - p.v) > p.d / 2) continue;
    const y = s.floor + p.low + (p.high - p.low) * (0.5 + (v - p.v) / p.d);
    if (feet >= y - 0.44) level = Math.max(level, y);
  }
  return level;
}
