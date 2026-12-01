// Both slope approaches, the dock floor and the street model use this metre-space profile.
export const dock = Object.freeze({
  left: 1.45,
  right: 8.75,
  mouth: -11.1,
  bedStart: -3.8,
  bedEnd: 7.9,
  end: 10.7,
  depth: 1.82,
  batter: 1.03,
});
export function dockGrade(u, v) {
  const d = dock;
  const side = Math.max(
    0,
    Math.min(1, (u - d.left) / d.batter, (d.right - u) / d.batter),
  );
  const along = Math.max(
    0,
    Math.min(
      1,
      (v - d.mouth) / (d.bedStart - d.mouth),
      (d.end - v) / (d.end - d.bedEnd),
    ),
  );
  return -d.depth * along * side;
}

export function dockFixtures({ add, solid, deck, cover, ramp, lamp }) {
  const bridgeZ = 5.55,
    height = 3.6;
  add("dockcrane", 0, bridgeZ, 22.5, 2.7, 9.05);
  deck(0, bridgeZ, 22.5, 2.7, height);
  cover(0, bridgeZ, 22.5, 2.7, height - 0.22);
  for (const k of [-1, 1]) {
    for (const z of [-1.14, 1.14])
      solid(k * 8.96, bridgeZ + z, 0.36, 0.43, 8.64);
    solid(k * 11.16, bridgeZ, 0.14, 2.6, 1.03, height);
  }
  solid(0, bridgeZ + 1.29, 22.36, 0.13, 1.03, height);
  solid(0, bridgeZ - 1.29, 17.18, 0.13, 1.03, height);
  for (const k of [-1, 1]) {
    ramp(k * 10.16, -0.85, 2.02, 10.1, 0, height, 4);
    add("dockbollard", k * 10.12, -10.5, 0.8, 0.8, 0.8);
    solid(k * 10.12, -10.5, 0.79, 0.79, 0.8);
  }
  add("hullframes", 6.1, 1.08, 2.85, 7.65, 2.05);
  solid(6.1, 1.08, 0.72, 7.65, 1.3, -dock.depth);
  for (const side of [-1, 1])
    solid(6.1 + side * 1.28, 1.08, 0.2, 7.65, 1.46, -0.31);
  add("weldingbooth", -5.25, -5.55, 3.25, 4.55, 3.12);
  cover(-5.25, -5.55, 3.25, 4.55, 2.98);
  for (const z of [-7.65, -3.45]) solid(-6.7, z, 0.18, 0.18, 3.0);
  solid(-6.7, -5.55, 0.13, 4.35, 2.05);
  lamp(-10.85, 11.6);
}

export const streetStairs = [
  { u: -8.5, v: -3.1, w: 2.8, d: 12.2, start: 0, end: 2.12, steps: 16 },
  { u: -4.25, v: -1.85, w: 2.65, d: 9.7, start: 4.24, end: 2.12, steps: 15 },
];
export function terraceFixtures({ add, solid, deck, cover, lamp }) {
  for (const [index, s] of streetStairs.entries()) {
    add("stonestairs", s.u, s.v, s.w, s.d, Math.max(s.start, s.end), index);
    const ds = s.d / s.steps;
    for (let j = 0; j < s.steps; j++) {
      const v = s.v - s.d / 2 + (j + 0.5) * ds;
      // Match the horizontal top of each individual tread for ground contact.
      const height =
        s.start +
        ((s.end - s.start) * (j + (s.end > s.start ? 1 : 0))) / s.steps;
      deck(s.u, v, s.w, ds + 0.002, height);
      for (const side of [-1, 1]) {
        const handrail = side === (index ? 1 : -1);
        solid(
          s.u + side * (s.w / 2 - 0.03),
          v,
          0.14,
          ds,
          height + (handrail ? 0.89 : -0.08),
        );
      }
    }
    // At grade a player meets the riser wall. The top tread still connects to the next landing.
    if (s.start > 0)
      solid(s.u, s.v - s.d / 2 + 0.06, s.w, 0.14, s.start - 0.19);
    if (s.end > 0) solid(s.u, s.v + s.d / 2 - 0.06, s.w, 0.14, s.end - 0.19);
  }
  add("stonelanding", -6.38, 4.25, 7.05, 2.5, 2.12);
  deck(-6.38, 4.25, 7.05, 2.5, 2.12);
  solid(-6.38, 3.04, 6.98, 0.17, 1.92);
  for (const side of [-1, 1]) solid(-6.38 + side * 3.42, 4.25, 0.21, 2.5, 2.12);
  solid(-6.38, 5.4, 7.05, 0.23, 2.62);
  add("teaterrace", -4.25, -8.35, 4.85, 3.3, 7.18);
  deck(-4.25, -8.35, 4.85, 3.3, 4.24);
  cover(-4.25, -8.35, 4.85, 3.3, 3.96);
  cover(-4.25, -8.35, 4.85, 3.3, 7.04);
  for (const k of [-1, 1]) {
    for (const j of [-1, 1])
      solid(-4.25 + k * 2.24, -8.35 + j * 1.49, 0.23, 0.24, 7.04);
    solid(-4.25 + k * 2.36, -8.35, 0.13, 3.27, 0.82, 4.24);
  }
  solid(-4.25, -9.94, 4.8, 0.13, 0.82, 4.24);
  for (const z of [-7.4, 3.5]) {
    add("dryingframe", 7, z, 3.2, 4.6, 3.5);
    for (const x of [5.56, 8.44])
      for (const zz of [z - 2.1, z + 2.1]) solid(x, zz, 0.17, 0.17, 3.3);
  }
  add("streetwell", 5.25, 9.15, 2.3, 2.3, 2.48);
  solid(5.25, 9.15, 2.08, 2.08, 1.09);
  lamp(9.9, 10.9);
}
