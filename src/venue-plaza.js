import {cityRoad, cityFixture} from "./city-street-art.js";
const PI = Math.PI,
  HALF = PI / 2;
function railing(f, M, w, d, y, wood = false) {
  const mt = wood ? M.timber : M.steel;
  for (const side of [-1, 1]) {
    for (const z of [-d * 0.45, 0, d * 0.45])
      f.box(side * (w * 0.5 - 0.07), y + 0.43, z, 0.095, 0.89, 0.095, mt);
    f.bar(
      side * (w * 0.5 - 0.07),
      y + 0.9,
      -d * 0.49,
      side * (w * 0.5 - 0.07),
      y + 0.9,
      d * 0.49,
      wood ? 0.059 : 0.045,
      mt,
    );
  }
}
function paintedSurface(f, s, M) {
  if (cityRoad(f,s,M)) return;
  const w = s.w,
    d = s.d,
    top = 0.048;
  const rim = (x, z, a, b, m, y = top) => f.box(x, y, z, a, 0.021, b, m);
  if (s.id === "research") {
    f.box(0, -0.15, 0, w, 0.36, d, M.court);
    // An outdoor half-length court, with regulation-height hoops and a centre circle.
    for (const end of [-1, 1]) {
      const front = end * 8.6;
      rim(0, front, 13.3, 0.091, M.pale);
      rim(end * 6.65, 0, 0.091, 17.25, M.pale);
      rim(0, end * 6.55, 3.57, 3.99, M.terracotta, top + 0.003);
      for (const side of [-1, 1])
        rim(side * 1.8, end * 6.55, 0.083, 4.03, M.pale, top + 0.017);
      rim(0, end * 4.53, 3.69, 0.086, M.pale, top + 0.017);
      f.shape(
        "courtArc",
        0,
        top + 0.023,
        end * 4.52,
        1.78,
        0.012,
        1.78,
        M.pale,
        0,
        end === 1 ? PI : 0,
      );
      f.shape(
        "courtArc",
        0,
        top + 0.021,
        end * 8.55,
        5.36,
        0.012,
        5.36,
        M.pale,
        0,
        end === 1 ? PI : 0,
      );
    }
    f.shape("courtCircle", 0, top + 0.019, 0, 1.47, 0.016, 1.47, M.pale);
    rim(0, 0, 13.3, 0.076, M.pale, top + 0.013);
  } else if (s.id === "harbor" || s.id === "gorge" || s.id === "freight") {
    f.box(0, -0.17, 0, w, 0.37, d, s.id === "harbor" ? M.quay : M.concrete);
    if (s.id === "harbor" || s.id === "gorge") {
      for (let v = -d * 0.48; v < d / 2; v += 1.53)
        rim(0, v, w - 0.13, 0.025, M.wood, 0.023);
      for (const k of [-1, 1]) {
        rim(k * (w / 2 - 0.39), 0, 0.16, d, M.pale);
        rim(k * (w / 2 - 0.72), 0, 0.062, d, M.ink);
      }
    } else
      for (const k of [-1, 1]) {
        rim(k * 2.75, 0, 0.11, d, M.yellow);
        for (let v = -8.77; v < 9; v += 2.2)
          rim(k * 3.02, v, 0.26, 1.02, M.yellow);
      }
  } else if (s.id === "farm" || s.id === "quarry") {
    f.box(0, -0.17, 0, w, 0.36, d, s.id === "farm" ? M.sand : M.gravel);
  }
}
function wheels(f, M, x, zs, y, r) {
  for (const side of [-1, 1])
    for (const z of zs) {
      f.cyl(side * x, y, z, r, r, 0.17, M.dark, 12, 0, 0, HALF);
      f.cyl(
        side * (x + 0.1),
        y,
        z,
        r * 0.48,
        r * 0.48,
        0.07,
        M.steel,
        12,
        0,
        0,
        HALF,
      );
    }
}
function planks(f, M, w, d, y) {
  const n = Math.max(3, Math.ceil(d / 0.36));
  for (let i = 0; i < n; i++)
    f.box(
      0,
      y - 0.065,
      -d / 2 + ((i + 0.5) * d) / n,
      w,
      0.13,
      d / n - 0.023,
      i % 3 === 0 ? M.wood : M.timber,
    );
}
function fixture(f, a, M, id) {
  if(cityFixture(f,a,M)) return;
  const { kind, w, d, h, variant } = a;
  if (kind === "fishstall") {
    f.box(0, 0.46, 0, w, 0.89, d * 0.83, M.timber);
    f.box(0, 0.97, 0, w + 0.11, 0.14, d + 0.12, M.pale);
    for (const s of [-1, 1])
      for (const k of [-1, 1])
        f.box(s * w * 0.47, 1.55, k * d * 0.46, 0.073, 3.13, 0.073, M.steel);
    for (let i = 0; i < 7; i++) {
      const u = -w * 0.58 + ((i + 0.5) * w * 1.16) / 7,
        mat = i % 2 ? M.pale : variant === 1 ? M.red : M.blue;
      for (const k of [-1, 1])
        f.box(
          u,
          3.17,
          k * d * 0.3,
          (w * 1.17) / 7,
          0.069,
          d * 0.64,
          mat,
          k * 0.24,
        );
      f.box(u, 2.9, d * 0.6, (w * 1.17) / 7, 0.29, 0.047, mat);
    }
    for (let n = 0; n < 6; n++) {
      const x = -w * 0.33 + (n % 3) * w * 0.32,
        z = n < 3 ? -0.34 : 0.36;
      f.box(x, 1.096, z, w * 0.29, 0.15, d * 0.28, M.blue);
      for (let j = 0; j < 3; j++)
        f.shape(
          "sphere",
          x - 0.2 + j * 0.19,
          1.203,
          z,
          0.105,
          0.056,
          0.19,
          j % 2 ? M.pale : M.steel,
          0,
          j * 0.31,
        );
    }
  } else if (kind === "parasol") {
    f.cyl(0, h, 0, 0.88, 0.88, 0.107, M.timber, 16);
    f.cyl(0, 0.42, 0, 0.19, 0.11, 0.83, M.ink, 12);
    f.cyl(0, 1.62, 0, 0.042, 0.042, 2.98, M.steel, 10);
    f.cyl(0, 2.65, 0, 1.4, 0.015, 0.61, M.pale, 10);
    f.cyl(0, 2.35, 0, 1.4, 1.4, 0.14, M.red, 10);
    for (const k of [-1, 1]) {
      f.box(k * 0.68, 0.42, 0, 0.41, 0.095, 0.58, M.ink);
      f.box(k * 0.83, 0.67, 0, 0.092, 0.49, 0.56, M.red);
    }
  } else if (kind === "quaygate") {
    for (const k of [-1, 1]) {
      f.cyl(k * w * 0.49, 2.14, 0, 0.14, 0.105, 4.3, M.blue, 12);
      f.cyl(k * w * 0.49, 0.39, 0, 0.28, 0.22, 0.77, M.pale, 12);
    }
    f.beam(-w * 0.49, 4.1, 0, 0, 4.73, 0, 0.19, M.blue);
    f.beam(0, 4.73, 0, w * 0.49, 4.1, 0, 0.19, M.blue);
    f.box(0, 4.01, 0, w * 0.76, 0.77, 0.19, M.blue);
    f.pane(
      0,
      4.01,
      -0.12,
      w * 0.735,
      0.72,
      M.sign("灯湾鱼市", "SEAFRONT FISH MARKET", "#214a54"),
      PI,
    );
    f.pane(
      0,
      4.01,
      0.12,
      w * 0.735,
      0.72,
      M.sign("灯湾鱼市", "SEAFRONT FISH MARKET", "#214a54"),
    );
  } else if (kind === "lamp") {
    f.cyl(0, 0.29, 0, 0.23, 0.175, 0.58, M.ink, 12);
    f.cyl(0, 2.23, 0, 0.082, 0.056, 3.86, M.ink, 12);
    f.cyl(0, 4.12, 0, 0.19, 0.31, 0.52, M.light, 8);
    f.cyl(0, 4.46, 0, 0.38, 0.05, 0.18, M.ink, 8);
  } else if (kind === "hurdle") {
    for (const k of [-1, 1]) {
      f.box(k * w * 0.47, 0.51, 0, 0.13, 1.02, 0.23, M.pale);
      f.box(k * w * 0.47, 0.09, 0, 0.62, 0.18, 0.53, M.accent);
    }
    for (const y of [h, h * 0.52])
      for (let i = 0; i < 7; i++)
        f.cyl(
          (i - 3) * w * 0.135,
          y,
          0,
          0.061,
          0.061,
          w * 0.137,
          i % 2 ? M.pale : variant < 0 ? M.red : M.blue,
          10,
          0,
          0,
          HALF,
        );
  } else if (kind === "paddock") {
    for (const k of [-1, 1])
      f.box(0, h * 0.5, k * d * 0.48, 0.14, h, 0.14, M.siding);
    for (const y of [0.43, 0.91]) f.box(0, y, 0, 0.12, 0.16, d, M.pale);
  } else if (kind === "bleacher") {
    f.box(0, h - 0.08, 0, w, 0.16, d, id === "gorge" ? M.rock : M.timber);
    for (const k of [-1, 0, 1])
      f.box(
        k * w * 0.42,
        h * 0.46,
        0,
        0.15,
        h * 0.9,
        d * 0.85,
        id === "gorge" ? M.rock : M.ink,
      );
  } else if (kind === "rails") {
    for (let z = -d / 2 + 0.2; z < d / 2; z += 0.69)
      f.box(0, 0.071, z, w * 1.68, 0.15, 0.18, M.wood);
    for (const k of [-1, 1]) {
      f.box(k * w * 0.5, 0.15, 0, 0.108, 0.17, d, M.steel);
      f.box(k * w * 0.5, 0.24, 0, 0.135, 0.046, d, M.steel);
    }
  } else if (kind === "orecart") {
    wheels(f, M, w * 0.38, [-d * 0.34, d * 0.34], 0.32, 0.32);
    f.box(0, 0.5, 0, w, 0.2, d, M.ink);
    for (const k of [-1, 1]) {
      f.box(k * w * 0.435, 1.03, 0, 0.135, 0.98, d, M.rust, 0, 0, -k * 0.14);
      f.box(0, 1.05, k * d * 0.47, w * 0.83, 1.03, 0.17, M.rust, k * 0.12);
    }
    for (let i = 0; i < 9; i++)
      f.shape(
        "rock",
        ((i % 3) - 1) * w * 0.26,
        1.53 + (i % 3) * 0.045,
        (Math.floor(i / 3) - 1) * d * 0.26,
        0.4,
        0.34,
        0.46,
        M.rock,
        0.12,
        i * 0.8,
      );
  } else if (kind === "ramp") {
    const low = a.base,
      len = Math.hypot(d, h),
      angle = -Math.atan2(h, d);
    f.box(
      0,
      low + h * 0.5 - 0.085,
      0,
      w,
      0.17,
      len,
      variant === 4 ? M.deckPlate : variant === 3 ? M.concrete : variant === 1 ? M.steel : M.timber,
      angle,
    );
    for (let i = 1; i < Math.floor(d / 0.43); i++) {
      const t = i / Math.floor(d / 0.43);
      f.box(
        0,
        low + h * t + 0.026,
        -d / 2 + d * t,
        w * 0.96,
        0.046,
        0.055,
        variant >= 1 && variant !== 2 ? M.yellow : M.wood,
        angle,
      );
    }
    for (const k of [-1, 1]) {
      f.box(
        k * w * 0.47,
        low + h * 0.47,
        d * 0.46,
        0.11,
        Math.max(0.11, h * 0.94),
        0.15,
        M.ink,
      );
    }
  } else if (kind === "gantry" || kind === "treehouse") {
    planks(f, M, w, d, h);
    for (const k of [-1, 1])
      for (const j of [-1, 1])
        f.box(
          k * w * 0.43,
          h * 0.48,
          j * d * 0.43,
          0.18,
          h,
          0.2,
          kind === "gantry" ? M.ink : M.wood,
        );
    railing(f, M, w, d, h, kind === "treehouse");
    if (kind === "treehouse") {
      for (const k of [-1, 1])
        f.box(k * w * 0.5, 2.72, -d * 0.35, 0.17, 2.1, 0.19, M.wood);
      for (const k of [-1, 1])
        f.box(
          k * w * 0.26,
          3.93,
          -d * 0.35,
          w * 0.58,
          0.14,
          d * 0.7,
          M.leaf,
          0,
          0,
          -k * 0.23,
        );
    }
  } else if (kind === "crusher") {
    for (const k of [-1, 1])
      for (const j of [-1, 1])
        f.box(k * w * 0.42, 1.33, j * d * 0.42, 0.19, 2.66, 0.19, M.yellow);
    f.cyl(0, 3.01, 0, 0.72, 1.79, 1.81, M.rust, 4, 0, PI / 4);
    f.box(0, 4.03, 0, w * 1.04, 0.29, d * 1.02, M.ink);
    f.box(0, 4.38, 0, w * 0.91, 0.33, d * 0.87, M.gravel);
  } else if (kind === "conveyor") {
    f.box(0, h, 0, w, 0.36, d, M.ink, 0, 0, 0.104);
    for (const k of [-1, 1]) {
      f.box(0, h + 0.46, k * d * 0.48, w, 0.11, 0.13, M.yellow, 0, 0, 0.104);
      for (let x = -w * 0.44; x < w * 0.5; x += 0.83)
        f.beam(
          x,
          h + x * 0.104,
          k * d * 0.48,
          x + 0.56,
          h + x * 0.104 + 0.47,
          k * d * 0.48,
          0.075,
          M.steel,
        );
    }
  } else if (kind === "flatcar" || kind === "wagon" || kind === "locomotive") {
    wheels(
      f,
      M,
      w * 0.39,
      [-d * 0.36, -d * 0.23, d * 0.23, d * 0.36],
      0.42,
      0.43,
    );
    f.box(0, 0.76, 0, w * 0.9, 0.27, d, M.ink);
    f.box(0, 0.98, 0, w, 0.14, d, M.timber);
    if (kind === "locomotive") {
      f.box(0, 1.18, 0, w, 0.29, d, M.yellow);
      f.box(0, 1.99, -0.75, w * 0.69, 1.38, d * 0.64, M.blue);
      f.box(0, 2.54, d * 0.22, w * 0.98, 2.48, d * 0.27, M.blue);
      for (const k of [-1, 1]) {
        f.box(k * w * 0.49, 2.91, d * 0.22, 0.045, 0.74, d * 0.22, M.glass);
        for (let j = 0; j < 8; j++)
          f.box(
            k * w * 0.352,
            2.08,
            -d * 0.39 + j * 0.43,
            0.041,
            0.55,
            0.085,
            M.dark,
          );
        f.box(k * w * 0.31, 2.89, d * 0.362, w * 0.5, 0.66, 0.065, M.glass);
      }
      f.box(0, 3.82, d * 0.22, w * 1.08, 0.16, d * 0.32, M.pale);
      f.cyl(0, 3.11, -d * 0.24, 0.19, 0.17, 0.84, M.ink, 10);
      for (const k of [-1, 1])
        f.cyl(
          k * w * 0.29,
          1.55,
          -d * 0.49,
          0.17,
          0.17,
          0.12,
          M.light,
          12,
          HALF,
        );
    } else if (kind === "wagon") {
      f.box(0, 2.01, 0, w * 0.94, 1.84, d * 0.93, M.rust);
      for (const k of [-1, 1])
        for (let z = -d * 0.43; z < d * 0.45; z += 0.39)
          f.box(k * w * 0.47, 2.02, z, 0.085, 1.77, 0.085, M.accent);
    }
  } else if (kind === "signal") {
    f.cyl(0, 2.45, 0, 0.115, 0.084, 4.9, M.ink, 10);
    f.box(0, 4.98, 0, 0.64, 1.37, 0.39, M.dark);
    for (const k of [-1, 0, 1])
      f.cyl(
        0,
        4.98 + k * 0.37,
        0.23,
        0.16,
        0.16,
        0.1,
        [M.leaf, M.yellow, M.red][k + 1],
        12,
        HALF,
      );
  } else if (kind === "hoop") {
    const k = variant,
      back = k * 0.65;
    f.box(0, 1.59, k * 0.92, 0.15, 3.18, 0.16, M.ink);
    f.beam(0, 2.01, k * 0.92, 0, 3.23, back, 0.11, M.ink);
    f.box(0, 3.34, back, 1.83, 1.04, 0.12, M.pale);
    for (const j of [-1, 1]) {
      f.box(j * 0.32, 3.2, back - k * 0.075, 0.043, 0.43, 0.027, M.red);
      f.box(0, 3.2 + j * 0.215, back - k * 0.075, 0.68, 0.038, 0.029, M.red);
    }
    f.shape("ring", 0, 3.04, back - k * 0.37, 0.29, 0.29, 0.22, M.red, HALF);
    for (let j = 0; j < 10; j++) {
      const a = (j * PI) / 5,
        b = a + 0.27;
      f.bar(
        Math.cos(a) * 0.27,
        3.03,
        back - k * 0.37 + Math.sin(a) * 0.27,
        Math.cos(b) * 0.162,
        2.67,
        back - k * 0.37 + Math.sin(b) * 0.162,
        0.014,
        M.pale,
      );
    }
  } else if (kind === "stage") {
    f.box(0, h * 0.5, 0, w, h, d, M.siding);
    planks(f, M, w + 0.06, d + 0.06, h);
  } else if (kind === "sail") {
    const k = variant;
    f.cyl(k * 0.57, 2.6, 0.88, 0.12, 0.09, 5.25, M.wood, 12);
    f.beam(k * 0.57, 5.18, 0.88, -k * 2.02, 4.13, -1.24, 0.11, M.wood);
    f.shape("sail", 0, 4.67, 0, w, 0.56, d, M.terracotta, 0, k === 1 ? 0 : PI);
  } else if (kind === "ropebridge") {
    planks(f, M, w, d, h);
    for (const k of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const t = i / 12,
          t2 = (i + 1) / 12,
          y = h + 0.99 - 0.29 * Math.sin(t * PI),
          y2 = h + 0.99 - 0.29 * Math.sin(t2 * PI),
          z = d * (t - 0.5);
        f.bar(
          k * w * 0.52,
          y,
          z,
          k * w * 0.52,
          y2,
          d * (t2 - 0.5),
          0.043,
          M.timber,
        );
        f.bar(k * w * 0.52, y, z, k * w * 0.52, h + 0.025, z, 0.021, M.grain);
        f.bar(
          k * w * 0.52,
          y,
          z,
          k * w * 0.52,
          h + 0.025,
          d * (t2 - 0.5),
          0.019,
          M.grain,
        );
      }
    }
  } else if (kind === "stump") {
    f.cyl(0, h * 0.5, 0, 0.66, 0.59, h, M.wood, 12);
    f.cyl(0, h + 0.015, 0, 0.57, 0.57, 0.038, M.timber, 12);
  } else if (kind === "trailarch") {
    for (const k of [-1, 1])
      f.cyl(k * w * 0.48, h * 0.48, 0, 0.14, 0.115, h, M.wood, 10);
    f.box(0, h - 0.16, 0, w + 0.26, 0.27, 0.2, M.siding);
    f.box(0, h - 0.49, 0, w * 0.56, 0.44, 0.11, M.yellow);
  }
}
export function drawPublicSpace(batch, s, M, fault) {
  if (!s) return;
  const base = batch.frame(s.x, s.z, s.floor, s.rot);
  paintedSurface(
    base,
    s,
    fault
      ? new Proxy(M, { get: (materials, key) => fault.coat(materials[key]) })
      : M,
  );
  for (const a of s.fixtures) {
    const x = s.x + a.u * s.cs + a.v * s.sn,
      z = s.z - a.u * s.sn + a.v * s.cs;
    fixture(batch.frame(x, z, s.floor, s.rot, 1, a.id), a, M, s.id);
  }
}
