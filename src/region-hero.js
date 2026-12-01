import { drawLandmarkDeck, drawLandmarkRoom } from "./landmark-interiors.js";
import { fitTradeCorner } from "./region-interiors.js";
const PI = Math.PI,
  HALF = PI / 2;
function label(f, M, x, y, z, w, top, bottom, tint) {
  f.box(x, y, z, w + 0.12, w * 0.266 + 0.08, 0.13, M.ink);
  f.pane(x, y, z + 0.08, w, w * 0.266, M.sign(top, bottom, tint));
}
function rail(f, M, ax, az, bx, bz, y) {
  const l = Math.hypot(bx - ax, bz - az),
    n = Math.ceil(l / 1.84);
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = ax + (bx - ax) * t,
      z = az + (bz - az) * t;
    f.box(x, y + 0.43, z, 0.083, 0.86, 0.087, M.ink);
  }
  for (const h of [0.46, 0.88])
    f.bar(ax, y + h, az, bx, y + h, bz, 0.049, M.steel);
}
function fascia(f, M, id, u, z, width, level, rise, front = false) {
  if (id === "shipyard") {
    const cab = level >= rise * 3,
      sill = cab ? 0.65 : 1.33;
    const bays = Math.max(1, Math.round(width / (cab ? 2.59 : 3.74)));
    const span = width / bays,
      side = Math.sign(z);
    const wall = level === 0 ? M.concrete : M.sidingMetal;
    f.box(u, level + sill / 2, z, width, sill, 0.29, wall);
    f.box(u, level + rise - 0.18, z, width, 0.36, cab ? 0.51 : 0.32, M.blue);
    for (let i = 0; i < bays; i++) {
      const x = u - width / 2 + (i + 0.5) * span,
        glassWidth = span * (cab ? 0.86 : 0.65);
      const windowH = rise - sill - 0.36,
        center = level + sill + windowH / 2;
      // The window occupies the wall bay. Masonry piers leave a real view in both directions.
      const pier = (span - glassWidth) / 2;
      for (const k of [-1, 1])
        f.box(x + (k * (span - pier)) / 2, center, z, pier, windowH, 0.24, wall);
      f.box(x, center, z, glassWidth, windowH, 0.045, M.glass);
      if (cab) f.box(x, center, z, 0.054, windowH, 0.1, M.steel);
      else f.box(x, center + 0.19, z, glassWidth, 0.071, 0.115, M.blue);
      f.box(x, level + sill - 0.04, z + side * 0.11, glassWidth + 0.13, 0.11, 0.42, M.steel);
      f.box(x - span / 2 + 0.08, level + rise / 2, z + side * 0.13, 0.12, rise, 0.25, M.rust);
    }
    return;
  }
  if (id === "hillside") {
    const side = Math.sign(z);
    const bays = Math.max(1, Math.round(width / 3.27)),
      span = width / bays;
    const sill = level ? 0.73 : 1.06,
      shoulder = rise - 0.49;
    f.box(u, level + sill / 2, z, width, sill, 0.3, level ? M.timber : M.cobble);
    f.box(u, level + rise - 0.23, z, width, 0.46, 0.3, M.plaster);
    f.box(u, level + rise - 0.05, z + side * 0.09, width + 0.06, 0.16, 0.44, M.wood);
    for (let i = 0; i < bays; i++) {
      const x = u - width / 2 + (i + 0.5) * span,
        pier = span * 0.265;
      for (const k of [-1, 1]) {
        f.box(
          x + (k * (span - pier)) / 2,
          level + (sill + shoulder) / 2,
          z,
          pier,
          shoulder - sill,
          0.28,
          M.plaster,
        );
        f.box(
          x + k * span * 0.24,
          level + (sill + shoulder) / 2,
          z + side * 0.09,
          0.091,
          shoulder - sill,
          0.17,
          M.wood,
        );
      }
      f.box(
        x,
        level + (sill + shoulder) / 2,
        z,
        span * 0.48,
        shoulder - sill,
        0.055,
        M.glass,
      );
      for (const k of [-1, 0, 1])
        f.box(
          x + k * span * 0.11,
          level + (sill + shoulder) / 2,
          z + side * 0.11,
          0.046,
          shoulder - sill,
          0.09,
          M.wood,
        );
      f.box(x, level + shoulder - 0.4, z + side * 0.11, span * 0.48, 0.057, 0.11, M.wood);
      f.box(x, level + sill - 0.02, z + side * 0.09, span * 0.63, 0.105, 0.39, M.timber);
      f.box(x - span / 2 + 0.07, level + rise / 2, z, 0.18, rise, 0.36, M.wood);
      if (level)
        for (const k of [-1, 1]) {
          f.box(
            x + k * span * 0.32,
            level + (sill + shoulder) / 2,
            z + side * 0.2,
            span * 0.14,
            shoulder - sill,
            0.1,
            M.siding,
          );
          for (const dy of [0.12, 0.72, 1.32])
            f.box(
              x + k * span * 0.32,
              level + sill + dy,
              z + side * 0.26,
              span * 0.16,
              0.082,
              0.06,
              M.wood,
            );
        }
    }
    return;
  }
  if (id === "downtown") {
    const bays = Math.max(1, Math.round(width / 2.78)),
      span = width / bays;
    f.box(u, level + 0.38, z, width, 0.76, 0.25, M.terrazzo);
    f.box(u, level + rise - 0.15, z, width, 0.3, 0.31, M.steel);
    for (let i = 0; i < bays; i++) {
      const x = u - width / 2 + (i + 0.5) * span;
      f.box(x, level + (rise + 0.48) / 2, z, span - 0.12, rise - 1.02, 0.058, M.glass);
      f.box(x - span / 2 + 0.06, level + rise / 2, z, 0.15, rise, 0.37, M.pale);
      f.box(x, level + rise * 0.68, z, span, 0.064, 0.14, M.steel);
    }
    return;
  }
  if (id === "oldtown") {
    const bays = Math.max(1, Math.round(width / 3.1)),
      span = width / bays;
    f.box(u, level + 0.42, z, width, 0.84, 0.3, M.brick);
    f.box(u, level + rise - 0.23, z, width, 0.46, 0.32, M.brick);
    for (let i = 0; i < bays; i++) {
      const x = u - width / 2 + (i + 0.5) * span,
        edge = span * 0.39,
        sign = Math.sign(z) || 1;
      for (const k of [-1, 1]) {
        f.box(
          x + k * (span / 2 - 0.15),
          level + rise * 0.51,
          z,
          0.31,
          rise - 0.75,
          0.28,
          M.brick,
        );
        f.box(
          x + k * edge,
          level + rise * 0.53,
          z + sign * 0.17,
          0.085,
          rise * 0.56,
          0.1,
          M.wood,
        );
      }
      f.box(x, level + rise * 0.52, z, span * 0.76, rise * 0.56, 0.055, M.glass);
      f.box(x, level + rise * 0.53, z + sign * 0.17, 0.075, rise * 0.56, 0.085, M.wood);
      f.box(x, level + rise * 0.69, z + sign * 0.17, span * 0.77, 0.068, 0.09, M.wood);
      f.box(x, level + 0.86, z, span * 0.85, 0.14, 0.49, M.paving);
    }
    return;
  }
  if (id === "tramway") {
    const bays = Math.max(1, Math.round(width / 3.44)),
      span = width / bays;
    f.box(u, level + 0.54, z, width, 1.08, 0.3, M.brick);
    f.box(u, level + rise - 0.28, z, width, 0.56, 0.29, M.brick);
    for (let i = 0; i < bays; i++) {
      const x = u - width / 2 + (i + 0.5) * span;
      f.box(x, level + (rise + 0.52) / 2, z, span - 0.28, rise - 1.62, 0.048, M.glass);
      f.box(x - span / 2 + 0.12, level + rise / 2, z, 0.24, rise, 0.4, M.steel);
      for (const k of [-0.22, 0.22])
        f.box(x + k * span, level + (rise + 0.52) / 2, z, 0.055, rise - 1.55, 0.12, M.ink);
    }
    return;
  }
  const pal =
    id === "harbor"
      ? M.blue
      : id === "farm"
        ? M.rust
        : id === "research"
          ? M.pale
          : id === "freight"
            ? M.accent
            : M.ink;
  if (id === "forest" || id === "quarry" || id === "gorge") {
    const m = id === "forest" ? M.wood : id === "quarry" ? M.yellow : M.rust;
    f.box(u, level + 0.11, z, width, 0.23, 0.23, m);
    for (const y of [0.47, 0.94])
      f.bar(
        u - width / 2,
        level + y,
        z,
        u + width / 2,
        level + y,
        z,
        id === "forest" ? 0.072 : 0.048,
        m,
      );
    const n = Math.max(2, Math.ceil(width / 3));
    for (let i = 0; i <= n; i++)
      f.box(
        u - width / 2 + (i * width) / n,
        level + 0.49,
        z,
        0.1,
        0.98,
        0.1,
        m,
      );
    if (level === 0 && front)
      f.box(
        u,
        0.31,
        z,
        width,
        0.54,
        0.17,
        id === "forest" ? M.siding : M.sidingMetal,
      );
    return;
  }
  if (id === "farm") {
    const n = Math.max(1, Math.ceil(width / 2.32));
    f.box(u, level + 0.52, z, width, 1.03, 0.23, M.siding);
    f.box(u, level + rise - 0.47, z, width, 0.95, 0.23, M.siding);
    for (let i = 0; i < n; i++) {
      const x = u - width / 2 + ((i + 0.5) * width) / n,
        sz = width / n;
      if (i % 3 !== 1) {
        f.box(x, level + rise * 0.47, z, sz - 0.02, rise - 0.84, 0.2, M.siding);
        for (const k of [-1, 1])
          f.box(
            x + k * sz * 0.35,
            level + rise * 0.48,
            z + 0.13,
            0.07,
            rise - 0.44,
            0.065,
            M.wood,
          );
      } else {
        f.box(x, level + rise * 0.5, z, sz - 0.08, rise * 0.48, 0.04, M.glass);
        f.box(x, level + rise * 0.5, z, 0.095, rise * 0.52, 0.18, M.pale);
      }
    }
    return;
  }
  if (id === "safe" && level < 6.01) {
    f.box(u, level + 0.72, z, width, 1.44, 0.23, M.plaster);
    f.box(u, level + rise - 0.26, z, width, 0.52, 0.23, M.plaster);
  }
  f.box(u, level + 0.19, z, width, 0.37, 0.27, pal);
  f.box(u, level + 0.96, z, width, 0.095, 0.12, M.ink);
  const n = Math.max(2, Math.ceil(width / 2.1));
  for (let i = 0; i <= n; i++) {
    const x = u - width / 2 + (i / n) * width;
    f.box(x, level + rise * 0.5, z, 0.135, rise, 0.19, pal);
    if (
      front ||
      id === "research" ||
      id === "harbor" ||
      id === "safe" ||
      id === "farm"
    ) {
      if (i < n) {
        const len = width / n - 0.17;
        if (id === "freight" || id === "farm")
          f.box(
            x + (width / n) * 0.5,
            level + 0.64,
            z,
            len,
            0.56,
            0.19,
            id === "farm" ? M.siding : M.sidingMetal,
          );
        if (!["forest", "quarry", "gorge"].includes(id))
          f.box(
            x + (width / n) * 0.5,
            level + rise * 0.62,
            z,
            len,
            Math.max(0.57, rise * 0.48),
            0.028,
            M.glass,
          );
      }
    }
  }
  f.box(u, level + rise - 0.15, z, width, 0.28, 0.27, pal);
}
function diagonalBrace(f, M, axis, side, W, D, y, ry, wood) {
  const m = wood ? M.wood : M.accent,
    w = wood ? 0.23 : 0.18;
  if (axis === "z") {
    f.beam(-W + 0.26, y + 0.23, side * D, -0.12, y + ry - 0.17, side * D, w, m);
    f.beam(0.12, y + ry - 0.17, side * D, W - 0.26, y + 0.23, side * D, w, m);
  } else {
    f.beam(side * W, y + 0.23, -D + 0.28, side * W, y + ry - 0.14, -0.12, w, m);
    f.beam(side * W, y + ry - 0.14, 0.12, side * W, y + 0.23, D - 0.28, w, m);
  }
}
function stairsAndDecks(f, b, level, M) {
  const W = b.w / 2,
    D = b.d / 2,
    st = b.stairs,
    R = b.rise,
    y = level * R,
    cap = level === b.stories;
  const deck =
    b.style === "timber"
      ? M.timber
      : b.hero && b.label.includes("井架")
        ? M.ink
        : M.concrete;
  const u = (st.maxU + W) / 2,
    span = W - st.maxU;
  if (b.openDecks && !cap) {
    f.box(W - 0.675, y - 0.105, 0, 1.35, 0.21, b.d, deck);
    for (const sign of [-1, 1])
      f.box(
        (W - 1.35 + st.maxU) / 2,
        y - 0.105,
        sign * (D - 0.8),
        W - 1.35 - st.maxU,
        0.21,
        1.61,
        deck,
      );
  } else f.box(u, y - 0.105, 0, span, 0.21, b.d + 0.1, deck);
  const l = st.maxU + W,
    center = -W + l / 2;
  for (const sign of [-1, 1])
    f.box(center, y - 0.105, sign * (D - 0.8), l, 0.21, 1.61, deck);
  const left = level % 2 === 1,
    min = left ? st.minU : st.midU,
    max = left ? st.midU : st.maxU,
    x = (min + max) / 2,
    z0 = left ? st.front : st.rear,
    z1 = left ? st.rear : st.front;
  const pitch = Math.atan2(R, z0 - z1),
    n = 17,
    length = Math.abs(z0 - z1);
  f.box(
    x,
    y - R * 0.5 - 0.08,
    0,
    max - min,
    0.15,
    Math.hypot(length, R),
    M.ink,
    pitch,
  );
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      z = z0 + (z1 - z0) * t;
    f.box(
      x,
      y - R + (R * (i + 1)) / n - 0.064,
      z,
      max - min,
      0.128,
      length / n + 0.02,
      M.timber,
    );
    f.box(
      x,
      y - R + (R * (i + 1)) / n + 0.006,
      z - ((Math.sign(z1 - z0) * length) / n) * 0.4,
      max - min - 0.12,
      0.025,
      0.048,
      M.yellow,
    );
  }
  const ux = left ? min : max;
  for (let j = 0; j <= 4; j++) {
    const t = j / 4,
      z = z0 + (z1 - z0) * t;
    f.box(ux, y - R + t * R + 0.45, z, 0.068, 0.9, 0.069, M.ink);
  }
  f.bar(ux, y - R + 0.91, z0, ux, y + 0.91, z1, 0.046, M.steel);
  // Plates stop at the stairwell. Open landings connect both alternating flights.
  if (!cap) {
    for (const z of [st.rear + 0.18, st.front - 0.18])
      f.box(st.maxU + 0.17, y + 0.89, z, 0.08, 0.08, 0.42, M.yellow);
  }
}
function roomFit(f, M, map, b, index) {
  const y = index * b.rise,
    W = b.w / 2,
    D = b.d / 2;
  const x = W - 1.45,
    z = -D + 1.42;
  if (index === 0) {
    f.box(x, y + 0.93, z, 1.9, 0.17, 1.04, M.timber);
    for (const u of [-0.72, 0.72])
      for (const v of [-0.35, 0.35])
        f.box(x + u, y + 0.45, z + v, 0.11, 0.87, 0.11, M.ink);
    f.box(x + 0.03, y + 1.26, z - 0.13, 1.08, 0.54, 0.1, M.ink);
    f.box(x + 0.03, y + 1.27, z - 0.065, 0.91, 0.42, 0.032, M.instrument);
    for (const u of [-0.49, -0.26, -0.03, 0.2, 0.43])
      f.box(x + u, y + 1.035, z + 0.23, 0.16, 0.035, 0.19, M.pale);
    // Task bench, previous shift's manuals, articulated inspection lamp and tool rail.
    f.bar(
      x - 0.73,
      y + 0.99,
      z - 0.2,
      x - 0.73,
      y + 1.58,
      z - 0.2,
      0.033,
      M.steel,
    );
    f.bar(
      x - 0.73,
      y + 1.58,
      z - 0.2,
      x - 0.47,
      y + 1.73,
      z + 0.05,
      0.027,
      M.steel,
    );
    f.cyl(x - 0.45, y + 1.68, z + 0.06, 0.14, 0.075, 0.11, M.yellow);
    for (let i = 0; i < 3; i++)
      f.box(
        x + 0.57,
        y + 1.045 + i * 0.065,
        z + 0.15,
        0.43,
        0.051,
        0.32,
        i % 2 ? M.pale : M.accent,
        0,
        i * 0.08,
      );
    f.box(W - 0.59, 1.15, D - 1.03, 0.79, 2.29, 0.73, M.ink);
    for (const u of [-0.23, 0, 0.23])
      f.box(W - 0.59 + u, 1.91, D - 0.65, 0.085, 0.31, 0.035, M.steel);
  } else if (
    map.id === "research" ||
    map.id === "safe" ||
    map.id === "harbor" ||
    map.id === "gorge"
  ) {
    f.box(x - 0.57, y + 0.82, z, 3.0, 0.14, 1.05, M.pale);
    for (const u of [-1.77, 0.61])
      f.box(x + u, y + 0.4, z, 0.25, 0.78, 0.84, M.ink);
    for (const u of [-1.35, -0.31, 0.63]) {
      f.box(x + u, y + 1.24, z - 0.13, 0.82, 0.61, 0.16, M.ink);
      f.box(x + u, y + 1.26, z - 0.04, 0.69, 0.43, 0.036, M.instrument);
      f.box(x + u, y + 0.94, z + 0.25, 0.58, 0.052, 0.19, M.dark);
    }
    f.cyl(x - 0.62, y + 0.48, z + 1.11, 0.34, 0.34, 0.12, M.ink);
  } else {
    f.box(x, y + 1.16, z, 1.93, 2.3, 0.9, M.ink);
    for (const h of [0.18, 0.94, 1.71, 2.3])
      f.box(x, y + h, z + 0.1, 2.06, 0.095, 1.03, M.steel);
    for (const u of [-0.57, 0.18, 0.64])
      f.box(
        x + u,
        y + 1.29,
        z + 0.44,
        0.31,
        0.6,
        0.39,
        u > 0 ? M.rust : M.grain,
      );
  }
}
export function drawHero(batch, b, M, map) {
  const W = b.w / 2,
    D = b.d / 2,
    H = b.h,
    R = b.rise,
    id = map.id;
  const frame = (section, rot = b.rot) =>
    batch.frame(b.x, b.z, b.floor, rot, 1, b.parts?.[section] || b.id);
  const ground = frame(),
    lightSteel = id === "research" || id === "safe";
  const post =
    id === "farm" || id === "forest" || id === "hillside"
      ? M.wood
      : id === "quarry"
        ? M.yellow
        : lightSteel
          ? M.pale
          : M.ink;
  ground.box(0, -0.12, 0, b.w + 0.53, 0.31, b.d + 0.45, M.concrete);
  if (id === "farm" || id === "forest")
    ground.box(0, .035, 0, b.w-.30, .075, b.d-.30, M.timber);
  if (id === "shipyard" || id === "hillside")
    ground.box(0,.027,0,b.w-.28,.061,b.d-.28,id==="shipyard" ? M.deckPlate : M.cobble);
  for (const [u, v, k] of [
    [-W, D, "supportFL"],
    [W, D, "supportFR"],
    [-W, -D, "supportRL"],
    [W, -D, "supportRR"],
  ]) {
    const f = frame(k);
    f.box(u, H / 2, v, 0.41, H, 0.41, post);
    f.box(u, 0.39, v, 0.67, 0.74, 0.69, M.concrete);
    for (let i = 1; i < b.stories; i++)
      f.box(u, i * R, v, 0.58, 0.32, 0.59, M.steel);
  }
  const door = b.door.width;
  for (let i = 0; i < b.stories; i++) {
    const y = i * R,
      front = frame("front" + (i || "")),
      rear = frame("rear" + (i || ""));
    if (i === 0) {
      for (const k of [-1, 1]) {
        const width = W - door / 2,
          x = (k * (W + door / 2)) / 2;
        fascia(front, M, id, x, D, width, y, R, true);
      }
      front.box(
        0,
        (R + b.door.height) / 2,
        D,
        door,
        R - b.door.height,
        0.23,
        post,
      );
      for (const k of [-1, 1])
        front.box(
          k * (door / 2 + 0.04),
          1.18,
          D + 0.1,
          0.12,
          2.36,
          0.27,
          M.ink,
        );
    } else {
      fascia(front, M, id, 0, D, b.w, y, R);
      if (["forest", "quarry"].includes(id)) {
        diagonalBrace(front, M, "z", 1, W, D, y, R, id === "forest");
      }
      if (id === "freight") {
        const x = (i % 2 === 0 ? 1 : -1) * W * 0.49;
        front.box(
          x,
          y + R * 0.5,
          D,
          W - 0.5,
          R * 0.7,
          0.16,
          i % 2 === 0 ? M.blue : M.rust,
        );
        for (let j = -3; j <= 3; j++)
          front.box(
            x + j * 0.62,
            y + R * 0.5,
            D + 0.1,
            0.078,
            R * 0.64,
            0.09,
            M.ink,
          );
      }
    }
    fascia(rear, M, id, 0, -D, b.w, y, R);
    if (["forest", "quarry", "gorge"].includes(id))
      diagonalBrace(rear, M, "z", -1, W, D, y, R, id === "forest");
    for (const side of [-1, 1]) {
      const section = side < 0 ? "left" : "right",
        f = frame(section + (i || "")),
        lateral = frame(section + (i || ""), b.rot + HALF);
      fascia(lateral, M, id, 0, side * W, b.d, y, R);
      if (["forest", "quarry", "gorge", "freight", "farm"].includes(id))
        diagonalBrace(
          f,
          M,
          "x",
          side,
          W,
          D,
          y,
          R,
          id === "forest" || id === "farm",
        );
      if (id === "research") {
        for (let z = -D + 0.72; z < D - 0.25; z += 1.08)
          f.box(
            side * (W + 0.34),
            y + R * 0.51,
            z,
            0.77,
            R * 0.76,
            0.071,
            M.pale,
            0,
            side * 0.34,
          );
      }
    }
    const room = frame(i ? "floor" + i : undefined);
    const up = frame(i + 1 === b.stories ? "roof" : "floor" + (i + 1));
    if (b.layout) {
      drawLandmarkRoom(room, b, i, M);
      drawLandmarkDeck(up, b, i + 1, M);
    } else {
      roomFit(room, M, map, b, i);
      if (i === 0 || (!b.openDecks && i === 1)) fitTradeCorner(room, b, M, id, i);
      stairsAndDecks(up, b, i + 1, M);
    }
    for (const side of [-1, 1])
      up.box(side * (W + 0.07), y + R - 0.11, 0, 0.34, 0.4, b.d + 0.36, post);
    up.box(0, y + R - 0.11, D + 0.1, b.w + 0.54, 0.4, 0.34, post);
    up.box(0, y + R - 0.11, -D - 0.1, b.w + 0.54, 0.4, 0.34, post);
  }
  const roof = frame("roof");
  for (const z of [-D + 0.06, D - 0.06])
    rail(roof, M, -W + 0.09, z, W - 0.09, z, H);
  for (const x of [-W + 0.06, W - 0.06]) {
    if (x > 0 && id === "farm") {
      const cuts = [
        -D + 0.08,
        -D * 0.5 - 0.92,
        -D * 0.5 + 0.92,
        D * 0.48 - 0.92,
        D * 0.48 + 0.92,
        D - 0.08,
      ];
      for (let i = 0; i < cuts.length - 1; i += 2)
        rail(roof, M, x, cuts[i], x, cuts[i + 1], H);
    } else rail(roof, M, x, -D + 0.08, x, D - 0.08, H);
  }
  const front = frame("front");
  const codes = {
    shipyard: "EAST CAPE DOCK CONTROL",
    hillside: "SONGLING GUILD HALL",
    downtown: "CITY HALL",
    oldtown: "SOUTH QUAY GUILDHALL",
    tramway: "TRANSIT HOUSE",
    safe: "COASTAL LOOKOUT",
    harbor: "PASSENGER TERMINAL",
    farm: "GRAIN ELEVATOR",
    quarry: "MINE HEADFRAME",
    freight: "INTERMODAL TERMINAL",
    research: "COASTAL OBSERVATORY",
    gorge: "RIVER GAUGE STATION",
    forest: "FIRE LOOKOUT",
  };
  label(
    front,
    M,
    0,
    R - 0.18,
    D + 0.33,
    Math.min(b.w * 0.4, 5.45),
    b.label,
    codes[id],
  );
  if (!b.layout) label(ground, M, -W + 2.18, 1.98, D - 0.19, 1.2, "上楼", "STAIRS  ↑");
  for (const k of [-1, 1])
    front.box(
      k * (door * 0.5 + 0.35),
      2.19,
      D + 0.18,
      0.2,
      0.19,
      0.14,
      M.light,
    );
  const centerX = 1.28;
  if (id === "shipyard") {
    // The upper observation cab cantilevers beyond the working floors.
    for (let i = 3; i < b.stories; i++) {
      const y = i * R;
      for (const [section, z] of [
        ["front", D],
        ["rear", -D],
      ]) {
        const f = frame(section + i),
          sign = Math.sign(z);
        f.box(0, y + 0.24, z + sign * 0.27, b.w + 0.63, 0.47, 0.71, M.blue);
        f.box(0, y + 0.41, z + sign * 0.64, b.w + 0.34, 0.065, 0.07, M.pale);
        for (const k of [-0.39, -0.13, 0.13, 0.39])
          f.beam(
            k * b.w,
            y - 0.38,
            z + sign * 0.14,
            k * b.w,
            y + 0.1,
            z + sign * 0.66,
            0.12,
            M.steel,
          );
      }
    }
    for (const stack of b.layout.levels[b.stories].fixtures) {
      const { u, v, h } = stack;
      if (stack.type === "davit") {
        roof.box(u, H + 0.44, v, 2.23, 0.88, 2.13, M.concrete);
        roof.cyl(u, H + 1.08, v, 0.86, 0.81, 0.4, M.deckPlate, 16);
        roof.cyl(u, H + 2.8, v, 0.6, 0.52, 3.31, M.yellow, 16);
        roof.cyl(u, H + 4.52, v, 0.86, 0.84, 0.36, M.dark, 16);
        roof.box(u, H + 5.02, v, 2.02, 0.77, 1.65, M.yellow);
        // Tapered lattice jib, hoist line and counterweight on a roof-mounted kingpost.
        const x0 = u - 0.3,
          x1 = W + 1.75,
          z0 = v,
          z1 = D + 0.75;
        const chord = (t, side, upper) => [
          x0 + (x1 - x0) * t,
          H + 5.48 + 3.36 * t + (upper ? 1.17 - 0.65 * t : 0),
          z0 + (z1 - z0) * t + side * (0.62 - 0.33 * t),
        ];
        for (const side of [-1, 1]) {
          roof.beam(...chord(0, side, false), ...chord(1, side, false), 0.18, M.yellow);
          roof.beam(...chord(0, side, true), ...chord(1, side, true), 0.15, M.yellow);
          for (let n = 0; n < 8; n++) {
            const a = n / 8,
              c = (n + 1) / 8;
            roof.beam(
              ...chord(a, side, n % 2 === 0),
              ...chord(c, side, n % 2 !== 0),
              0.106,
              M.yellow,
            );
            if (side < 0)
              roof.beam(...chord(a, -1, true), ...chord(a, 1, true), 0.091, M.ink);
          }
        }
        roof.box(u - 1.55, H + 5.24, v - 0.66, 3.07, 0.34, 1.56, M.ink, 0, -0.31);
        roof.box(u - 2.55, H + 5.42, v - 1.04, 1.35, 0.84, 1.47, M.steel, 0, -0.31);
        roof.bar(x1, H + 8.86, z1, x1, H + 4.93, z1, 0.055, M.dark);
        roof.cyl(x1, H + 4.73, z1, 0.21, 0.15, 0.44, M.yellow, 12);
        roof.shape("ring", x1, H + 4.35, z1, 0.32, 0.32, 0.18, M.dark);
        continue;
      }
      roof.cyl(u, H + 0.26, v, 0.73, 0.66, 0.52, M.deckPlate, 16);
      roof.cyl(u, H + h / 2, v, 0.56, 0.47, h, M.rust, 16);
      for (const y of [0.78, h * 0.52, h - 0.14])
        roof.cyl(u, H + y, v, 0.59, 0.59, 0.088, M.ink, 16);
      roof.cyl(u, H + h - 0.37, v, 0.51, 0.49, 0.52, M.pale, 16);
      roof.cyl(u, H + h + 0.01, v, 0.49, 0.49, 0.065, M.dark, 16);
    }
    const stripe = frame("front1");
    label(stripe, M, W * 0.41, R + 1.13, D + 0.23, 2.19, "三号干坞", "DOCK 03", "#275b68");
    for (const k of [-1, 1]) {
      const x = k * (W - 0.8),
        f = frame("front");
      f.cyl(x, R * 0.49, D + 0.3, 0.17, 0.17, R * 0.98, M.blue, 12);
      for (const y of [0.38, 1.59, 2.9])
        f.cyl(x, y, D + 0.3, 0.212, 0.212, 0.09, M.steel, 12);
    }
  } else if (id === "hillside") {
    // Narrow tiled brows shade the timber windows without obstructing the doors.
    for (let i = 1; i < b.stories; i++) {
      const y = i * R;
      for (const [section, z] of [
        ["front", D],
        ["rear", -D],
      ]) {
        const f = frame(section + i),
          sign = Math.sign(z);
        f.box(0, y + 0.03, z + sign * 0.35, b.w + 0.48, 0.12, 0.96, M.roof, sign * 0.17);
        for (let x = -W + 0.72; x < W; x += 2.58)
          f.beam(x, y - 0.5, z + sign * 0.1, x, y - 0.04, z + sign * 0.63, 0.12, M.wood);
      }
    }
    const c = b.layout.canopy,
      x = c.u,
      z = c.v;
    const eave = H + c.eave,
      ridge = eave + c.pitchRise,
      half = c.w / 2;
    const angle = Math.atan2(c.pitchRise, half),
      slopeLength = Math.hypot(half, c.pitchRise);
    for (const post of b.layout.levels[b.stories].fixtures) {
      roof.box(post.u, H + post.h / 2, post.v, post.w, post.h, post.d, M.wood);
      roof.box(post.u, H + 0.19, post.v, 0.41, 0.38, 0.44, M.cobble);
    }
    for (const k of [-1, 1]) {
      roof.box(
        x + (k * half) / 2,
        (ridge + eave) / 2 - 0.074,
        z,
        slopeLength,
        0.15,
        c.d,
        M.roof,
        0,
        0,
        -k * angle,
      );
      roof.box(x + k * (half - 0.03), eave - 0.13, z, 0.22, 0.21, c.d + 0.18, M.wood);
      for (const end of [-1, 1]) {
        const edge = z + (end * c.d) / 2;
        roof.beam(x, ridge - 0.11, edge, x + k * half, eave - 0.11, edge, 0.21, M.wood);
      }
    }
    for (const section of [-6.03, 2.32, 6.03]) {
      roof.box(x, eave - 0.11, section, 2 * 4.88 + 0.28, 0.27, 0.22, M.timber);
      roof.box(
        x,
        eave + c.pitchRise / 2 - 0.15,
        section,
        0.2,
        c.pitchRise - 0.12,
        0.21,
        M.wood,
      );
      for (const side of [-1, 1]) {
        roof.beam(
          x + side * 4.88,
          eave - 0.12,
          section,
          x,
          ridge - 0.23,
          section,
          0.23,
          M.wood,
        );
        roof.beam(
          x + side * 2.51,
          eave - 0.12,
          section,
          x,
          eave + 2.22,
          section,
          0.13,
          M.wood,
        );
      }
    }
    for (const k of [-1, 1]) {
      const edge = z + (k * c.d) / 2;
      roof.shape(
        "gable",
        x,
        eave + 0.02,
        edge,
        c.w - 0.39,
        c.pitchRise - 0.22,
        0.075,
        M.plaster,
      );
      roof.box(
        x,
        eave + c.pitchRise * 0.44,
        edge + k * 0.069,
        0.15,
        c.pitchRise * 0.87,
        0.1,
        M.wood,
      );
      roof.box(x, eave + 0.25, edge + k * 0.069, c.w * 0.84, 0.13, 0.1, M.wood);
      roof.box(x, eave + 0.82, edge + k * 0.069, c.w * 0.7, 0.13, 0.1, M.wood);
    }
    roof.cyl(x, ridge + 0.03, z, 0.14, 0.14, c.d + 0.45, M.roof, 12, HALF);
    const f = frame("front");
    for (const k of [-1, 1]) {
      f.beam(k * 1.81, 2.72, D + 0.06, k * 1.81, 2.72, D + 0.63, 0.1, M.wood);
      f.cyl(k * 1.81, 2.42, D + 0.6, 0.23, 0.23, 0.42, M.terracotta, 12);
      f.cyl(k * 1.81, 2.62, D + 0.6, 0.18, 0.14, 0.07, M.wood, 12);
      f.cyl(k * 1.81, 2.19, D + 0.6, 0.17, 0.17, 0.06, M.wood, 12);
    }
  } else if (id === "downtown") {
    const x = 4.27,
      z = -2.94;
    roof.box(x, H + 1.4, z, 4.1, 2.8, 3.39, M.pale);
    roof.box(x, H + 3.14, z, 3.42, 0.84, 2.73, M.steel);
    roof.box(x, H + 3.77, z, 2.52, 0.46, 1.83, M.ink);
    roof.cyl(x, H + 6.12, z, 0.24, 0.085, 4.56, M.steel);
    roof.cyl(x, H + 8.48, z, 0.13, 0.1, 0.22, M.light);
    for (let i = 0; i < b.stories; i++) {
      const face = frame("front" + (i || "")),
        y = i * R;
      for (const u of [-W + 0.15, -W + 1.1, W - 1.1, W - 0.15])
        face.box(u, y + R / 2, D + 0.34, 0.23, R, 0.54, M.terrazzo);
      if (i === 0) {
        face.box(0, R - 0.04, D + 1.18, b.w * 0.65, 0.24, 2.54, M.steel);
        for (const k of [-1, 1])
          face.beam(
            k * W * 0.54,
            R + 0.82,
            D + 0.03,
            k * W * 0.54,
            R + 0.06,
            D + 2.27,
            0.074,
            M.steel,
          );
      }
    }
  } else if (id === "oldtown") {
    const x = 0.47,
      z = 1.88;
    roof.box(x, H + 3.13, z, 3.55, 6.26, 3.28, M.brick);
    roof.box(x, H + 5.51, z, 3.76, 0.15, 3.51, M.paving);
    for (const sign of [-1, 1]) {
      const side = z + sign * 1.68;
      roof.cyl(x, H + 4.33, side, 0.99, 0.99, 0.14, M.ink, 24, HALF);
      roof.cyl(x, H + 4.33, side + sign * 0.1, 0.87, 0.87, 0.07, M.pale, 24, HALF);
      roof.bar(
        x,
        H + 4.33,
        side + sign * 0.17,
        x + 0.54,
        H + 4.52,
        side + sign * 0.17,
        0.056,
        M.dark,
      );
      roof.bar(
        x,
        H + 4.33,
        side + sign * 0.17,
        x - 0.22,
        H + 4.77,
        side + sign * 0.17,
        0.064,
        M.dark,
      );
      for (let k = 0; k < 12; k++) {
        const a = (k * PI) / 6;
        roof.box(
          x + 0.73 * Math.sin(a),
          H + 4.33 + 0.73 * Math.cos(a),
          side + sign * 0.17,
          0.052,
          0.115,
          0.038,
          M.ink,
          0,
          0,
          -a,
        );
      }
    }
    roof.box(x, H + 6.31, z, 4.07, 0.19, 3.82, M.wood);
    roof.cyl(x, H + 7.28, z, 2.62, 0.54, 1.86, M.roof, 4, 0, PI / 4);
    roof.cyl(x, H + 8.7, z, 0.22, 0.042, 1.01, M.rust);
    for (const side of [-1, 1]) {
      const x = side * W * 0.62;
      for (let j = 0; j < 9; j++) {
        const a = Math.PI * j / 9, b = Math.PI * (j + 1) / 9;
        front.beam(x + 2.52 * Math.cos(a), 1.62 + 1.39 * Math.sin(a), D + 0.25,
          x + 2.52 * Math.cos(b), 1.62 + 1.39 * Math.sin(b), D + 0.25, 0.31, M.paving);
      }
      for (const edge of [-1, 1])
        front.box(x + edge * 2.52, 0.81, D + 0.25, 0.32, 1.62, 0.35, M.paving);
    }
    for (let i = 1; i < b.stories; i++) {
      const floor = frame("front" + i),
        y = i * R;
      floor.box(0, y - 0.05, D + 0.55, b.w + 0.52, 0.17, 1.35, M.paving);
      for (const k of [-1, 1])
        floor.box(k * (W - 1.98), y + 0.46, D + 1.11, 3.43, 0.87, 0.12, M.wood);
    }
  } else if (id === "tramway") {
    // Open trusses recall the station sheds. The terrace stays exposed between the steel members.
    for (const v of [-D + 0.27, 0, D - 0.27]) {
      for (const k of [-1, 1]) {
        roof.box(k * (W - 0.21), H + 1.28, v, 0.18, 2.56, 0.23, M.steel);
        roof.beam(k * (W - 0.21), H + 2.56, v, -2.51, H + 4.28, v, 0.16, M.steel);
      }
      roof.beam(-W + 0.25, H + 2.54, v, W - 0.25, H + 2.54, v, 0.14, M.ink);
    }
    for (const [u, height] of [
      [-W + 0.21, 2.56],
      [-2.51, 4.28],
      [W - 0.21, 2.56],
    ]) {
      roof.box(u, H + height, 0, 0.18, 0.22, b.d + 0.25, M.steel);
    }
    const spring = 1.88 * R, span = 0.73 * W, lift = 0.88 * R;
    for (const side of [-1, 1]) {
      for (let level = 0; level < 2; level++)
        frame("front" + (level || "")).box(side * span, (level + 0.5) * R, D + 0.27,
          0.43, R, 0.51, M.paving);
    }
    for (let j = 0; j < 18; j++) {
      const a = Math.PI * j / 18, c = Math.PI * (j + 1) / 18;
      const y = spring + lift * Math.sin((a + c) / 2);
      frame("front" + Math.floor(y / R)).beam(span * Math.cos(a), spring + lift * Math.sin(a),
        D + 0.32, span * Math.cos(c), spring + lift * Math.sin(c), D + 0.32, 0.42, M.paving);
    }
    front.box(0, R + 0.06, D + 1.32, b.w + 0.27, 0.21, 2.7, M.roof);
    front.box(0, R + 0.05, D + 2.64, b.w + 0.29, 0.21, 0.12, M.yellow);
  } else if (id === "safe") {
    // A flared, striped masonry lantern rises above the public observation gallery.
    const z = 1.15,
      x = 0.38,
      r = 2.22;
    roof.cyl(x, H + 1.47, z, r, r * 0.83, 2.94, M.plaster, 22);
    roof.cyl(x, H + 3.56, z, r * 0.84, r * 0.75, 1.33, M.red, 22);
    roof.cyl(x, H + 4.44, z, r * 0.76, r * 0.71, 0.57, M.plaster, 22);
    roof.cyl(x, H + 4.81, z, 2.05, 2.05, 0.2, M.ink, 22);
    roof.cyl(x, H + 5.86, z, 1.4, 1.4, 1.95, M.glass, 14);
    roof.cyl(x, H + 5.84, z, 0.57, 0.57, 0.96, M.light, 16);
    for (let i = 0; i < 14; i++) {
      const a = (i * 2 * PI) / 14;
      roof.bar(
        x + Math.sin(a) * 1.48,
        H + 4.94,
        z + Math.cos(a) * 1.48,
        x + Math.sin(a) * 1.48,
        H + 6.84,
        z + Math.cos(a) * 1.48,
        0.061,
        M.ink,
      );
    }
    roof.cyl(x, H + 7.48, z, 1.91, 0, 1.36, M.red, 14);
    roof.bar(x, H + 8.12, z, x, H + 9.18, z, 0.066, M.steel);
    for (let i = 0; i < b.stories; i++)
      front.box(
        0,
        i * R + 0.35,
        D + 0.12,
        b.w,
        0.39,
        0.14,
        i % 2 ? M.red : M.pale,
      );
  } else if (id === "farm") {
    for (const z of [-D * 0.5, D * 0.48]) {
      const silo = frame(z < 0 ? "siloNorth" : "siloSouth");
      const x = W + 2.05,
        r = 1.78;
      silo.cyl(x, H * 0.46, z, r, r, H * 0.92, M.steel, 22);
      silo.cyl(x, H * 0.955, z, r * 1.05, 0.28, H * 0.09, M.roof, 22);
      for (let h = 0.58; h < H - 0.58; h += 0.68)
        silo.cyl(x, h, z, r * 1.017, r * 1.017, 0.079, M.pale, 22);
      roof.box(W + 1.6, H - 0.075, z, 3.5, 0.15, 1.46, M.steel);
      silo.cyl(x, H - 0.07, z, 1.36, 1.36, 0.14, M.steel, 18);
      for (const v of [-0.7, 0.7])
        rail(roof, M, W + 0.05, z + v, W + 3.39, z + v, H);
    }
    for (const z of [-D - 0.06, D + 0.06]) {
      roof.shape("gable", 0, H + 0.12, z, b.w + 0.22, 4.32, 0.23, M.siding);
      for (const k of [-1, 1]) {
        roof.beam(
          k * W,
          H + 0.2,
          z + 0.16,
          0,
          H + 4.39,
          z + 0.16,
          0.15,
          M.pale,
        );
        roof.beam(
          k * W * 0.73,
          H + 0.27,
          z + 0.16,
          0,
          H + 2.51,
          z + 0.16,
          0.12,
          M.pale,
        );
      }
      roof.box(0, H + 0.17, z + 0.17, b.w + 0.26, 0.17, 0.14, M.pale);
    }
    // Broad eaves and raised ridge replicate a monitor barn while the terrace stays open to the silos.
    for (const k of [-1, 1]) {
      const angle = Math.atan2(4.35, W + 0.33);
      roof.box(
        (k * (W + 0.33)) / 2,
        H + 2.23,
        -D * 0.64,
        Math.hypot(W + 0.33, 4.35),
        0.18,
        b.d * 0.4 + 1.06,
        M.roof,
        0,
        0,
        -k * angle,
      );
      roof.box(
        (k * (W + 0.33)) / 2,
        H + 2.23,
        D * 0.92,
        Math.hypot(W + 0.33, 4.35),
        0.18,
        b.d * 0.13 + 1.12,
        M.roof,
        0,
        0,
        -k * angle,
      );
    }
    roof.cyl(W * 0.47, H + 1.28, D * 0.22, 0.22, 0.22, 2.53, M.ink);
    roof.box(W * 0.47, H + 2.49, D * 0.22, 0.69, 0.14, 0.69, M.pale);
  } else if (id === "quarry") {
    for (const x of [-2.2, 2.2]) {
      roof.beam(x - 1.42, H, -2.02, x, H + 5.0, 0, 0.35, M.yellow);
      roof.beam(x + 1.42, H, 2.02, x, H + 5.0, 0, 0.35, M.yellow);
    }
    roof.bar(-2.56, H + 5.07, 0, 2.56, H + 5.07, 0, 0.225, M.steel);
    for (const x of [-1.5, 1.5]) {
      roof.shape("ring", x, H + 5.13, 0, 1.65, 1.65, 0.67, M.rust, 0, HALF);
      for (let j = 0; j < 8; j++) {
        const a = (j * PI) / 4;
        roof.bar(
          x,
          H + 5.13,
          0,
          x,
          H + 5.13 + Math.sin(a) * 1.56,
          Math.cos(a) * 1.56,
          0.055,
          M.steel,
        );
      }
    }
  } else if (id === "research") {
    roof.cyl(-3.85, H + 1.19, 2.05, 2.60, 2.38, 2.38, M.plaster, 24);
    roof.shape("dome", -3.85, H + 3.65, 2.05, 2.60, 2.60, 2.60, M.pale);
    roof.shape("dome", -3.85, H + 3.65, 2.05, 2.63, 2.63, 2.63, M.wire);
    roof.cyl(W - 1.18, H + 1.6, D - 1.34, 0.071, 0.071, 3.17, M.steel);
    roof.box(W - 1.18, H + 2.91, D - 1.34, 0.9, 0.077, 0.075, M.steel);
  } else if (id === "forest") {
    for (const v of [D - 0.46, -D + 0.46]) {
      roof.box(0, H + 0.57, v, b.w - 0.73, 1.14, 0.22, M.siding);
      for (let u = -W + 0.45; u <= W - 0.3; u += 1.4) {
        roof.box(u, H + 1.92, v, 0.14, 1.57, 0.16, M.pale);
        roof.box(u + 0.56, H + 1.96, v, 1.01, 1.48, 0.037, M.glass);
      }
    }
    for (const x of [-W + 0.44, W - 0.44])
      roof.box(x, H + 0.58, 0, 0.22, 1.16, b.d - 0.88, M.siding);
    for (const x of [-W + 0.44, W - 0.44])
      for (const z of [-D + 0.45, D - 0.45])
        roof.box(x, H + 1.58, z, 0.25, 3.16, 0.25, M.wood);
    for (const k of [-1, 1])
      roof.box(
        k * (W + 0.45) * 0.5,
        H + 3.85,
        0,
        Math.hypot(W + 0.45, 1.5),
        0.19,
        b.d + 1.04,
        M.roof,
        0,
        0,
        -k * Math.atan2(1.5, W + 0.45),
      );
    roof.box(0, H + 4.64, 0, 0.26, 0.13, b.d + 1.13, M.steel);
  } else if (id === "harbor" || id === "gorge") {
    if (id === "harbor") {
      const front = frame("front1");
      const z = D + 1.12,
        x = -W + 2.25;
      front.cyl(x, R + 1.93, z, 0.91, 0.91, 0.21, M.ink, 24, HALF);
      front.cyl(x, R + 1.93, z + 0.13, 0.8, 0.8, 0.055, M.pale, 24, HALF);
      front.bar(
        x,
        R + 1.93,
        z + 0.17,
        x - 0.37,
        R + 2.27,
        z + 0.17,
        0.044,
        M.dark,
      );
      front.bar(
        x,
        R + 1.93,
        z + 0.17,
        x + 0.44,
        R + 2.22,
        z + 0.17,
        0.038,
        M.dark,
      );
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        front.box(
          x + Math.sin(a) * 0.65,
          R + 1.93 + Math.cos(a) * 0.65,
          z + 0.18,
          0.052,
          0.11,
          0.04,
          M.ink,
          0,
          0,
          -a,
        );
      }
      for (let i = 0; i < b.stories; i++) {
        const y = i * R + R - 0.22;
        const front = frame("front" + (i || ""));
        front.box(0, y, D + 0.66, b.w + 1.13, 0.23, 1.6, M.pale);
        front.box(0, y - 0.15, D + 1.43, b.w + 1.04, 0.22, 0.17, M.blue);
      }
    }
    roof.cyl(W - 1.41, H + 2.83, -D + 1.52, 0.14, 0.08, 5.64, M.pale);
    roof.bar(
      W - 2.88,
      H + 4.12,
      -D + 1.52,
      W + 0.12,
      H + 4.12,
      -D + 1.52,
      0.071,
      M.ink,
    );
    roof.box(W - 0.79, H + 5.18, -D + 1.52, 1.15, 0.69, 0.054, M.red);
    for (const u of [-2, 2])
      front.shape("ring", u, R + 1.01, D + 0.36, 0.43, 0.43, 0.4, M.red);
  } else if (id === "freight") {
    for (const z of [-2.23, 2.23]) {
      roof.beam(-W + 0.64, H, z, -W + 1.92, H + 3.82, z, 0.32, M.yellow);
      roof.beam(W - 0.64, H, z, W - 1.92, H + 3.82, z, 0.32, M.yellow);
      roof.box(0, H + 3.84, z, b.w - 3.22, 0.63, 0.46, M.yellow);
    }
    roof.box(1.11, H + 4.21, 0, 1.61, 0.31, 5.13, M.ink);
    roof.bar(1.11, H + 4.07, 0, 1.11, H + 1.64, 0, 0.053, M.steel);
    roof.shape("ring", 1.11, H + 1.43, 0, 0.2, 0.28, 0.18, M.dark);
  }
}
