import { dock, streetStairs } from "./dock-and-terrace.js";

const sides = [-1, 1];
function slab(f, x, z, w, d, top, m) {
  f.box(x, top - 0.082, z, w, 0.164, d, m);
}
function rampBed(f, x, w, z0, z1, y0, y1, M) {
  const a = -Math.atan2(y1 - y0, z1 - z0);
  f.box(
    x,
    (y0 + y1) / 2 - 0.047,
    (z0 + z1) / 2,
    w,
    0.12,
    Math.hypot(z1 - z0, y1 - y0),
    M.deckPlate,
    a,
  );
}
export function yardSurface(f, s, M) {
  if (s.id === "hillside") {
    slab(f, 0, 0, s.w, s.d, 0.028, M.cobble);
    for (const x of [-1.8, 3.75]) {
      for (let i = -12; i < 13; i += 2) {
        f.box(x, 0.038, i, 0.24, 0.034, 1.85, M.rock);
        for (let j = 0; j < 5; j++)
          f.box(x, 0.065, i - 0.66 + j * 0.32, 0.18, 0.025, 0.072, M.dark);
      }
    }
    return true;
  }
  if (s.id !== "shipyard") return false;
  const { left, right, mouth, bedStart, bedEnd, end, depth, batter } = dock,
    x = (left + right) / 2;
  for (const [x0, x1, z0, z1] of [
    [-s.w / 2, left, -s.d / 2, s.d / 2],
    [right, s.w / 2, -s.d / 2, s.d / 2],
    [left, right, -s.d / 2, mouth],
    [left, right, end, s.d / 2],
  ]) {
    slab(f, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.024, M.concrete);
  }
  const core = right - left - 2 * batter;
  rampBed(f, x, core, mouth, bedStart, 0, -depth, M);
  rampBed(f, x, core, bedStart, bedEnd, -depth, -depth, M);
  rampBed(f, x, core, bedEnd, end, -depth, 0, M);
  // Revetments batter inward so the dock visibly occupies a real depression in the ground.
  for (const sign of sides) {
    const lo = sign < 0 ? left : right;
    const pitch = sign * Math.atan2(depth, batter);
    f.box(
      lo - (sign * batter) / 2,
      -depth / 2 + 0.02,
      (bedStart + bedEnd) / 2,
      Math.hypot(depth, batter),
      0.14,
      bedEnd - bedStart,
      M.concrete,
      0,
      0,
      pitch,
    );
    for (let z = -10.9; z < 10.9; z += 1.5) {
      f.box(lo + sign * 0.18, 0.04, z, 0.35, 0.058, 1.45, M.pale);
      f.box(
        lo + sign * 0.18,
        0.079,
        z + 0.28,
        0.29,
        0.026,
        0.46,
        M.yellow,
        0,
        0.25 * sign,
      );
    }
    for (const line of [-0.39, 0.39]) {
      f.box(sign * 8.96 + line, 0.041, 0, 0.088, 0.08, s.d - 0.3, M.steel);
    }
  }
  for (let z = -2.9; z < bedEnd; z += 1.7) {
    f.box(x, -depth + 0.026, z, core, 0.033, 0.083, M.dark);
    f.box(x - 1.8, -depth + 0.047, z, 0.24, 0.026, 0.34, M.rust);
  }
  return true;
}
function rail(f, x0, z0, x1, z1, y, M) {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.7);
  for (const h of [0.47, 1.0])
    f.beam(x0, y + h, z0, x1, y + h, z1, 0.055, M.yellow);
  for (let i = 0; i <= n; i++)
    f.box(
      x0 + ((x1 - x0) * i) / n,
      y + 0.49,
      z0 + ((z1 - z0) * i) / n,
      0.061,
      0.99,
      0.061,
      M.ink,
    );
}
function drawCrane(f, M) {
  // Paired portal legs ride runway rails; the service deck spans above the working berth.
  slab(f, 0, 0, 22.5, 2.7, 3.6, M.deckPlate);
  for (const side of sides) {
    for (const z of [-1.14, 1.14]) {
      f.box(side * 8.96, 4.31, z, 0.36, 8.62, 0.43, M.rust);
      f.box(side * 8.96, 0.31, z, 0.68, 0.62, 0.83, M.ink);
      f.beam(side * 8.96, 4.08, z, side * 7.44, 7.94, z, 0.19, M.rust);
      for (const zz of [-0.23, 0.23])
        f.cyl(
          side * 8.96,
          0.16,
          z + zz,
          0.15,
          0.15,
          0.49,
          M.dark,
          10,
          0,
          0,
          Math.PI / 2,
        );
    }
    rail(f, side * 11.16, -1.22, side * 11.16, 1.22, 3.6, M);
    f.beam(side * 8.96, 2.98, -1.13, side * 8.96, 0.46, 1.13, 0.15, M.ink);
  }
  for (const z of [-1.14, 1.14]) {
    f.box(0, 3.24, z, 22.5, 0.43, 0.19, M.rust);
    for (const y of [7.62, 8.93]) f.box(0, y, z, 23.1, 0.28, 0.31, M.rust);
    for (let j = 0; j < 13; j++) {
      const x = -11.5 + (j * 23) / 13;
      f.beam(
        x,
        j % 2 ? 8.86 : 7.72,
        z,
        x + 23 / 13,
        j % 2 ? 7.72 : 8.86,
        z,
        0.17,
        M.rust,
      );
    }
  }
  rail(f, -11.16, 1.29, 11.16, 1.29, 3.6, M);
  rail(f, -8.59, -1.29, 8.59, -1.29, 3.6, M);
  const trolley = 4.2;
  f.box(trolley, 7.39, 0, 2.18, 0.47, 2.65, M.ink);
  for (const side of sides)
    f.bar(
      trolley + side * 0.41,
      7.18,
      -0.12,
      trolley + side * 0.27,
      5.59,
      -0.12,
      0.043,
      M.dark,
    );
  f.box(trolley, 5.53, -0.12, 0.77, 0.21, 0.29, M.yellow);
  f.bar(trolley, 5.43, -0.12, trolley, 5.14, -0.12, 0.088, M.dark);
  f.bar(trolley, 5.14, -0.12, trolley + 0.19, 5.23, -0.12, 0.077, M.dark);
  f.pane(
    -3.8,
    8.28,
    1.32,
    4.65,
    0.73,
    M.sign("三号船台", "EAST CAPE · 03", "#613b2d"),
  );
}
function hull(f, M) {
  const y0 = -dock.depth;
  f.box(0, y0 + 0.76, 0, 0.37, 0.31, 7.63, M.ink);
  for (let j = 0; j < 7; j++) {
    const z = -3.27 + j * 1.09,
      taper = 1 - 0.23 * (Math.abs(z) / 3.27) ** 2;
    f.box(0, y0 + 0.28, z, 0.95, 0.56, 0.43, M.timber);
    for (const k of sides) {
      f.beam(0, y0 + 0.75, z, k * taper * 0.53, y0 + 1.1, z, 0.16, M.rust);
      f.beam(
        k * taper * 0.53,
        y0 + 1.1,
        z,
        k * taper * 1.17,
        y0 + 2.17,
        z,
        0.15,
        M.rust,
      );
      f.beam(
        k * taper * 1.17,
        y0 + 2.17,
        z,
        k * taper * 1.39,
        y0 + 3.47,
        z,
        0.14,
        M.rust,
      );
    }
  }
  for (const k of sides) {
    for (const [x, h] of [
      [1.15, 2.22],
      [1.35, 3.34],
    ]) {
      f.beam(k * x * 0.77, y0 + h, -3.27, k * x, y0 + h, 0, 0.11, M.steel);
      f.beam(k * x, y0 + h, 0, k * x * 0.77, y0 + h, 3.27, 0.11, M.steel);
    }
  }
}
function stoneSteps(f, index, M) {
  const s = streetStairs[index],
    d = s.d / s.steps;
  for (let j = 0; j < s.steps; j++) {
    const z = -s.d / 2 + (j + 0.5) * d,
      top =
        s.start +
        ((s.end - s.start) * (j + (s.end > s.start ? 1 : 0))) / s.steps;
    f.box(0, top * 0.5, z, s.w, top, d + 0.01, M.rock);
    slab(f, 0, z, s.w + 0.012, d + 0.006, top + 0.008, M.cobble);
    // A separate stone riser creates a true vertical edge for raking sunlight.
    f.box(
      0,
      top - 0.076,
      z + Math.sign(s.start - s.end) * d * 0.47,
      s.w + 0.022,
      0.14,
      0.065,
      M.concrete,
    );
  }
  const x = (index ? 1 : -1) * (s.w / 2 - 0.03);
  f.bar(x, s.start + 0.93, -s.d / 2, x, s.end + 0.93, s.d / 2, 0.071, M.wood);
  for (let j = 0; j <= 5; j++) {
    const t = j / 5,
      v = (t - 0.5) * s.d,
      top = s.start + (s.end - s.start) * t;
    f.box(x, top + 0.43, v, 0.085, 0.91, 0.085, M.ink);
    f.box(x, top + 0.15, v, 0.16, 0.24, 0.18, M.rock);
  }
}
export function yardFixture(f, a, M) {
  const { kind, w, d, h } = a;
  switch (kind) {
    case "dockcrane":
      drawCrane(f, M);
      break;
    case "hullframes":
      hull(f, M);
      break;
    case "dockbollard":
      f.cyl(0, 0.08, 0, 0.47, 0.47, 0.16, M.ink);
      f.cyl(0, 0.38, 0, 0.21, 0.24, 0.61, M.rust);
      f.cyl(0, 0.71, 0, 0.39, 0.38, 0.17, M.rust);
      break;
    case "weldingbooth":
      slab(f, 0, 0, w, d, 3.12, M.sidingMetal);
      for (const z of [-2.1, 2.1]) {
        f.box(-1.45, 1.49, z, 0.18, 2.98, 0.18, M.ink);
        f.beam(-1.45, 2.42, z, 1.48, 2.99, z, 0.1, M.steel);
      }
      f.box(-1.45, 1.52, 0, 0.13, 1.88, 4.35, M.terracotta);
      f.pane(
        -0.51,
        2.62,
        2.12,
        1.56,
        0.41,
        M.sign("焊接工位", "HOT WORK", "#5e4d28"),
      );
      break;
    case "stonestairs":
      stoneSteps(f, a.variant, M);
      break;
    case "stonelanding":
      f.box(0, (h - 0.15) / 2, 0, w, h - 0.15, d, M.rock);
      slab(f, 0, 0, w, d, h, M.cobble);
      f.box(0, h + 0.28, 1.15, w, 0.56, 0.23, M.rock);
      slab(f, 0, 1.15, w + 0.03, 0.28, h + 0.58, M.cobble);
      break;
    case "teaterrace": {
      slab(f, 0, 0, w, d, 4.24, M.cobble);
      for (const x of [-2.24, 2.24])
        for (const z of [-1.49, 1.49]) {
          f.box(x, 1.99, z, 0.32, 3.98, 0.32, M.rock);
          f.box(x, 5.63, z, 0.23, 2.79, 0.24, M.timber);
        }
      for (const k of sides) {
        f.box(k * 2.32, 4.64, 0, 0.115, 0.8, d - 0.12, M.siding);
        f.box(k * 2.32, 5.04, 0, 0.15, 0.13, d, M.wood);
      }
      f.box(0, 4.65, -1.55, w - 0.15, 0.82, 0.12, M.siding);
      f.box(0, 4.95, -1.55, w, 0.13, 0.15, M.wood);
      f.box(0, 3.99, 0, w, 0.21, d, M.timber);
      f.box(0, 7.11, 0, w + 0.48, 0.14, d + 0.5, M.roof);
      f.shape("gable", 0, 7.18, 0, w + 0.55, 1.03, d + 0.6, M.roof);
      for (const x of [-1.58, 1.58]) {
        f.bar(x, 7.01, -1.64, x, 6.62, -1.64, 0.035, M.dark);
        f.cyl(x, 6.42, -1.64, 0.21, 0.21, 0.42, M.red, 10);
      }
      f.pane(
        0,
        6.75,
        1.67,
        2.23,
        0.45,
        M.sign("松风茶台", "PINE RIDGE", "#4f5c45"),
      );
      break;
    }
    case "dryingframe": {
      for (const x of [-1.44, 1.44])
        for (const z of [-2.1, 2.1]) f.box(x, 1.65, z, 0.17, 3.3, 0.17, M.wood);
      for (const k of sides)
        f.beam(k * 1.44, 3.3, -2.1, k * 1.44, 3.3, 2.1, 0.13, M.timber);
      for (let j = 0; j < 6; j++) {
        const z = -1.85 + j * 0.72;
        f.bar(-1.44, 3.27, z, 1.44, 3.27, z, 0.048, M.wood);
        f.box(
          -0.45 + (j % 2) * 0.91,
          2.95,
          z,
          1.25,
          0.63,
          0.053,
          j % 2 ? M.siding : M.terracotta,
          0.06,
        );
      }
      break;
    }
    case "streetwell": {
      f.cyl(0, 0.47, 0, 1.04, 1.01, 0.94, M.rock, 12);
      f.cyl(0, 0.97, 0, 1.15, 1.15, 0.18, M.cobble, 12);
      f.cyl(0, 1.072, 0, 0.76, 0.76, 0.016, M.dark, 12);
      for (const k of sides)
        f.box(k * 0.91, 1.65, 0, 0.15, 1.85, 0.16, M.timber);
      f.bar(-0.98, 2.47, 0, 0.98, 2.47, 0, 0.16, M.wood);
      f.cyl(0, 2.46, 0, 0.25, 0.25, 0.38, M.steel, 12, 0, 0, Math.PI / 2);
      break;
    }
    default:
      return false;
  }
  return true;
}
