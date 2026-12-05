import { lostAt } from "./ground-collapse.js";
import {
  clamp,
  G,
  randomAt,
  vortexAt,
  waterHeightAt,
  surgeAt,
} from "./disasters.js";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (v) => Math.hypot(v[0], v[1], v[2]);
const normal = (v) => {
  const n = length(v) || 1;
  return v.map((x) => x / n);
};
function basis(b) {
  const [x, y, z, w] = b.q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}
function localToWorld(axes, v) {
  return [0, 1, 2].map(
    (i) => axes[0][i] * v[0] + axes[1][i] * v[1] + axes[2][i] * v[2],
  );
}
function inverseInertia(b, v) {
  return localToWorld(
    b.axes,
    b.axes.map((a, i) => dot(a, v) * b.inertia[i]),
  );
}
function contactVelocity(b, r) {
  const spin = cross(b.omega, r);
  return [b.vx + spin[0], b.vy + spin[1], b.vz + spin[2]];
}
function impulse(b, r, n, J) {
  b.vx += (n[0] * J) / b.mass;
  b.vy += (n[1] * J) / b.mass;
  b.vz += (n[2] * J) / b.mass;
  const dw = inverseInertia(b, cross(r, n));
  for (let i = 0; i < 3; i++) b.omega[i] += dw[i] * J;
}
function denominator(b, r, n) {
  const lever = cross(r, n);
  return 1 / b.mass + dot(lever, inverseInertia(b, lever));
}

export function spawnPanel(game, part, id, release = { vx: 0, vy: 0, vz: 0 }) {
  const sign = randomAt(game.seed, id) > 0.5 ? 1 : -1,
    r = part.rot;
  // Break very large facades into manageable sheets. Their orientation and density follow their source.
  const cols = Math.min(2, Math.max(1, Math.ceil(part.width / 7))),
    rows = Math.min(2, Math.max(1, Math.ceil(part.height / 6)));
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const w = part.width / cols,
        h = part.height / rows,
        d = part.depth,
        mass = Math.max(8, part.mass / (cols * rows));
      const u = (col + 0.5 - cols / 2) * w;
      const b = {
        id: id * 4 + row * cols + col,
        kind: "panel",
        partId: part.id,
        role: part.role,
        brokenAt: game.collapse?.t ?? -1,
        material: part.material,
        width: w,
        height: h,
        depth: d,
        radius: Math.hypot(w, h, d) / 2,
        mass,
        x: part.x + u * Math.cos(r),
        y: part.y + (row + 0.5 - rows / 2) * h,
        z: part.z - u * Math.sin(r),
        vx: release.vx + 0.26 * sign * Math.sin(r),
        vy: release.vy,
        vz: release.vz + 0.26 * sign * Math.cos(r),
        rx: 0,
        ry: r,
        rz: 0,
        age: 0,
        bounces: 0,
      };
      Object.defineProperties(b, {
        coarse: { value: false, writable: true },
        carriedTime: { value: 0, writable: true },
        restTime: { value: 0, writable: true },
        origin: { value: { x: b.x, y: b.y, z: b.z } },
        hitFloors: { value: new Set() },
        q: { value: [0, Math.sin(r / 2), 0, Math.cos(r / 2)] },
        inertia: {
          value: [
            12 / (mass * (h * h + d * d)),
            12 / (mass * (w * w + d * d)),
            12 / (mass * (w * w + h * h)),
          ],
        },
        axes: { value: null, writable: true },
        half: { value: [w / 2, h / 2, d / 2] },
        omega: {
          value: [
            (0.16 + randomAt(game.seed, b.id) * 0.7) * sign,
            0.13 * sign,
            0.17 * (col ? 1 : -1),
          ],
        },
      });
      const active = game.debris.filter((x) => x.kind === "panel" && !x.coarse);
      if (active.length >= 18) {
        const players = game.players.filter((p) => !p.spectating);
        const distance = (q) =>
          players.length
            ? Math.min(...players.map((p) => Math.hypot(q.x - p.x, q.z - p.z)))
            : Math.hypot(q.x - game.map.SPAWN.x, q.z - game.map.SPAWN.z);
        const far = active.reduce((a, c) =>
          distance(a) > distance(c) ? a : c,
        );
        if (distance(b) > distance(far) + 2) b.coarse = true;
        else far.coarse = true;
      }
      b.axes = basis(b);
      game.debris.push(b);
    }
}
function orient(b, dt) {
  const q = b.q,
    [x, y, z, w] = q,
    [a, c, d] = b.omega;
  q[0] += 0.5 * dt * (a * w + c * z - d * y);
  q[1] += 0.5 * dt * (-a * z + c * w + d * x);
  q[2] += 0.5 * dt * (a * y - c * x + d * w);
  q[3] += 0.5 * dt * (-a * x - c * y - d * z);
  const norm = Math.hypot(...q);
  for (let i = 0; i < 4; i++) q[i] /= norm;
  b.axes = basis(b);
  // Same XYZ Euler convention as Three.js Euler.setFromQuaternion.
  const yAngle = clamp(b.axes[2][0], -1, 1);
  b.ry = Math.asin(yAngle);
  if (Math.abs(yAngle) < 0.999999) {
    b.rx = Math.atan2(-b.axes[2][1], b.axes[2][2]);
    b.rz = Math.atan2(-b.axes[1][0], b.axes[0][0]);
  } else {
    b.rx = Math.atan2(b.axes[1][2], b.axes[1][1]);
    b.rz = 0;
  }
}
// A client's copy of a panel carries its angles and size, not the frame they make (the frame is
// hidden from JSON). Rebuild it, reading the angles in the XYZ order orient() writes them in,
// so a client can work out standing on the panel. Returns null for a copy too broken to frame.
export function framedPanel(b) {
  if (b?.kind !== "panel" || b.axes) return b;
  const { rx, ry, rz, width, height, depth } = b;
  if (![b.x, b.y, b.z, rx, ry, rz, width, height, depth].every(Number.isFinite)) return null;
  const a = Math.cos(rx),
    s = Math.sin(rx),
    c = Math.cos(ry),
    d = Math.sin(ry),
    e = Math.cos(rz),
    f = Math.sin(rz);
  return {
    ...b,
    radius: Number.isFinite(b.radius) ? b.radius : Math.hypot(width, height, depth) / 2,
    axes: [
      [c * e, a * f + s * e * d, s * f - a * e * d],
      [-c * f, a * e - s * f * d, s * e + a * f * d],
      [d, -s * c, a * c],
    ],
    half: [width / 2, height / 2, depth / 2],
  };
}

function nearest(b, x, y, z) {
  const off = [x - b.x, y - b.y, z - b.z],
    loc = b.axes.map((a) => dot(a, off));
  const closest = loc.map((n, i) => clamp(n, -b.half[i], b.half[i]));
  const r = localToWorld(b.axes, closest),
    out = off.map((v, i) => v - r[i]),
    distance = length(out);
  if (distance > 1e-6) return { r, n: out.map((v) => v / distance), distance };
  let k = 0;
  for (let i = 1; i < 3; i++)
    if (b.half[i] - Math.abs(loc[i]) < b.half[k] - Math.abs(loc[k])) k = i;
  return {
    r,
    n: b.axes[k].map((n) => n * Math.sign(loc[k] || 1)),
    distance: -(b.half[k] - Math.abs(loc[k])),
  };
}

function shallowContact(b, r, n, penetration) {
  const v = contactVelocity(b, r),
    vn = dot(v, n);
  if (vn >= 0) return 0;
  const J = (-(1 + (vn < -2 ? 0.12 : 0)) * vn) / denominator(b, r, n);
  impulse(b, r, n, J);
  const tang = v.map((v, i) => v - vn * n[i]),
    speed = length(tang);
  if (speed > 0.001) {
    const t = tang.map((v) => v / speed);
    impulse(b, r, t, -Math.min(0.53 * J, speed / denominator(b, r, t)));
  }
  return -vn;
}

export function stepPanel(game, map, b, dt, impactFloor) {
  b.age += dt;
  const vertical = b.axes.reduce(
    (sum, a, i) => sum + Math.abs(a[1]) * b.half[i],
    0,
  );
  if (game.disaster === "tsunami" && !lostAt(game,b.x,b.z)) {
    const wet = clamp(
      (waterHeightAt(game.hazard, b.x, b.z) - b.y + vertical) / (2 * vertical),
      0,
      1,
    );
    if (wet > 0) {
      const surge = surgeAt(game.hazard, b.x, b.z);
      const volume = Math.min(
        b.width * b.height * b.depth,
        b.mass /
          (b.material === "timber"
            ? 570
            : b.material === "metal"
              ? 4500
              : 1600),
      );
      b.vy += ((G * 1025 * volume) / b.mass) * wet * dt;
      const g = 1 - Math.exp(-dt * wet * 2.4);
      b.vx += (game.hazard.dirX * surge - b.vx) * g;
      b.vz += (game.hazard.dirZ * surge - b.vz) * g;
      b.vy *= 1 - g;
      b.omega[0] -= b.axes[1][2] * wet * dt;
    }
  } else if (game.disaster === "tornado" && !lostAt(game,b.x,b.z)) {
    const wind = vortexAt(game.hazard, b.x, b.z);
    const rel = [wind.ux - b.vx, wind.up - b.vy, wind.uz - b.vz],
      speed = length(rel);
    const unit = rel.map((v) => v / (speed || 1));
    const projected =
      Math.abs(dot(unit, b.axes[0])) * b.height * b.depth +
      Math.abs(dot(unit, b.axes[1])) * b.width * b.depth +
      Math.abs(dot(unit, b.axes[2])) * b.width * b.height;
    const k = (0.5 * 1.225 * 1.1 * projected * speed * dt) / b.mass,
      g = k / (1 + k);
    b.vx += rel[0] * g;
    b.vy += rel[1] * g;
    b.vz += rel[2] * g;
    // An off-centre pressure resultant rolls a released plate broadside into the vortex.
    const lever = b.axes[0].map((v) => v * b.width * 0.12);
    const angular = inverseInertia(
      b,
      cross(
        lever,
        rel.map((v) => v * g * b.mass),
      ),
    );
    for (let i = 0; i < 3; i++) b.omega[i] += angular[i];
  }
  b.vy -= G * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  orient(b, dt);
  const contact = [],
    previousY = b.y - b.vy * dt;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const r = localToWorld(b.axes, [
          sx * b.half[0],
          sy * b.half[1],
          sz * b.half[2],
        ]);
        const x = b.x + r[0],
          z = b.z + r[2],
          base = map.groundHeight(x, z);
        if (lostAt(game,x,z)) continue;
        let floor = base;
        const roof = map.roofHeight?.(x, z, game.destroyed);
        if (roof != null && previousY + r[1] >= roof - 0.12)
          floor = Math.max(floor, roof);
        // Other intact floors arrest a falling slab only from above.
        const walk = map.walkHeight?.(
          x,
          z,
          previousY + r[1] - 0.19,
          game.destroyed,
        );
        if (walk != null && walk <= previousY + r[1] + 0.1)
          floor = Math.max(walk, floor);
        let fixedSupport = floor <= base + 0.04;
        if (game.rubble?.length) {
          for (const resting of nearbyRubble(game, x, z)) {
            const top = panelSurfaceAt(resting, x, z);
            if (top != null && top >= floor && previousY + r[1] >= top - 0.15) {
              floor = top;
              fixedSupport = true;
            }
          }
        }
        const penetration = floor - (b.y + r[1]);
        if (penetration <= 0) continue;
        const n =
          floor > base + 0.2
            ? [0, 1, 0]
            : normal([
                (map.groundHeight(x - 0.18, z) -
                  map.groundHeight(x + 0.18, z)) /
                  0.36,
                1,
                (map.groundHeight(x, z - 0.18) -
                  map.groundHeight(x, z + 0.18)) /
                  0.36,
              ]);
        if (impactFloor && floor > base + 1) {
          const speed = -dot(contactVelocity(b, r), n);
          if (speed > 3.8) impactFloor(game, b, x, z, floor, speed);
        }
        contact.push({ r, n, penetration, fixedSupport });
      }
  if (contact.length) {
    contact.sort((a, c) => c.penetration - a.penetration);
    b.y += Math.max(0, contact[0].penetration - 0.006) * 0.63;
    let speed = 0;
    for (const c of contact)
      speed = Math.max(speed, shallowContact(b, c.r, c.n, c.penetration));
    if (speed > 2) b.bounces++;
    for (let k = 0; k < 3; k++) b.omega[k] *= Math.exp(-dt * 1.8);
  }
  // Terrain and previously settled rubble support sleep, intact breakable roofs do not.
  const onGround = contact.some((c) => c.fixedSupport);
  const tangentSpeed = Math.hypot(b.vx, b.vz);
  const angularSpeed = Math.hypot(...b.omega);
  const resting =
    onGround &&
    tangentSpeed < 0.9 &&
    Math.abs(b.vy) < 0.9 &&
    angularSpeed < 0.38;
  b.restTime = resting ? b.restTime + dt : 0;
  for (let k = 0; k < 3; k++) b.omega[k] = clamp(b.omega[k], -5, 5);
}

export function panelContactPlayer(b, p) {
  const probeY = clamp(b.y, p.y + 0.28, p.y + 1.48);
  const { n, r, distance } = nearest(b, p.x, probeY, p.z);
  if (distance > 0.34) return false;
  const vel = contactVelocity(b, r);
  const speed = dot(vel, n) - dot([p.vx, p.vy, p.vz], n);
  if (speed > 0) {
    const J = (1.12 * speed) / (denominator(b, r, n) + 1 / 78);
    impulse(b, r, n, -J);
    p.vx += (J * n[0]) / 78;
    p.vy += (J * n[1]) / 78;
    p.vz += (J * n[2]) / 78;
    if (speed > 2.8 && p.grace <= 0) {
      p.hp -= Math.min(78, 0.008 * 78 * speed * speed);
      p.grace = 0.72;
    }
  }
  const correction = Math.min(0.52, Math.max(0, 0.34 - distance)) * 0.72;
  p.x += n[0] * correction;
  p.z += n[2] * correction;
  p.y += Math.max(0, n[1]) * correction;
  return true;
}

export function panelContactRock(b, rock) {
  const { n, r, distance } = nearest(b, rock.x, rock.y, rock.z);
  if (distance >= rock.radius) return;
  const vel = contactVelocity(b, r),
    speed = dot(vel, n) - dot([rock.vx, rock.vy, rock.vz], n);
  if (speed <= 0) return;
  const J = (1.13 * speed) / (denominator(b, r, n) + 1 / rock.mass);
  impulse(b, r, n, -J);
  rock.vx += (n[0] * J) / rock.mass;
  rock.vy += (n[1] * J) / rock.mass;
  rock.vz += (n[2] * J) / rock.mass;
}

export function panelSurfaceAt(b, x, z) {
  if (Math.abs(x - b.x) > b.radius || Math.abs(z - b.z) > b.radius) return null;
  const dx = x - b.x,
    dz = z - b.z;
  let low = -Infinity,
    high = Infinity,
    normalY = 0;
  for (let i = 0; i < 3; i++) {
    const a = b.axes[i],
      h = b.half[i],
      side = dx * a[0] + dz * a[2];
    if (Math.abs(a[1]) < 0.00001) {
      if (Math.abs(side) > h) return null;
      continue;
    }
    const tan = (-h - side) / a[1],
      top = (h - side) / a[1];
    low = Math.max(low, Math.min(tan, top));
    if (Math.max(tan, top) < high) {
      high = Math.max(tan, top);
      normalY = Math.abs(a[1]);
    }
    if (low > high) return null;
  }
  return normalY >= 0.6 ? b.y + high : null;
}

// Sleeping geometry is immutable for the rest of the island. A spatial grid keeps ordinary footsteps local.
const rubbleGrids = new WeakMap();
const cell = (n) => Math.floor(n / 8);
const bucketKey = (x, z) => x + "," + z;
const empty = Object.freeze([]);

export function settleRubble(game, b) {
  b.vx = b.vy = b.vz = 0;
  b.omega.fill(0);
  game.rubble.push(b);
  let grid = rubbleGrids.get(game.rubble);
  if (!grid) {
    grid = new Map();
    rubbleGrids.set(game.rubble, grid);
  }
  indexRubble(grid, b);
}
function indexRubble(grid, b) {
  const r = b.radius + 0.5;
  for (let x = cell(b.x - r); x <= cell(b.x + r); x++)
    for (let z = cell(b.z - r); z <= cell(b.z + r); z++) {
      const k = bucketKey(x, z);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
}

export function releaseUnsupportedRubble(game) {
  if (!game.collapse || !game.rubble.some((b) => lostAt(game, b.x, b.z))) return;
  const previous = game.rubble;
  game.rubble = [];
  for (const b of previous) {
    if (lostAt(game, b.x, b.z)) {
      b.restTime = 0;
      b.carriedTime = 0;
      b.omega[2] = 0.2;
      game.debris.push(b);
    } else settleRubble(game, b);
  }
}

export function nearbyRubble(game, x, z) {
  let grid = rubbleGrids.get(game.rubble);
  if (!grid && game.rubble?.length) {
    // A client's copy arrives as a plain array: index it once, the first time it is walked on.
    grid = new Map();
    for (const b of game.rubble) indexRubble(grid, b);
    rubbleGrids.set(game.rubble, grid);
  }
  return grid?.get(bucketKey(cell(x), cell(z))) ?? empty;
}

export function rockOnRubble(game, rock) {
  for (const b of nearbyRubble(game, rock.x, rock.z)) {
    const { n, distance } = nearest(b, rock.x, rock.y, rock.z);
    if (distance >= rock.radius) continue;
    const overlap = Math.min(0.42, rock.radius - distance);
    rock.x += n[0] * overlap;
    rock.y += n[1] * overlap;
    rock.z += n[2] * overlap;
    const vn = rock.vx * n[0] + rock.vy * n[1] + rock.vz * n[2];
    if (vn < 0) {
      rock.vx -= 1.14 * vn * n[0];
      rock.vy -= 1.14 * vn * n[1];
      rock.vz -= 1.14 * vn * n[2];
    }
  }
}

// Rubble whose top is no higher than this above the feet is a step: walked onto, not round.
export const RUBBLE_STEP = 0.38;

// Whether a slab's top is within a step where the feet cross its edge at (x, z), going in
// along (-nx, -nz), and still a stride further in, where the crossing step may land.
function steppable(b, x, z, nx, nz, limit) {
  for (const reach of [0.002, 0.1]) {
    const top = panelSurfaceAt(b, x - nx * reach, z - nz * reach);
    if (top == null || top > limit) return false;
  }
  return true;
}

export function resolveRubble(game, p) {
  for (const b of nearbyRubble(game, p.x, p.z)) {
    const top = panelSurfaceAt(b, p.x, p.z);
    if (top != null && top <= p.y + RUBBLE_STEP) continue;
    for (const h of [0.34, 0.89, 1.4]) {
      const { n, r, distance } = nearest(b, p.x, p.y + h, p.z);
      const axis = Math.hypot(n[0], n[2]);
      if (distance >= 0.33 || axis < 0.28) continue;
      const nx = n[0] / axis,
        nz = n[2] / axis;
      // Up against a low edge: let the feet over it, and settleFeet steps them up.
      if (top == null && distance > 0 && steppable(b, b.x + r[0], b.z + r[2], nx, nz, p.y + RUBBLE_STEP))
        break;
      const penetration = Math.min(0.5, 0.33 - distance);
      p.x += nx * penetration;
      p.z += nz * penetration;
      const inward = p.vx * nx + p.vz * nz;
      if (inward < 0) {
        p.vx -= inward * nx;
        p.vz -= inward * nz;
      }
      break;
    }
  }
}

export function panelWalls(game, map, b, present) {
  if (b.age < 0.12) return;
  const walls =
    map.nearbyObstacles?.(b.x, b.z, b.radius + 0.5) ?? map.obstacles;
  let contacts = 0;
  for (const w of walls) {
    if (
      !present(game, w) ||
      Math.abs(w.x - b.x) > b.radius + w.r ||
      Math.abs(w.z - b.z) > b.radius + w.r
    )
      continue;
    const base = map.groundHeight(w.x, w.z),
      y = clamp(b.y, base, base + (w.height ?? 3));
    if (Math.abs(y - b.y) > b.radius + w.r) continue;
    const { n, r, distance } = nearest(b, w.x, y, w.z);
    if (distance >= w.r || Math.abs(n[1]) > 0.9) continue;
    if (
      w.bands &&
      !w.bands.some(
        ([lo, hi]) => y - base >= lo - 0.04 && y - base <= hi + 0.04,
      )
    )
      continue;
    const out = n.map((v) => -v),
      delta = Math.min(0.21, w.r - distance) * 0.34;
    b.x += out[0] * delta;
    b.z += out[2] * delta;
    shallowContact(b, r, out, w.r - distance);
    if (++contacts >= 3) break;
  }
}
const support = (b, n) =>
  localToWorld(
    b.axes,
    b.axes.map((a, i) => {
      const c = dot(a, n);
      return Math.abs(c) < 0.025 ? 0 : Math.sign(c) * b.half[i];
    }),
  );
export function collidePanels(a, b) {
  const off = [b.x - a.x, b.y - a.y, b.z - a.z];
  if (length(off) > a.radius + b.radius) return;
  const directions = [...a.axes, ...b.axes];
  for (const aa of a.axes)
    for (const bb of b.axes) {
      const edge = cross(aa, bb),
        l = length(edge);
      if (l > 0.02) directions.push(edge.map((v) => v / l));
    }
  let depth = Infinity,
    best;
  for (const axis of directions) {
    const projected = (q) =>
      q.axes.reduce((v, e, i) => v + q.half[i] * Math.abs(dot(e, axis)), 0);
    const pos = dot(off, axis),
      overlap = projected(a) + projected(b) - Math.abs(pos);
    if (overlap <= 0) return;
    if (overlap < depth) {
      depth = overlap;
      best = axis.map((x) => x * (pos < 0 ? -1 : 1));
    }
  }
  const ra = support(a, best),
    rb = support(
      b,
      best.map((v) => -v),
    );
  const va = contactVelocity(a, ra),
    vb = contactVelocity(b, rb),
    closing = dot(va, best) - dot(vb, best);
  if (closing > 0) {
    const J =
      (1.08 * closing) / (denominator(a, ra, best) + denominator(b, rb, best));
    impulse(a, ra, best, -J);
    impulse(b, rb, best, J);
  }
  const share = b.mass / (a.mass + b.mass),
    correction = Math.min(depth, 0.3) * 0.5;
  for (const [axis, key] of ["x", "y", "z"].entries()) {
    a[key] -= best[axis] * correction * share;
    b[key] += best[axis] * correction * (1 - share);
  }
}
