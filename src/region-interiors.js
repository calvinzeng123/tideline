// Workstations use real human-scale clearances and stay clear of the escape stair.
export function fitWorkshop(f, b, M, id) {
  const W = b.w / 2,
    D = b.d / 2,
    x = W - 0.91,
    z = -D + 1.04;
  // A wall-mounted tool board, individual tool handles, manuals and task lamp.
  f.box(W - 1.76, 1.82, -D + 0.19, 2.19, 0.85, 0.095, M.wood);
  for (let i = 0; i < 7; i++) {
    const u = W - 2.62 + i * 0.27,
      h = 1.6 + (i % 3) * 0.08;
    f.bar(u, h, -D + 0.29, u, h + 0.29, -D + 0.29, 0.028, M.steel);
    f.box(u, h - 0.06, -D + 0.29, 0.061, 0.15, 0.082, i % 2 ? M.red : M.ink);
    if (i % 3 === 1) f.box(u, h + 0.3, -D + 0.29, 0.177, 0.048, 0.057, M.steel);
    else if (i % 3 === 0)
      f.shape("ring", u, h + 0.31, -D + 0.29, 0.048, 0.062, 0.03, M.steel);
  }
  for (let i = 0; i < 3; i++)
    f.box(
      x - 0.14,
      1.113 + i * 0.042,
      z + 0.47,
      0.45,
      0.036,
      0.32,
      i === 1 ? M.rust : M.pale,
      0,
      i * 0.06,
    );
  f.bar(x + 0.37, 1.06, z - 0.44, x + 0.37, 1.57, z - 0.44, 0.027, M.steel);
  f.bar(x + 0.37, 1.57, z - 0.44, x + 0.18, 1.77, z - 0.23, 0.026, M.steel);
  f.cyl(x + 0.17, 1.72, z - 0.2, 0.12, 0.05, 0.12, M.ink, 10);
  // The extinguishing bottle is fixed at the entrance beside the locker.
  f.cyl(W - 0.93, 0.87, D - 0.25, 0.144, 0.144, 0.56, M.red, 10);
  f.cyl(W - 0.93, 1.185, D - 0.25, 0.068, 0.068, 0.11, M.steel, 8);
  f.bar(W - 0.94, 1.2, D - 0.25, W - 1.08, 1.02, D - 0.25, 0.025, M.dark);
}
export function fitTradeCorner(f, b, M, id, level) {
  const W = b.w / 2,
    D = b.d / 2,
    y = level * b.rise,
    x = W - 1.04,
    z = 0;
  if (id === "harbor") {
    const n = 4,
      zz0 = -2.37;
    f.box(x, y + 0.32, z, 0.078, 0.14, 5.22, M.steel);
    for (let i = 0; i < n; i++) {
      const zz = zz0 + i * 1.37;
      f.box(x, y + 0.55, zz, 0.7, 0.15, 0.81, M.blue);
      f.box(x + 0.3, y + 0.87, zz, 0.13, 0.64, 0.82, M.blue, 0, 0, -0.11);
      f.box(x, y + 0.25, zz, 0.11, 0.5, 0.16, M.steel);
      f.box(x, y + 0.07, zz, 0.54, 0.09, 0.35, M.steel);
    }
    f.box(W - 0.17, y + 1.83, -0.6, 0.12, 0.92, 2.19, M.ink);
    for (let i = 0; i < 4; i++)
      f.box(
        W - 0.24,
        y + 1.54 + i * 0.163,
        -0.6,
        0.035,
        0.046,
        1.84 - i * 0.21,
        M.yellow,
      );
  } else if (id === "research") {
    f.box(x, y + 0.93, z, 1.41, 0.17, 3.75, M.pale);
    for (const v of [-1.37, 1.37])
      f.box(x, y + 0.43, v, 1.24, 0.87, 0.56, M.steel);
    for (let i = 0; i < 6; i++) {
      const zz = -1.3 + i * 0.45,
        h = 0.27 + (i % 3) * 0.106;
      f.cyl(
        x - 0.22,
        y + 1.02 + h / 2,
        zz,
        0.11,
        0.08,
        h,
        i % 2 ? M.glass : M.blue,
        10,
      );
      f.cyl(x - 0.22, y + 1.04 + h, zz, 0.088, 0.088, 0.07, M.steel, 8);
    }
    f.box(x + 0.21, y + 1.27, 0.24, 0.42, 0.45, 0.61, M.ink);
    f.bar(x + 0.2, y + 1.48, 0.23, x + 0.06, y + 1.69, 0.11, 0.061, M.steel);
    f.cyl(x + 0.08, y + 1.72, 0.1, 0.066, 0.081, 0.27, M.dark, 8, 0.41);
  } else if (id === "farm" || id === "freight") {
    f.box(x, y + 0.16, z, 1.38, 0.23, 3.07, M.timber);
    if (id === "farm") {
      for (let i = 0; i < 5; i++) {
        const zz = -0.98 + (i % 3) * 0.98,
          h = i < 3 ? 0.54 : 1.06;
        f.shape(
          "sphere",
          x,
          y + h,
          zz,
          0.52,
          0.39,
          0.48,
          M.grain,
          0.19,
          i * 0.61,
          0.12,
        );
        f.box(x, y + h + 0.3, zz, 0.3, 0.067, 0.18, M.wood, 0, i * 0.52);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const zz = -0.84 + (i % 2) * 1.3,
          h = i < 2 ? 0.6 : 1.29;
        f.box(x, y + h, zz, 0.94, 0.65, 1.09, M.timber);
        f.box(x, y + h, zz, 0.99, 0.68, 0.1, M.grain);
        f.box(x - 0.485, y + h + 0.03, zz - 0.19, 0.03, 0.21, 0.33, M.pale);
      }
    }
  } else if (id === "quarry" || id === "gorge") {
    f.box(x, y + 0.9, z, 1.09, 0.15, 2.85, M.steel);
    for (const v of [-1.08, 1.08])
      f.box(x, y + 0.43, v, 0.81, 0.86, 0.12, M.ink);
    for (let i = 0; i < 5; i++) {
      const zz = -1.06 + i * 0.51,
        h = 0.16 + (i % 2) * 0.07;
      f.shape(
        "rock",
        x,
        y + 0.98 + h / 2,
        zz,
        0.2,
        h,
        0.19,
        i % 2 ? M.rock : M.grain,
        0.21,
        i * 1.5,
        0.28,
      );
    }
    f.box(W - 0.23, y + 1.88, z, 0.12, 1.17, 2.57, M.wood);
    f.box(W - 0.31, y + 1.88, z, 0.043, 0.98, 2.34, M.pale);
    for (let i = 0; i < 6; i++)
      f.box(
        W - 0.34,
        y + 1.6 + i * 0.115,
        -0.11 + i * 0.095,
        0.03,
        0.043,
        1.44 - i * 0.1,
        M.ink,
        0,
        0,
        0,
      );
  } else {
    f.box(x, y + 0.84, z, 1.05, 0.13, 2.97, M.timber);
    for (const v of [-1.13, 1.13])
      f.box(x, y + 0.4, v, 0.65, 0.81, 0.19, M.wood);
    f.box(x - 0.13, y + 0.93, -0.74, 0.73, 0.055, 0.68, M.pale, 0, 0.14);
    f.box(x + 0.16, y + 1.09, 0.68, 0.48, 0.34, 0.32, M.ink);
    f.bar(x + 0.34, y + 1.2, 0.67, x + 0.34, y + 1.78, 0.66, 0.019, M.steel);
    for (const v of [-0.085, 0.085])
      f.cyl(
        x - 0.02,
        y + 1.01,
        v,
        0.074,
        0.096,
        0.39,
        M.dark,
        10,
        0,
        0,
        Math.PI / 2,
      );
    f.shape(
      "ring",
      W - 0.23,
      y + 1.66,
      1.14,
      0.33,
      0.33,
      0.25,
      id === "safe" ? M.red : M.grain,
      0,
      Math.PI / 2,
    );
  }
}
