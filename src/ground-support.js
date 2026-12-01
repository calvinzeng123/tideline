// Half extents include feet, chocks and barrel rims, expressed before instance scale.
export const propFootprints = Object.freeze({
  fence: [1.79, 0.14, 0.29],
  barrier: [1.56, 0.46, 0.13],
  pipe: [1.51, 0.65, 0.13],
  pallet: [0.85, 0.77, 0.11],
  crates: [1.05, 0.73, 0.11],
  drums: [0.7, 0.44, 0.13],
  scaffold: [1.35, 0.88, 0.15],
  rope: [0.76, 0.76, 0.13],
  lifering: [0.25, 0.23, 0.14],
  hay: [0.96, 0.76, 0.16],
  tractor: [1.43, 0.77, 0.17],
  logs: [1.71, 0.76, 0.18],
  instruments: [0.57, 0.45, 0.11],
  woodpile: [1.29, 0.78, 0.18],
});
export const siteFootprints = Object.freeze({
  "dock-crane": [3.99, 3.99],
  windmill: [2.19, 2.19],
  silos: [5.97, 4.86],
  conveyor: [9.52, 2.38],
  headframe: [4.06, 4.06],
  straddle: [4.01, 4.36],
  loading: [3.8, 2.25],
  "rail-yard": [4.23, 14.5],
  "log-yard": [6.25, 5.12],
  radome: [4.0, 4.0],
  waterwheel: [2.04, 1.76],
  lookout: [2.72, 2.72],
  sawmill: [4.22, 3.84],
  "rescue-jetty": [1.96, 0.91],
  "harbor-nets": [1.95, 1.06],
  "field-cart": [2.55, 0.9],
  "rock-drill": [1.01, 1.56],
  "freight-scale": [1.74, 1.28],
  "weather-instruments": [1.2, 1.2],
  "survey-camp": [2.02, 1.28],
  "timber-hoist": [1.76, 0.96],
});
export function surveyGround(height, x, z, w, d, rot = 0, steps = 2) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j <= steps; j++) {
      const u = w * ((2 * i) / steps - 1),
        v = d * ((2 * j) / steps - 1),
        y = height(x + u * c + v * s, z - u * s + v * c);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  return { min, max, span: max - min };
}
