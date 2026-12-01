import {quakeMotionAt} from "./storm-variants.js";
import { venueSurfaces } from "./venue-interiors.js";
import { lostAt } from "./ground-collapse.js";
import {
  clamp,
  fireHeatAt,
  hailCoverageAt,
  randomAt,
  surgeAt,
  vortexAt,
  waterHeightAt,
} from "./disasters.js";

import { spawnPanel } from "./panels.js";

// Damage accumulation is authoritative. Completed failures and nearby warnings go on the wire.
const simulations = new WeakMap();
const hailFragility = {
  civicTimber: 0.4,
  civicSteel: 0.13,
  instruments: 1.5,
  hay: 1.15,
  building: 0.45,
  crates: 0.85,
  lifering: 1.2,
  scaffold: 0.85,
  tree: 0.05,
  fence: 0.48,
  pallet: 0.49,
};
const fuel = {
  civicTimber: 1.12,
  civicSteel: 0.018,
  tree: 1.25,
  hay: 1.7,
  woodpile: 1.45,
  logs: 0.95,
  fence: 1.2,
  pallet: 1.25,
  crates: 1,
  rope: 1.2,
  stump: 0.5,
  building: 0.75,
};
const heavyMaterials = new Set([
  "civicSteel",
  "pipe",
  "tractor",
  "boulder",
  "barrier",
  "drums",
  "scaffold",
]);
function integrity(game) {
  let state = simulations.get(game);
  if (!state || state.seed !== game.seed || state.destroyed !== game.destroyed) {
    state = {
      seed: game.seed,
      destroyed: game.destroyed,
      tick: -1,
      hp: new Map(),
      serial: 0,
      pending: [],
      failureAt: new Map(),
      releaseAt: new Map(),
      pendingParts: new Map(),
      motions: new Map(),
    };
    simulations.set(game, state);
  }
  return state;
}

export function obstaclePresent(game, wall) {
  return !(
    lostAt(game, wall.x, wall.z) ||
    (game.collapse &&
      (game.groundPlan?.anchors.get(wall.partId || wall.propId)?.at ??
        Infinity) <= game.collapse.t) ||
    (wall.partId && game.destroyed?.[wall.partId]) ||
    (wall.propId && game.destroyed?.[wall.propId]) ||
    (wall.buildingId && game.destroyed?.[wall.buildingId]) ||
    (wall.doorId && game.doors?.[wall.doorId])
  );
}

function densityBody(id, kind, x, y, z, vx, vy, vz, radius, density) {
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
    mass: Math.round((density * 4 * Math.PI * radius ** 3) / 3),
    age: 0,
    bounces: 0,
  };
}

export function recordImpact(game, type, x, z, radius) {
  if (!game.hazard) return;
  const s = integrity(game),
    h = game.hazard;
  (h.impacts ??= []).push({
    id: ++s.serial,
    type,
    x,
    z,
    radius,
    at: game.elapsed,
  });
  if (h.impacts.length > 6) h.impacts.shift();
}

function fracture(game, part, stage, v) {
  const e = {
    id: ++integrity(game).serial,
    partId: part.id,
    stage,
    hazard: game.disaster,
    at: Math.round(game.elapsed * 100) / 100,
    x: part.x,
    y: part.y,
    z: part.z,
    vx: v.vx,
    vy: v.vy,
    vz: v.vz,
  };
  game.fractures.push(e);
  if (game.fractures.length > 48) game.fractures.shift();
}

// Release the first unsupported wall and the roof on the shared foundation timeline.
export function stepFoundations(game) {
  const state=integrity(game),events=game.groundPlan.releases;
  state.footingIndex??=0;
  while(state.footingIndex<events.length && events[state.footingIndex].time<=game.collapse.t){
    const event=events[state.footingIndex++], p=event.part;
    if(game.destroyed[p.id] || game.destroyed[p.buildingId])continue;
    const foundation=game.groundPlan.anchors.get(p.buildingId);
    const dx=p.x-foundation.x,dz=p.z-foundation.z,len=Math.hypot(dx,dz)||1;
    const impulse={vx:.74*dx/len,vy:-.22,vz:.74*dz/len};
    if(event.crack){
      game.strain[p.id]=2;fracture(game,p,"crack",impulse);
    }else{
      state.pendingParts.delete(p.id);delete game.strain[p.id];game.destroyed[p.id]=true;
      fracture(game,p,"break",impulse);
      spawnPanel(game,p,150000 + ++state.serial,impulse);
      recordImpact(game,"collapse",p.x,p.z,Math.min(4,p.r));
    }
  }
}

// Estimate the impulse as loaded fasteners let go. Subsequent motion follows fluid forces and contacts.
function releaseVelocity(game, part) {
  const h = game.hazard;
  let vx = 0,
    vy = 0,
    vz = 0;
  if (game.disaster === "tornado" && h.peakWind) {
    const wind = vortexAt(
      h,
      part.x,
      part.z,
      part.y - game.map.groundHeight(part.x, part.z),
    );
    const flat = part.role === "roof" || part.role === "floor";
    const area = part.width * (flat ? part.depth : part.height);
    const sigma = Math.max(7, part.mass / area);
    const normal = flat
      ? wind.up
      : Math.abs(wind.ux * Math.sin(part.rot) + wind.uz * Math.cos(part.rot));
    const gain = Math.min(0.32, (0.5 * 1.225 * 1.15 * normal * 0.2) / sigma);
    vx = wind.ux * gain;
    vz = wind.uz * gain;
    vy = wind.up * gain * (flat ? 1 : 0.65);
  } else if (game.disaster === "tsunami" && h.width) {
    const depth = waterHeightAt(h, part.x, part.z) - (part.y - part.height / 2);
    const share = clamp(depth / Math.max(0.24, part.height), 0, 1);
    const speed = clamp(surgeAt(h, part.x, part.z) * 0.47, -5.2, 5.2) * share;
    vx = h.dirX * speed;
    vz = h.dirZ * speed;
  } else if (game.disaster === "quake" && h.quake?.aftershock) {
    const motion=quakeMotionAt(h.quake,game.elapsed,part.x,part.z);
    vx=1.4*h.intensity*motion.ax;vz=1.4*h.intensity*motion.az;
  } else if (game.disaster === "quake" && h.quake) {
    const x = part.x - h.quake.x,
      z = part.z - h.quake.z,
      r = Math.hypot(x, z) || 1;
    const gain =
      (1.1 + 0.65 * Math.cos((game.elapsed - r / h.quake.speed) * 8)) *
      h.intensity;
    vx = (gain * x) / r;
    vz = (gain * z) / r;
  }
  return { vx, vy, vz };
}

export function recordPanelMotion(game, b) {
  const st = integrity(game);
  const previous = st.motions.get(b.partId) ?? 0;
  const rise = b.y - b.origin.y,
    travel = Math.hypot(b.x - b.origin.x, b.z - b.origin.z);
  let stage;
  if (!(previous & 1) && rise > 0.65 && b.vy > 0.5) stage = "lift";
  else if (!(previous & 2) && travel > 1.1 && Math.hypot(b.vx, b.vz) > 1.3)
    stage = "slide";
  else if (!(previous & 4) && rise < -0.75 && b.vy < -0.8) stage = "drop";
  if (!stage) return;
  st.motions.set(
    b.partId,
    previous | (stage === "lift" ? 1 : stage === "slide" ? 2 : 4),
  );
  fracture(game, { id: b.partId, x: b.x, y: b.y, z: b.z }, stage, b);
}

export function damageProp(game, item, amount, gradual = false) {
  if (
    !item?.destructible ||
    game.destroyed[item.id] ||
    game.destroyed[item.buildingId] ||
    lostAt(game, item.x, item.z) ||
    amount <= 0
  )
    return;
  const s = integrity(game);
  if (item.type === "building" && game.map.parts) {
    const candidates = game.map.parts.filter(
      (p) => p.buildingId === item.id && !game.destroyed[p.id],
    );
    if (candidates.length)
      damageProp(
        game,
        candidates[
          Math.floor(randomAt(game.seed, s.serial + 7) * candidates.length)
        ],
        amount,
      );
    return;
  }
  const hp = (s.hp.get(item.id) ?? item.hp ?? 50) - amount;
  if (gradual && item.type === "part") {
    const level = hp < item.hp * 0.35 ? 2 : hp < item.hp * 0.69 ? 1 : 0;
    if (level > (game.strain[item.id] || 0)) {
      game.strain[item.id] = level;
      if (level === 2) {
        s.releaseAt.set(item.id, game.elapsed + 1.35);
        fracture(game, item, "crack", releaseVelocity(game, item));
      }
    }
  }
  if (hp > 0) {
    s.hp.set(item.id, hp);
    return;
  }
  if (item.type === "part") {
    s.hp.set(item.id, 0);
    const due = Math.max(
      s.releaseAt.get(item.id) ?? 0,
      (s.failureAt.get(item.buildingId) ?? -1) + 0.4,
    );
    if (game.elapsed + 0.00001 < due) {
      s.pendingParts.set(item.id, { item, due });
      return;
    }
    s.pendingParts.delete(item.id);
    delete game.strain[item.id];
    s.failureAt.set(item.buildingId, game.elapsed);
    game.destroyed[item.id] = true;
    recordImpact(
      game,
      "collapse",
      item.x,
      item.z,
      Math.max(1.5, item.r * 0.65),
    );
    const v = releaseVelocity(game, item);
    fracture(game, item, "break", v);
    spawnPanel(game, item, 150000 + ++s.serial, v);
    return;
  }
  game.destroyed[item.id] = true;
  recordImpact(game, "collapse", item.x, item.z, Math.max(1.6, item.r || 2));
  // A failed panel throws real fragments. Their collisions use the same reduced-mass solver as boulders.
  for (let i = 0; i < 2 && game.debris.length < 24; i++) {
    const id = 100000 + ++s.serial,
      a = randomAt(game.seed, id) * Math.PI * 2;
    const base = game.map.groundHeight(item.x, item.z);
    const radius = 0.32 + 0.22 * randomAt(game.seed, id + 1);
    game.debris.push(
      densityBody(
        id,
        "fragment",
        item.x + Math.cos(a) * 0.75,
        base + (item.height ?? 3) * 0.82,
        item.z + Math.sin(a) * 0.75,
        Math.cos(a) * 2.8,
        -0.5,
        Math.sin(a) * 2.8,
        radius,
        heavyMaterials.has(item.type) ? 2200 : 680,
      ),
    );
  }
}

// A falling slab can crack the deck beneath it; use the normal impact energy and distribute it over the contact patch.
export function strikeFloor(game, body, x, z, elevation, speed) {
  const house = game.map.buildingAt(x, z, game.destroyed);
  if (!house?.parts) return;
  const parts = integrity(game).parts?.get(house.id);
  let deckId;
  if (house.interior) {
    const { u, v } = game.map.localPoint(house, x, z);
    venueSurfaces(house, u, v, game.destroyed, (height, key) => {
      if (Math.abs(height - elevation) < .36) deckId = house.parts[key];
    });
  }
  const target = parts?.find(
    (p) =>
      !game.destroyed[p.id] && (p.id === deckId ||
        ((p.role === "roof" || (p.role === "floor" && !house.interior)) &&
          Math.abs(p.y - elevation) < 0.36)),
  );
  if (!target || target.id === body.partId || body.hitFloors.has(target.id))
    return;
  body.hitFloors.add(target.id);
  const energy = 0.5 * body.mass * speed * speed;
  const spread = Math.max(1, Math.sqrt(body.width * body.depth) / 2.8);
  damageProp(
    game,
    target,
    Math.min(target.hp * 1.4, (energy * 0.005) / spread),
    true,
  );
}

function chooseQuakeEvent(game, state) {
  const { map } = game;
  const number = Math.floor(state.tick / 5),
    id = ++state.serial;
  const channel = game.hazard.quake?.runout;
  if (channel && number % 3 !== 1) {
    const lane = number % 4 === 2 && channel.branch ? channel.branch : channel;
    const across = Math.sin(number * 1.97) * 1.3;
    const sourceX = lane.x - lane.dz * across, sourceZ = lane.z + lane.dx * across;
    const release = game.elapsed + 1.5;
    return {id, type:"rock", sourceX, sourceZ, dx:lane.dx, dz:lane.dz, speed:lane.speed,
      x:sourceX+lane.dx*lane.run, z:sourceZ+lane.dz*lane.run, run:lane.run,
      release, at:release+lane.run/lane.speed, radius:2.3};
  }
  const alive = game.players.filter((p) => p.alive && !p.spectating);
  let p = alive[number % Math.max(1, alive.length)] || {
    ...map.SPAWN,
    vx: 0,
    vz: 0,
  };
  if (
    game.mode !== "classic" &&
    map.protectedAt("quake", p.x, p.z, game.destroyed)
  )
    p = { ...map.SPAWN, vx: 0, vz: 0 };

  const targets = (map.props ?? []).filter(
    (o) => o.destructible && !game.destroyed[o.id] && !lostAt(game,o.x,o.z),
  );
  targets.sort(
    (a, b) =>
      Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
  );
  if (game.mode === "classic") {
    const nearest = targets[0];
    // Shaking does not conjure rocks at an isolated player: release hazards where material is present.
    if (nearest && Math.hypot(p.x - nearest.x, p.z - nearest.z) > 5.8)
      p = { x: nearest.x, z: nearest.z, vx: 0, vz: 0 };
  }
  const prop =
    number % 3 === 1
      ? targets[
          Math.floor(
            randomAt(game.seed, number * 13) * Math.min(targets.length, 4),
          )
        ]
      : null;
  const t = prop ?? p;
  const theta = 2 * Math.PI * randomAt(game.seed, number * 13 + 5);
  const dx = Math.cos(theta),
    dz = Math.sin(theta);
  const lead = prop ? 0 : clamp(Math.hypot(p.vx, p.vz) * 0.7, 0, 3);
  const ex = prop
    ? t.x
    : t.x + (p.vx / (Math.hypot(p.vx, p.vz) || 1)) * lead + dx * 2.8;
  const ez = prop
    ? t.z
    : t.z + (p.vz / (Math.hypot(p.vx, p.vz) || 1)) * lead + dz * 2.8;
  // Launch from several opposing slopes. The warning identifies the lane and first impact ahead of release.
  const run = prop ? 0 : 8 + 8 * randomAt(game.seed, number * 13 + 6);
  const release = game.elapsed + 1.45;
  return {
    id,
    type: prop ? "collapse" : "rock",
    x: ex,
    z: ez,
    sourceX: ex - dx * run,
    sourceZ: ez - dz * run,
    dx,
    dz,
    run,
    prop,
    release,
    at: release + (prop ? 0.55 : run / 11),
    radius: prop ? 3.2 : 2.2,
  };
}

function driveQuake(game, state) {
  state.pending = state.pending.filter(e =>
    game.elapsed < e.at + 0.55 && (e.fired || !lostAt(game, e.sourceX, e.sourceZ)));
  for (const e of state.pending) {
    if (game.elapsed < e.release || e.fired) continue;
    e.fired = true;
    if (e.prop) {
      damageProp(game, e.prop, 9999);
      continue;
    }
    const radius = (e.speed ? .94 : .64) + randomAt(game.seed, e.id) * .45;
    const base = game.map.groundHeight(e.sourceX, e.sourceZ);
    game.debris.push(
      densityBody(
        200000 + e.id,
        "quake",
        e.sourceX,
        base + radius + (e.speed ? .6 : 1.4),
        e.sourceZ,
        e.dx * (e.speed ?? 11),
        -0.7,
        e.dz * (e.speed ?? 11),
        radius,
        2600,
      ),
    );
  }
  game.hazard.events = state.pending.map(
    ({ id, type, x, z, sourceX, sourceZ, at, radius }) => ({
      id,
      type,
      x,
      z,
      sourceX,
      sourceZ,
      at,
      time: game.elapsed - at,
      radius,
    }),
  );
}

const corners = ["supportFL", "supportFR", "supportRL", "supportRR"];
const wallCorners = {
  front: [0, 1],
  rear: [2, 3],
  left: [0, 2],
  right: [1, 3],
};

function structureLoads(game, state, secondary) {
  const map = game.map,
    h = game.hazard;
  // A concentrated blow puts additional load into the affected span. Its normal
  // material strength, progressive failure and falling panel physics still apply.
  const cellLoads=new Map();
  for (const field of [h,secondary?.hazard]) for (const e of field?.localEvents ?? []) {
    if (!e.targetPart) continue;
    const f=(game.elapsed-e.start-e.lead)/e.duration;
    if (f<=0 || f>=1) continue;
    const force={hail:55,tornado:86,landslide:115,quake:95}[e.kind] * Math.sin(Math.PI*f);
    cellLoads.set(e.targetPart,Math.max(cellLoads.get(e.targetPart) || 0,force));
  }
  for (const house of map.buildings ?? []) {
    if (!house.parts || game.destroyed[house.id]) continue;
    const failed = corners.map((k) => !!game.destroyed[house.parts[k]]);
    const missing = failed.filter(Boolean).length;
    const missingWalls = ["front", "rear", "left", "right"].filter(
      (k) => game.destroyed[house.parts[k]],
    ).length;
    for (const p of house.structuralParts ?? state.parts.get(house.id) ?? []) {
      if (game.destroyed[p.id]) continue;
      const footing = p.y - p.height / 2;
      const weakness =
        0.72 +
        0.55 *
          randomAt(
            game.seed,
            p.id.split("").reduce((a, c) => (31 * a + c.charCodeAt(0)) | 0, 3),
          );
      let load = 0;
      if (game.disaster === "tsunami") {
        const depth = Math.max(0, waterHeightAt(h, p.x, p.z) - footing);
        const surge = surgeAt(h, p.x, p.z);
        // The upstream facade takes the stagnation pressure first. Openings equalize pressure across the envelope.
        const nx = p.x - house.x,
          nz = p.z - house.z,
          length = Math.hypot(nx, nz) || 1;
        const face = (-(nx * h.dirX + nz * h.dirZ) / length) * Math.sign(surge);
        const immersed = Math.min(depth, p.height);
        const head = immersed * Math.max(0, depth - immersed * 0.5);
        const ram = immersed * surge * surge * 0.09;
        if (p.role === "wall")
          load =
            (6.4 * head + ram) *
            (0.22 + 0.85 * Math.max(0, face) + 0.14 * missingWalls);
        else if (p.role === "support") load = 1.6 * head + 0.22 * ram;
        else load = depth * (1.8 + 0.6 * missingWalls);
      } else if (game.disaster === "tornado") {
        const wind = vortexAt(h, p.x, p.z, p.y - map.groundHeight(p.x, p.z));
        const normal = Math.abs(
          wind.ux * Math.sin(p.rot) + wind.uz * Math.cos(p.rot),
        );
        const offset = Math.hypot(p.x - house.x, p.z - house.z) || 1;
        const facing =
          -((p.x - house.x) * wind.ux + (p.z - house.z) * wind.uz) /
          (offset * (wind.wind || 1));
        // Wind pressure is proportional to normal velocity squared. Breached walls pressurize the roof underside.
        if (p.role === "roof")
          load =
            Math.max(
              0,
              wind.wind ** 2 * (0.8 + 0.38 * missingWalls) +
                1.25 * wind.up ** 2 -
                165,
            ) * 0.085;
        else if (p.role === "wall")
          load = Math.max(0, normal ** 2 - 105) * (facing > 0 ? 0.14 : 0.052);
        else if (p.role === "support")
          load = Math.max(0, wind.wind ** 2 - 155) * 0.041;
        else load = Math.max(0, wind.up ** 2 - 165) * 0.016 * missingWalls;
      } else if (game.disaster === "quake") {
        const q = h.quake,
          d = Math.hypot(q.x - p.x, q.z - p.z),
          elapsed = game.elapsed - d / q.speed;
        if (q.aftershock) {
          const motion=quakeMotionAt(q,game.elapsed,p.x,p.z);
          load=87*motion.level*h.intensity*(p.role === "support" ? 1.66 : p.role === "wall"? .75 : .48);
        } else if (elapsed > 0)
          load =
            ((65 * Math.exp(-(elapsed % q.cycle) * 0.7) * h.intensity) /
              (1 + 0.021 * d + 0.00065 * d * d)) *
            (p.role === "support" ? 1.52 : p.role === "wall" ? 0.64 : 0.45);
      } else if (game.disaster === "wildfire") {
        load =
          33 *
          fireHeatAt(map, h.fire, p.x, p.z, game.destroyed, true) *
          (p.material === "timber" ? 1 : 0.25);
      } else if (game.disaster === "hail" && p.role === "roof")
        load = 3.8 * h.intensity * hailCoverageAt(h, p.x, p.z);
      if (secondary?.disaster === "hail" && p.role === "roof")
        load += 3.8 * secondary.hazard.intensity * hailCoverageAt(secondary.hazard, p.x, p.z);
      // Reactions redistribute to neighbouring columns; an adjacent failed pair leaves an entire edge cantilevered.
      if (missing && p.role === "support") {
        const corner = corners.indexOf(p.section);
        if (corner >= 0)
          load +=
            17 * (+failed[corner ^ 1] + +failed[corner ^ 2]) +
            5 * +failed[corner ^ 3];
      }
      const supports = wallCorners[p.face || p.section];
      if (p.role === "wall" && supports) {
        const [i, j] = supports;
        load += failed[i] && failed[j] ? 115 : failed[i] || failed[j] ? 15 : 0;
      }
      if ((p.role === "roof" || p.role === "floor") && missing >= 2) {
        const edge = Object.values(wallCorners).some(
          ([i, j]) => failed[i] && failed[j],
        );
        load += missing >= 3 ? 110 : edge ? 46 : 22;
      }
      load+=cellLoads.get(p.id) || 0;
      if (load > 0) damageProp(game, p, (load * weakness) / 3, true);
    }
  }
}
function hailLoad(game, item, h) {
  return (
    (1 +
      7 *
        randomAt(
          game.seed,
          String(item.id)
            .split("")
            .reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0),
        )) *
    h.intensity *
    hailCoverageAt(h, item.x, item.z) *
    (hailFragility[item.type] ?? 0.04)
  );
}

export function stepDamage(
  game,
  dt,
  pulse,
  secondary = null,
  secondaryPulse = false,
) {
  const st = integrity(game),
    h = game.hazard,
    map = game.map;
  if (game.fractures.length && game.elapsed - game.fractures[0].at > 3.2)
    game.fractures = game.fractures.filter((e) => game.elapsed - e.at <= 3.2);
  for (const entry of st.pendingParts.values()) {
    const part = entry.item;
    if (game.destroyed[part.id] || game.destroyed[part.buildingId] || lostAt(game, part.x, part.z)) {
      st.pendingParts.delete(part.id);
      continue;
    }
    if (game.elapsed + 0.00001 >= entry.due)
      damageProp(game, part, 0.01, true);
  }
  if (h.impacts)
    h.impacts = h.impacts.filter((i) => game.elapsed - i.at < 0.85);
  const tick = Math.floor(game.elapsed * 3);
  if (tick !== st.tick) {
    st.tick = tick;
    if (game.disaster === "quake" && tick % 5 === 0) {
      const event = chooseQuakeEvent(game, st);
      const after = h.quake?.aftershock;
      // Fractured talus keeps running out for several seconds after a wave packet passes.
      const settling = after && game.elapsed >= after.onset && game.elapsed < after.onset + 4.8;
      if (!after || settling || quakeMotionAt(h.quake, game.elapsed, event.sourceX, event.sourceZ).level > .16)
        st.pending.push(event);
    }
    if (!st.parts) {
      st.parts = new Map();
      for (const p of map.parts ?? []) {
        if (!st.parts.has(p.buildingId)) st.parts.set(p.buildingId, []);
        st.parts.get(p.buildingId).push(p);
      }
    }
    structureLoads(game, st, secondary);
    const candidates = map.props ?? [];
    for (const item of candidates) {
      if (
        !item.destructible ||
        game.destroyed[item.id] ||
        (item.type === "building" && st.parts.has(item.id))
      )
        continue;
      let force = 0;
      const base = map.groundHeight(item.x, item.z);
      if (game.disaster === "tsunami") {
        const submerged = Math.max(0, waterHeightAt(h, item.x, item.z) - base);
        force = 5.5 * submerged * submerged;
      } else if (game.disaster === "tornado") {
        const { wind } = vortexAt(h, item.x, item.z);
        force = Math.max(0, (wind * wind - 95) * 0.16);
      } else if (game.disaster === "hail") {
        // Brittle signs and light structures fail from cumulative repeated hail impacts.
        force = hailLoad(game, item, h);
      } else if (game.disaster === "wildfire") {
        force =
          34 *
          (fuel[item.type] ?? 0.03) *
          fireHeatAt(map, h.fire, item.x, item.z, game.destroyed, true);
      } else if (game.disaster === "landslide" && h.slide && !h.slide.branch) {
        // Split chutes transfer rock impact energy in reboundOffWalls at the point of contact.
        const chute=h.slide;
        const dx = item.x - chute.x, dz = item.z - chute.z;
        const ahead = dx * chute.dx + dz * chute.dz;
        const cross = Math.abs(dx * chute.dz - dz * chute.dx);
        if (ahead > 0 && ahead < game.elapsed * 5.1 && cross < chute.width)
          force = 38 * (1 - cross / chute.width) * h.intensity;
      }
      if (secondary?.disaster === "hail")
        force += hailLoad(game, item, secondary.hazard);
      if (force > 0) damageProp(game, item, force / 3);
    }
  }
  if (game.disaster === "lightning" && pulse && h.strike)
    lightningDamage(game, h.strike);
  if (
    secondary?.disaster === "lightning" &&
    secondaryPulse &&
    secondary.hazard.strike
  )
    lightningDamage(game, secondary.hazard.strike);
  if (game.disaster === "quake") driveQuake(game, st);
}
function lightningDamage(game, strike) {
  const map = game.map;
  recordImpact(game, "lightning", strike.x, strike.z, strike.radius);
  for (const prop of map.props ?? []) {
    const d = Math.hypot(prop.x - strike.x, prop.z - strike.z);
    if (d < strike.radius * 1.3)
      damageProp(game, prop, 210 * (1 - d / (strike.radius * 1.3)));
  }
}
