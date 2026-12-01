import { lostAt } from "./ground-collapse.js";
import {
  G,
  clamp,
  randomAt,
  waterHeightAt,
  surgeAt,
  vortexAt,
} from "./disasters.js";

import { obstaclePresent } from "./structures.js";

const densities = { air: 1.225, water: 1025 };
const responderMass = 78;
const barrelRadius = 0.38;
const shapes = {
  crate: {
    hx: 0.58,
    hy: 0.46,
    hz: 0.5,
    r: 0.71,
    volume: 1.16 * 0.92,
    front: 1.16 * 0.92,
    plan: 1.16,
    drag: 1.1,
    friction: 0.47,
  },
  drum: {
    hx: barrelRadius,
    hy: 0.53,
    hz: barrelRadius,
    r: barrelRadius,
    volume: Math.PI * barrelRadius ** 2 * 1.06,
    front: 0.76 * 1.06,
    plan: Math.PI * barrelRadius ** 2,
    drag: 0.82,
    friction: 0.26,
  },
};
const manifest = [
  ["crate", 108],
  ["crate", 400],
  ["drum", 18],
  ["drum", 168],
  ["crate", 74],
];

function placement(map, desired, existing, id, kind, rot) {
  const shape = shapes[kind],
    limit = kind === "crate" ? 0.1 : 0.13;
  const initialAngle = randomAt(map.seed, id * 17) * Math.PI * 2;
  let flatRoadside = null;
  for (let i = 0; i < 1500; i++) {
    const angle = initialAngle + i * 2.399963;
    // Search the arrival yard first, then progressively farther into the district.
    const offset = i < 96 ? 0.68 * Math.sqrt(i) : 6.6 + (i - 95) * 0.073;
    const x = desired.x + Math.cos(angle) * offset,
      z = desired.z + Math.sin(angle) * offset;
    const y = map.groundHeight(x, z);
    if (
      Math.hypot(x, z) > map.radius - 4 ||
      y < 0.1 ||
      y > 9.2 ||
      Math.hypot(x - map.SPAWN.x, z - map.SPAWN.z) < 2.7
    )
      continue;
    if (
      map.roofHeight(x, z) != null ||
      existing.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < 1.75 ** 2)
    )
      continue;
    const obstacles = map.nearbyObstacles(x, z, 1.3);
    if (
      obstacles.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + 1.05) ** 2)
    )
      continue;
    if (
      map.groundRange(x, z, shape.hx, shape.hz, rot).span >
      (i < 96 ? limit * 0.55 : limit)
    )
      continue;
    if (map.pathDistance(x, z) > 1.5) return { x, z };
    flatRoadside ??= { x, z };
  }
  return flatRoadside;
}

export function makeCargo(map) {
  const spawn = map.SPAWN,
    junction = map.junction,
    dx = junction.x - spawn.x,
    dz = junction.z - spawn.z;
  const length = Math.max(0.01, Math.hypot(dx, dz)),
    fx = dx / length,
    fz = dz / length;
  const desired = [
    [7.2, -3.4],
    [7.2, -5.5],
    [5.6, 4.2],
    [7.8, 4.6],
  ];
  const objects = [];
  manifest.forEach(([kind, mass], id) => {
    let target;
    if (id < 4) {
      const [along, side] = desired[id];
      target = {
        x: spawn.x + fx * along - fz * side,
        z: spawn.z + fz * along + fx * side,
      };
    } else {
      const north = map.targets.tsunami;
      target = {
        x: north.x * 0.4 + spawn.x * 0.6,
        z: north.z * 0.4 + spawn.z * 0.6,
      };
    }
    const rot = randomAt(map.seed, id + 60) * Math.PI * 2;
    const site = placement(map, target, objects, id, kind, rot);
    if (!site) return;
    const { x, z } = site;
    const cargo = {
      id,
      kind,
      mass,
      x,
      z,
      y: map.groundHeight(x, z) + shapes[kind].hy,
      rx: 0,
      ry: rot,
      rz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    };
    Object.defineProperty(cargo, "spin", { value: { x: 0, y: 0, z: 0 } });
    objects.push(cargo);
  });
  return objects;
}

function halfHeight(c, s) {
  // Absolute projection of the oriented box axes, or the cylindrical support function.
  const sx = Math.sin(c.rx),
    cx = Math.cos(c.rx),
    sy = Math.sin(c.ry),
    cy = Math.cos(c.ry),
    sz = Math.sin(c.rz),
    cz = Math.cos(c.rz);
  const axisY = cx * cz - sx * sy * sz;
  if (c.kind === "drum")
    return (
      Math.abs(axisY) * s.hy + s.r * Math.sqrt(Math.max(0, 1 - axisY * axisY))
    );
  return (
    Math.abs(cx * sz + sx * sy * cz) * s.hx +
    Math.abs(axisY) * s.hy +
    Math.abs(sx * cy) * s.hz
  );
}

// Integrates F = ½ rho Cd A |u-v| (u-v) without overshooting the surrounding fluid velocity.
function drag(c, rho, cd, area, ux, uy, uz, dt) {
  if (area <= 0) return;
  const dx = ux - c.vx,
    dy = uy - c.vy,
    dz = uz - c.vz,
    relative = Math.hypot(dx, dy, dz);
  const k = (0.5 * rho * cd * area * relative * dt) / c.mass;
  const gain = k / (1 + k);
  c.vx += dx * gain;
  c.vy += dy * gain;
  c.vz += dz * gain;
}

function rebound(c, shape, map, h, game) {
  for (const wall of map.nearbyObstacles?.(c.x, c.z, 1.8) ?? map.obstacles) {
    if (!obstaclePresent(game, wall)) continue;
    const dx = c.x - wall.x,
      dz = c.z - wall.z,
      min = shape.r + wall.r;
    if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
    const d = Math.hypot(dx, dz);
    if (
      d >= min ||
      d < 0.00001 ||
      c.y - h > map.groundHeight(wall.x, wall.z) + (wall.height ?? 3.1)
    )
      continue;
    const nx = dx / d,
      nz = dz / d,
      vn = c.vx * nx + c.vz * nz;
    c.x = wall.x + nx * min;
    c.z = wall.z + nz * min;
    if (vn < 0) {
      c.vx -= 1.16 * vn * nx;
      c.vz -= 1.16 * vn * nz;
      c.spin.y += 0.25 * (c.vx * nz - c.vz * nx);
    }
  }
}

function stepBody(game, map, c, dt) {
  const spin = c.spin;
  const driven =
    game.phase === "impact" &&
    (game.disaster === "tsunami" || game.disaster === "tornado");
  if (lostAt(game, c.x, c.z)) {
    spin.sleep = false;
    c.vy -= G * dt;
    c.y += c.vy * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.rz += 0.18 * dt;
    return;
  }
  if (spin.sleep && !driven) return;
  spin.sleep = false;
  const s = shapes[c.kind],
    h = halfHeight(c, s);
  const water = waterHeightAt(game.hazard, c.x, c.z);
  const wet = clamp((water - c.y + h) / (2 * h), 0, 1);
  const grounded = c.y - h <= map.groundHeight(c.x, c.z) + 0.055;
  // Archimedes' force depends on displaced volume. Ballast changes draft, inertia and wind response.
  c.vy += G * ((densities.water * s.volume * wet) / c.mass - 1) * dt;
  if (wet > 0) {
    const surge =
      game.disaster === "tsunami" && game.phase === "impact"
        ? surgeAt(game.hazard, c.x, c.z)
        : 0;
    drag(
      c,
      densities.water,
      s.drag,
      wet * s.front,
      (game.hazard.dirX || 0) * surge,
      0,
      (game.hazard.dirZ || 0) * surge,
      dt,
    );
    // Vertical damping resists heave. Righting torque returns a buoyant hull towards upright.
    const heave =
      (0.5 * densities.water * s.plan * wet * Math.abs(c.vy) * dt) / c.mass;
    c.vy /= 1 + heave;
    spin.x += wet * (-2.6 * Math.sin(c.rx) + 0.3 * (surge - c.vz)) * dt;
    spin.z += wet * (-2.6 * Math.sin(c.rz) + 0.15 * c.vx) * dt;
  }
  if (
    game.disaster === "tornado" &&
    game.phase === "impact" &&
    map.roofHeight(c.x, c.z, game.destroyed) == null
  ) {
    const {
      ux,
      uz,
      up: updraft,
    } = vortexAt(game.hazard, c.x, c.z, c.y - map.groundHeight(c.x, c.z));
    const rx = ux - c.vx,
      rz = uz - c.vz;
    const broadside =
      c.kind === "crate"
        ? 0.78 + 0.45 * Math.abs(Math.sin(c.ry - Math.atan2(ux, uz)))
        : 1;
    const windage = (1 - wet) * s.front * broadside;
    drag(c, densities.air, s.drag, windage, ux, updraft, uz, dt);
    const lever =
      (0.5 *
        densities.air *
        s.drag *
        windage *
        Math.hypot(rx, rz) *
        s.hy *
        0.32) /
      c.mass;
    spin.x += lever * rz * dt;
    spin.z -= lever * rx * dt;
    spin.y += lever * 0.4 * dt;
  }
  const angularLoss = Math.exp(-dt * (wet ? 1.8 : grounded ? 3.5 : 0.28));
  for (const key of ["x", "y", "z"])
    spin[key] = clamp(spin[key] * angularLoss, -6, 6);
  c.rx += spin.x * dt;
  c.ry += spin.y * dt;
  c.rz += spin.z * dt;
  const previousBottom = c.y - h;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.z += c.vz * dt;
  const localHeight = halfHeight(c, s),
    roof = map.roofHeight(c.x, c.z, game.destroyed);
  let floor = map.groundHeight(c.x, c.z);
  if (roof != null && previousBottom >= roof - 0.06)
    floor = Math.max(floor, roof);
  if (c.y - localHeight <= floor) {
    c.y = floor + localHeight;
    if (c.vy < 0) c.vy = -c.vy * (c.vy < -1.8 ? 0.2 : 0);
    const dragLoad = clamp(
      1 - (densities.water * s.volume * wet) / c.mass,
      0,
      1,
    );
    let slopeFactor = 1;
    if (floor !== roof) {
      const gx =
        (map.groundHeight(c.x + 0.2, c.z) - map.groundHeight(c.x - 0.2, c.z)) /
        0.4;
      const gz =
        (map.groundHeight(c.x, c.z + 0.2) - map.groundHeight(c.x, c.z - 0.2)) /
        0.4;
      slopeFactor = 1 / (1 + gx * gx + gz * gz);
      c.vx -= G * gx * slopeFactor * dragLoad * dt;
      c.vz -= G * gz * slopeFactor * dragLoad * dt;
    }
    const speed = Math.hypot(c.vx, c.vz);
    const grip = Math.max(
      0,
      1 -
        (s.friction * G * slopeFactor * dragLoad * dt) /
          Math.max(0.00001, speed),
    );
    c.vx *= grip;
    c.vz *= grip;
    if (
      wet < 0.005 &&
      grip === 0 &&
      c.vy === 0 &&
      Math.hypot(spin.x, spin.y, spin.z) < 0.002
    ) {
      spin.x = spin.y = spin.z = 0;
      spin.sleep = true;
    }
  }
  rebound(c, s, map, localHeight, game);
}

export function stepCargo(game, map, dt) {
  for (const c of game.cargo) stepBody(game, map, c, dt);
  if (game.collapse && game.cargo.some((c) => c.y < -25))
    game.cargo = game.cargo.filter((c) => c.y >= -25);
  for (let i = 0; i < game.cargo.length; i++) {
    const a = game.cargo[i],
      sa = shapes[a.kind];
    for (let j = i + 1; j < game.cargo.length; j++) {
      const b = game.cargo[j],
        sb = shapes[b.kind],
        dx = b.x - a.x,
        dz = b.z - a.z;
      const d = Math.hypot(dx, dz),
        clearance = sa.r + sb.r;
      if (d >= clearance || d < 0.0001 || Math.abs(a.y - b.y) > sa.hy + sb.hy)
        continue;
      a.spin.sleep = false;
      b.spin.sleep = false;
      const nx = dx / d,
        nz = dz / d,
        aShare = b.mass / (a.mass + b.mass),
        bShare = 1 - aShare;
      const penetration = clearance - d;
      a.x -= nx * penetration * aShare;
      a.z -= nz * penetration * aShare;
      b.x += nx * penetration * bShare;
      b.z += nz * penetration * bShare;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing > 0) {
        const v = 1.1 * closing;
        a.vx -= v * aShare * nx;
        a.vz -= v * aShare * nz;
        b.vx += v * bShare * nx;
        b.vz += v * bShare * nz;
      }
    }
  }
}

export function contactCargo(game, p) {
  if (!p.alive) return;
  for (const c of game.cargo) {
    const shape = shapes[c.kind],
      dx = p.x - c.x,
      dz = p.z - c.z,
      gap = shape.r + 0.32;
    if (Math.abs(dx) > gap || Math.abs(dz) > gap) continue;
    const d = Math.hypot(dx, dz),
      h = halfHeight(c, shape);
    if (d >= gap || c.y + h < p.y + 0.12 || c.y - h > p.y + 1.64) continue;
    const nx = d > 0.0001 ? dx / d : 1,
      nz = d > 0.0001 ? dz / d : 0;
    // Cargo gives way to walking players. Transmit a capped impact instead of pinning the capsule.
    c.spin.sleep = false;
    const travel = Math.min(0.16, gap - d);
    c.x -= nx * travel;
    c.z -= nz * travel;
    const closing = (c.vx - p.vx) * nx + (c.vz - p.vz) * nz;
    if (closing <= 0) continue;
    const impulse = Math.min(
      responderMass * 1.5,
      (closing / (1 / c.mass + 1 / responderMass)) * 0.76,
    );
    p.vx += (nx * impulse) / responderMass;
    p.vz += (nz * impulse) / responderMass;
    c.vx -= (nx * impulse) / c.mass;
    c.vz -= (nz * impulse) / c.mass;
    c.spin.y += clamp((p.vx * nz - p.vz * nx) * 0.12, -0.7, 0.7);
  }
}
