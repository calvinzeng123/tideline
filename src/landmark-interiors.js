// Geometry is attached to the same structural owner as its collision surfaces.
function block(f, r, y, h, material) {
  f.box(
    (r.u0 + r.u1) / 2,
    y - h / 2,
    (r.v0 + r.v1) / 2,
    r.u1 - r.u0,
    h,
    r.v1 - r.v0,
    material,
  );
}
export function drawLandmarkDeck(f, b, index, M) {
  const plan = b.layout,
    level = plan.levels[index],
    y = index * b.rise;
  const timber = ["farm", "forest", "oldtown", "hillside"].includes(plan.kind);
  const steel = ["freight", "quarry", "gorge", "tramway", "shipyard"].includes(plan.kind);
  const deck =
    plan.kind === "downtown"
      ? M.terrazzo
      : plan.kind === "tramway"
        ? M.paving
        : timber
          ? M.timber
          : steel
            ? M.sidingMetal
            : M.concrete;
  const floorFinish =
    plan.kind === "shipyard"
      ? M.deckPlate
      : plan.kind === "hillside" && index === b.stories
        ? M.cobble
        : deck;
  const step =
    plan.kind === "shipyard"
      ? M.deckPlate
      : plan.kind === "harbor"
        ? M.quay
        : timber
          ? M.wood
          : steel
            ? M.ink
            : M.pale;
  const rail = timber ? M.wood : steel ? M.yellow : M.steel;
  for (const r of level.slabs) block(f, r, y, 0.22, floorFinish);
  // Mount fixtures under solid portions of the deck, never across a stair opening.
  const bays = level.slabs
    .filter((r) => r.u1 - r.u0 > 2.4 && r.v1 - r.v0 > 1.8)
    .sort(
      (a, b) => (b.u1 - b.u0) * (b.v1 - b.v0) - (a.u1 - a.u0) * (a.v1 - a.v0),
    )
    .slice(0, 2);
  for (const bay of bays) {
    const u = (bay.u0 + bay.u1) / 2,
      v = (bay.v0 + bay.v1) / 2;
    if (timber || plan.kind === "quarry") {
      f.cyl(u, y - 0.31, v, 0.034, 0.034, 0.2, M.steel, 8);
      f.cyl(u, y - 0.43, v, 0.25, 0.1, 0.12, timber ? M.ink : M.yellow);
      f.cyl(u, y - 0.5, v, 0.17, 0.21, 0.065, M.light);
    } else {
      f.box(u, y - 0.26, v, 1.58, 0.09, 0.36, M.steel);
      f.box(u, y - 0.32, v, 1.45, 0.04, 0.22, M.light);
    }
  }
  for (const s of level.incoming) {
    const bottom = y - b.rise + s.low * b.rise,
      top = y - b.rise + s.high * b.rise;
    if (s.high === s.low) {
      block(f, s, top, 0.15, step);
      continue;
    }
    const dx = s.end.u - s.start.u,
      dz = s.end.v - s.start.v;
    const length = Math.hypot(dx, dz),
      nx = -dz / length,
      nz = dx / length;
    const count = Math.ceil((top - bottom) / 0.2);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count,
        sy = bottom + ((top - bottom) * (k + 1)) / count;
      const x = s.start.u + t * dx,
        z = s.start.v + t * dz;
      f.box(
        x,
        sy - 0.095,
        z,
        dx ? length / count + 0.006 : s.width,
        0.19,
        dx ? s.width : length / count + 0.006,
        step,
      );
      if (steel || plan.kind === "harbor") {
        const span = (length / count) * 0.39;
        f.box(
          x - (dx / length) * span,
          sy + 0.004,
          z - (dz / length) * span,
          dx ? 0.042 : s.width - 0.08,
          0.014,
          dx ? s.width - 0.08 : 0.042,
          steel ? M.yellow : M.pale,
        );
      }
    }
    for (const side of [-1, 1]) {
      const ux = nx * side * (s.width / 2 - 0.05),
        vz = nz * side * (s.width / 2 - 0.05);
      const ax = s.start.u + ux,
        az = s.start.v + vz,
        bx = s.end.u + ux,
        bz = s.end.v + vz;
      f.beam(
        ax,
        bottom - 0.13,
        az,
        bx,
        top - 0.13,
        bz,
        timber ? 0.15 : 0.1,
        timber ? M.wood : M.ink,
      );
      for (let k = 0, n = Math.ceil(length / 1.9); k <= n; k++) {
        const t = k / n;
        f.box(
          ax + dx * t,
          bottom + (top - bottom) * t + 0.43,
          az + dz * t,
          0.065,
          0.86,
          0.065,
          rail,
        );
      }
      f.bar(ax, bottom + 0.87, az, bx, top + 0.87, bz, 0.076, rail);
    }
  }
}
function partition(f, w, y, M) {
  const dx = w.u1 - w.u0,
    dz = w.v1 - w.v0,
    L = Math.hypot(dx, dz);
  const h = w.height,
    style = w.style;
  const trim =
    style === "timber"
      ? M.wood
      : style === "lab"
        ? M.pale
        : style === "rail"
          ? M.yellow
          : M.ink;
  function strip(a, b, cy, height, depth, mat) {
    const t = (a + b) / 2;
    f.box(
      w.u0 + dx * t,
      y + cy,
      w.v0 + dz * t,
      dx ? L * (b - a) : depth,
      height,
      dx ? depth : L * (b - a),
      mat,
    );
  }
  const rail = ["rail", "cable", "gauge"].includes(style);
  if (rail) {
    strip(0, 1, h - 0.06, 0.1, 0.13, trim);
    strip(0, 1, 0.48, 0.052, 0.064, style === "cable" ? M.steel : trim);
    if (style === "gauge") {
      strip(0.05, 0.88, 0.47, 0.79, 0.11, M.pale);
      for (let j = 0; j < 10; j++)
        strip(
          0.1 + j * 0.075,
          0.122 + j * 0.075,
          0.51,
          0.34 - (j % 2) * 0.12,
          0.13,
          M.blue,
        );
    }
  } else {
    strip(
      0,
      1,
      0.4,
      0.8,
      0.15,
      style === "timber" ? M.siding : style === "lab" ? M.blue : M.sidingMetal,
    );
    strip(0, 1, h - 0.15, 0.3, 0.17, trim);
    if (style === "timber") {
      strip(0, 1, h * 0.52, h - 0.9, 0.13, M.timber);
      f.beam(w.u0, y + 0.85, w.v0, w.u1, y + h - 0.3, w.v1, 0.17, M.wood);
    } else if (style !== "mesh") {
      strip(0, 1, (h + 0.55) / 2, h - 0.98, 0.028, M.glass);
      strip(0, 1, h * 0.54, 0.06, 0.115, trim);
    } else {
      for (let k = 0, n = Math.ceil(L / 0.5); k < n; k++) {
        f.bar(
          w.u0 + (dx * k) / n,
          y + 0.8,
          w.v0 + (dz * k) / n,
          w.u0 + (dx * (k + 1)) / n,
          y + h - 0.25,
          w.v0 + (dz * (k + 1)) / n,
          0.026,
          M.wire,
        );
        f.bar(
          w.u0 + (dx * (k + 1)) / n,
          y + 0.8,
          w.v0 + (dz * (k + 1)) / n,
          w.u0 + (dx * k) / n,
          y + h - 0.25,
          w.v0 + (dz * k) / n,
          0.026,
          M.wire,
        );
      }
    }
  }
  for (let k = 0, n = Math.ceil(L / 1.75); k <= n; k++)
    f.box(
      w.u0 + (dx * k) / n,
      y + h / 2,
      w.v0 + (dz * k) / n,
      0.105,
      h,
      0.105,
      trim,
    );
}
function equipment(f, item, y, M) {
  const { type, u: x, v: z, w, d, h } = item;
  const box = (u, cy, v, width, height, depth, m, rx = 0, ry = 0, rz = 0) =>
    f.box(x + u, y + cy, z + v, width, height, depth, m, rx, ry, rz);
  const cyl = (u, cy, v, r, top, height, m, n = 12, rx = 0, rz = 0) =>
    f.cyl(x + u, y + cy, z + v, r, top, height, m, n, rx, 0, rz);
  function bench(surface) {
    box(0, 0.84, 0, w, 0.13, d, surface);
    for (const side of [-1, 1])
      box(side * (w / 2 - 0.17), 0.4, 0, 0.16, 0.8, d - 0.16, M.ink);
  }
  switch (type) {
    case "bilgePump": {
      box(0, 0.12, 0, w, 0.24, d, M.concrete);
      for (const k of [-1, 1]) {
        const u = k * w * 0.245;
        cyl(u, 0.8, -0.32, 0.54, 0.54, 1.33, M.blue, 16, Math.PI / 2);
        cyl(u, 0.8, 0.4, 0.45, 0.45, 0.26, M.steel, 16, Math.PI / 2);
        for (const t of [-0.84, -0.53, -0.22, 0.09])
          cyl(u, 0.8, t, 0.57, 0.57, 0.065, M.ink, 16, Math.PI / 2);
        cyl(u, 1.5, 0.67, 0.235, 0.235, 1.3, M.blue);
        cyl(u, 2.08, 0.67, 0.33, 0.33, 0.1, M.steel, 12);
        cyl(u, 2.24, 0.67, 0.19, 0.19, 0.25, M.red, 12);
        box(u, 0.33, -0.38, 0.9, 0.26, 1.6, M.ink);
      }
      f.bar(x - w * 0.38, y + 1.89, z + 0.67, x + w * 0.38, y + 1.89, z + 0.67, 0.29, M.blue);
      break;
    }
    case "valveBank":
      box(0, 0.12, 0, w, 0.24, d, M.deckPlate);
      f.bar(x - w * 0.44, y + 0.49, z, x + w * 0.44, y + 0.49, z, 0.4, M.blue);
      for (const k of [-0.33, 0, 0.33]) {
        cyl(w * k, 1.07, 0, 0.22, 0.22, 1.17, M.steel);
        cyl(w * k, 1.59, 0.1, 0.22, 0.22, 0.095, M.pale, 12, Math.PI / 2);
        box(w * k - 0.04, 1.6, 0.16, 0.022, 0.2, 0.014, M.dark, 0, 0, -0.48);
        f.shape("ring", x + w * k, y + 1.19, z + 0.26, 0.33, 0.33, 0.15, M.red);
        for (const angle of [0, Math.PI / 3, (2 * Math.PI) / 3])
          box(w * k, 1.19, 0.26, 0.04, 0.64, 0.045, M.red, 0, 0, angle);
      }
      break;
    case "linesPlan":
      bench(M.timber);
      box(0, 0.94, 0, w * 0.9, 0.065, d * 0.83, M.blue);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 8; j++) {
          const t = j / 8,
            q = (j + 1) / 8,
            contour = (a) => Math.sin(a * Math.PI) * d * 0.3 * side;
          f.beam(
            x + (t - 0.5) * w * 0.78,
            y + 0.986,
            z + contour(t),
            x + (q - 0.5) * w * 0.78,
            y + 0.986,
            z + contour(q),
            0.034,
            M.pale,
          );
        }
      }
      for (let j = -3; j <= 3; j++)
        box(j * w * 0.09, 0.987, 0, 0.018, 0.011, d * 0.57, M.pale);
      break;
    case "teaService":
      bench(M.timber);
      box(0, 0.95, 0, w * 0.67, 0.05, d * 0.52, M.dark);
      cyl(-w * 0.1, 1.09, 0, 0.17, 0.135, 0.21, M.terracotta);
      cyl(-w * 0.1, 1.22, 0, 0.12, 0.06, 0.05, M.wood);
      for (const k of [-1, 0, 1])
        cyl(w * 0.16, 1.032, d * 0.13 * k, 0.075, 0.087, 0.115, M.pale);
      break;
    case "teaCupboard":
      for (const k of [-1, 1]) box(k * w * 0.47, h / 2, 0, 0.1, h, d, M.wood);
      for (let j = 0; j < 3; j++) {
        const shelf = 0.16 + j * 0.62;
        box(0, shelf, 0, w, 0.1, d, M.timber);
        for (const k of [-0.28, 0, 0.28]) {
          cyl(k * w, shelf + 0.26, 0, 0.17, 0.13, 0.39, k ? M.pale : M.terracotta);
          cyl(k * w, shelf + 0.49, 0, 0.13, 0.08, 0.065, M.grain);
        }
      }
      break;
    case "guestBed":
      box(0, 0.29, 0, w, 0.3, d, M.wood);
      box(0, 0.51, 0, w - 0.08, 0.17, d - 0.08, M.pale);
      box(0, 0.64, d * 0.17, w - 0.13, 0.13, d * 0.56, M.blue);
      box(0, 0.68, -d * 0.29, w * 0.74, 0.17, d * 0.18, M.pale);
      box(0, 0.69, -d * 0.47, w, 0.99, 0.11, M.timber);
      for (const k of [-1, 1]) box(k * w * 0.44, 0.63, -d * 0.47, 0.1, 1.26, 0.13, M.wood);
      break;
    case "citymodel":
      bench(M.terrazzo);
      box(0, 0.95, 0, w * 0.91, 0.14, d * 0.9, M.blue);
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 5; col++) {
          const height = 0.17 + ((row * 7 + col * 3) % 5) * 0.12;
          box(
            ((col - 2) * w) / 5.7,
            1.02 + height / 2,
            ((row - 1) * d) / 3.7,
            w / 9,
            height,
            d / 6,
            M.pale,
          );
        }
      break;
    case "clockwork":
      box(0, 0.14, 0, w, 0.28, d, M.wood);
      for (const k of [-1, 1]) box(k * w * 0.4, 0.98, 0, 0.14, 1.83, d * 0.72, M.ink);
      for (const [u, v, r] of [
        [-0.44, 0.16, 0.64],
        [0.53, 0.04, 0.37],
      ]) {
        f.shape("ring", x + u, y + 1.15, z + v, r, r, 0.72 * r, M.rust);
        for (let j = 0; j < 4; j++) {
          const angle = (j * Math.PI) / 4;
          box(u, 1.15, v, 0.058, 1.9 * r, 0.07, M.grain, 0, 0, angle);
        }
      }
      break;
    case "ledger":
    case "council":
      bench(M.timber);
      for (const k of [-0.28, 0, 0.28]) {
        box(k * w, 0.94, d * 0.12, w * 0.12, 0.075, d * 0.34, M.grain, 0, k * 0.34);
        if (type === "council") box(k * w, 1.05, -d * 0.21, w * 0.12, 0.26, 0.055, M.ink, -0.2);
      }
      if (type === "ledger") box(w * 0.3, 1.17, 0, w * 0.18, 0.53, d * 0.42, M.rust);
      break;
    case "archives":
      for (const k of [-0.46, 0.46]) box(k * w, h / 2, 0, 0.12, h, d, M.wood);
      for (let tier = 0; tier < 3; tier++) {
        const shelf = 0.11 + (tier * h) / 3;
        box(0, shelf, 0, w, 0.1, d, M.timber);
        for (let j = 0; j < 6; j++) {
          const height = h * (0.18 + 0.03 * ((j + tier) % 3));
          box(
            ((j - 2.5) * w) / 7,
            shelf + height / 2 + 0.055,
            0,
            w / 8.2,
            height,
            d * 0.77,
            [M.blue, M.grain, M.rust][(j + tier) % 3],
          );
        }
      }
      break;
    case "textiles":
      bench(M.wood);
      for (let j = 0; j < 4; j++) {
        const depth = ((j - 1.5) * d) / 4.9;
        cyl(
          0,
          1.12,
          depth,
          0.16,
          0.16,
          w * 0.93,
          [M.rust, M.blue, M.grain, M.pale][j],
          12,
          0,
          Math.PI / 2,
        );
      }
      break;
    case "routeboard":
      for (const k of [-0.4, 0.4]) box(w * k, 0.71, 0, 0.1, 1.42, d * 0.54, M.steel);
      box(0, 1.49, 0, w, 1.2, d * 0.55, M.ink);
      for (const [row, tint] of [
        [0.18, M.yellow],
        [-0.15, M.blue],
      ]) {
        box(0, 1.49 + row, d * 0.295, w * 0.87, 0.044, 0.035, tint);
        for (let j = -2; j <= 2; j++)
          box(j * w * 0.17, 1.49 + row, d * 0.319, 0.079, 0.128, 0.045, M.pale);
      }
      break;
    case "simcab":
      box(0, 0.22, 0, w, 0.44, d, M.ink);
      box(0, 0.92, -d * 0.28, w * 0.96, 0.97, d * 0.34, M.blue);
      box(0, 1.35, -d * 0.22, w * 0.94, 0.14, d * 0.51, M.steel, -0.15);
      for (const k of [-0.31, 0.1])
        box(k * w, 1.49, -d * 0.22, w * 0.18, 0.065, d * 0.13, M.instrument);
      cyl(w * 0.36, 1.52, -d * 0.19, 0.055, 0.055, 0.33, M.ink);
      box(0, 0.61, d * 0.21, w * 0.32, 0.15, d * 0.36, M.wood);
      box(0, 0.89, d * 0.36, w * 0.32, 0.52, 0.13, M.wood);
      break;
    case "tickets":
      box(0, 0.48, 0, w - 0.22, 0.93, d - 0.12, M.blue);
      box(0, 1.01, 0, w, 0.13, d, M.timber);
      for (const x of [-0.32, 0.32]) {
        box(w * x, 1.56, -0.18, 0.055, 0.99, 0.055, M.steel);
        box(w * x + 0.17, 1.23, 0.09, 0.37, 0.25, 0.16, M.ink);
      }
      box(0, 1.77, -0.18, w - 0.11, 0.51, 0.032, M.glass);
      break;
    case "seating":
      box(0, 0.4, 0, w - 0.18, 0.13, 0.24, M.steel);
      for (const x of [-0.42, 0.42])
        box(w * x, 0.21, 0, 0.12, 0.42, d * 0.85, M.ink);
      for (let k = 0; k < 3; k++) {
        const u = (k - 1) * w * 0.31;
        box(u, 0.55, 0.06, w * 0.26, 0.12, d * 0.68, M.blue);
        box(u, 0.8, -d * 0.29, w * 0.26, 0.56, 0.11, M.blue, -0.1);
      }
      break;
    case "sacks":
    case "pallets":
      for (const side of [-1, 0, 1])
        box(side * w * 0.36, 0.1, 0, w * 0.13, 0.18, d, M.wood);
      box(0, 0.21, 0, w, 0.08, d, M.timber);
      if (type === "sacks") {
        for (let layer = 0; layer < 3; layer++)
          for (let j = 0; j < 2; j++)
            f.shape(
              "dome",
              x + (j - 0.5) * w * 0.43,
              y + 0.36 + 0.24 * layer,
              z,
              w * 0.25,
              0.18,
              d * (0.45 - layer * 0.035),
              M.grain,
              0,
              layer * 0.13,
            );
      } else {
        for (let j = 0; j < 2; j++) {
          const u = (j - 0.5) * w * 0.47;
          box(u, 0.8, 0, w * 0.44, 1.1, d * 0.9, j ? M.wood : M.timber);
          for (const v of [-0.27, 0.27])
            box(u, 0.8, v * d, w * 0.445, 1.12, 0.045, M.ink);
        }
      }
      break;
    case "hopper":
      for (const k of [-1, 1])
        for (const j of [-1, 1])
          box(k * w * 0.37, 0.67, j * d * 0.32, 0.12, 1.31, 0.12, M.rust);
      cyl(0, 1.19, 0, 0.16, 0.88, 0.93, M.steel, 4);
      box(0, 1.99, 0, w, 0.72, d, M.sidingMetal);
      box(0, 2.37, 0, w + 0.04, 0.065, d + 0.03, M.rust);
      break;
    case "winch":
    case "pump":
      box(0, 0.14, 0, w, 0.25, d, M.concrete);
      if (type === "winch") {
        cyl(0, 0.72, 0, 0.32, 0.32, w * 0.64, M.rust, 16, 0, Math.PI / 2);
        for (const k of [-1, 1]) {
          cyl(
            k * w * 0.33,
            0.72,
            0,
            0.45,
            0.45,
            0.1,
            M.yellow,
            16,
            0,
            Math.PI / 2,
          );
          box(k * w * 0.42, 0.48, 0, 0.17, 0.56, d * 0.85, M.ink);
        }
        for (let k = -2; k <= 2; k++)
          cyl(
            k * w * 0.1,
            0.72,
            0,
            0.34,
            0.34,
            0.055,
            M.wire,
            16,
            0,
            Math.PI / 2,
          );
      } else {
        cyl(0, 0.64, 0, 0.37, 0.37, w * 0.74, M.blue, 14, 0, Math.PI / 2);
        for (const k of [-1, 1]) {
          cyl(k * w * 0.42, 0.8, 0, 0.19, 0.19, 0.95, M.steel);
          cyl(k * w * 0.42, 1.32, 0, 0.25, 0.25, 0.12, M.rust);
        }
      }
      break;
    case "sorter":
      bench(M.ink);
      for (let k = 0; k < 8; k++)
        cyl(
          ((k - 3.5) * w) / 8,
          0.98,
          0,
          0.085,
          0.085,
          d * 0.88,
          M.steel,
          8,
          Math.PI / 2,
        );
      for (const j of [-1, 1])
        box(0, 1.09, j * d * 0.48, w, 0.23, 0.075, M.yellow);
      break;
    case "specimens":
    case "optics":
    case "console":
    case "fieldbench":
      bench(type === "fieldbench" ? M.timber : M.pale);
      if (type === "specimens") {
        for (const k of [-1, 0, 1]) {
          const u = k * w * 0.27;
          cyl(u, 1.25, 0, 0.22, 0.22, 0.69, M.glass, 12);
          cyl(u, 1.2, 0, 0.095, 0.06, 0.46, k ? M.grain : M.rust, 8);
          cyl(u, 1.62, 0, 0.22, 0.22, 0.065, M.steel, 12);
        }
      } else if (type === "console") {
        for (const k of [-1, 1]) {
          box(k * w * 0.24, 1.18, -0.11, w * 0.41, 0.48, 0.13, M.ink);
          box(k * w * 0.24, 1.19, -0.034, w * 0.35, 0.37, 0.026, M.instrument);
        }
      } else if (type === "optics") {
        cyl(0, 1.12, 0, 0.11, 0.11, 0.43, M.ink);
        cyl(0, 1.43, 0, 0.17, 0.21, w * 0.62, M.pale, 16, 0, -1.15);
        cyl(w * 0.29, 1.56, 0, 0.2, 0.2, 0.13, M.blue, 16, 0, -1.15);
      } else box(-w * 0.12, 0.94, 0.09, w * 0.62, 0.045, d * 0.58, M.grain);
      break;
    case "tools":
      box(0, 0.78, -d * 0.3, w, 1.56, 0.14, M.timber);
      for (const k of [-1, 0, 1]) {
        box(
          k * w * 0.29,
          0.86,
          -d * 0.16,
          0.055,
          1.16,
          0.06,
          M.wood,
          0,
          0,
          k * 0.09,
        );
        box(k * w * 0.29 + 0.04, 1.31, -d * 0.12, 0.25, 0.18, 0.075, M.steel);
      }
      break;
    case "alidade":
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3;
        f.beam(
          x + 0.4 * Math.cos(a),
          y,
          z + 0.4 * Math.sin(a),
          x,
          y + 0.98,
          z,
          0.08,
          M.wood,
        );
      }
      cyl(0, 1.04, 0, 0.31, 0.31, 0.11, M.rust);
      cyl(0, 1.19, 0, 0.08, 0.11, 0.78, M.blue, 12, 0, Math.PI / 2);
      break;
  }
}
export function drawLandmarkRoom(f, b, index, M) {
  const level = b.layout.levels[index],
    y = index * b.rise;
  for (const wall of level.walls) partition(f, wall, y, M);
  for (const item of level.fixtures) equipment(f, item, y, M);
  // On the rear face, this sign is visible from the main entrance.
  const sign = M.sign(level.name, index + 1 + "F");
  if (sign) {
    const x = b.w * 0.2,
      z = -b.d / 2 + 0.19;
    f.box(x, y + b.rise - 0.6, z, 2.58, 0.71, 0.1, M.ink);
    f.pane(x, y + b.rise - 0.6, z + 0.065, 2.48, 0.65, sign);
  }
}
