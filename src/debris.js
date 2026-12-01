import {releasingChute, VOLLEY_SECONDS} from "./storm-variants.js";
import { machineTime } from "./pressure.js";
import { lostAt } from "./ground-collapse.js";
import { releaseUnsupportedRubble } from "./panels.js";
import {
  G,
  clamp,
  randomAt,
  waterHeightAt,
  surgeAt,
  wallBreaches,
  vortexAt,
} from "./disasters.js";

import {
  stepPanel,
  settleRubble,
  rockOnRubble,
  panelContactPlayer,
  panelContactRock,
  panelWalls,
  collidePanels,
} from "./panels.js";
import {
  damageProp,
  obstaclePresent,
  recordImpact,
  recordPanelMotion,
  strikeFloor,
} from "./structures.js";

function stone(id, kind, x, y, z, vx, vy, vz, radius) {
  // Spherical equivalent volume of fractured granite. Metres, kilograms, seconds.
  return {
    id,
    kind,
    x,
    y,
    z,
    vx,
    vy,
    vz,
    radius,
    mass: Math.round((2600 * 4 * Math.PI * radius ** 3) / 3),
    age: 0,
    bounces: 0,
  };
}

function emitSlide(game, map, volley) {
  const src = releasingChute(game.hazard.slide,volley),
    seed = game.seed ^ 65443;
  for (let i = 0; i < 2; i++) {
    const id = volley * 2 + i,
      jitter = randomAt(seed, id * 4);
    const cross = i === 0 ? Math.sin(volley*1.73)*.42 : (jitter-.5)*src.width;
    const upstream = i === 0 ? 0 : randomAt(seed,id+731)*2.1;
    const x = src.x - src.dz*cross - src.dx*upstream,
      z = src.z + src.dx*cross - src.dz*upstream;
    if (lostAt(game,x,z)) continue;
    const radius = i === 0 ? 1.05 + .18*randomAt(seed,id*4+1) : .65 + .64*randomAt(seed,id*4+1);
    const speed = (src.speed ?? 10) * (i === 0 ? 1 : .91 + .14*randomAt(seed,id*4+2));
    // The edge of the talus fan sheds at changing angles as successive strips give way.
    const spread = i === 0 ? 0 : .15*Math.sin(volley*1.14 + jitter*.8);
    const vx = (src.dx*Math.cos(spread)-src.dz*Math.sin(spread))*speed;
    const vz = (src.dz*Math.cos(spread)+src.dx*Math.sin(spread))*speed;
    const exitHeight = radius + 0.28 + randomAt(seed, id * 4 + 3) * 0.62;
    game.debris.push(
      stone(
        id,
        "slide",
        x,
        map.groundHeight(x, z) + exitHeight,
        z,
        vx,
        -0.7,
        vz,
        radius,
      ),
    );
  }
  // A secondary runout intercepts the seaward face of the rockfall barrier.
  // These bodies use the same wall collision as rocks in the main chute.
  if (!game.hazard.slide.branch && volley % 3 === 0) {
    const id = 1000 + volley,
      r = 0.58 + 0.24 * randomAt(seed, id);
    const x = map.BERM.x + (randomAt(seed, id + 1) - 0.5) * 3.9;
    const z = map.BERM.z - 7.4;
    if (lostAt(game,x,z)) return;
    game.debris.push(
      stone(
        id,
        "slide",
        x,
        map.groundHeight(x, z) + r + 0.24,
        z,
        0,
        -0.2,
        7.5,
        r,
      ),
    );
  }
}

function sphereCollisions(bodies) {
  for (let a = 0; a < bodies.length; a++) {
    const p = bodies[a];
    for (let j = a + 1; j < bodies.length; j++) {
      const q = bodies[j],
        dx = q.x - p.x,
        dy = q.y - p.y,
        dz = q.z - p.z,
        min = p.radius + q.radius;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared >= min * min || squared < 0.000001) continue;
      const d = Math.sqrt(squared),
        nx = dx / d,
        ny = dy / d,
        nz = dz / d;
      const pShare = q.mass / (p.mass + q.mass),
        qShare = 1 - pShare,
        penetration = (min - d) * 0.65;
      p.x -= nx * penetration * pShare;
      p.y -= ny * penetration * pShare;
      p.z -= nz * penetration * pShare;
      q.x += nx * penetration * qShare;
      q.y += ny * penetration * qShare;
      q.z += nz * penetration * qShare;
      const closing =
        (q.vx - p.vx) * nx + (q.vy - p.vy) * ny + (q.vz - p.vz) * nz;
      if (closing >= 0) continue;
      const impulse = -(1 + 0.21) * closing;
      p.vx -= nx * impulse * pShare;
      p.vy -= ny * impulse * pShare;
      p.vz -= nz * impulse * pShare;
      q.vx += nx * impulse * qShare;
      q.vy += ny * impulse * qShare;
      q.vz += nz * impulse * qShare;
    }
  }
}

function settle(b, map, dt, game) {
  const lastBottom = b.y - b.radius;
  b.age += dt;
  b.vy -= G * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (lostAt(game, b.x, b.z)) return;
  let ground = map.groundHeight(b.x, b.z);
  const roof = map.roofHeight?.(b.x, b.z, game.destroyed);
  const onRoof = roof != null && lastBottom >= roof - 0.1;
  if (onRoof) ground = Math.max(ground, roof);
  if (b.y > ground + b.radius) return;
  b.y = ground + b.radius;
  const slopeX = onRoof
    ? 0
    : (map.groundHeight(b.x + 0.2, b.z) - map.groundHeight(b.x - 0.2, b.z)) /
      0.4;
  const slopeZ = onRoof
    ? 0
    : (map.groundHeight(b.x, b.z + 0.2) - map.groundHeight(b.x, b.z - 0.2)) /
      0.4;
  const inv = 1 / Math.hypot(slopeX, 1, slopeZ),
    nx = -slopeX * inv,
    ny = inv,
    nz = -slopeZ * inv;
  const incoming = b.vx * nx + b.vy * ny + b.vz * nz;
  if (incoming >= 0) return;
  const restitution = incoming < -1.5 ? (b.kind === "slide" ? 0.13 : 0.26) : 0;
  if (restitution) {
    if (!b.bounces && incoming < -3)
      recordImpact(
        game,
        b.kind === "fragment" ? "collapse" : "rock",
        b.x,
        b.z,
        b.radius * 1.7,
      );
    b.bounces++;
  }
  const normalImpulse = -(1 + restitution) * incoming;
  const tx = b.vx - incoming * nx,
    ty = b.vy - incoming * ny,
    tz = b.vz - incoming * nz;
  const speed = Math.hypot(tx, ty, tz);
  const mu = b.kind === "slide" || b.kind === "quake" ? 0.095 : 0.32;
  const friction = Math.min(1, (mu * normalImpulse) / Math.max(0.0001, speed));
  b.vx += normalImpulse * nx - tx * friction;
  b.vy += normalImpulse * ny - ty * friction;
  b.vz += normalImpulse * nz - tz * friction;
}

function reboundOffWalls(b, map, game) {
  for (const o of map.nearbyObstacles?.(b.x, b.z, b.radius + 1) ??
    map.obstacles) {
    if (!obstaclePresent(game, o)) continue;
    const dx = b.x - o.x,
      dz = b.z - o.z,
      min = b.radius + o.r;
    if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
    const d = Math.hypot(dx, dz);
    if (d >= min || d < 0.0001) continue;
    const base=map.groundHeight(o.x,o.z);
    if (b.y-b.radius > base+(o.height??3.1)) continue;
    if (o.bands && !o.bands.some(([lo,hi]) =>
      b.y+b.radius > base+lo && b.y-b.radius < base+hi)) continue;
    const nx = dx / d,
      nz = dz / d;
    b.x = o.x + nx * min;
    b.z = o.z + nz * min;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      if ((o.propId || o.partId) && vn < -1.4) {
        const prop = o.partId
          ? map.parts.find((it) => it.id === o.partId)
          : map.props?.find((item) => item.id === o.propId);
        if (prop) damageProp(game, prop, 0.5 * b.mass * vn * vn * 0.015);
      }
      b.vx -= 1.18 * vn * nx;
      b.vz -= 1.18 * vn * nz;
    }
  }
}

function transportFragments(game, map, b, dt) {
  if (b.kind !== "fragment" || lostAt(game, b.x, b.z)) return;
  const { hazard: h, disaster } = game;
  if (disaster === "tsunami") {
    const wet = clamp(
      (waterHeightAt(h, b.x, b.z) - b.y + b.radius) / (2 * b.radius),
      0,
      1,
    );
    if (!wet) return;
    const volume = (4 * Math.PI * b.radius ** 3) / 3;
    b.vy += ((G * 1025 * volume) / b.mass) * wet * dt;
    const surge = surgeAt(h, b.x, b.z);
    const dx = h.dirX * surge - b.vx,
      dz = h.dirZ * surge - b.vz;
    const k =
      (0.5 * 1025 * Math.PI * b.radius ** 2 * Math.hypot(dx, dz) * wet * dt) /
      b.mass;
    b.vx += (dx * k) / (1 + k);
    b.vz += (dz * k) / (1 + k);
    b.vy /= 1 + 2.5 * wet * dt;
  } else if (disaster === "tornado") {
    const wind = vortexAt(h, b.x, b.z, b.y - map.groundHeight(b.x, b.z));
    const dx = wind.ux - b.vx,
      dz = wind.uz - b.vz,
      dy = wind.up - b.vy;
    const k =
      (0.5 * 1.225 * Math.PI * b.radius ** 2 * Math.hypot(dx, dy, dz) * dt) /
      b.mass;
    b.vx += (dx * k) / (1 + k);
    b.vz += (dz * k) / (1 + k);
    b.vy += (dy * k) / (1 + k);
  }
}
export function stepDebris(game, map, dt) {
  if (
    game.phase !== "impact" &&
    !(game.collapse && (game.phase === "recovery" || game.debris.length))
  )
    return;
  releaseUnsupportedRubble(game);
  const isSlide = game.disaster === "landslide" && game.phase === "impact";
  if (isSlide) {
    // Cycle rounds release volleys on a clock that speeds up with pressure.
    const volley = Math.floor(machineTime(game, game.elapsed) / VOLLEY_SECONDS) + 1;
    if (game.falls < volley) emitSlide(game, map, game.falls++);
  }
  for (const b of game.debris) {
    if (b.kind === "panel") {
      let interval = dt;
      if (b.coarse) {
        b.carriedTime += dt;
        if (b.carriedTime < 1 / 15 - 1e-8) continue;
        interval = b.carriedTime;
        b.carriedTime = 0;
      }
      stepPanel(game, map, b, interval, strikeFloor);
      panelWalls(game, map, b, obstaclePresent);
      recordPanelMotion(game, b);
      continue;
    }
    transportFragments(game, map, b, dt);
    settle(b, map, dt, game);
    reboundOffWalls(b, map, game);
    if (game.rubble?.length) rockOnRubble(game, b);
  }
  const balls = game.debris.filter((b) => b.kind !== "panel");
  sphereCollisions(balls);
  for (const panel of game.debris)
    if (panel.kind === "panel" && !panel.coarse)
      for (const rock of balls)
        if (
          Math.hypot(panel.x - rock.x, panel.z - rock.z) <
          panel.radius + rock.radius
        )
          panelContactRock(panel, rock);
  const plates = game.debris.filter((b) => b.kind === "panel" && !b.coarse);
  for (let i = 0; i < plates.length; i++)
    for (let j = i + 1; j < plates.length; j++)
      collidePanels(plates[i], plates[j]);
  game.debris = game.debris.filter((b) => {
    if (b.y < -30 || Math.hypot(b.x, b.z) >= map.radius + 3) return false;
    if (b.kind !== "panel") return b.age < (isSlide ? 10 : 6);
    if (b.restTime < 0.7) return true;
    settleRubble(game, b);
    return false;
  });
}

export function collidePlayer(game, p) {
  const map = game.map,
    interior = map?.buildingAt?.(p.x, p.z, game.destroyed);
  const intact =
    interior &&
    p.y < (map.roofHeight(p.x, p.z, game.destroyed) ?? -Infinity) - 0.25 &&
    (!game.doors?.[interior.doorId] ||
      (interior.hero && p.y >= interior.floor + interior.rise - 0.3)) &&
    !wallBreaches(interior, game.destroyed, p.y);
  for (const b of game.debris) {
    if (
      intact &&
      ((b.kind === "panel" && !b.partId?.startsWith(interior.id + ":")) ||
        map.buildingAt(b.x, b.z, game.destroyed)?.id !== interior.id)
    )
      continue;
    if (b.kind === "panel") {
      if (Math.hypot(p.x - b.x, p.z - b.z) < b.radius + 0.4)
        panelContactPlayer(b, p);
      continue;
    }
    if (p.grace > 0) continue;
    const dx = p.x - b.x,
      dz = p.z - b.z,
      yOff = clamp(b.y, p.y + 0.32, p.y + 1.48) - b.y;
    const reach = b.radius + 0.34,
      squared = dx * dx + dz * dz + yOff * yOff;
    if (squared > reach * reach) continue;
    const d = Math.max(0.001, Math.sqrt(squared));
    const nx = dx / d,
      ny = yOff / d,
      nz = dz / d;
    const closing =
      (b.vx - p.vx) * nx + (b.vy - p.vy) * ny + (b.vz - p.vz) * nz;
    if (closing < 2.15) continue;
    // Reduced mass of the rock and a 78 kg responder couples momentum to the capsule.
    const effectiveMass = (78 * b.mass) / (78 + b.mass);
    const energy = 0.5 * effectiveMass * closing * closing;
    const rock = b.kind === "quake" || b.kind === "slide";
    p.hp -= rock ? Math.min(116, energy * .033) : Math.min(71, energy * .016);
    const kick = Math.min(8, ((closing * effectiveMass) / 78) * 0.56);
    p.vx += nx * kick;
    p.vy += Math.max(0, ny * kick);
    p.vz += nz * kick;
    p.grace = 0.72;
    return;
  }
}
