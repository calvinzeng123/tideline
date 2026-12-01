export function drawRefugeInterior(f, b, M) {
  const wall =
    {
      brick: M.brick,
      metal: M.sidingMetal,
      concrete: M.concrete,
      timber: M.timber,
    }[b.style] || M.plaster;
  for (const { type, u, v, w, d, h } of b.refuge.fixtures) {
    const box = (x, y, z, width, height, depth, material) =>
      f.box(u + x, y, v + z, width, height, depth, material);
    if (type === "partition" || type === "glazing") {
      const sill = type === "partition" ? h : 0.92;
      box(0, sill / 2, 0, w, sill, d, wall);
      if (sill < h) {
        box(0, (sill + h) / 2, 0, w, h - sill, d, M.glass);
        for (const end of [-0.47, 0, 0.47])
          box(
            w > d ? w * end : 0,
            (sill + h) / 2,
            w > d ? 0 : d * end,
            0.075,
            h - sill,
            0.075,
            M.ink,
          );
      }
      box(0, h - 0.04, 0, w + 0.04, 0.08, d + 0.04, M.ink);
    } else if (type === "berth") {
      for (const tier of [0.41, 1.48]) {
        box(0, tier, 0, w, 0.095, d, M.steel);
        box(0, tier + 0.105, 0, w - 0.07, 0.13, d - 0.09, M.blue);
        box(0, tier + 0.2, -d * 0.32, w * 0.77, 0.1, 0.36, M.pale);
      }
      for (const x of [-0.46, 0.46])
        for (const z of [-0.47, 0.47])
          box(w * x, h / 2, d * z, 0.055, h, 0.055, M.ink);
    } else if (type === "cabinet") {
      box(0, h / 2, 0, w, h, d, M.ink);
      const long = w >= d,
        n = Math.max(1, Math.round(Math.max(w, d) / 0.55));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        box(
          long ? w * t : 0,
          h * 0.51,
          long ? 0 : d * t,
          long ? w / n - 0.034 : w + 0.014,
          h * 0.9,
          long ? d + 0.014 : d / n - 0.034,
          M.steel,
        );
        box(
          long ? w * t : 0,
          h * 0.77,
          long ? 0 : d * t,
          long ? (w / n) * 0.58 : w + 0.034,
          0.075,
          long ? d + 0.034 : (d / n) * 0.58,
          M.dark,
        );
      }
    } else if (type === "bench" || type === "console") {
      const top = type === "console" ? 0.91 : 0.47;
      box(0, top, 0, w, 0.095, d, type === "console" ? M.steel : M.timber);
      for (const x of [-0.42, 0.42])
        for (const z of [-0.37, 0.37])
          box(w * x, top / 2, d * z, 0.09, top, 0.09, M.ink);
      if (type === "console") {
        const n = Math.ceil(Math.max(w, d) / 1.4);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n - 0.5,
            x = w > d ? w * t : 0,
            z = w > d ? 0 : d * t;
          box(
            x,
            1.09,
            z,
            w > d ? 0.58 : 0.27,
            0.36,
            w > d ? 0.27 : 0.58,
            M.ink,
          );
          box(
            x,
            1.1,
            z,
            w > d ? 0.49 : 0.284,
            0.25,
            w > d ? 0.284 : 0.49,
            M.instrument,
          );
        }
      }
    } else {
      for (const x of [-0.46, 0.46])
        for (const z of [-0.46, 0.46])
          box(w * x, h / 2, d * z, 0.065, h, 0.065, M.ink);
      for (const y of [0.16, 1.02]) {
        box(0, y, 0, w, 0.084, d, M.timber);
        for (let i = 0; i < 3; i++) {
          const t = (i - 1) * 0.3,
            x = w > d ? w * t : 0,
            z = w > d ? 0 : d * t,
            radius = Math.min(w, d) * 0.26;
          if (type === "tea") {
            f.cyl(u+x,y+.28,v+z,radius,radius*.93,.41,M.grain,12);
            f.cyl(u+x,y+.51,v+z,radius*.94,radius*.86,.065,M.wood,12);
            box(x,y+.28,z, radius*.74,.20,radius*1.91,M.red);
          } else if (type === "bottles" || type === "gauges") {
            f.cyl(
              u + x,
              y + 0.38,
              v + z,
              radius,
              radius * 0.87,
              0.67,
              type === "bottles" ? M.yellow : M.steel,
            );
            f.cyl(
              u + x,
              y + 0.75,
              v + z,
              radius * 0.37,
              radius * 0.37,
              0.13,
              M.ink,
            );
          } else {
            box(
              x,
              y + 0.27,
              z,
              w > d ? w * 0.26 : w * 0.8,
              0.43,
              w > d ? d * 0.81 : d * 0.26,
              type === "fodder" ? M.grain : M.wood,
            );
            box(
              x,
              y + 0.49,
              z,
              w > d ? 0.052 : w * 0.82,
              0.025,
              w > d ? d * 0.83 : 0.052,
              M.pale,
            );
          }
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    f.box(side * b.w * 0.23, b.h - 0.12, 0, 1.22, 0.09, 0.22, M.light);
  }
}
