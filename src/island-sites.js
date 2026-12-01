import * as THREE from "three";

const TAU = Math.PI * 2;
function plaque(batch, x, y, z, text, english, material, paint, width = 2.05) {
  batch.box(x, y, z, width + 0.08, 0.58, 0.13, material.iron);
  batch.plane(
    x,
    y,
    z + 0.075,
    width,
    0.55,
    new THREE.MeshBasicMaterial({ map: paint(text, english) }),
  );
}
function signpost(batch, x, y, z, text, english, M, paint) {
  batch.pole(x, y - 0.1, z, x, y + 1.34, z, 0.075, M.cable);
  plaque(batch, x, y + 1.39, z, text, english, M, paint);
}
export function addRefuges(b, M, map, paint) {
  const {
    STATION: office,
    CANOPY: shed,
    BERM: berm,
    FIREBREAK: firebreak,
    CLEARING: clear,
  } = map;
  const g = (p) => map.groundHeight(p.x, p.z);
  // Open assembly canopy: a folded roof drains towards the back. The four columns are colliders.
  {
    const { x, z } = shed,
      y = g(shed);
    b.box(x, y - 0.07, z, 6.97, 0.18, 5.57, M.concrete);
    for (const side of [-1, 1])
      for (const front of [-1, 1]) {
        const xx = x + side * 3.05,
          zz = z + front * 2.31,
          yy = y + 3.12 + front * 0.15;
        b.cyl(xx, y + 1.56, zz, 0.145, 0.145, 3.12, M.cable);
        b.cyl(xx, y + 0.4, zz, 0.22, 0.2, 0.81, M.safety);
        b.pole(xx, yy - 0.7, zz, xx - side * 0.76, yy, zz, 0.075, M.iron);
        b.box(xx, yy, zz, 0.27, 0.19, 0.32, M.iron);
      }
    b.box(x, y + 3.23, z, 7.2, 0.16, 5.65, M.roof, -0.065);
    for (const xOffset of [-3.1, 0, 3.1])
      b.box(x + xOffset, y + 3.09, z, 0.15, 0.18, 5.64, M.iron, -0.065);
    b.box(x, y + 2.98, z + 2.73, 7.06, 0.24, 0.15, M.safety);
    b.box(x - 2.85, y + 0.47, z - 0.2, 0.64, 0.16, 3.03, M.timber);
    for (const f of [-1, 1])
      b.box(x - 2.85, y + 0.22, z - 0.2 + f, 0.32, 0.42, 0.2, M.iron);
    plaque(
      b,
      x + 2.01,
      y + 2.84,
      z + 2.84,
      "候援棚",
      "HAIL COVER",
      M,
      paint,
      1.76,
    );
  }
  // Grounded instrument hut: open doorway, conductive roof, copper down conductor and earth box.
  {
    const { x, z } = office,
      y = g(office);
    b.box(x, y - 0.08, z, 6.2, 0.22, 5.46, M.concrete);
    b.box(x, y + 1.47, z - 2.45, 5.93, 3.03, 0.35, M.hutWall);
    for (const side of [-1, 1]) {
      b.box(x + side * 2.8, y + 1.47, z, 0.34, 3.03, 5.13, M.hutWall);
      b.box(x + side * 1.98, y + 1.47, z + 2.45, 1.67, 3.03, 0.34, M.hutWall);
      b.box(x + side * 2.05, y + 1.57, z + 2.64, 0.95, 0.94, 0.08, M.iron);
      b.box(x + side * 2.05, y + 1.57, z + 2.7, 0.8, 0.78, 0.04, M.window);
      b.box(x + side * 1.12, y + 1.35, z + 2.61, 0.083, 2.72, 0.11, M.safety);
    }
    b.box(x, y + 2.79, z + 2.48, 2.24, 0.44, 0.34, M.hutWall);
    b.box(x, y + 3.17, z, 6.15, 0.18, 5.56, M.roof);
    b.pole(
      x + 1.65,
      y + 3.18,
      z - 0.6,
      x + 1.65,
      y + 5.05,
      z - 0.6,
      0.035,
      M.copper,
    );
    b.pole(
      x + 1.65,
      y + 3.23,
      z - 0.6,
      x + 2.98,
      y + 3.23,
      z - 1.78,
      0.038,
      M.copper,
    );
    b.pole(
      x + 2.99,
      y + 3.23,
      z - 1.78,
      x + 2.99,
      y + 0.1,
      z - 1.78,
      0.043,
      M.copper,
    );
    b.box(x + 2.99, y + 0.46, z - 1.78, 0.18, 0.38, 0.3, M.safety);
    b.box(x - 2.39, y + 0.72, z - 1.4, 0.52, 1.44, 0.62, M.iron);
    b.box(x - 0.65, y + 1.1, z - 2.21, 1.73, 0.61, 0.15, M.window);
    plaque(
      b,
      x,
      y + 2.82,
      z + 2.68,
      "接地监测站",
      "WEATHER STATION",
      M,
      paint,
      2.14,
    );
  }
  // Rockfall barrier: battered stone gabions, buttresses on the uphill side and an open lee.
  {
    const { x, z } = berm,
      y = g(berm);
    const wire = M.cable;
    for (let i = -2; i <= 2; i++) {
      const xx = x + i * 1.91;
      b.box(xx, y + 1.22, z - 1.65, 1.87, 2.44, 1.03, M.bunker);
      b.box(xx, y + 2.5, z - 1.65, 1.95, 0.21, 1.1, M.concrete);
      for (const k of [-0.89, 0, 0.89])
        b.box(xx + k, y + 1.22, z - 1.11, 0.045, 2.44, 0.035, wire);
    }
    for (let h = 0.35; h < 2.39; h += 0.44)
      b.box(x, y + h, z - 1.106, 9.56, 0.035, 0.04, wire);
    for (const side of [-1, 1]) {
      b.box(
        x + side * 4.82,
        y + 0.96,
        z - 2.3,
        0.89,
        1.96,
        1.8,
        M.bunker,
        0,
        side * 0.32,
      );
      b.box(x + side * 4.26, y + 2.64, z - 1.64, 0.4, 0.09, 1.12, M.safety);
    }
    plaque(b, x, y + 1.76, z - 1.0, "挡石堤", "ROCKFALL BARRIER", M, paint, 2);
  }
  {
    const { x, z } = firebreak,
      y = g(firebreak);
    // The gravel itself is blended into the physical terrain. Low stones mark the cleared edge.
    for (let i = 0; i < 28; i++) {
      const a = (i * TAU) / 28,
        px = x + 5.43 * Math.cos(a),
        pz = z + 5.43 * Math.sin(a);
      if (Math.sin(a) > 0.92) continue;
      b.box(
        px,
        map.groundHeight(px, pz) + 0.095,
        pz,
        0.85,
        0.18,
        0.46,
        M.concrete,
        0,
        -a + Math.PI / 2,
      );
    }
    for (const side of [-1, 1]) {
      const xx = x + side * 2.25,
        zz = z + 4.89,
        yy = map.groundHeight(xx, zz);
      b.cyl(xx, yy + 0.51, zz, 0.1, 0.11, 1.05, M.safety);
      b.cyl(xx, yy + 0.72, zz, 0.116, 0.116, 0.21, M.iron);
    }
    signpost(
      b,
      x - 3.8,
      y,
      z + 2.6,
      "防火隔离带",
      "CLEARED FIREBREAK",
      M,
      paint,
    );
  }
  const px = clear.x - 3.45,
    pz = clear.z + 2.3;
  signpost(
    b,
    px,
    map.groundHeight(px, pz),
    pz,
    "开阔集结点",
    "OPEN ASSEMBLY",
    M,
    paint,
  );
}
export function addSummitLandmark(b, M, map, paint) {
  const { x, z } = map.LIGHTHOUSE,
    y = map.groundHeight(x, z);
  if (map.id === "basalt") {
    // A Doppler weather radome sits on a ribbed, salt-streaked instrument tower.
    b.cyl(x, y + 0.12, z, 2.75, 2.69, 0.34, M.concrete, 10);
    b.cyl(x, y + 3.28, z, 2.24, 1.78, 6.25, M.bunker, 10);
    b.cyl(x, y + 6.52, z, 2.65, 2.83, 0.58, M.iron, 16);
    b.cyl(x, y + 6.99, z, 2.92, 2.73, 0.34, M.concrete, 16);
    b.cyl(x, y + 7.52, z, 2.45, 2.32, 0.8, M.safety, 16);
    b.box(x, y + 1.09, z + 2.18, 1.14, 2.13, 0.15, M.iron);
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      b.pole(
        x + Math.sin(a) * 2.22,
        y + 0.8,
        z + Math.cos(a) * 2.22,
        x + Math.sin(a) * 1.85,
        y + 6.19,
        z + Math.cos(a) * 1.85,
        0.073,
        M.cable,
      );
    }
    const dome = new THREE.IcosahedronGeometry(1, 2);
    const shell = new THREE.MeshStandardMaterial({
      color: 0xd4e3e1,
      roughness: 0.57,
      metalness: 0.17,
      flatShading: true,
    });
    b.record(dome, shell, x, y + 9.4, z, 3.12, 3.06, 3.12);
    b.record(
      dome,
      new THREE.MeshBasicMaterial({ wireframe: true, color: 0x7d969c }),
      x,
      y + 9.4,
      z,
      3.134,
      3.075,
      3.134,
    );
    b.cyl(x, y + 12.48, z, 0.29, 0.16, 0.13, M.safety);
    plaque(
      b,
      x,
      y + 3.03,
      z + 2.08,
      "气象雷达",
      "DOPPLER RADAR",
      M,
      paint,
      1.63,
    );
  } else {
    // Timber storm-watch lookout. Spliced cross-braces read against the open bay.
    b.cyl(x, y + 0.13, z, 2.74, 2.69, 0.42, M.concrete, 12);
    b.box(x, y + 1.02, z, 3.67, 1.96, 3.67, M.hutWall);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.pole(
          x + sx * 1.95,
          y + 0.24,
          z + sz * 1.95,
          x + sx * 1.43,
          y + 7.32,
          z + sz * 1.43,
          0.19,
          M.timber,
        );
        b.pole(
          x + sx * 1.88,
          y + 1.9,
          z + sz * 1.88,
          x - sx * 1.49,
          y + 6.29,
          z + sz * 1.49,
          0.095,
          M.timber,
        );
        b.pole(
          x + sx * 1.84,
          y + 2.14,
          z + sz * 1.84,
          x + sx * 1.48,
          y + 6.34,
          z - sz * 1.48,
          0.091,
          M.timber,
        );
      }
    b.box(x, y + 6.77, z, 4.65, 0.3, 4.61, M.timber);
    b.box(x, y + 7.64, z, 3.12, 1.5, 3.05, M.hutWall);
    for (const side of [-1, 1]) {
      b.box(x, y + 8.14, z + side * 1.55, 2.72, 0.55, 0.065, M.window);
      b.box(x + side * 1.59, y + 8.14, z, 0.07, 0.55, 2.61, M.window);
      b.box(
        x,
        y + 8.97,
        z + side * 0.99,
        4.65,
        0.15,
        2.27,
        M.roof,
        side * 0.39,
      );
      b.pole(
        x + side * 2.08,
        y + 6.95,
        z - 2.05,
        x + side * 2.08,
        y + 7.83,
        z - 2.05,
        0.062,
        M.timber,
      );
      b.pole(
        x + side * 2.08,
        y + 6.95,
        z + 2.05,
        x + side * 2.08,
        y + 7.83,
        z + 2.05,
        0.062,
        M.timber,
      );
      b.pole(
        x + side * 2.08,
        y + 7.78,
        z - 2.05,
        x + side * 2.08,
        y + 7.78,
        z + 2.05,
        0.055,
        M.timber,
      );
      b.pole(
        x - 2.08,
        y + 7.78,
        z + side * 2.05,
        x + 2.08,
        y + 7.78,
        z + side * 2.05,
        0.055,
        M.timber,
      );
    }
    b.pole(x, y + 9.21, z, x, y + 11.72, z, 0.075, M.copper);
    b.box(x + 0.47, y + 11.13, z, 0.89, 0.46, 0.036, M.safety, 0, -0.21);
    plaque(
      b,
      x,
      y + 1.22,
      z + 1.91,
      "海岸瞭望哨",
      "COAST WATCH",
      M,
      paint,
      1.78,
    );
  }
}
function palmFrond() {
  const pos = [],
    col = [];
  function tri(a, b, c, tint) {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) col.push(...tint);
  }
  const curve = (t) => [
    t * 3.4,
    Math.sin(t * Math.PI) * 0.91 - t * t * 0.83,
    Math.sin(t * 2.7) * 0.13,
  ];
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26,
      center = curve(t),
      next = curve((i + 1) / 26);
    const length =
      (0.18 + 0.65 * Math.sin(t * Math.PI) ** 0.63) * (1 - t * 0.29);
    for (const side of [-1, 1]) {
      const root = [center[0] - 0.05, center[1], center[2]],
        ridge = [
          center[0] + length * 0.31,
          center[1] - 0.12,
          center[2] + side * length * 0.5,
        ];
      const tip = [
        center[0] + 0.29 + length * 0.3,
        center[1] - 0.21 - length * 0.15,
        center[2] + side * length,
      ];
      const edge = [next[0] + 0.02, next[1], next[2]];
      tri(root, ridge, tip, [0.22, 0.34, 0.125]);
      tri(tip, ridge, edge, [0.32, 0.45, 0.17]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}
export function addThemedCoast(b, M, map, rng) {
  if (map.id === "cape") return;
  if (map.id === "basalt") {
    const column = new THREE.CylinderGeometry(0.93, 1.02, 1, 6);
    for (const c of map.columns) {
      b.record(
        column,
        M.column,
        c.x,
        c.y + c.height / 2,
        c.z,
        c.r,
        c.height,
        c.r,
        0.027,
        Math.PI / 6,
        0.01,
      );
    }
  } else {
    const leaves = palmFrond(),
      needles = new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.78,
      });
    for (let i = 0; i < 49; i++) {
      const angle = rng() * TAU,
        r = 18 + rng() * 18;
      const x = Math.sin(angle) * r,
        z = Math.cos(angle) * r,
        y = map.groundHeight(x, z);
      if (y < 1.0 || map.vegetationFree(x, z) || map.pathDistance(x, z) < 3.3)
        continue;
      const h = 4.2 + rng() * 3.3,
        lean = (rng() - 0.5) * 2.4;
      for (let k = 0; k < 5; k++) {
        const a = k / 5,
          c = (k + 1) / 5,
          ax = x + lean * a * a,
          bx = x + lean * c * c;
        b.pole(
          ax,
          y + a * h,
          z + 0.31 * a,
          bx,
          y + c * h,
          z + 0.31 * c,
          0.16 * (1 - 0.46 * a),
          M.timber,
        );
        b.cyl(
          bx,
          y + c * h,
          z + 0.31 * c,
          0.15 * (1 - 0.42 * c),
          0.15 * (1 - 0.42 * c),
          0.052,
          M.copper,
          10,
        );
      }
      for (let k = 0; k < 11; k++) {
        const theta = (k * TAU) / 11 + rng() * 0.25,
          scale = 0.68 + rng() * 0.4;
        b.record(
          leaves,
          needles,
          x + lean,
          y + h,
          z + 0.31,
          scale,
          scale,
          scale,
          0.08,
          theta,
          (rng() - 0.5) * 0.55,
        );
      }
    }
  }
}
