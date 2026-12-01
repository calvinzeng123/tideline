import { yardSurface, yardFixture } from "./dock-and-terrace-art.js";
const sides = [-1, 1];

export function cityRoad(f, s, M) {
  if (yardSurface(f, s, M)) return true;
  if (!["downtown", "oldtown", "tramway"].includes(s.id)) return false;
  const { w, d } = s;
  const mark = (u, v, a, b, m, y = 0.048) => f.box(u, y, v, a, 0.022, b, m);
  f.box(0, -0.16, 0, w, 0.36, d, s.id === "oldtown" ? M.paving : M.asphalt);
  for (const k of sides) {
    mark(k * (w / 2 - 1.04), 0, 2.08, d, M.paving, 0.039);
    mark(k * (w / 2 - 2.12), 0, 0.16, d, M.concrete, 0.057);
  }
  if (s.id === "downtown") {
    for (const k of sides)
      for (let x = -4.3; x <= 4.4; x += 1.08)
        mark(x, k * 8.8, 0.54, 2.8, M.pale);
    for (const z of [-4.6, 0, 4.6])
      for (const k of sides) mark(k * 0.14, z, 0.092, 2.45, M.yellow);
  }
  if (s.id === "oldtown") {
    for (const k of sides)
      for (let z = -10.9; z < 11; z += 2.9) {
        mark(k * 4.1, z, 0.47, 0.79, M.dark);
        for (let i = -2; i <= 2; i++)
          mark(k * 4.1, z + i * 0.137, 0.44, 0.034, M.steel, 0.069);
      }
  }
  if (s.id === "tramway") {
    for (const u of [-5.9, 1.0])
      for (const k of sides) mark(u + k * 0.718, 0, 0.068, d, M.steel, 0.066);
    for (let z = -11; z < 12; z += 2.5) mark(3.38, z, 0.09, 1.03, M.pale);
  }
  return true;
}

function balustrade(f, M, x0, z0, x1, z1, h) {
  const length = Math.hypot(x1 - x0, z1 - z0),
    count = Math.ceil(length / 1.4);
  for (const y of [0.42, 1.02])
    f.beam(x0, h + y, z0, x1, h + y, z1, 0.07, M.steel);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    f.box(
      x0 + (x1 - x0) * t,
      h + 0.5,
      z0 + (z1 - z0) * t,
      0.071,
      1,
      0.071,
      M.ink,
    );
  }
}

export function cityFixture(f, a, M) {
  if (yardFixture(f, a, M)) return true;
  const { kind, w, d, h, variant } = a;
  switch (kind) {
    case "footbridge": {
      f.box(0, h - 0.1, 0, w, 0.2, d, M.concrete);
      for (const k of sides) {
        f.box(0, h - 0.28, k * 1.14, w, 0.32, 0.17, M.ink);
        for (const side of sides) {
          f.box(side * 5.2, 1.54, k * 1.22, 0.31, 3.1, 0.31, M.steel);
          f.beam(
            side * 5.2,
            2.09,
            k * 1.22,
            side * 6.22,
            3.07,
            k * 1.22,
            0.14,
            M.ink,
          );
        }
        balustrade(f, M, k * 7.91, -1.44, k * 7.91, 1.44, h);
      }
      balustrade(f, M, -7.91, 1.44, 7.91, 1.44, h);
      balustrade(f, M, -5.31, -1.44, 5.31, -1.44, h);
      const sign = M.sign("中央大道", "CENTRAL AVENUE", "#225c57");
      f.pane(0, 3.84, 1.52, 3.6, 0.65, sign);
      return true;
    }
    case "trafficlight": {
      f.cyl(0, h / 2, 0, 0.12, 0.09, h, M.steel);
      f.beam(0, h - 0.18, 0, -variant * 2.4, h - 0.18, 0, 0.105, M.ink);
      const x = -variant * 2.2;
      f.box(x, h - 0.69, 0, 0.41, 1.04, 0.35, M.dark);
      for (const [j, m] of [M.red, M.yellow, M.instrument].entries())
        for (const side of sides)
          f.cyl(
            x,
            h - 0.37 - j * 0.3,
            side * 0.18,
            0.12,
            0.12,
            0.06,
            m,
            12,
            Math.PI / 2,
          );
      break;
    }
    case "streetarcade": {
      f.box(0, h - 0.09, 0, w, 0.18, d, M.paving);
      f.box(0, h + 0.08, -0.04, w + 0.16, 0.16, d - 0.08, M.terracotta);
      for (const k of sides) {
        const x = k * 1.48;
        f.box(x, 1.65, -3.17, 0.32, 3.3, 0.4, M.brick);
        f.box(x, 0.25, -3.17, 0.47, 0.5, 0.53, M.rock);
        f.box(x, 2.48, -3.17, 0.45, 0.22, 0.5, M.pale);
        // A shallow segmental arch spans between the piers on each street frontage.
        for (let j = 0; j < 12; j++) {
          const p = j / 12,
            q = (j + 1) / 12;
          const z0 = -d / 2 + d * p,
            z1 = -d / 2 + d * q;
          f.beam(
            x,
            2.44 + 0.82 * Math.sin(p * Math.PI),
            z0,
            x,
            2.44 + 0.82 * Math.sin(q * Math.PI),
            z1,
            0.21,
            M.pale,
          );
        }
      }
      const x = -variant * 1.61;
      f.box(x, 2.98, 0.35, 0.085, 0.72, 0.55, M.ink);
      f.pane(
        x - variant * 0.06,
        2.98,
        0.35,
        0.49,
        0.64,
        M.sign("南埠", "NANBU", "#894730"),
        (-variant * Math.PI) / 2,
      );
      break;
    }
    case "streetcar": {
      f.box(0, 0.64, 0, w, 0.18, d, M.ink);
      f.box(0, 0.742, 0, w - 0.19, 0.024, d - 0.25, M.wood);
      f.box(0, h - 0.1, 0, w, 0.2, d, M.pale);
      for (const k of sides) {
        for (const z of [-3.88, -2.95, 2.95, 3.88])
          f.cyl(
            k * 1.13,
            0.39,
            z,
            0.36,
            0.36,
            0.14,
            M.tire,
            16,
            0,
            0,
            Math.PI / 2,
          );
        const segments =
          k < 0
            ? [[0, 9.95]]
            : [
                [-3.15, 3.7],
                [3.15, 3.7],
              ];
        for (const [z, len] of segments) {
          const x = k * 1.36;
          f.box(x, 1.2, z, 0.12, 0.94, len, M.accent);
          f.box(x, 1.69, z, 0.12, 0.12, len, M.yellow);
          f.box(x, 2.93, z, 0.12, 0.51, len, M.accent);
          f.box(x, 2.21, z, 0.055, 0.94, len, M.glass);
          const n = Math.ceil(len / 1.2);
          for (let j = 0; j <= n; j++)
            f.box(x, 2.22, z + len * (j / n - 0.5), 0.12, 1.02, 0.069, M.ink);
        }
        f.box(0, 1.2, k * 4.98, w, 0.97, 0.135, M.accent);
        f.box(0, 2.23, k * 4.98, w - 0.23, 1.1, 0.07, M.glass);
        f.box(0, 2.97, k * 4.98, w, 0.38, 0.16, M.ink);
        f.pane(
          0,
          2.98,
          k * 5.075,
          2.09,
          0.29,
          M.sign("海门路 02", "SEAGATE", "#34372f"),
          k < 0 ? Math.PI : 0,
        );
        for (const x of [-0.91, 0.91]) {
          f.cyl(x, 1.32, k * 5.066, 0.13, 0.13, 0.05, M.light, 12, Math.PI / 2);
          f.box(x, 0.91, k * 5.07, 0.44, 0.065, 0.065, M.pale);
        }
      }
      for (const z of [-3.25, 3.25]) {
        f.box(-0.87, 1.17, z, 0.69, 0.14, 1.85, M.blue);
        f.box(-1.17, 1.5, z, 0.12, 0.65, 1.85, M.blue);
      }
      for (const k of sides) {
        f.beam(
          k * 0.47,
          h + 0.05,
          -1.42,
          k * 0.47,
          h + 0.83,
          0.54,
          0.075,
          M.dark,
        );
        f.beam(
          k * 0.47,
          h + 0.83,
          0.54,
          k * 0.47,
          h + 1.64,
          -0.77,
          0.065,
          M.dark,
        );
      }
      f.box(0, h + 1.66, -0.77, 1.69, 0.084, 0.1, M.steel);
      break;
    }
    case "islandplatform":
      f.box(0, h * 0.5, 0, w, h, d, M.paving);
      f.box(-w * 0.46, h + 0.015, 0, 0.12, 0.026, d, M.yellow);
      break;
    case "tramcanopy":
      f.box(0, h - 0.078, 0, w, 0.155, d, M.roof);
      for (const z of [-3.6, 3.6]) {
        f.box(1.18, 1.65, z, 0.18, 3.3, 0.18, M.steel);
        f.beam(1.18, 2.69, z, -1.31, h - 0.1, z, 0.085, M.steel);
      }
      f.box(0, h - 0.13, -2.0, 1.69, 0.065, 0.18, M.light);
      f.pane(
        0.91,
        2.52,
        -3.44,
        1.54,
        0.49,
        M.sign("中央站", "CENTRAL STOP", "#1c5249"),
      );
      break;
    case "catenary":
      for (const z of [-d / 2, d / 2]) {
        f.cyl(0, 3.07, z, 0.145, 0.098, 6.15, M.ink);
        f.beam(0, 5.95, z, 4.79, 5.17, z, 0.09, M.steel);
        f.beam(0, 4.85, z, 4.79, 5.17, z, 0.09, M.steel);
      }
      f.bar(2.85, 5.07, -d / 2, 2.85, 5.07, d / 2, 0.034, M.dark);
      for (let i = 0; i < 8; i++) {
        const height = (t) => 5.91 - 0.52 * 4 * t * (1 - t);
        const t = i / 8,
          z = -d / 2 + d * t;
        f.bar(
          2.85,
          height(t),
          z,
          2.85,
          height(t + 1 / 8),
          z + d / 8,
          0.028,
          M.ink,
        );
        f.bar(2.85, 5.07, z, 2.85, height(t), z, 0.021, M.ink);
      }
      break;
    default:
      return false;
  }
  return true;
}
