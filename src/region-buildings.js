import { drawRefugeInterior } from "./refuge-interiors.js";
import { fitWorkshop } from "./region-interiors.js";
const HALF_PI = Math.PI * 0.5;
function sign(f, x, y, z, label, code, width, M) {
  f.box(x, y, z, width + 0.06, width * 0.265 + 0.04, 0.08, M.ink);
  f.pane(x, y, z + 0.048, width, width * 0.265, M.sign(label, code));
}
function windows(f, W, D, H, wall, M, side) {
  // A full-height sill, a structural header, regular piers and actual glazing between them.
  const zSize = D * 2,
    glaze = H > 4.8 ? 1.52 : 1.23,
    sill = 1.06,
    head = sill + glaze;
  f.box(side * W, sill / 2, 0, 0.23, sill, zSize, wall);
  f.box(side * W, (H + head) / 2, 0, 0.23, H - head, zSize, wall);
  const n = zSize > 8.5 ? 3 : 2,
    slot = zSize / n;
  for (let i = 0; i < n; i++) {
    const z = -D + (i + 0.5) * slot,
      w = Math.min(slot * 0.69, 2.4);
    for (const k of [-1, 1])
      f.box(
        side * W,
        (sill + head) / 2,
        z + (k * (slot + w)) / 4,
        0.23,
        glaze,
        (slot - w) / 2,
        wall,
      );
    f.box(side * W, (sill + head) / 2, z, 0.042, glaze, w, M.glass);
    f.box(side * (W + 0.025), (sill + head) / 2, z, 0.1, glaze, 0.055, M.ink);
    for (const h of [sill, head])
      f.box(side * (W + 0.035), h, z, 0.25, 0.085, w + 0.17, M.ink);
    for (const k of [-1, 1])
      f.box(
        side * (W + 0.025),
        (sill + head) / 2,
        z + (k * w) / 2,
        0.1,
        glaze,
        0.067,
        M.ink,
      );
  }
}
export function drawBuilding(batch, b, M, map) {
  const frame = (name) =>
    batch.frame(b.x, b.z, b.floor, b.rot, 1, b.parts?.[name] || b.id);
  let f = frame();
  const W = b.w / 2,
    D = b.d / 2,
    H = b.h,
    door = b.door;
  const wall =
    {
      brick: M.brick,
      metal: M.sidingMetal,
      timber: M.siding,
      plaster: M.plaster,
      concrete: M.concrete,
    }[b.style] || M.plaster;
  const district = map.id,
    flat = b.roofRise === 0;
  f.box(0, -0.18, 0, b.w + 0.29, 0.43, b.d + 0.29, M.concrete);
  f.box(
    0,
    0.012,
    0,
    b.w - 0.2,
    0.045,
    b.d - 0.2,
    b.style === "timber" ? M.timber : M.concrete,
  );
  f.pane(0, -0.016, 0, b.w + 0.8, b.d + 0.7, M.shade, 0, -HALF_PI);
  const dw = door.width,
    dh = door.height;
  for (const side of [-1, 1]) {
    f = frame("front");
    const sideW = W - dw / 2,
      x = (side * (W + dw / 2)) / 2;
    const glassWidth = Math.min(sideW * 0.61, 2.14),
      sill = b.role === "shelter" ? 1.6 : 1.07,
      windowHeight = b.role === "shelter" ? 0.43 : 1.15;
    const header = sill + windowHeight,
      pier = (sideW - glassWidth) / 2;
    f.box(x, sill / 2, D, sideW, sill, 0.25, wall);
    f.box(x, (H + header) / 2, D, sideW, H - header, 0.25, wall);
    for (const k of [-1, 1])
      f.box(
        x + (k * (glassWidth + pier)) / 2,
        sill + windowHeight / 2,
        D,
        pier,
        windowHeight,
        0.25,
        wall,
      );
    f.box(
      x,
      sill + windowHeight / 2,
      D,
      glassWidth,
      windowHeight,
      0.041,
      M.glass,
    );
    for (const u of [-glassWidth / 2, 0, glassWidth / 2])
      f.box(
        x + u,
        sill + windowHeight / 2,
        D + 0.026,
        0.064,
        windowHeight + 0.03,
        0.105,
        M.ink,
      );
    for (const h of [sill, header])
      f.box(x, h, D + 0.07, glassWidth + 0.19, 0.1, 0.23, M.pale);
    if (b.role === "shelter")
      for (let j = 0; j < 4; j++)
        f.box(
          x,
          sill + 0.055 + j * 0.104,
          D + 0.12,
          glassWidth,
          0.054,
          0.083,
          M.steel,
          0.19,
        );
    if (b.loft) {
      const y = H - 0.92;
      f.box(x, y, D + 0.15, glassWidth * 0.71, 0.66, 0.08, M.ink);
      for (const yy of [-0.15, 0.15])
        f.box(
          x,
          y + yy,
          D + 0.205,
          glassWidth * 0.62,
          0.23,
          0.03,
          M.instrument,
        );
    }
    f.box(side * (dw / 2 + 0.045), dh / 2, D + 0.02, 0.11, dh, 0.29, M.ink);
    f = frame(side < 0 ? "left" : "right");
    windows(f, W, D, H, wall, M, side);
    f = frame(side < 0 ? "supportFL" : "supportFR");
    f.box(side * (W - 0.035), H * 0.5, D - 0.04, 0.17, H, 0.34, M.ink);
    f = frame(side < 0 ? "supportRL" : "supportRR");
    f.box(side * (W - 0.035), H * 0.5, -D + 0.04, 0.17, H, 0.34, M.ink);
    f.bar(
      side * (W + 0.16),
      0.29,
      -D + 0.1,
      side * (W + 0.16),
      H - 0.04,
      -D + 0.1,
      0.067,
      M.steel,
    );
  }
  f = frame("front");
  f.box(0, (H + dh) / 2, D, dw, H - dh, 0.25, wall);
  f.box(0, dh + 0.04, D + 0.03, dw + 0.18, 0.11, 0.3, M.ink);
  f = frame("rear");
  // The rear transom admits daylight above the workbench.
  const gap = b.w * 0.46,
    base = H * 0.51,
    trans = Math.min(0.95, H * 0.23);
  f.box(0, base / 2, -D, b.w, base, 0.24, wall);
  f.box(0, (H + base + trans) / 2, -D, b.w, H - base - trans, 0.24, wall);
  for (const k of [-1, 1])
    f.box(
      (k * (b.w + gap)) / 4,
      base + trans / 2,
      -D,
      (b.w - gap) / 2,
      trans,
      0.24,
      wall,
    );
  f.box(0, base + trans / 2, -D, gap, trans, 0.04, M.glass);
  for (const k of [-1, 0, 1])
    f.box((k * gap) / 2, base + trans / 2, -D, 0.075, trans, 0.1, M.ink);
  f.box(0, base, -D, gap, 0.11, 0.27, M.pale);
  f = frame("roof");
  if (flat) {
    f.box(
      0,
      H + 0.06,
      0,
      b.w + 0.66,
      0.2,
      b.d + 0.68,
      b.kind === "bunker" ? M.concrete : M.roof,
    );
    for (const k of [-1, 1])
      f.box(k * (W + 0.2), H + 0.18, 0, 0.13, 0.24, b.d + 0.57, M.ink);
    f.box(0, H + 0.18, -D - 0.2, b.w + 0.46, 0.24, 0.14, M.ink);
    if (b.role !== "shelter") {
      const x = W - 1.22,
        z = -D + 1.01;
      f.box(x, H + 0.57, z, 1.46, 0.72, 0.92, M.steel);
      f.box(x, H + 0.95, z, 1.51, 0.08, 0.99, M.pale);
      for (let i = 0; i < 5; i++)
        f.box(
          x - 0.55 + i * 0.26,
          H + 0.55,
          z + 0.48,
          0.075,
          0.49,
          0.06,
          M.dark,
        );
    } else {
      for (const side of [-1, 1]) {
        f.box(
          side * (W - 0.54),
          H * 0.47,
          D + 0.17,
          0.43,
          H * 0.94,
          0.43,
          M.concrete,
        );
        f.cyl(side * (W - 0.68), H + 0.44, -D + 0.72, 0.23, 0.23, 0.7, M.steel);
        f.cyl(side * (W - 0.68), H + 0.84, -D + 0.72, 0.32, 0.32, 0.1, M.ink);
      }
    }
  } else {
    const rise = b.roofRise,
      angle = Math.atan2(rise, W + 0.35);
    for (const side of [-1, 1]) {
      f.box(
        (side * (W + 0.35)) / 2,
        H + rise * 0.5,
        0,
        Math.hypot(W + 0.35, rise),
        0.16,
        b.d + 0.76,
        M.roof,
        0,
        0,
        -side * angle,
      );
      f.box(side * (W + 0.31), H - 0.055, 0, 0.17, 0.19, b.d + 0.82, M.ink);
    }
    for (const end of [-1, 1])
      f.shape("gable", 0, H - 0.02, end * D, b.w, rise, 0.215, wall);
    f.box(0, H + rise + 0.075, 0, 0.21, 0.13, b.d + 0.83, M.steel);
    if (b.loft || district === "farm") {
      f.box(
        W * 0.47,
        H + rise * 0.8,
        -D * 0.46,
        0.6,
        rise + 0.75,
        0.67,
        M.brick,
      );
      f.box(
        W * 0.47,
        H + rise * 1.3 + 0.39,
        -D * 0.46,
        0.77,
        0.15,
        0.82,
        M.ink,
      );
    }
  }
  f = frame("front");
  // A recessed loading threshold, awning with tension rods, light and address plate.
  f.box(0, 0.021, D + 0.29, dw + 0.17, 0.072, 0.63, M.concrete);
  if (!b.role || b.role === "grounded") {
    const aw = Math.min(b.w - 0.8, dw + 1.1),
      ay = dh + 0.36;
    f.box(0, ay, D + 0.57, aw, 0.1, 1.18, M.ink, 0.075);
    for (const side of [-1, 1])
      f.bar(
        side * (aw / 2 - 0.12),
        ay - 0.02,
        D + 1.04,
        side * (aw / 2 - 0.12),
        ay + 0.45,
        D + 0.1,
        0.024,
        M.steel,
      );
  }
  const code =
    b.role === "shelter"
      ? "STORM SHELTER"
      : b.role === "grounded"
        ? "EARTHED STATION"
        : map.id === "safe"
          ? "COASTAL STATION"
          : "FIELD OPERATIONS";
  const frontLabel = Math.min(b.w * 0.44, 3.36);
  if (H > 3.5) sign(f, 0, H - 0.41, D + 0.16, b.label, code, frontLabel, M);
  else
    sign(
      f,
      -(W + dw / 2) / 2,
      1.72,
      D + 0.15,
      b.label,
      code,
      Math.min(1.68, W - dw / 2 - 0.21),
      M,
    );
  f.box(dw / 2 + 0.29, 2.21, D + 0.22, 0.28, 0.16, 0.16, M.ink);
  f.box(dw / 2 + 0.29, 2.16, D + 0.28, 0.2, 0.12, 0.11, M.light);
  if (b.role === "grounded") {
    f.bar(W - 0.46, H + 0.15, -0.75, W - 0.46, H + 3.25, -0.75, 0.046, M.steel);
    f.bar(
      W - 0.46,
      H + 0.17,
      -0.75,
      W + 0.18,
      H + 0.17,
      -D + 0.48,
      0.035,
      M.rust,
    );
    f.bar(
      W + 0.18,
      H + 0.17,
      -D + 0.48,
      W + 0.18,
      0.05,
      -D + 0.48,
      0.035,
      M.rust,
    );
  }
  // Each region's vernacular changes the silhouette and the entrance as well as its paint.
  if (!b.role && b.kind !== "hut") {
    if (district === "farm" || district === "forest" || district === "gorge") {
      const depth = district === "farm" ? 2.25 : 1.59,
        wide = b.w * 0.89;
      f.box(0, 2.83, D + depth / 2, wide, 0.13, depth + 0.26, M.roof, 0.085);
      for (const u of [-wide / 2 + 0.16, wide / 2 - 0.16]) {
        f.box(u, 1.32, D + depth - 0.1, 0.145, 2.69, 0.15, M.timber);
        f.beam(
          u,
          1.94,
          D + depth - 0.1,
          u - Math.sign(u) * 0.57,
          2.72,
          D + depth - 0.1,
          0.102,
          M.timber,
        );
        f.box(u, 0.29, D + depth - 0.1, 0.23, 0.57, 0.24, M.concrete);
      }
      if (district === "farm") {
        for (const end of [-1, 1]) {
          f.beam(
            end * (W - 0.31),
            H + 0.08,
            D + 0.18,
            0,
            H + Math.min(2.0, W * 0.4),
            D + 0.18,
            0.14,
            M.pale,
          );
          f.beam(
            end * (W - 0.31),
            H - 0.14,
            D + 0.18,
            0,
            H - 0.14,
            D + 0.18,
            0.12,
            M.pale,
          );
        }
      }
    } else if (district === "research") {
      for (const side of [-1, 1]) {
        f.box(side * (W + 0.25), H - 0.16, 0, 0.49, 0.19, b.d + 0.82, M.pale);
        for (let z = -D + 0.61; z < D - 0.25; z += 1.11)
          f.box(
            side * (W + 0.18),
            1.86,
            z,
            0.49,
            1.65,
            0.075,
            M.pale,
            0,
            side * 0.38,
          );
      }
      f.box(0, H - 0.18, D + 0.28, b.w + 0.42, 0.15, 0.53, M.accent);
    } else if (district === "harbor" || district === "freight") {
      for (const side of [-1, 1]) {
        f.box(side * (W - 0.16), 1.33, D + 0.16, 0.27, 2.64, 0.15, M.accent);
        for (let h = 0.37; h < 1.5; h += 0.36)
          f.box(side * (W - 0.16), h, D + 0.24, 0.28, 0.12, 0.03, M.dark);
      }
      for (let z = -D + 0.36; z < D; z += 2.04)
        f.box(W + 0.16, H - 0.71, z, 0.19, 1.4, 0.1, M.ink);
      if (b.loft)
        for (const k of [-1, 1])
          f.bar(
            k * (W - 0.5),
            H + 0.49,
            D + 0.24,
            k * (W - 0.5),
            H + 0.49,
            D + 1.14,
            0.043,
            M.steel,
          );
    } else if (district === "quarry") {
      for (const h of [0.36, H - 0.16])
        f.box(0, h, D + 0.045, b.w + 0.1, 0.23, 0.31, M.concrete);
      for (const z of [-D + 0.6, D - 0.64])
        f.box(-W - 0.04, H * 0.51, z, 0.37, H, 0.38, M.brick);
    } else if (district === "safe") {
      for (const k of [-1, 1]) {
        f.box(k * (W - 0.37), H * 0.5, D + 0.17, 0.3, H, 0.22, M.pale);
        f.box(k * (W - 0.37), 0.77, D + 0.3, 0.33, 0.33, 0.07, M.red);
      }
    }
  }
  f = frame();
  if (b.refuge) {
    drawRefugeInterior(f, b, M);
    return;
  }
  fitWorkshop(f, b, M, map.id);
  // Interior fittings align with the authoritative bench and locker footprints.
  const bx = W - 0.79,
    bz = -D + 1.25;
  f.box(bx, 1.0, bz, 1.1, 0.14, 1.5, M.timber);
  for (const u of [-0.42, 0.42])
    for (const v of [-0.52, 0.52])
      f.box(bx + u, 0.5, bz + v, 0.09, 0.95, 0.09, M.ink);
  f.box(bx - 0.12, 1.26, bz - 0.28, 0.63, 0.37, 0.14, M.instrument);
  f.box(bx + 0.18, 1.13, bz + 0.2, 0.36, 0.13, 0.33, M.steel);
  const lx = W - 0.62,
    lz = D - 1.08;
  f.box(lx, 0.95, lz, 0.77, 1.88, 0.7, M.ink);
  f.box(lx - 0.4, 0.95, lz, 0.035, 1.7, 0.62, M.steel);
  for (const h of [1.47, 1.55, 1.63])
    f.box(lx - 0.427, h, lz, 0.022, 0.024, 0.42, M.dark);
  for (const k of [-1, 1]) {
    f.box(k * W * 0.42, H - 0.12, 0, 1.29, 0.08, 0.22, M.light);
  }
  if (b.loft) {
    f = frame("loft");
    const r = b.ramp,
      length = r.start - r.end,
      width = r.maxU - r.minU,
      xc = (r.maxU + r.minU) / 2;
    const maxV = r.end,
      depth = maxV - (-D + 0.12);
    f.box(
      0,
      b.upper - 0.08,
      -D + 0.12 + depth / 2,
      b.w - 0.36,
      0.16,
      depth,
      M.timber,
    );
    const pitch = Math.atan2(b.upper, length);
    f.box(
      xc,
      b.upper / 2 - 0.08,
      (r.start + r.end) / 2,
      width,
      0.16,
      Math.hypot(length, b.upper),
      M.timber,
      pitch,
    );
    for (let t = 0; t <= 1; t += 0.1) {
      f.box(
        xc,
        b.upper * t + 0.014,
        r.start - length * t,
        width - 0.08,
        0.027,
        0.042,
        M.steel,
      );
    }
    for (let t = 0; t <= 1; t += 0.25) {
      f.box(
        r.maxU,
        b.upper * t + 0.48,
        r.start - length * t,
        0.065,
        0.96,
        0.065,
        M.ink,
      );
    }
    f.bar(r.maxU, 0.96, r.start, r.maxU, b.upper + 0.96, r.end, 0.049, M.steel);
    f.bar(
      r.maxU,
      b.upper + 0.98,
      maxV,
      W - 0.32,
      b.upper + 0.98,
      maxV,
      0.049,
      M.steel,
    );
    for (let u = r.maxU; u < W - 0.3; u += 1.33)
      f.box(u, b.upper + 0.48, maxV, 0.07, 0.96, 0.07, M.ink);
  }
}
export function drawDoor(batch, b, M) {
  const d = b.door,
    hingeX = d.x - b.cs * d.width * 0.5,
    hingeZ = d.z + b.sn * d.width * 0.5;
  const f = batch.frame(
      hingeX,
      hingeZ,
      b.floor,
      b.rot,
      1,
      b.parts?.front || b.id,
      b.doorId,
    ),
    w = d.width - 0.095,
    h = d.height - 0.08;
  f.box(
    w / 2 + 0.035,
    h / 2 + 0.035,
    0,
    w,
    h,
    0.105,
    b.style === "timber" ? M.timber : M.ink,
  );
  f.box(
    w * 0.52,
    h * 0.33,
    0.061,
    w * 0.79,
    h * 0.45,
    0.035,
    b.role ? M.steel : M.accent,
  );
  f.box(w * 0.53, h * 0.74, 0.064, w * 0.57, 0.49, 0.035, M.steel);
  f.box(w * 0.53, h * 0.74, 0.086, w * 0.49, 0.37, 0.024, M.instrument);
  for (const z of [-0.095, 0.12]) {
    f.box(w * 0.87, 1.05, z, 0.075, 0.28, 0.083, M.steel);
    f.box(w * 0.81, 1.07, z, 0.25, 0.054, 0.082, M.pale);
  }
  for (const h of [0.32, 1.84])
    f.cyl(0.045, h, 0.01, 0.055, 0.055, 0.27, M.steel, 8);
}
export function drawRefuges(batch, map, M) {
  const frame = (p) => batch.frame(p.x, p.z, map.groundHeight(p.x, p.z));
  const c = frame(map.CANOPY);
  c.box(0, -0.09, 0, 7.28, 0.2, 5.91, M.concrete);
  for (const u of [-3.22, 3.22])
    for (const v of [-2.64, 2.64]) {
      c.box(u, 1.61 + v * 0.027, v, 0.19, 3.22 + v * 0.054, 0.19, M.ink);
      c.cyl(u, 0.4, v, 0.17, 0.17, 0.8, M.yellow);
      c.beam(
        u,
        2.5,
        v,
        u - Math.sign(u) * 0.73,
        3.19 + v * 0.06,
        v,
        0.11,
        M.steel,
      );
    }
  c.box(0, 3.32, 0, 7.56, 0.16, 6.16, M.roof, -0.06);
  c.box(0, 3.34, 3, 7.5, 0.23, 0.17, M.accent);
  c.box(-2.35, 0.56, 0, 0.68, 0.15, 3.5, M.timber);
  for (const z of [-1.1, 1.1]) c.box(-2.35, 0.27, z, 0.4, 0.52, 0.29, M.ink);
  sign(c, 1.66, 2.99, 3.03, "候援棚", "HAIL COVER", 1.61, M);
  const b = frame(map.BERM);
  for (let i = -2; i <= 2; i++) {
    b.box(i * 1.94, 1.2, -1.78, 1.91, 2.4, 1.0, M.rock);
    b.box(i * 1.94, 2.45, -1.78, 1.95, 0.16, 1.11, M.concrete);
  }
  for (let x = -4.8; x <= 4.8; x += 0.51)
    b.box(x, 1.22, -1.25, 0.034, 2.44, 0.033, M.steel);
  for (let h = 0.18; h < 2.45; h += 0.4)
    b.box(0, h, -1.245, 9.72, 0.025, 0.033, M.steel);
  sign(b, 0, 1.69, -1.2, "挡石堤", "ROCKFALL BARRIER", 1.97, M);
  for (const [key, label, code] of [
    ["quake", "开阔集结场", "ASSEMBLY AREA"],
    ["wildfire", "碎石防火带", "FIREBREAK"],
    ["tsunami", map.profile.marker, "HIGH GROUND"],
  ]) {
    const p = map.targets[key],
      f = frame(p);
    f.cyl(3.6, 0.79, 3.26, 0.085, 0.085, 1.68, M.ink);
    sign(f, 3.6, 1.7, 3.26, label, code, 2.12, M);
    if (key === "tsunami") {
      f.cyl(-2.5, 2.6, -2.2, 0.12, 0.08, 5.25, M.steel);
      f.bar(-2.5, 5.05, -2.2, -1.1, 5.05, -2.2, 0.04, M.steel);
      f.box(-1.88, 4.63, -2.2, 1.16, 0.7, 0.037, M.red);
      f.box(-2.26, 4.63, -2.17, 0.25, 0.7, 0.035, M.pale);
    }
  }
}
