// Rotated local frames keep contact points, doors and scenery aligned with physics.
const HALF = Math.PI * 0.5,
  TAU = 2 * Math.PI;
function pile(f, M, x = 0, y = 0, z = 0, n = 3, scale = 1) {
  const r = 0.22 * scale,
    length = 3.25 * scale;
  for (let row = 0; row < n; row++)
    for (let i = 0; i < n - row; i++) {
      const yy = y + r + row * r * 1.73,
        zz = z + (i - (n - row - 1) / 2) * r * 2.04;
      f.cyl(x, yy, zz, r, r, length, M.wood, 10, 0, 0, HALF);
      for (const end of [-1, 1])
        f.cyl(
          x + end * length * 0.502,
          yy,
          zz,
          r * 0.88,
          r * 0.88,
          0.025,
          M.grain,
          10,
          0,
          0,
          HALF,
        );
    }
}
function crate(f, M, x, y, z, s = 1) {
  f.box(x, y + s * 0.43, z, s * 1.26, s * 0.85, s * 0.98, M.timber);
  for (const a of [-1, 1]) {
    f.box(
      x + a * s * 0.44,
      y + s * 0.44,
      z,
      s * 0.09,
      s * 0.88,
      s * 1.01,
      M.wood,
    );
    f.box(
      x,
      y + s * 0.44,
      z + a * s * 0.48,
      s * 1.27,
      s * 0.1,
      s * 0.08,
      M.wood,
    );
    f.beam(
      x - s * 0.53,
      y + s * 0.08,
      z + a * s * 0.503,
      x + s * 0.53,
      y + s * 0.78,
      z + a * s * 0.503,
      s * 0.065,
      M.wood,
    );
  }
}
function scaffold(f, M, width = 2.4, h = 3.6, depth = 1.5) {
  const W = width / 2,
    D = depth / 2;
  for (const u of [-W, W])
    for (const v of [-D, D]) {
      f.bar(u, 0, v, u, h + 0.2, v, 0.05, M.steel);
      f.box(u, 0.04, v, 0.28, 0.08, 0.27, M.dark);
    }
  for (const z of [-D, D]) {
    f.bar(-W, 0.22, z, W, h - 0.5, z, 0.034, M.steel);
    f.bar(W, 0.22, z, -W, h - 0.5, z, 0.034, M.steel);
    f.bar(-W, h + 0.12, z, W, h + 0.12, z, 0.05, M.yellow);
  }
  f.box(0, h - 0.83, 0, width + 0.22, 0.11, depth + 0.15, M.timber);
}
export function drawProp(batch, p, M, map) {
  const y = p.baseY ?? map.groundHeight(p.x, p.z),
    f = batch.frame(p.x, p.z, y, p.rot, p.scale, p.id);
  switch (p.type) {
    case "tree": {
      const n = parseInt(p.id.slice(1)) % 3,
        height = 8.5 + (n - 1) * 0.38,
        r = 0.21;
      f.cyl(0, height * 0.34, 0, r, r * 0.35, height * 0.68, M.wood, 7);
      for (const a of [0, 1.047, 2.094])
        f.pane(0, height * 0.49, 0, height * 0.77, height, M.pines[n], a);
      break;
    }
    case "fence": {
      for (const u of [-1.64, 0, 1.64]) {
        f.box(u, 0.56, 0, 0.15, 1.12, 0.17, M.wood);
        f.cyl(u, 1.16, 0, 0.112, 0.032, 0.13, M.wood, 4);
      }
      for (const h of [0.4, 0.86])
        f.box(0, h, 0.07, 3.55, 0.145, 0.11, M.timber);
      break;
    }
    case "barrier": {
      f.box(0, 0.22, 0, 3.09, 0.42, 0.86, M.concrete);
      f.box(0, 0.68, 0, 3.01, 0.62, 0.48, M.concrete);
      for (const x of [-1.05, -0.5, 0.05, 0.6, 1.15])
        f.box(x, 0.7, 0.25, 0.22, 0.44, 0.035, M.yellow, 0, 0, -0.28);
      break;
    }
    case "crates":
      crate(f, M, -0.36, 0, 0, 0.94);
      crate(f, M, 0.58, 0, 0.22, 0.72);
      crate(f, M, -0.33, 0.82, -0.03, 0.71);
      break;
    case "pallet": {
      for (let layer = 0; layer < 3; layer++) {
        for (const x of [-0.69, 0, 0.69])
          f.box(x, 0.07 + layer * 0.25, 0, 0.17, 0.14, 1.41, M.wood);
        for (let i = 0; i < 6; i++)
          f.box(
            0,
            0.18 + layer * 0.25,
            -0.62 + i * 0.25,
            1.67,
            0.11,
            0.2,
            M.timber,
          );
      }
      break;
    }
    case "drums": {
      for (const [x, z, s] of [
        [-0.3, 0.1, 1],
        [0.34, -0.04, 0.85],
      ]) {
        f.cyl(x, 0.56 * s, z, 0.34 * s, 0.34 * s, 1.12 * s, M.rust, 14);
        for (const h of [0.12, 0.38, 0.82, 1.07])
          f.cyl(x, h * s, z, 0.352 * s, 0.352 * s, 0.035 * s, M.steel, 14);
        f.cyl(
          x + 0.11 * s,
          1.14 * s,
          z + 0.05 * s,
          0.05,
          0.05,
          0.04,
          M.dark,
          8,
        );
      }
      break;
    }
    case "logs":
      pile(f, M);
      break;
    case "woodpile":
      pile(f, M, 0, 0, 0, 4, 0.74);
      break;
    case "stump":
      f.cyl(0, 0.3, 0, 0.55, 0.41, 0.6, M.wood, 8);
      f.cyl(0, 0.61, 0, 0.394, 0.394, 0.027, M.grain, 8);
      break;
    case "pipe": {
      for (const x of [-0.95, 0.95]) {
        f.box(x, 0.06, 0, 0.24, 0.12, 1.31, M.timber);
        for (const sign of [-1, 1])
          f.box(x, 0.16, sign * 0.575, 0.25, 0.17, 0.17, M.wood, sign * 0.49);
      }
      for (const [y, z] of [
        [0.42, -0.31],
        [0.42, 0.31],
        [0.93, 0],
      ]) {
        f.cyl(0, y, z, 0.3, 0.3, 2.9, M.rust, 12, 0, 0, HALF);
        for (const u of [-1.47, 1.47])
          f.cyl(u, y, z, 0.23, 0.23, 0.04, M.dark, 12, 0, 0, HALF);
      }
      break;
    }
    case "scaffold":
      scaffold(f, M);
      break;
    case "rope": {
      f.cyl(0, 0.33, 0, 0.49, 0.49, 0.63, M.wood);
      for (const h of [0.07, 0.64]) f.cyl(0, h, 0, 0.74, 0.74, 0.1, M.timber);
      for (let i = 0; i < 5; i++)
        f.cyl(0, 0.16 + i * 0.09, 0, 0.52, 0.52, 0.062, M.grain);
      break;
    }
    case "lifering":
      f.box(0, 0.85, 0, 0.13, 1.7, 0.14, M.steel);
      f.shape("ring", 0, 1.21, 0.14, 0.42, 0.42, 0.42, M.red);
      for (const u of [-0.39, 0.39])
        f.box(u, 1.21, 0.15, 0.065, 0.14, 0.17, M.pale);
      break;
    case "hay": {
      f.cyl(0, 0.76, 0, 0.74, 0.74, 1.84, M.grain, 16, 0, 0, HALF);
      for (const x of [-0.55, 0.55])
        f.cyl(x, 0.76, 0, 0.754, 0.754, 0.043, M.wood, 16, 0, 0, HALF);
      for (const x of [-0.93, 0.93])
        for (const r of [0.2, 0.46, 0.64])
          f.shape("ring", x, 0.76, 0, r, r, r * 0.24, M.grain, 0, HALF);
      break;
    }
    case "tractor": {
      f.box(0, 0.71, 0, 2.71, 0.26, 0.86, M.dark);
      f.box(0.6, 1.05, 0, 1.46, 0.67, 0.82, M.accent);
      f.box(-0.5, 1.1, 0, 0.56, 0.16, 0.61, M.dark);
      f.box(-0.72, 1.41, 0, 0.12, 0.56, 0.61, M.dark);
      for (const x of [-1.0, -0.24])
        for (const z of [-0.44, 0.44])
          f.bar(x, 0.95, z, x, 2.15, z, 0.039, M.steel);
      f.box(-0.64, 2.17, 0, 1.05, 0.12, 1.11, M.accent);
      for (const [x, r] of [
        [-0.79, 0.57],
        [0.92, 0.37],
      ])
        for (const z of [-0.55, 0.55]) {
          f.cyl(x, r, z, r, r, 0.32, M.tire, 14, HALF);
          f.cyl(x, r, z * 1.27, r * 0.5, r * 0.5, 0.13, M.yellow, 12, HALF);
        }
      f.cyl(0.32, 1.7, -0.28, 0.068, 0.068, 0.84, M.dark, 8);
      break;
    }
    case "boulder":
      f.shape("rock", 0, 0.57, 0, 1.22, 0.93, 1.04, M.rock, 0.19, 0.42, 0.22);
      f.shape("rock", 0.48, 0.24, -0.66, 0.64, 0.41, 0.55, M.rock);
      break;
    case "instruments":
      f.box(0, 0.68, 0, 1.04, 1.36, 0.78, M.steel);
      f.box(0, 0.98, 0.404, 0.73, 0.47, 0.03, M.instrument);
      for (const x of [-0.33, -0.14, 0.05, 0.24])
        f.box(x, 0.46, 0.407, 0.06, 0.29, 0.04, M.dark);
      f.bar(-0.38, 1.31, 0, -0.38, 2.0, 0, 0.025, M.steel);
      break;
  }
}
function framework(f, M, h, bottom, top) {
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      f.beam(u * bottom, 0, v * bottom, u * top, h, v * top, 0.24, M.ink);
      f.box(u * bottom, 0.13, v * bottom, 0.79, 0.3, 0.79, M.concrete);
    }
  for (let l = 0; l < 3; l++) {
    const a = l / 3,
      b = (l + 1) / 3,
      wa = bottom + (top - bottom) * a,
      wb = bottom + (top - bottom) * b;
    for (const sign of [-1, 1]) {
      f.beam(-wa, h * a, sign * wa, wb, h * b, sign * wb, 0.14, M.steel);
      f.beam(wa, h * a, sign * wa, -wb, h * b, sign * wb, 0.14, M.steel);
      f.beam(sign * wa, h * a, -wa, sign * wb, h * b, wb, 0.14, M.steel);
      f.beam(sign * wa, h * a, wa, sign * wb, h * b, -wb, 0.14, M.steel);
      f.beam(sign * wa, h * a, -wa, sign * wa, h * a, wa, 0.15, M.ink);
    }
  }
}
function rail(f, M, ax, ay, az, bx, by, bz, spacing = 2.2) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / spacing);
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = ax + (bx - ax) * t,
      y = ay + (by - ay) * t,
      z = az + (bz - az) * t;
    f.bar(x, y, z, x, y + 0.93, z, 0.041, M.steel);
  }
  for (const h of [0.45, 0.93])
    f.bar(ax, ay + h, az, bx, by + h, bz, 0.042, M.steel);
}
function gantry(f, M) {
  for (const x of [-3.4, 3.4])
    for (const z of [-3.2, 3.2]) {
      f.box(x, 0.64, z, 0.94, 0.86, 2.1, M.ink);
      for (const dz of [-0.59, 0.59])
        f.cyl(x, 0.43, z + dz, 0.46, 0.46, 0.61, M.tire, 12, 0, 0, HALF);
      f.beam(x, 0.99, z, x * 0.95, 9.12, z * 0.96, 0.42, M.accent);
    }
  for (const u of [-3.27, 3.27]) {
    f.box(u, 8.99, 0, 0.55, 0.66, 7.14, M.accent);
    f.beam(u, 1.49, -3.14, u, 7.95, 3.14, 0.22, M.accent);
  }
  for (const z of [-2.98, 2.98]) f.box(0, 9.15, z, 7.33, 0.82, 0.79, M.accent);
  f.box(0, 9.7, 0, 1.21, 0.36, 6.6, M.steel);
  for (const x of [-1.4, 1.4])
    for (const z of [-1.8, 1.8]) f.bar(x, 9.01, z, x, 5.35, z, 0.035, M.dark);
  f.box(0, 5.32, 0, 3.17, 0.37, 4.13, M.yellow);
}
function ladder(f, M, x, y, z, H, width = 0.62) {
  for (const u of [-width / 2, width / 2])
    f.bar(x + u, y, z, x + u, y + H, z, 0.044, M.steel);
  for (let h = 0.25; h < H; h += 0.34)
    f.bar(x - width / 2, y + h, z, x + width / 2, y + h, z, 0.03, M.steel);
}
export function drawIndustrialLandmark(batch, s, M, map) {
  const base = s.base ?? map.groundHeight(s.x, s.z),
    ss = s.scale;
  const f = batch.frame(s.x, s.z, base, s.rot, ss);
  if (s.foundation) {
    const { w, d, depth } = s.foundation,
      material = [
        "timber-hoist",
        "field-cart",
        "harbor-nets",
        "survey-camp",
      ].includes(s.kind)
        ? M.rock
        : M.concrete;
    f.box(0, -depth / 2 - 0.014, 0, w * 2, depth, d * 2, material);
  }
  function floor(u, v) {
    if (
      s.foundation &&
      Math.abs(u) <= s.foundation.w &&
      Math.abs(v) <= s.foundation.d
    )
      return 0;
    const x = s.x + ss * (u * Math.cos(s.rot) + v * Math.sin(s.rot)),
      z = s.z + ss * (-u * Math.sin(s.rot) + v * Math.cos(s.rot));
    return (map.groundHeight(x, z) - base) / ss;
  }
  function rotFrame(u, y, v, speed) {
    return batch.frame(
      s.x + ss * (u * Math.cos(s.rot) + v * Math.sin(s.rot)),
      s.z + ss * (-u * Math.sin(s.rot) + v * Math.cos(s.rot)),
      base + y * ss,
      s.rot,
      ss,
      null,
      "@rot/" + speed + "/" + s.kind,
    );
  }
  function pierPile(x, z, deck = 0.02) {
    const g = floor(x, z) - 0.4,
      h = deck - g;
    if (h > 0.05) f.cyl(x, g + h / 2, z, 0.21, 0.18, h, M.wood, 10);
  }
  switch (s.kind) {
    case "rescue-jetty":
    case "harbor-nets": {
      for (const u of [-1.65, 1.65]) {
        f.beam(u, 0, -0.52, u, 2.55, -0.52, 0.13, M.wood);
        f.beam(u, 0, 0.72, u, 2.52, -0.52, 0.12, M.timber);
      }
      f.bar(-1.76, 2.48, -0.52, 1.76, 2.48, -0.52, 0.085, M.wood);
      if (s.kind === "harbor-nets") {
        for (let i = -7; i <= 7; i++) {
          const u = i * 0.2;
          f.bar(u, 2.4, -0.52, u * 0.76, 1.02, 0.22, 0.021, M.grain);
        }
        for (let i = 1; i < 8; i++) {
          const t = i / 8,
            w = 1.41 * (1 - t * 0.24),
            y = 2.4 - 1.38 * t;
          f.bar(
            -w,
            y,
            -0.52 + 0.74 * t,
            0,
            y - 0.13,
            -0.46 + 0.74 * t,
            0.019,
            M.grain,
          );
          f.bar(
            0,
            y - 0.13,
            -0.46 + 0.74 * t,
            w,
            y,
            -0.52 + 0.74 * t,
            0.019,
            M.grain,
          );
        }
        for (const x of [-1.33, -0.66, 0, 0.66, 1.33])
          f.shape("sphere", x, 2.43, -0.49, 0.14, 0.15, 0.13, M.yellow);
        crate(f, M, 1.09, 0, 0.67, 0.77);
      } else {
        for (const u of [-0.93, 0.12, 0.98])
          f.shape("ring", u, 1.78, -0.4, 0.34, 0.34, 0.34, M.red);
        f.box(0, 0.34, -0.25, 2.76, 0.5, 0.78, M.ink);
        f.box(0, 0.61, -0.25, 2.83, 0.09, 0.84, M.timber);
      }
      break;
    }
    case "field-cart": {
      for (const u of [-0.97, 0.97])
        for (const z of [-0.63, 0.63]) {
          f.cyl(u, 0.45, z, 0.43, 0.43, 0.26, M.dark, 12, HALF);
          f.cyl(u, 0.45, z * 1.19, 0.23, 0.23, 0.06, M.red, 12, HALF);
        }
      f.box(0, 0.81, 0, 2.7, 0.18, 1.28, M.timber);
      for (const v of [-0.61, 0.61]) f.box(0, 1.04, v, 2.74, 0.38, 0.1, M.wood);
      for (const x of [-0.75, 0.07, 0.87])
        f.cyl(x, 1.39, 0, 0.46, 0.46, 0.72, M.grain, 12, 0, 0, HALF);
      f.cyl(-0.31, 2.18, 0, 0.45, 0.45, 0.75, M.grain, 12, 0, 0, HALF);
      f.beam(1.2, 0.7, 0, 2.49, 0.32, 0, 0.12, M.wood);
      break;
    }
    case "rock-drill": {
      for (const u of [-0.57, 0.57]) {
        f.box(u, 0.33, 0, 0.48, 0.58, 2.47, M.dark);
        for (let z = -0.88; z < 1; z += 0.43)
          f.cyl(u, 0.31, z, 0.26, 0.26, 0.52, M.steel, 10, 0, 0, HALF);
      }
      f.box(0, 0.94, -0.18, 1.73, 0.75, 1.75, M.yellow);
      f.box(0, 1.55, -0.68, 1.3, 0.44, 0.7, M.ink);
      for (const u of [-0.22, 0.22])
        f.beam(u, 1.05, 0.68, u, 4.54, 1.18, 0.13, M.yellow);
      for (let h = 1.28; h < 4.41; h += 0.42)
        f.box(0, h, 0.68 + (h - 1) * 0.14, 0.48, 0.09, 0.1, M.steel);
      f.bar(0, 0.05, 0.72, 0, 4.5, 1.33, 0.095, M.steel);
      break;
    }
    case "freight-scale": {
      f.box(0, 0.18, 0, 3.21, 0.31, 2.32, M.ink);
      f.box(0, 0.36, 0, 3.11, 0.11, 2.22, M.steel);
      crate(f, M, -0.45, 0.42, -0.24, 1.31);
      f.box(1.18, 1.25, -0.75, 0.17, 1.97, 0.17, M.yellow);
      f.box(1.18, 2.22, -0.75, 0.97, 0.54, 0.22, M.ink);
      f.pane(1.18, 2.22, -0.627, 0.86, 0.227, M.sign("磅站", "WEIGH STATION"));
      break;
    }
    case "weather-instruments": {
      f.cyl(0, 0.1, 0, 0.98, 0.98, 0.2, M.concrete, 12);
      f.bar(0, 0, 0, 0, 4.27, 0, 0.075, M.steel);
      for (const a of [0, TAU / 3, (2 * TAU) / 3]) {
        f.bar(
          Math.cos(a) * 1.12,
          0,
          Math.sin(a) * 1.12,
          0,
          2.9,
          0,
          0.021,
          M.steel,
        );
        const u = Math.cos(a) * 0.65,
          v = Math.sin(a) * 0.65;
        f.bar(0, 4.23, 0, u, 4.23, v, 0.032, M.steel);
        f.shape("sphere", u, 4.23, v, 0.14, 0.095, 0.14, M.ink);
      }
      for (let i = 0; i < 7; i++)
        f.cyl(0.37, 2.18 + i * 0.078, 0, 0.23, 0.17, 0.052, M.pale);
      f.box(-0.37, 1.42, -0.28, 0.83, 0.094, 1.05, M.pv, -0.38);
      f.box(0.33, 0.83, -0.12, 0.55, 0.67, 0.41, M.pale);
      break;
    }
    case "survey-camp": {
      for (const u of [-1.45, 1.45])
        for (const v of [-0.89, 0.89])
          f.bar(u, 0, v, 0, 2.44, v, 0.073, M.timber);
      for (const u of [-1, 1])
        f.box(u * 0.72, 1.36, 0, 2.38, 0.055, 2.24, M.grain, 0, 0, -u * 1.01);
      crate(f, M, 0, 0, -0.22, 0.78);
      f.bar(1.78, 0.05, 0.89, 1.59, 1.54, 0.75, 0.041, M.yellow);
      f.bar(1.29, 0.05, 0.94, 1.59, 1.54, 0.75, 0.041, M.yellow);
      f.box(1.59, 1.59, 0.75, 0.4, 0.29, 0.28, M.instrument);
      break;
    }
    case "timber-hoist": {
      for (const u of [-1.51, 1.51]) {
        f.beam(u, 0, -0.61, u, 3.22, -0.23, 0.22, M.timber);
        f.beam(u, 0, 0.51, u, 3.22, -0.23, 0.18, M.wood);
      }
      f.box(0, 3.26, -0.23, 3.44, 0.31, 0.34, M.wood);
      f.bar(0.5, 3.16, -0.23, 0.5, 1.46, -0.23, 0.03, M.dark);
      f.shape("ring", 0.5, 1.3, -0.23, 0.17, 0.22, 0.13, M.steel);
      pile(f, M, -0.13, 0, 0.12, 3, 0.82);
      break;
    }
    case "lighthouse": {
      f.cyl(0, 1.18, 0, 1.59, 1.2, 2.56, M.plaster, 20);
      f.cyl(0, 2.64, 0, 1.39, 1.39, 0.22, M.ink, 20);
      f.cyl(0, 3.58, 0, 0.86, 0.86, 1.72, M.glass, 12);
      f.cyl(0, 3.54, 0, 0.36, 0.36, 0.7, M.light, 12);
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12,
          x = Math.sin(a),
          z = Math.cos(a);
        f.bar(x * 0.9, 2.7, z * 0.9, x * 0.9, 4.44, z * 0.9, 0.047, M.ink);
        f.bar(
          x * 1.27,
          2.72,
          z * 1.27,
          x * 1.27,
          3.34,
          z * 1.27,
          0.032,
          M.steel,
        );
      }
      f.shape("ring", 0, 3.34, 0, 1.27, 1.27, 0.29, M.steel, HALF);
      f.cyl(0, 4.81, 0, 1.2, 0, 0.83, M.red, 12);
      f.bar(0, 5.2, 0, 0, 6.13, 0, 0.035, M.steel);
      break;
    }
    case "pier": {
      f.box(0, 0.013, 5.32, 3.66, 0.24, 17.7, M.timber);
      for (let v = -2.8; v < 15; v += 2.8)
        for (const u of [-1.51, 1.51]) {
          pierPile(u, v);
          f.cyl(u, 0.31, v, 0.19, 0.18, 0.64, M.wood, 10);
        }
      for (const u of [-1.76, 1.76])
        f.box(u, 0.072, 5.27, 0.12, 0.15, 17.6, M.wood);
      for (let v = -3; v < 14.1; v += 0.43)
        f.box(0, 0.143, v, 3.56, 0.027, 0.026, M.dark);
      for (const z of [3.9, 10.9]) {
        f.cyl(-1.53, 0.4, z, 0.13, 0.13, 0.58, M.ink);
        f.cyl(-1.53, 0.71, z, 0.21, 0.21, 0.09, M.ink);
      }
      break;
    }
    case "moored-boat": {
      // The bow and stern sections narrow from the sheer line down to the keel.
      for (let i = 0; i < 16; i++) {
        const t = (i + 0.5) / 16,
          len = 8.4,
          w =
            1.46 *
            (0.16 + 0.84 * Math.sin(Math.PI * t) ** 0.58) *
            (1 - 0.14 * t);
        f.shape(
          "hull",
          0,
          0.4,
          (t - 0.5) * len,
          w * 1.76,
          0.95,
          (len / 16) * 0.95,
          M.blue,
        );
        f.box(
          0,
          0.9,
          (t - 0.5) * len,
          w * 1.86,
          0.11,
          len / 16 + 0.02,
          M.timber,
        );
        for (const side of [-1, 1])
          f.box(
            side * w * 0.9,
            0.92,
            (t - 0.5) * len,
            0.1,
            0.22,
            len / 16 + 0.04,
            M.pale,
          );
      }
      f.box(0, 1.31, -0.56, 1.56, 0.71, 1.92, M.pale);
      f.box(0, 1.97, -0.56, 1.45, 0.63, 1.66, M.glass);
      for (const u of [-0.7, 0.7])
        for (const v of [-1.32, 0.21])
          f.box(u, 1.98, v, 0.065, 0.71, 0.075, M.pale);
      f.box(0, 2.35, -0.56, 1.73, 0.14, 2.02, M.pale);
      f.bar(0, 1.0, 0.74, 0, 5.28, 0.74, 0.066, M.steel);
      f.bar(0, 4.8, 0.74, 0.93, 4.8, 0.74, 0.045, M.steel);
      for (const z of [-3.51, 3.48])
        f.bar(0, 1.01, z, 0, 5.06, 0.74, 0.016, M.dark);
      f.shape("ring", -0.83, 1.44, -0.58, 0.28, 0.28, 0.28, M.red, 0, HALF);
      break;
    }
    case "dock-crane": {
      framework(f, M, 7.9, 3.6, 2.1);
      f.cyl(0, 8.18, 0, 2.68, 2.68, 0.69, M.ink, 16);
      f.box(-1.55, 9.51, 0, 2.8, 1.87, 3.44, M.accent);
      f.box(1.59, 9.26, 0, 1.79, 1.59, 2.34, M.steel);
      f.box(1.59, 9.51, 1.19, 1.52, 0.75, 0.035, M.instrument);
      for (const z of [-0.69, 0.69]) {
        f.beam(-2.6, 10, z, 8.4, 18.56, z, 0.33, M.accent);
        f.beam(0.6, 9.2, z, 8.42, 17.54, z, 0.28, M.accent);
        for (let j = 0; j < 7; j++) {
          const t = j / 7,
            tt = (j + 1) / 7;
          f.beam(
            -2.6 + 11 * t,
            10 + 8.56 * t,
            z,
            0.6 + 7.82 * tt,
            9.2 + 8.34 * tt,
            z,
            0.13,
            M.accent,
          );
        }
        f.bar(-2.3, 10.1, z, -3.5, 13.8, z, 0.12, M.steel);
        f.bar(-3.5, 13.8, z, 8.37, 18.5, z, 0.056, M.dark);
      }
      f.box(8.4, 18.3, 0, 0.62, 0.58, 1.63, M.accent);
      f.bar(8.4, 18.1, 0, 8.4, 8.2, 0, 0.047, M.dark);
      f.shape("ring", 8.4, 7.91, 0, 0.28, 0.37, 0.25, M.yellow);
      ladder(f, M, -2.7, 0.2, 2.76, 7.93);
      break;
    }
    case "windmill": {
      framework(f, M, 11.4, 1.75, 0.53);
      f.box(0, 11.61, 0, 1.32, 0.68, 1.53, M.ink);
      f.beam(0, 11.62, -0.21, 0, 11.63, -4.63, 0.13, M.steel);
      f.box(0, 11.95, -3.98, 0.085, 1.14, 1.49, M.red);
      const blades = rotFrame(0, 11.64, 1.07, 0.47);
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14,
          co = Math.cos(a),
          sn = Math.sin(a);
        blades.beam(
          0.25 * co,
          0.25 * sn,
          0,
          3.23 * co,
          3.23 * sn,
          0,
          0.092,
          M.steel,
        );
        blades.box(
          2.45 * co,
          2.45 * sn,
          0.03,
          1.53,
          0.57,
          0.082,
          i % 3 === 0 ? M.pale : M.steel,
          0,
          0,
          a + 0.14,
        );
      }
      blades.shape("ring", 0, 0, 0.02, 2.48, 2.48, 0.16, M.steel);
      blades.cyl(0, 0, 0.13, 0.28, 0.25, 0.39, M.red, 12, HALF);
      break;
    }
    case "silos": {
      for (const [u, v, r, H] of [
        [-3.0, -0.7, 2.5, 7.9],
        [2.5, -1.4, 2.21, 7.0],
        [0.1, 2.7, 1.73, 5.9],
      ]) {
        const g = floor(u, v);
        f.cyl(u, g + H / 2, v, r, r, H, M.steel, 24);
        f.cyl(u, g + H + 0.64, v, r * 1.06, 0.23, 1.33, M.roof, 24);
        for (let h = 0.38; h < H - 0.1; h += 0.53)
          f.cyl(u, g + h, v, r * 1.011, r * 1.011, 0.055, M.pale, 24);
        ladder(f, M, u, g + 0.15, v + r + 0.16, H + 0.19);
      }
      break;
    }
    case "crop-fields": {
      for (let u = -12; u <= 12; u += 1.11)
        for (let v = -7; v <= 7; v += 1.28) {
          const h = floor(u, v);
          f.box(u, h + 0.12, v, 0.31, 0.16, 1.22, M.wood);
          for (const dx of [-0.19, 0.19])
            f.box(
              u + dx,
              h + 0.43,
              v,
              0.074,
              0.62,
              1.16,
              M.grain,
              0,
              0,
              dx * 1.52,
            );
        }
      break;
    }
    case "conveyor": {
      for (const z of [-1.18, 1.18]) {
        f.beam(-9, 1.3, z, 9, 8.5, z, 0.22, M.yellow);
        f.beam(-9, 0.64, z, 9, 7.84, z, 0.22, M.ink);
        for (let u = -8.5; u < 9; u += 2.2) {
          const h = (u + 9) * 0.4 + 1.25;
          f.beam(u, h - 0.58, z, u + 1.85, h + 0.74, z, 0.13, M.steel);
        }
      }
      f.box(0, 4.88, 0, Math.hypot(18, 7.2), 0.16, 2.18, M.tire, 0, 0, 0.381);
      for (const u of [-6.7, 0, 6.7])
        for (const z of [-0.91, 0.91]) {
          const h = (u + 9) * 0.4 + 1.05;
          f.beam(u, floor(u, z), z, u, h, z, 0.18, M.ink);
        }
      f.cyl(-8.53, 2.56, 0, 1.29, 2.2, 2.34, M.rust, 8);
      f.box(8.72, 7.77, 0, 1.29, 0.53, 2.7, M.yellow);
      break;
    }
    case "headframe": {
      framework(f, M, 13.9, 3.63, 1.72);
      f.box(0, 14.04, 0, 4.48, 0.28, 4.21, M.yellow);
      for (const u of [-1.24, 1.24]) {
        f.shape("ring", u, 15.52, 0, 1.59, 1.59, 0.55, M.rust, 0, HALF);
        f.bar(u, 15.58, -1.34, u, 2.26, -3.71, 0.041, M.dark);
      }
      f.bar(-1.58, 15.52, 0, 1.58, 15.52, 0, 0.19, M.steel);
      ladder(f, M, -1.14, 0.2, 3.05, 13.95);
      break;
    }
    case "terraces":
    case "buttes": {
      const tall = s.kind === "buttes";
      for (let i = 0; i < 6; i++) {
        const a = i * 1.822,
          r = i === 0 ? 0 : 4.5 + (i % 2) * 2.12,
          u = Math.cos(a) * r,
          v = Math.sin(a) * r,
          h = tall ? 6 + ((i * 13) % 9) : 1.21 + ((i * 11) % 4),
          rad = tall ? 2.2 + (i % 3) * 0.64 : 2.45 + (i % 3) * 0.57,
          g = floor(u, v);
        for (let k = 0; k < 4; k++)
          f.cyl(
            u + k * 0.12,
            g + h * (0.12 + k * 0.23),
            v - k * 0.12,
            rad * (1 - k * 0.12),
            rad * (0.93 - k * 0.13),
            h * 0.28,
            M.rock,
            7,
            0,
            i * 0.7,
          );
      }
      break;
    }
    case "straddle":
      gantry(f, M);
      break;
    case "rail-yard": {
      for (const center of [-2.66, 2.66])
        for (let z = -14; z < 14; z += 1) {
          const h = floor(center, z);
          f.box(center, h + 0.07, z, 2.43, 0.14, 0.27, M.wood);
          for (const dx of [-0.73, 0.73]) {
            const g = floor(center + dx, z);
            f.box(center + dx, g + 0.165, z, 0.09, 0.18, 1.05, M.steel);
          }
        }
      for (const z of [-5.3, -0.28, 4.77]) {
        const x = -2.66,
          y = floor(x, z);
        f.box(x, y + 1.0, z, 2.2, 0.3, 4.95, M.accent);
        for (const u of [-0.69, 0.69])
          for (const dz of [-1.47, 1.47])
            f.cyl(
              x + u,
              y + 0.6,
              z + dz,
              0.39,
              0.39,
              0.27,
              M.dark,
              12,
              0,
              0,
              HALF,
            );
        crate(f, M, x, y + 1.15, z - 0.78, 1.32);
        crate(f, M, x, y + 1.15, z + 1.03, 1.23);
      }
      break;
    }
    case "loading":
      scaffold(f, M, 7.02, 5.11, 3.7);
      for (const u of [-2.1, 0, 2.1])
        for (const z of [-0.8, 0.8]) crate(f, M, u, 0.04, z, 1.42);
      break;
    case "radome": {
      framework(f, M, 5.63, 3.62, 3.3);
      f.cyl(0, 5.7, 0, 4.05, 4.05, 0.42, M.pale, 18);
      f.shape("dome", 0, 8.08, 0, 4.15, 3.95, 4.15, M.pale);
      f.shape("dome", 0, 8.08, 0, 4.18, 3.99, 4.18, M.wire);
      ladder(f, M, 0.12, 0.26, 3.6, 5.86);
      break;
    }
    case "solar": {
      for (let u = -5; u <= 5; u += 5)
        for (let v = -3; v <= 3; v += 3) {
          const g = floor(u, v);
          f.bar(u, g, v, u, g + 1.79, v, 0.13, M.steel);
          f.box(u, g + 2.1, v, 4.53, 0.15, 2.83, M.steel, -0.32);
          for (let ix = -2; ix < 2; ix++)
            for (let iz = -1; iz < 1; iz++) {
              const dz = (iz + 0.5) * 1.32;
              f.box(
                u + (ix + 0.5) * 1.08,
                g + 2.2 + dz * 0.31,
                v + dz,
                1.04,
                0.075,
                1.33,
                M.pv,
                -0.32,
              );
            }
        }
      break;
    }
    case "dishes": {
      for (const [u, v, r] of [
        [-2.8, 0.1, 2.23],
        [2.53, 1.82, 1.43],
      ]) {
        const g = floor(u, v);
        f.cyl(u, g + 0.27, v, r * 0.51, r * 0.42, 0.56, M.concrete);
        f.cyl(u, g + 1.39, v, 0.28, 0.2, 2.04, M.ink);
        f.shape("dish", u, g + 2.5, v, r, r, r, M.pale, 0.71);
        for (const a of [0, TAU / 3, (TAU * 2) / 3])
          f.bar(
            u + Math.cos(a) * r * 0.77,
            g + 2.65 + Math.sin(a) * r * 0.56,
            v + Math.sin(a) * r * 0.53,
            u,
            g + 3.64,
            v + 1.1,
            0.038,
            M.steel,
          );
        f.shape("sphere", u, g + 3.65, v + 1.1, 0.16, 0.22, 0.16, M.ink);
      }
      break;
    }
    case "truss-bridge": {
      f.box(0, -0.19, 0, 34, 0.38, 4.25, M.timber);
      for (const z of [-2.25, 2.25]) {
        f.box(0, 0.12, z, 34, 0.34, 0.31, M.rust);
        f.box(0, 3.5, z, 34, 0.32, 0.28, M.rust);
        for (let x = -17; x < 17; x += 4.25) {
          f.beam(x, 0.28, z, x, 3.46, z, 0.24, M.rust);
          f.beam(x, 0.33, z, x + 4.25, 3.42, z, 0.24, M.rust);
        }
      }
      for (const x of [-16.5, 16.5]) {
        const g = floor(x, 0);
        f.box(
          x,
          (g - 0.4) / 2,
          0,
          1.35,
          Math.max(0.5, -g + 0.4),
          5.13,
          M.concrete,
        );
      }
      for (const side of [-1, 1]) {
        const g = floor(side * 24, 0),
          rx = Math.atan2(side * g, 7);
        f.box(
          side * 20.5,
          g / 2 - 0.12,
          0,
          Math.hypot(g, 7),
          0.23,
          4.19,
          M.timber,
          0,
          0,
          rx,
        );
      }
      break;
    }
    case "waterwheel": {
      for (const z of [-1.41, 1.41])
        f.beam(-1.46, 0, z, 0, 3.56, z, 0.33, M.timber);
      const wheel = rotFrame(0, 3.38, 0, 0.3);
      for (const z of [-0.83, 0.83]) {
        wheel.shape("ring", 0, 0, z, 3.02, 3.02, 0.59, M.wood);
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10;
          wheel.beam(
            0,
            0,
            z,
            Math.cos(a) * 2.96,
            Math.sin(a) * 2.96,
            z,
            0.15,
            M.timber,
          );
        }
      }
      for (let i = 0; i < 19; i++) {
        const a = (i * TAU) / 19;
        wheel.box(
          Math.cos(a) * 3.01,
          Math.sin(a) * 3.01,
          0,
          0.4,
          0.22,
          1.98,
          M.timber,
          0,
          0,
          a,
        );
      }
      f.cyl(0, 3.38, 0, 0.2, 0.2, 3.74, M.ink, 14, HALF);
      break;
    }
    case "lookout": {
      framework(f, M, 10.2, 2.24, 1.72);
      f.box(0, 10.28, 0, 4.59, 0.28, 4.23, M.timber);
      for (const v of [-1.95, 1.95]) rail(f, M, -2.16, 10.4, v, 2.16, 10.4, v);
      for (const u of [-2.16, 2.16]) rail(f, M, u, 10.4, -1.95, u, 10.4, 1.95);
      for (const u of [-1.62, 1.62])
        for (const v of [-1.48, 1.48])
          f.box(u, 11.83, v, 0.14, 2.85, 0.15, M.wood);
      for (const u of [-1, 1])
        f.box(u * 1.16, 13.62, 0, 2.59, 0.16, 4.77, M.roof, 0, 0, -u * 0.32);
      ladder(f, M, -0.4, 0.15, 2.24, 10.28);
      break;
    }
    case "sawmill": {
      f.box(0, 0.7, 0, 7.88, 1.15, 1.68, M.wood);
      for (const x of [-3.1, -1.55, 0, 1.55, 3.1])
        f.cyl(x, 1.35, 0, 0.2, 0.2, 1.83, M.steel, 10, HALF);
      f.cyl(0, 1.54, 0, 1.29, 1.29, 0.13, M.steel, 27, HALF);
      f.cyl(0, 1.54, 0.14, 0.26, 0.26, 0.27, M.rust, 12, HALF);
      for (let i = 0; i < 19; i++) {
        const a = (i * TAU) / 19;
        f.box(
          Math.cos(a) * 1.26,
          1.54 + Math.sin(a) * 1.26,
          0,
          0.24,
          0.12,
          0.14,
          M.steel,
          0,
          0,
          a + 0.55,
        );
      }
      pile(f, M, -3.3, 0, 2.7, 4, 0.81);
      break;
    }
    case "log-yard":
      for (const [x, z, n] of [
        [-3.8, -2.25, 5],
        [-3.1, 2.02, 4],
        [3.09, -1.62, 5],
        [2.45, 2.34, 4],
      ])
        pile(f, M, x, floor(x, z), z, n, 1.3);
      break;
  }
}
