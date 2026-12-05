import { createCabinMap, createFlightMap } from "./flight-map.js";
import { createCourseMap, isCourse } from "./course.js";
import { isCabinRide } from "./cabin.js";
// The map kind of a round played off the islands: a cabin ride, an obstacle course or the wing.
export const airKind = (flight) => isCabinRide(flight) ? "cabin" : isCourse(flight) ? flight : "flight";
import {dockGrade} from "./dock-and-terrace.js";
import {urbanAssemblies} from "./city-streets.js";
import { refugePlans } from "./refuge-layout.js";
import {
  venuePlans,
  districtLots,
  venueFurniture,
  roofRise,
  roofProfile,
} from "./venue-layout.js";
import { slabAt, landmarkSurfaces, landmarkCanopyAt } from "./landmark-plans.js";
import { venueInterior, venueSurfaces, furnishInterior } from "./venue-interiors.js";
import { createPublicSpace, publicHeight } from "./public-space.js";
import {
  propFootprints,
  siteFootprints,
  surveyGround,
} from "./ground-support.js";
import {
  HEROES,
  installLandmark,
  createParts,
  heroFloor,
} from "./landmark-layout.js";
import { districts, FIELD_IDS, propTypes } from "./districts.js";
import { REGIONS, regionFor } from "./regions.js";
export const MAP_RADIUS = 132;
export const SURVEYED_SEEDS = 4096;
export const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TAU = 2 * Math.PI;
const freeze = Object.freeze;
const point = (x, z) => freeze({ x, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function worldPoint(o, u, v) {
  return point(o.x + u * o.cs + v * o.sn, o.z - u * o.sn + v * o.cs);
}
function localPoint(o, x, z) {
  const dx = x - o.x,
    dz = z - o.z;
  return { u: dx * o.cs - dz * o.sn, v: dx * o.sn + dz * o.cs };
}
function spatialGrid(items, extent, cell = 12) {
  const cells = new Map(),
    key = (x, z) => x * 4096 + z;
  for (const item of items) {
    const r = extent(item);
    for (
      let i = Math.floor((item.x - r) / cell);
      i <= Math.floor((item.x + r) / cell);
      i++
    )
      for (
        let j = Math.floor((item.z - r) / cell);
        j <= Math.floor((item.z + r) / cell);
        j++
      ) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(item);
      }
  }
  const empty = freeze([]);
  for (const arr of cells.values()) freeze(arr);
  return (x, z) =>
    cells.get(key(Math.floor(x / cell), Math.floor(z / cell))) || empty;
}
function generate(seed, safe) {
  const id = safe ? "safe" : FIELD_IDS[seed % FIELD_IDS.length],
    regionId = safe ? null : regionFor(seed, id, SURVEYED_SEEDS),
    region = regionId ? REGIONS[regionId] : null,
    profile = region ? { ...districts[id], ...region.profile, name: region.name } : districts[id],
    radius = profile.radius;
  const random = randomSource(seed ^ (safe ? 182679 : 6879123)),
    range = (a, b) => a + random() * (b - a);
  const choose = (arr) => arr[Math.floor(random() * arr.length)];
  const phi = range(-Math.PI, Math.PI),
    fault = range(-4, 5),
    tide = range(0, TAU);
  const spawn = point(range(-6.5, 6.5), range(7, 16)),
    hub = point(spawn.x + range(-3, 3), spawn.z - 3);
  const targetsOrder = [
    "tsunami",
    "tornado",
    "quake",
    "hail",
    "lightning",
    "landslide",
    "wildfire",
  ];
  const anchors = {},
    ordered = [];
  // Rotate, reflect, and distort the street plan independently of the coastline and weather.
  const sign = random() < 0.5 ? -1 : 1;
  for (let i = 0; i < 7; i++) {
    const a = phi + (sign * i * TAU) / 7 + range(-0.065, 0.065),
      r = safe ? range(17, 21) : range(23.5, 33);
    const p = point(hub.x + Math.sin(a) * r, hub.z + Math.cos(a) * r);
    anchors[targetsOrder[i]] = p;
    ordered.push(p);
  }
  const high = anchors.tsunami,
    bunker = anchors.tornado,
    clearing = anchors.quake,
    canopy = anchors.hail,
    office = anchors.lightning,
    berm = anchors.landslide,
    fire = anchors.wildfire;
  const life = safe ? 9.1 : 13.8;
  const farHill = point(
    Math.sin(phi + 0.8) * radius * 0.62,
    Math.cos(phi + 0.8) * radius * 0.62,
  );
  const streamX = (z) => 48 + fault + 8 * Math.sin(z * 0.041 + tide);
  // River-bound regions keep world orientation because their banks are placed in world space.
  // Hand-picked practice and showcase fields (small seeds) keep their surveyed orientation;
  // rounds of the cycle draw full 32-bit seeds and get a fresh one.
  const macroTurns = !safe && seed >= SURVEYED_SEEDS && id !== "gorge" && id !== "oldtown";
  const macroHash = Math.imul(seed ^ 0x2c1b3c6d, 2246822519) >>> 0;
  const macroAngle = macroTurns ? (macroHash / 4294967296) * TAU : 0,
    macroCos = Math.cos(macroAngle),
    macroSin = Math.sin(macroAngle),
    macroFlip = macroTurns && macroHash & 1 ? -1 : 1;
  function natural(x, z) {
    // Regional landforms (coast ellipse, grades, bays, benches) are turned and sometimes
    // mirrored per visit; the start village, ridge refuge and noise stay in world space.
    const X = macroCos * x * macroFlip - macroSin * z,
      Z = macroSin * x * macroFlip + macroCos * z;
    const u = X / profile.width,
      v = Z / profile.depth;
    const r =
      Math.hypot(u + 0.09 * v, v) +
      0.043 * Math.sin(z * 0.074 + x * 0.031 + tide) +
      0.033 * Math.sin(x * 0.093 - z * 0.043 + phi);
    const h1 = Math.exp(
      -(((x - farHill.x) / 26) ** 2 + ((z - farHill.z) / 32) ** 2),
    );
    const long =
      0.69 * Math.sin(x * 0.054 - z * 0.048 + tide) +
      0.47 * Math.cos(z * 0.081 + x * 0.031 + phi) +
      0.23 * Math.sin(x * 0.203 + z * 0.134);
    let h = 3.45 + long + 4 * h1;
    if (id === "harbor")
      h +=
        2.5 * Math.sin(X * 0.031 + phi) -
        4.7 * smooth(32, 72, Z) * Math.exp(-((X - 14) ** 2) / 680);
    if (id === "farm")
      h +=
        2.35 * Math.sin(X * 0.051 + Z * 0.037 + tide) +
        1.7 * Math.sin(Z * 0.04 + phi) +
        4 * h1;
    if (id === "quarry") {
      const bowl = Math.hypot(X - 35 * Math.sin(phi), Z + 48);
      const bench = clamp((bowl - 9) / 9, 0, 5);
      h +=
        2.52 * (Math.floor(bench) + smooth(0.12, 0.91, bench % 1)) -
        7.2 +
        6 * h1;
    }
    if (id === "freight")
      h +=
        1.1 * Math.cos(Z * 0.115 + tide) +
        2.3 * smooth(19, 33, Math.abs(X)) +
        3 * h1;
    if (id === "research")
      h +=
        2.8 * Math.sin(Z * 0.038 + tide) +
        2.0 * Math.cos(X * 0.042 + phi) +
        6 * h1;
    if (id === "gorge") {
      const wall = Math.abs(X - streamX(Z));
      h +=
        0.24 * Math.min(41, Math.abs(X + 19)) +
        4.3 * Math.sin(Z * 0.048 + phi) +
        13 * h1;
      h -= 16 * (1 - smooth(5, 18, wall));
      h += 2.2 * smooth(27, 31, wall);
    }
    if (id === "forest")
      h +=
        3.1 * Math.sin(X * 0.045 - Z * 0.034 + tide) +
        2 * Math.cos(X * 0.054 + Z * 0.039 + phi) +
        8 * h1;
    if (id === "shipyard") h = 3.14 + .43 * long + 4.6 * h1 + 3.1 * smooth(16, 68, -X) - 1.9 * smooth(38, 76, Z);
    if (id === "hillside") {
      const grade = Math.max(0, (Z * .72 - X * .32 + 29) / 17.5);
      h += 2.7 * (Math.floor(grade) + smooth(.16, .89, grade % 1)) + 8.2 * h1;
    }
    if (id === "downtown") h += 3.1 * smooth(-28, 46, Z) - 2.7 * smooth(13, 64, X);
    if (id === "oldtown") h += 5.0 * smooth(6, 65, Z) - 2.8 * Math.exp(-((X - streamX(Z)) ** 2) / 340);
    if (id === "tramway") h = 3.15 + .39 * long + 3.6 * smooth(21, 62, Math.abs(X)) + 2.2 * h1;
    if (id === "safe") h = 2.9 + 0.62 * long + 3.2 * h1;
    // New regions reshape their base region's land.
    if (regionId === "lagoon") {
      const channel = Math.abs(Z - 22 * Math.sin(X * 0.036 + tide) - 30);
      h += -1.9 - 3.1 * Math.exp(-((channel / 6.5) ** 2)) - 0.9 * Math.sin(X * 0.07 + Z * 0.05 + phi);
    }
    if (regionId === "volcano") {
      const d = Math.hypot(x - farHill.x, z - farHill.z);
      h += 17 * Math.max(0, 1 - d / 40) ** 1.5 - 5.5 * Math.exp(-((d / 6.5) ** 2));
    }
    if (regionId === "snowfield")
      h += 3.4 * Math.abs(Math.sin(X * 0.052 + phi)) + 2.2 * Math.abs(Math.cos(Z * 0.047 + tide)) + 3 * h1;
    if (regionId === "oasis") {
      const crest = Math.sin(X * 0.105 + 0.7 * Math.sin(Z * 0.043 + tide));
      const pool = Math.hypot(x + farHill.x * 0.55, z + farHill.z * 0.55);
      h += 1.9 * crest * crest - 3.4 * Math.exp(-((pool / 13) ** 2));
    }
    // Keep the start village walkable, even where the surrounding island has a steep coast.
    const core =
      1 -
      smooth(safe ? 25 : 38, safe ? 40 : 59, Math.hypot(x - hub.x, z - hub.z));
    h = h * (1 - core * 0.85) + (3.35 + 0.69 * long) * core * 0.85;
    const ridge = Math.exp(
      -(
        ((x - high.x) / (safe ? 12 : 17.5)) ** 2 +
        ((z - high.z) / (safe ? 13 : 17.5)) ** 2
      ),
    );
    h += (life - h) * ridge;
    const beach = smooth(0.77, 1.115, r);
    h -= (safe ? 11 : 24) * beach;
    return h;
  }
  const buildings = [],
    parts = [],
    pads = [],
    props = [],
    obstacles = [],
    roads = [],
    doors = [],
    scenery = [],
    reserved = [],
    signs = [];
  const placePad = (p, r, flat, edge, level) =>
    pads.push({ x: p.x, z: p.z, r, flat, edge, level });
  function reserve(p, r) {
    reserved.push({ x: p.x, z: p.z, r });
  }
  function clear(p, r) {
    return reserved.every((o) => dist(o, p) > o.r + r);
  }
  function surface(p) {
    return Math.max(1.6, natural(p.x, p.z));
  }
  placePad(high, 9.5, 4.65, 9.5, life);
  reserve(high, 4.9);
  for (const [p, rr] of [
    [clearing, 6.2],
    [fire, 6.2],
    [berm, 6.0],
    [canopy, 5.6],
    [spawn, 4.3],
  ]) {
    placePad(p, rr + 3, rr, rr + 3, surface(p));
    reserve(p, rr);
  }
  const road = (a, b, width = 2.12, kind = "trail") => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    if (len > 0.1)
      roads.push(
        freeze({
          a,
          b,
          x: (a.x + b.x) / 2,
          z: (a.z + b.z) / 2,
          dx,
          dz,
          inv: 1 / (len * len),
          len,
          width,
          kind,
        }),
      );
  };
  function routeDist(x, z, rd) {
    const dx = x - rd.a.x,
      dz = z - rd.a.z,
      t = clamp((dx * rd.dx + dz * rd.dz) * rd.inv, 0, 1);
    return Math.hypot(dx - rd.dx * t, dz - rd.dz * t);
  }
  const idOfDistrict = id;
  function house(
    p,
    w,
    d,
    h,
    kind,
    label,
    {
      rot,
      weak = false,
      loft = false,
      role = "",
      style,
      hero,
      venue,
      datum,
      refuge,
    } = {},
  ) {
    const orientation = rot ?? Math.atan2(spawn.x - p.x, spawn.z - p.z);
    const id = "house-" + buildings.length,
      halfW = w / 2,
      halfD = d / 2,
      base = datum ?? surface(p);
    const house = {
      id,
      kind,
      label,
      x: p.x,
      z: p.z,
      w,
      d,
      h,
      rot: orientation,
      cs: Math.cos(orientation),
      sn: Math.sin(orientation),
      floor: base,
      destructible: weak,
      propId: weak ? id : undefined,
      role,
      loft: loft && w >= 7.8 && d >= 8.2,
      upper: 2.65,
      style: style ?? (kind === "barn" ? "timber" : "masonry"),
      doorId: "d" + buildings.length,
    };
    const flat =
      role ||
      kind === "hut" ||
      profile === districts.research ||
      profile === districts.freight;
    house.roofRise = flat
      ? 0
      : Math.min(2.1, halfW * (profile === districts.farm ? 0.48 : 0.34));
    if (venue) {
      house.use = venue.use;
      house.roofType = venue.roof;
      house.roofRise = roofRise(venue.roof, w);
      house.interior = venueInterior(house, idOfDistrict);
      if (house.interior.upperHeight) house.h = Math.max(h, house.interior.upperHeight + 2.8);
      house.furniture = freeze(furnishInterior(house, venueFurniture(house)).map(freeze));
    }
    if (refuge) house.refuge = refuge;
    if (hero) installLandmark(house, hero);
    if (weak) parts.push(...createParts(house, worldPoint));
    const q = worldPoint(house, 0, halfD + 0.02);
    const door = freeze({
      id: house.doorId,
      x: q.x,
      z: q.z,
      width: kind === "warehouse" ? 2.48 : 1.92,
      height: 2.37,
      y: base,
      rot: orientation,
      buildingId: id,
      wallId: house.parts?.front,
      label,
    });
    doors.push(door);
    house.door = door;
    house.access = worldPoint(house, 0, halfD + 2.3);
    if (house.loft)
      house.ramp = freeze({
        minU: -halfW + 0.35,
        maxU: -halfW + 1.98,
        start: halfD - 1.0,
        end: -halfD + 2.75,
        back: -halfD + 0.23,
      });
    buildings.push(house);
    const rr = Math.hypot(halfW, halfD) + 0.75;
    reserve(p, rr);
    if (venue)
      pads.push({
        ...house,
        w: w + 2.5,
        d: d + 2.5,
        r: rr + 6,
        edge: 3.05,
        level: base,
        rectangle: true,
      });
    else placePad(p, rr + 2.65, rr, rr + 2.65, base);
    if (weak)
      props.push(
        freeze({
          id,
          type: "building",
          x: p.x,
          z: p.z,
          r: rr,
          height: house.h,
          hp: 150,
          mass: 430,
          destructible: true,
        }),
      );
    return house;
  }
  function refugeHouse(position, index, kind, role) {
    const plan = refugePlans[id]?.[index];
    if (plan) return house(position, plan.w, plan.d, plan.h, kind, plan.label, {
      role, style: plan.style, refuge: plan,
    });
    return index === 0
      ? house(position, 8.5, 7.6, 3.65, kind, "队员休息站", { role, style: "concrete" })
      : house(position, 9.4, 8.7, 4.25, kind, "海岸医务站", { role, style: "plaster" });
  }
  const reinforced = refugeHouse(bunker, 0, "bunker", "shelter");
  const laboratory = refugeHouse(office, 1, "office", "grounded");
  function collar(x, z, r, height, propId, doorId, partId, bands) {
    const c = { x, z, r, height };
    if (propId) c.propId = propId;
    if (partId) c.partId = partId;
    if (bands) c.bands = bands;
    if (doorId) c.doorId = doorId;
    obstacles.push(freeze(c));
  }
  function line(a, b, r, h, propId, doorId, partId, bands, cutFrame) {
    const n = Math.max(1, Math.ceil(dist(a, b) / (r * 1.35)));
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      let relief = 0;
      if (cutFrame) {
        const p = localPoint(cutFrame,x,z);
        relief = -dockGrade(p.u,p.v);
      }
      const relativeBands = relief && bands ? bands.map(([lo,hi])=>[lo+relief,hi+relief]) : bands;
      collar(x,z,r,h+relief,propId,doorId,partId,relativeBands);
    }
  }
  const primary = {
    tsunami: high,
    tornado: bunker,
    quake: clearing,
    hail: canopy,
    lightning: office,
    landslide: berm,
    wildfire: fire,
  };
  // No road crosses a wall. The last leg of every residential route runs through the door.
  for (const [type, target] of Object.entries(primary)) {
    const arrived =
      type === "tornado"
        ? reinforced.access
        : type === "lightning"
          ? laboratory.access
          : target;
    const dx = arrived.x - spawn.x,
      dz = arrived.z - spawn.z;
    const bump = range(-2.6, 2.6),
      len = Math.hypot(dx, dz);
    const bend = point(
      spawn.x + dx * 0.53 + (dz / len) * bump,
      spawn.z + dz * 0.53 - (dx / len) * bump,
    );
    road(spawn, bend, 2.0);
    road(bend, arrived, 2.0);
    if (arrived !== target) road(arrived, target, 1.15);
  }
  function visibleFromStart(p, hero) {
    const y0 = surface(spawn) + 1.7,
      y1 = surface(p) + hero.rise * hero.stories * 0.78;
    for (let step = 1; step < 23; step++) {
      const t = step / 24,
        x = spawn.x + (p.x - spawn.x) * t,
        z = spawn.z + (p.z - spawn.z) * t,
        eye = y0 + (y1 - y0) * t;
      if (natural(x, z) > eye - 0.35) return false;
      for (const b of buildings) {
        const q = localPoint(b, x, z);
        if (
          Math.abs(q.u) < b.w / 2 + 0.55 &&
          Math.abs(q.v) < b.d / 2 + 0.55 &&
          eye < b.floor + b.h + 1.1
        )
          return false;
      }
    }
    return true;
  }
  function inLandmarkVista(p, r) {
    const b = buildings[2];
    if (!b?.hero) return false;
    const dx = b.x - spawn.x,
      dz = b.z - spawn.z;
    const t =
      ((p.x - spawn.x) * dx + (p.z - spawn.z) * dz) / (dx * dx + dz * dz);
    return (
      t > 0.03 &&
      t < 0.85 &&
      Math.hypot(p.x - spawn.x - dx * t, p.z - spawn.z - dz * t) < r
    );
  }
  // Choose the major landmark first. The field street network is planned around its entrance and the civic square.
  const avenues = [],
    count = safe ? 6 : 1;
  for (let i = 0; i < count; i++) {
    let location;
    const hero = i === 0 ? HEROES[id] : null;
    const wide = hero ? hero.w : range(6.8, 12.2),
      deep = hero ? hero.d : range(6.4, 10.8);
    for (let tries = 0; tries < 130; tries++) {
      const a = range(0, TAU),
        r =
          i === 0
            ? range(safe ? 26 : 34, safe ? 39 : 54)
            : range(safe ? 29 : 47, safe ? 48 : 103);
      let p = point(Math.sin(a) * r, Math.cos(a) * r);
      if (hero && id === "gorge" && tries < 98) {
        const z = range(-56, 53);
        p = point(streamX(z) - range(20, 25), z);
      }
      if (
        natural(p.x, p.z) > 1.55 &&
        (hero
          ? tries > 107 || visibleFromStart(p, hero)
          : !inLandmarkVista(p, wide * 0.58)) &&
        clear(p, Math.hypot(wide, deep) * 0.52 + 2.3)
      ) {
        location = p;
        break;
      }
    }
    if (!location) continue;
    const style =
      id === "farm" || id === "forest" || id === "gorge"
        ? "timber"
        : id === "quarry" || id === "hillside"
          ? "brick"
          : id === "freight" || id === "harbor" || id === "shipyard"
            ? "metal"
            : "plaster";
    const kind =
      i === 0
        ? id === "farm"
          ? "barn"
          : "warehouse"
        : i % 3 === 0
          ? "loft"
          : "workshop";
    const houseLabel =
      i === 0 ? region?.hero ?? hero.name : profile.houses[(i - 1) % profile.houses.length];
    const b = house(
      location,
      wide,
      deep,
      hero ? hero.rise * hero.stories : i % 3 === 0 ? 5.95 : range(3.4, 4.3),
      kind,
      houseLabel,
      {
        weak: (!!hero && !safe) || (!hero && i % 3 === 1),
        loft: !hero && i % 3 === 0,
        style,
        hero,
      },
    );
    const near = ordered.reduce(
      (best, v) => (dist(v, b.access) < dist(best, b.access) ? v : best),
      ordered[0],
    );
    road(
      near,
      b.access,
      i === 0 ? 3.3 : 2.12,
      i % 3 === 0 ? "service" : "trail",
    );
    avenues.push(b.access);
  }
  for (let i = 1; i < avenues.length; i++)
    if (dist(avenues[i - 1], avenues[i]) < 73)
      road(avenues[i - 1], avenues[i], 2.8, "service");
  const hero = buildings[2],
    spec = venuePlans[id];
  let district = null,
    civicPad = null;
  function physicalRect(frame, u, v, w, d, h, owner, base = 0, partId) {
    const p = (a, b) => worldPoint(frame, a, b),
      r = Math.max(0.13, Math.min(w, d) * 0.46),
      half = Math.max(0, Math.max(w, d) / 2 - r);
    const from = w >= d ? p(u - half, v) : p(u, v - half);
    const to = w >= d ? p(u + half, v) : p(u, v + half);
    const band = base !== 0 ? [[base, base + h]] : undefined;
    line(from, to, r, base + h, owner, undefined, partId, band, id === "shipyard" && frame === district ? frame : null);
  }
  if (spec && hero) {
    district = createPublicSpace(id, spec, spawn, hero, surface(spawn));
    const ds = district,
      at = (u, v) => worldPoint(ds, u, v);
    // Grade only the rectangular square. The dedicated high ground and protected areas retain priority.
    civicPad = {
      ...ds,
      w: ds.w + 2.55,
      d: ds.d + 2.55,
      r: Math.hypot(ds.w, ds.d) * 0.5 + 6.0,
      edge: 2.5,
      level: ds.floor,
      rectangle: true,
    };
    const plazaR = Math.hypot(ds.w, ds.d) * 0.5;
    reserve(spawn, plazaR + 0.6);
    const durable = new Set([
      "rails",
      "stump",
      "stage",
      "bleacher",
      "locomotive",
    ]);
    const timber = new Set([
      "dryingframe",
      "fishstall",
      "parasol",
      "paddock",
      "hurdle",
      "treehouse",
      "ropebridge",
      "trailarch",
      "sail",
    ]);
    for (const a of ds.fixtures) {
      if (durable.has(a.kind)) continue;
      const center = at(a.u, a.v),
        wooden = timber.has(a.kind) || (a.kind === "ramp" && id === "forest");
      props.push(
        freeze({
          id: a.id,
          ...center,
          type: wooden ? "civicTimber" : "civicSteel",
          fixture: a.kind,
          r: Math.max(0.3, Math.hypot(a.w, a.d) * 0.45),
          height: a.h,
          baseY: ds.floor,
          scale: 1,
          rot: ds.rot,
          hp: urbanAssemblies[a.kind]?.hp ?? (wooden ? 53 : 90),
          mass: urbanAssemblies[a.kind]?.mass ?? (wooden ? 68 : 195),
          destructible: true,
        }),
      );
    }
    for (const a of ds.obstacles)
      physicalRect(ds, a.u, a.v, a.w, a.d, a.h, a.id, a.base);
    for (const a of ds.surfaces)
      reserve(at(a.u, a.v), Math.min(2.95, Math.max(a.w, a.d) / 2));
    const urban = ["downtown", "oldtown", "tramway"].includes(id);
    if (urban) {
      road(at(-35, -ds.d / 2), at(35, -ds.d / 2), 3.85, "civic");
      road(at(-37, ds.d / 2 + 9), at(38, ds.d / 2 + 9), 3.5, "civic");
    }
    const heroLoc = localPoint(ds, hero.x, hero.z);
    road(
      at(0, -25),
      at(0, heroLoc.v - hero.d / 2 - 1.5),
      urban ? 4.7 : id === "forest" ? 2.8 : 3.75,
      "civic",
    );
    for (const side of [-1, 1])
      road(
        at(side * (ds.w / 2 + 1), -18),
        at(side * (ds.w / 2 + 1), 24),
        2.25,
        "walk",
      );
    for (const end of [-1, 1])
      road(at(-13, end * 11.9), at(13, end * 11.9), 2.2, "walk");
    const corners = (v, rad = 0) =>
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([x, z]) =>
        worldPoint(v, x * (v.w / 2 + rad), z * (v.d / 2 + rad)),
      );
    const nearRect = (ref, p, extra = 0) => {
      const q = localPoint(ref, p.x, p.z);
      return (
        Math.hypot(
          Math.max(0, Math.abs(q.u) - ref.w / 2),
          Math.max(0, Math.abs(q.v) - ref.d / 2),
        ) < extra
      );
    };
    function overlaps(a, b, gap) {
      const aa = corners(a),
        bb = corners(b);
      for (const [x, z] of [
        [a.cs, -a.sn],
        [a.sn, a.cs],
        [b.cs, -b.sn],
        [b.sn, b.cs],
      ]) {
        const ap = aa.map((p) => p.x * x + p.z * z),
          bp = bb.map((p) => p.x * x + p.z * z);
        if (
          Math.max(...ap) + gap < Math.min(...bp) ||
          Math.max(...bp) + gap < Math.min(...ap)
        )
          return false;
      }
      return true;
    }
    for (const [index, lot] of districtLots(id, spec).entries()) {
      const rot = ds.rot + lot.rot,
        cs = Math.cos(rot),
        sn = Math.sin(rot);
      let location,
        best = Infinity;
      for (let n = 0; n < (lot.frontage ? 135 : 530); n++) {
        const angle = n * 2.399963,
          r = n ? Math.sqrt(n) * 1.62 : 0;
        const p = at(lot.u + Math.cos(angle) * r, lot.v + Math.sin(angle) * r);
        const v = { ...p, rot, cs, sn, w: lot.w, d: lot.d };
        if (Math.hypot(p.x, p.z) > 103 || natural(p.x, p.z) < 1.8) continue;
        if (
          overlaps(v, ds, lot.frontage ? 1.14 : 2.9) ||
          buildings.some((b) => overlaps(v, b, 6.4))
        )
          continue;
        if (
          ordered.some((q) => nearRect(v, q, lot.frontage ? 6.9 : 8.45)) ||
          nearRect(v, spawn, lot.frontage ? 10.6 : 13.2)
        )
          continue;
        const door = worldPoint(v, 0, v.d / 2 + 2.3);
        if (
          buildings.some((b) => nearRect(b, door, 4.55)) ||
          buildings.some((b) => nearRect(v, b.access, 4.55))
        )
          continue;
        const edges = corners(v, 0);
        if (edges.some((q) => natural(q.x, q.z) < 1.18)) continue;
        const heights = edges.map((q) => natural(q.x, q.z));
        const relief = Math.max(...heights) - Math.min(...heights);
        const score =
          r + 1.25 * relief + (inLandmarkVista(p, lot.w * 0.52) ? 36 : 0);
        if (score < best) {
          best = score;
          location = p;
        }
        if (n > 22 && r > best + 2) break;
      }
      if (!location) continue;
      const weak = lot.frontage || index !== 5,
        b = house(location, lot.w, lot.d, lot.h, "venue", lot.name, {
          rot,
          style: lot.style,
          weak,
          venue: lot,
          datum: lot.frontage ? ds.floor : undefined,
        });
      const edge = localPoint(ds, b.access.x, b.access.z);
      const street = at(
        edge.u > 0 ? ds.w * 0.63 : -ds.w * 0.63,
        Math.max(-24, Math.min(heroLoc.v + 17, edge.v)),
      );
      road(street, b.access, 2.55, "walk");
      road(b.access, b.door, 1.32, "walk");
    }
    district = freeze(ds);
  }
  function nearAnyRoad(x, z) {
    return roads.some((s) => routeDist(x, z, s) < s.width + 1.25);
  }
  // One visibly fragile workshop on the approach to the first junction.
  for (let i = 0; i < 60; i++) {
    const a = range(0, TAU),
      r = range(10, 20),
      p = point(spawn.x + Math.sin(a) * r, spawn.z + Math.cos(a) * r);
    if (!clear(p, 4.35) || nearAnyRoad(p.x, p.z) || inLandmarkVista(p, 3.5))
      continue;
    const shed = house(p, 5.4, 4.6, 3.13, "hut", "临时器材室", {
      weak: true,
      style: "metal",
    });
    road(spawn, shed.access, 1.55);
    break;
  }
  for (const b of buildings) {
    const { w, d, h } = b,
      propId = b.propId || b.id,
      W = w / 2,
      D = d / 2,
      r = 0.205,
      p = (u, v) => worldPoint(b, u, v);
    const opening = b.door.width / 2;
    function addWall(face, from, to, level = 0) {
      const isRoof = b.hero && level === b.stories,
        part = isRoof ? "roof" : face + (level || "");
      const base = b.hero ? level * b.rise : 0;
      const closed =
        level === 0 ||
        (!b.openDecks &&
          ["research", "harbor", "farm", "freight", "downtown", "oldtown", "tramway", "shipyard", "hillside"].includes(id));
      const top = b.hero ? base + (isRoof || !closed ? 0.98 : b.rise - 0.1) : h;
      const band = b.hero ? freeze([freeze([base - 0.21, top])]) : undefined;
      line(from, to, r, top + 0.25, propId, undefined, b.parts?.[part], band);
    }
    for (let level = 0; level <= (b.hero ? b.stories : 0); level++) {
      addWall("rear", p(-W, -D), p(W, -D), level);
      addWall("left", p(-W, -D), p(-W, D), level);
      const isRoof = b.hero && level === b.stories;
      if (b.hero && id === "farm" && isRoof) {
        for (const [lo, hi] of [
          [-D, -D * 0.5 - 0.96],
          [-D * 0.5 + 0.96, D * 0.48 - 0.96],
          [D * 0.48 + 0.96, D],
        ])
          addWall("right", p(W, lo), p(W, hi), level);
      } else addWall("right", p(W, -D), p(W, D), level);
      if (level === 0) {
        addWall("front", p(-W, D), p(-opening, D), level);
        addWall("front", p(opening, D), p(W, D), level);
      } else addWall("front", p(-W, D), p(W, D), level);
    }
    line(
      p(-opening + 0.18, D),
      p(opening - 0.18, D),
      0.19,
      2.37,
      propId,
      b.doorId,
      b.parts?.front,
    );
    if (b.parts)
      for (const [k, u, v] of [
        ["supportFL", -W, D],
        ["supportFR", W, D],
        ["supportRL", -W, -D],
        ["supportRR", W, -D],
      ]) {
        const a = p(u, v);
        collar(a.x, a.z, 0.21, h, propId, undefined, b.parts[k]);
      }
    if (b.silos)
      for (const z of [-D * 0.5, D * 0.48]) {
        const silo = p(W + 2.05, z),
          k = z < 0 ? "siloNorth" : "siloSouth";
        collar(silo.x, silo.z, 1.77, h - 0.27, propId, undefined, b.parts[k]);
      }
    if (b.use) {
      for (const a of [...b.interior.walls, ...b.furniture])
        physicalRect(b, a.u, a.v, Math.max(.16, a.w), Math.max(.16, a.d), a.h, propId, a.y || 0, b.parts?.[a.key]);
      for (const s of b.interior.stairs) {
        const n = Math.ceil(s.len / .85);
        for (const sign of [-1, 1]) for (let i = 1; i < n; i++) {
          const t = i / n, offset = sign * s.width / 2;
          const u = s.u0 + s.du * s.len * t - s.dv * offset;
          const v = s.v0 + s.dv * s.len * t + s.du * offset;
          const y = s.y0 + (s.y1 - s.y0) * t;
          physicalRect(b, u, v, .13 + Math.abs(s.du) * s.len / n,
            .13 + Math.abs(s.dv) * s.len / n, .94, propId, y, b.parts?.[s.key]);
        }
      }
      freeze(b);
      continue;
    }
    if (b.layout) {
      for (let level = 0; level <= b.stories; level++) {
        const room = b.layout.levels[level];
        const base = level * b.rise, part = level === b.stories ? b.parts.roof : level ? b.parts["floor" + level] : undefined;
        for (const wall of room.walls)
          physicalRect(b, (wall.u0 + wall.u1) / 2, (wall.v0 + wall.v1) / 2,
            Math.abs(wall.u1 - wall.u0) + .16, Math.abs(wall.v1 - wall.v0) + .16,
            wall.height, propId, base, part);
        for (const item of room.fixtures)
          physicalRect(b, item.u, item.v, item.w, item.d, item.h, propId, base, part);
        const stairPart = level + 1 === b.stories ? b.parts.roof : b.parts["floor" + (level + 1)];
        for (const s of room.climb?.surfaces ?? []) {
          if (s.low === s.high) continue;
          const du = s.end.u - s.start.u, dv = s.end.v - s.start.v;
          const length = Math.hypot(du, dv), n = Math.ceil(length / .9);
          for (const side of [-1, 1]) {
            const offset = side * (s.width / 2 - .05);
            for (let j = 0; j < n; j++) {
              const t = (j + .5) / n;
              const u = s.start.u + t * du - dv * offset / length;
              const v = s.start.v + t * dv + du * offset / length;
              const bottom = base + (s.low + (s.high - s.low) * t) * b.rise;
              physicalRect(b, u, v, .1 + Math.abs(du) / n, .1 + Math.abs(dv) / n,
                .87, propId, bottom, stairPart);
            }
          }
        }
      }
      if (b.layout.kind === "research") {
        const dome = p(-3.85, 2.05);
        collar(dome.x, dome.z, 2.6, h + 2.38, propId, undefined, b.parts.roof, [[h, h + 2.38]]);
      }
      freeze(b);
      continue;
    }
    if (b.refuge) {
      for (const a of b.refuge.fixtures)
        physicalRect(b, a.u, a.v, a.w, a.d, a.h, propId);
      freeze(b);
      continue;
    }
    const workbench = p(W - 0.79, -D + 1.25),
      locker = p(W - 0.62, D - 1.08);
    if (b.hero)
      for (const z of [-1.1, 0, 1.1]) {
        const a = p(W - 1.04, z);
        collar(a.x, a.z, 0.5, 1.24, propId);
      }
    collar(workbench.x, workbench.z, 0.61, 1.08, propId);
    collar(locker.x, locker.z, 0.43, 1.9, propId);
    freeze(b);
  }
  if (civicPad) pads.push(civicPad);
  for (const b of buildings)
    if (b.use) {
      const apron = worldPoint(b, 0, b.d / 2 + 1.2);
      placePad(apron, 4.18, 2.8, 4.18, b.floor);
    }
  const padCells = spatialGrid(pads, (o) => o.r);
  function correctedGround(x, z) {
    let h = natural(x, z);
    for (const pad of padCells(x, z)) {
      if (pad.rectangle) {
        const q = localPoint(pad, x, z);
        const outside = Math.hypot(
          Math.max(0, Math.abs(q.u) - pad.w / 2 - 0.6),
          Math.max(0, Math.abs(q.v) - pad.d / 2 - 0.6),
        );
        if (outside < pad.edge)
          h += (pad.level - h) * (1 - smooth(0, pad.edge, outside));
        continue;
      }
      const r = Math.hypot(x - pad.x, z - pad.z);
      if (r < pad.r) h += (pad.level - h) * (1 - smooth(pad.flat, pad.edge, r));
    }
    return h;
  }
  // Sample once. Physics, map textures, terrain mesh and the minimap share the same interpolant.
  const extent = radius + 10,
    units = Math.ceil(extent / 0.85),
    stride = units + 1,
    step = (2 * extent) / units;
  const heights = new Float32Array(stride * stride);
  for (let j = 0; j < stride; j++)
    for (let i = 0; i < stride; i++)
      heights[j * stride + i] = correctedGround(
        i * step - extent,
        j * step - extent,
      );
  function groundHeight(x, z) {
    if (Math.abs(x) >= extent || Math.abs(z) >= extent) return -13;
    const fx = (x + extent) / step,
      fz = (z + extent) / step,
      i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j,
      k = j * stride + i;
    const top = heights[k] + (heights[k + 1] - heights[k]) * u,
      bottom =
        heights[k + stride] +
        (heights[k + stride + 1] - heights[k + stride]) * u;
    const y = top + (bottom - top) * v;
    if (id === "shipyard" && Math.abs(x-district.x)<21 && Math.abs(z-district.z)<21) {
      const q=localPoint(district,x,z);
      return y+dockGrade(q.u,q.v);
    }
    return y;
  }
  const groundRange = (x, z, w, d, rot = 0) =>
    surveyGround(groundHeight, x, z, w, d, rot);
  const platforms = [];
  function mount(site) {
    const footprint = siteFootprints[site.kind];
    if (!footprint) return freeze(site);
    const scale = site.scale,
      w = footprint[0] * scale,
      d = footprint[1] * scale;
    const soil = surveyGround(
        groundHeight,
        site.x,
        site.z,
        w,
        d,
        site.rot,
        Math.max(4, Math.ceil(Math.max(w, d))),
      ),
      top = soil.max + 0.025;
    const foundation = freeze({
      w: footprint[0],
      d: footprint[1],
      depth: (soil.span + 0.33) / scale,
    });
    platforms.push(
      freeze({
        x: site.x,
        z: site.z,
        cs: Math.cos(site.rot),
        sn: Math.sin(site.rot),
        w,
        d,
        top,
      }),
    );
    return freeze({ ...site, base: top, foundation });
  }
  const roadCells = spatialGrid(roads, (r) => r.len * 0.5 + 8, 14);
  function pathDistance(x, z) {
    let v = 50;
    if (district) {
      const a = localPoint(district, x, z);
      v = Math.hypot(
        Math.max(0, Math.abs(a.u) - district.w / 2),
        Math.max(0, Math.abs(a.v) - district.d / 2),
      );
    }
    for (const r of roadCells(x, z))
      v = Math.min(v, routeDist(x, z, r) - r.width + 1.87);
    return v;
  }
  for (const side of [-1, 1])
    for (const front of [-1, 1])
      collar(canopy.x + side * 3.22, canopy.z + front * 2.64, 0.17, 3.35);
  line(
    point(berm.x - 5, berm.z - 1.78),
    point(berm.x + 5, berm.z - 1.78),
    0.48,
    2.75,
  );
  // Industry occupies real parcels, with water-dependent facilities aligned to the shoreline.
  let dock = null,
    bridge = null;
  function freeLand(x, z, r) {
    return (
      (!district ||
        dist(district, { x, z }) >
          Math.hypot(district.w, district.d) * 0.5 + r) &&
      buildings.every(
        (b) => Math.hypot(x - b.x, z - b.z) > Math.hypot(b.w, b.d) * 0.5 + r,
      ) &&
      ordered.every((p) => Math.hypot(x - p.x, z - p.z) > r + 5.5)
    );
  }
  for (let i = 0; i < profile.features.length; i++) {
    const kind = profile.features[i];
    let site;
    if (kind === "lighthouse") {
      const b = buildings[2] || laboratory;
      site = {
        kind,
        x: b.x,
        z: b.z,
        rot: b.rot,
        scale: 0.86,
        base: b.floor + b.h + b.roofRise,
      };
    } else if (kind === "pier" || kind === "moored-boat") {
      if (!dock) {
        for (let n = 0; n < 100 && !dock; n++) {
          const a = phi + range(-1.6, 1.6),
            sn = Math.sin(a),
            cs = Math.cos(a);
          for (let r = radius * 0.6; r < radius * 1.09; r += 1.1) {
            const x = sn * r,
              z = cs * r;
            if (
              groundHeight(x, z) < 1.22 &&
              groundHeight(x - sn * 3, z - cs * 3) > 1.24 &&
              freeLand(x, z, 6)
            ) {
              dock = { x, z, rot: a };
              break;
            }
          }
        }
        if (!dock) dock = { x: radius * 0.85, z: 0, rot: Math.PI * 0.5 };
      }
      const u = kind === "pier" ? 0 : 4.55,
        v = kind === "pier" ? 0 : 10.2;
      site = {
        kind,
        x: dock.x + u * Math.cos(dock.rot) + v * Math.sin(dock.rot),
        z: dock.z - u * Math.sin(dock.rot) + v * Math.cos(dock.rot),
        rot: dock.rot,
        scale: 1,
        base: kind === "pier" ? 1.3 : 0.12,
      };
    } else if (kind === "truss-bridge") {
      const mainZ = buildings[2]?.z ?? -25;
      let bz = mainZ,
        best = -Infinity;
      for (let z = -76; z <= 76; z += 1.9) {
        const x = streamX(z);
        let blocked = 0;
        for (let u = -24.5; u <= 24.5; u += 2.0) {
          for (const b of buildings) {
            const q = localPoint(b, x + u, z);
            if (
              Math.abs(q.u) < b.w * 0.5 + 2.15 &&
              Math.abs(q.v) < b.d * 0.5 + 2.15
            ) {
              blocked++;
              break;
            }
          }
          if (
            Math.abs(x + u - berm.x) < 5.8 &&
            Math.abs(z - berm.z + 1.78) < 2.4
          )
            blocked++;
        }
        const bank = Math.min(groundHeight(x - 24, z), groundHeight(x + 24, z));
        const score =
          -blocked * 1000 -
          Math.abs(z - mainZ) * 0.14 +
          (groundHeight(x, z) < 0.3 ? 5 : 0) +
          (bank > 1.02 ? 9 : -15);
        if (score > best) {
          best = score;
          bz = z;
        }
      }
      const x = streamX(bz),
        level = Math.max(
          groundHeight(x - 17, bz),
          groundHeight(x + 17, bz),
          3.7,
        );
      bridge = { x, z: bz, span: 34, width: 4.2, level };
      for (let u = -24; u <= 24; u += 3.8) reserve(point(x + u, bz), 3.6);
      site = { kind, x, z: bz, rot: 0, scale: 1, base: level };
    } else {
      const rr =
        kind === "crop-fields"
          ? 12
          : kind === "rail-yard"
            ? 15.5
            : kind === "windmill" || kind === "lookout"
              ? 4.5
              : 7;
      let leastSlope = null,
        bestRelief = Infinity;
      for (let n = 0; n < 280 && !site; n++) {
        const a = phi + ((i - 1) * TAU) / 3 + range(-0.76, 0.76),
          r = (safe ? 0.51 : i === 0 ? 0.37 : 0.53) * radius + range(-9, 12);
        const x = hub.x + Math.sin(a) * r,
          z = hub.z + Math.cos(a) * r;
        if (
          groundHeight(x, z) > 1.3 &&
          freeLand(x, z, rr) &&
          (!bridge ||
            Math.abs(z - bridge.z) > 5.5 ||
            Math.abs(x - bridge.x) > 28) &&
          !scenery.some((v) => Math.hypot(v.x - x, v.z - z) < 15)
        ) {
          const candidate = {
              kind,
              x,
              z,
              rot: range(-0.55, 0.55),
              scale: range(0.94, 1.12),
            },
            foot = siteFootprints[kind];
          const relief = foot
            ? groundRange(
                x,
                z,
                foot[0] * candidate.scale,
                foot[1] * candidate.scale,
                candidate.rot,
              ).span
            : 0;
          if (relief < bestRelief) {
            bestRelief = relief;
            leastSlope = candidate;
          }
          if (relief <= 0.85) site = candidate;
        }
      }
      if (!site) site = leastSlope;
      if (!site) {
        const a = phi + (i * TAU) / 3;
        site = {
          kind,
          x: radius * 0.6 * Math.sin(a),
          z: radius * 0.6 * Math.cos(a),
          rot: 0,
          scale: 1,
        };
      }
      reserve(site, rr);
      if (
        [
          "windmill",
          "silos",
          "headframe",
          "buttes",
          "waterwheel",
          "sawmill",
        ].includes(kind)
      )
        collar(site.x, site.z, kind === "silos" ? 2.25 : 1.1, 6);
    }
    scenery.push(mount(site));
  }
  const junctionKinds = {
    shipyard: "freight-scale", hillside: "survey-camp",
    downtown: "weather-instruments", oldtown: "harbor-nets", tramway: "freight-scale",
    safe: "rescue-jetty",
    harbor: "harbor-nets",
    farm: "field-cart",
    quarry: "rock-drill",
    freight: "freight-scale",
    research: "weather-instruments",
    gorge: "survey-camp",
    forest: "timber-hoist",
  };
  for (let attempt = 0; attempt < 230; attempt++) {
    const a = phi + range(-Math.PI, Math.PI),
      r = range(safe ? 9 : 12, safe ? 17 : 22),
      p = point(spawn.x + Math.sin(a) * r, spawn.z + Math.cos(a) * r);
    if (!clear(p, 2.4) || pathDistance(p.x, p.z) < 3.88) continue;
    const rot = Math.atan2(spawn.x - p.x, spawn.z - p.z);
    const kind = junctionKinds[id],
      foot = siteFootprints[kind];
    if (groundRange(p.x, p.z, foot[0] * 0.95, foot[1] * 0.95, rot).span > 0.5)
      continue;
    scenery.push(mount({ kind, ...p, rot, scale: 0.95 }));
    reserve(p, 2.9);
    collar(p.x, p.z, 1.3, 2.6);
    break;
  }
  // Buildings and navigable roads reserve their own clearance before random scenery is placed.
  function addProp(type, x, z, scale = 1, rot = range(0, TAU)) {
    const def = propTypes[type],
      r = def.r * scale,
      h = def.h * scale;
    const foot = propFootprints[type],
      survey = foot
        ? surveyGround(
            groundHeight,
            x,
            z,
            foot[0] * scale,
            foot[1] * scale,
            rot,
            4,
          )
        : null;
    if (foot && survey.span > foot[2]) return null;
    const p = freeze({
      id: "p" + props.length,
      baseY: survey ? survey.min - 0.032 : groundHeight(x, z),
      type,
      x,
      z,
      r,
      height: h,
      scale,
      rot,
      hp: def.hp,
      mass: def.mass,
      destructible: true,
    });
    props.push(p);
    if (def.shape === "rail") {
      const dx = Math.cos(rot) * r * 0.69,
        dz = -Math.sin(rot) * r * 0.69;
      line(point(x - dx, z - dz), point(x + dx, z + dz), r * 0.31, h, p.id);
    } else collar(x, z, r * 0.84, h, p.id);
    reserve(p, r + 0.55);
    return p;
  }
  for (let attempt = 0, n = 0; attempt < 160 && n < 7; attempt++) {
    const a = range(0, TAU),
      r = range(6.5, 21.5),
      p = point(spawn.x + Math.sin(a) * r, spawn.z + Math.cos(a) * r);
    if (clear(p, 1.6) && pathDistance(p.x, p.z) > 2.23) {
      if (addProp(choose(profile.props), p.x, p.z, range(0.75, 1.1))) n++;
    }
  }
  for (
    let i = 0, n = 0;
    i < (safe ? 1000 : 3200) && n < (safe ? 43 : 116);
    i++
  ) {
    const a = range(0, TAU),
      r = Math.sqrt(random()) * radius * 0.84;
    const p = point(Math.sin(a) * r, Math.cos(a) * r),
      type = choose(profile.props),
      sc = range(0.75, 1.25);
    if (
      groundHeight(p.x, p.z) < 1.05 ||
      (type === "tree" && inLandmarkVista(p, 3.4)) ||
      !clear(p, propTypes[type].r * sc + 1.1) ||
      pathDistance(p.x, p.z) < 2.44
    )
      continue;
    if (addProp(type, p.x, p.z, sc)) n++;
  }
  // Forest stands and shelterbelts can be toppled. Tree positions are server-owned data.
  const treeCount = {
    shipyard: 23, hillside: 97,
    downtown: 34, oldtown: 52, tramway: 26,
    forest: 220,
    farm: 70,
    quarry: 22,
    freight: 29,
    research: 77,
    gorge: 48,
    harbor: 41,
    safe: 52,
  }[id];
  for (let i = 0, n = 0; i < treeCount * 9 && n < treeCount; i++) {
    const a = range(0, TAU),
      r = Math.sqrt(random()) * radius * 0.91,
      p = point(Math.sin(a) * r, Math.cos(a) * r);
    if (
      groundHeight(p.x, p.z) < 1.08 ||
      dist(p, spawn) < 11.8 ||
      inLandmarkVista(p, 3.7) ||
      !clear(p, 2.0) ||
      pathDistance(p.x, p.z) < 3.55
    )
      continue;
    addProp("tree", p.x, p.z, range(0.6, 1.36));
    n++;
  }
  const targets = freeze({
    tsunami: freeze({ ...high, r: 4.1, label: profile.marker }),
    tornado: freeze({ ...bunker, r: 2.95, label: reinforced.label }),
    quake: freeze({ ...clearing, r: 5.2, label: "开阔集结场" }),
    hail: freeze({ ...canopy, r: 2.65, label: "钢顶候援棚" }),
    lightning: freeze({ ...office, r: 3.15, label: laboratory.label }),
    landslide: freeze({ ...berm, r: 3.9, label: "挡石堤背坡" }),
    wildfire: freeze({ ...fire, r: 5.3, label: "碎石防火带" }),
  });
  const buildingCells = spatialGrid(
    buildings,
    (b) => Math.hypot(b.w, b.d) * 0.5 + 1,
  );
  function buildingAt(x, z, destroyed) {
    for (const b of buildingCells(x, z)) {
      if (destroyed?.[b.id]) continue;
      const p = localPoint(b, x, z);
      if (
        Math.abs(p.u) <= b.w * 0.5 + 0.12 &&
        Math.abs(p.v) <= b.d * 0.5 + 0.12
      )
        return b;
    }
    return null;
  }
  function civicCover(x,z,destroyed,feet) {
    if (!district?.covers?.length) return null;
    const p = localPoint(district,x,z);
    let level = null;
    for (const c of district.covers) {
      if (destroyed?.[c.id] || Math.abs(p.u-c.u)>c.w/2 || Math.abs(p.v-c.v)>c.d/2) continue;
      const y=district.floor+c.y;
      if (feet === undefined) level=Math.max(level ?? -Infinity,y);
      else if (y>feet+.48) level=Math.min(level ?? Infinity,y);
    }
    return level;
  }
  function roofHeight(x, z, destroyed, feet) {
    const civic = civicCover(x,z,destroyed,feet);
    if (civic !== null) return civic;
    if (Math.abs(x - canopy.x) < 3.68 && Math.abs(z - canopy.z) < 3.01)
      return groundHeight(canopy.x, canopy.z) + 3.33 + (z - canopy.z) * 0.06;
    const b = buildingAt(x, z, destroyed);
    if (!b || destroyed?.[b.parts?.roof]) return null;
    const { u, v } = localPoint(b, x, z);
    if (b.layout) return landmarkCanopyAt(b,u,v) ?? (slabAt(b.layout.levels[b.stories], u, v) ? b.floor + b.h : null);
    if (
      b.hero &&
      u >= b.stairs.minU &&
      u <= b.stairs.maxU &&
      v > b.stairs.rear &&
      v < b.stairs.front
    )
      return null;
    if (b.hero) return b.floor + b.h;
    if (b.use)
      return (
        b.floor +
        b.h +
        roofProfile(b.roofType, b.w * 0.5 + 0.25, b.roofRise, u) +
        0.12
      );
    return (
      b.floor +
      b.h +
      (b.roofRise
        ? b.roofRise * (1 - Math.min(1, Math.abs(u) / (b.w * 0.5 + 0.35))) +
          0.08
        : 0.16)
    );
  }
  function ceilingHeight(x, z, feet, destroyed) {
    let nearest = Infinity;
    const take = (v) => {
      if (v != null && v > feet + 0.48) nearest = Math.min(nearest, v);
    };
    take(roofHeight(x, z, destroyed, feet));
    const b = buildingAt(x, z, destroyed);
    if (b) {
      const p = localPoint(b, x, z);
      if (b.layout) {
        landmarkSurfaces(b, p.u, p.v, destroyed, take);
      } else if (b.hero) {
        const st = b.stairs,
          inBay =
            p.u >= st.minU && p.u <= st.maxU && p.v > st.rear && p.v < st.front;
        for (let i = 1; i <= b.stories; i++) {
          const key = i === b.stories ? "roof" : "floor" + i;
          if (destroyed?.[b.parts?.[key]]) continue;
          const y = b.floor + i * b.rise;
          if (
            !inBay &&
            (!b.openDecks ||
              i === b.stories ||
              p.v <= st.rear ||
              p.v >= st.front ||
              p.u >= b.w / 2 - 1.35)
          )
            take(y);
          if (inBay) {
            const left = i % 2 === 1,
              lo = left ? st.minU : st.midU,
              hi = left ? st.midU : st.maxU;
            if (p.u >= lo && p.u <= hi)
              take(
                y -
                  b.rise +
                  (b.rise * (left ? st.front - p.v : p.v - st.rear)) /
                    (st.front - st.rear),
              );
          }
        }
      } else if (b.interior) {
        venueSurfaces(b, p.u, p.v, destroyed, take);
      } else if (b.loft && !destroyed?.[b.parts?.loft]) {
        const st = b.ramp;
        if (p.v <= st.end) take(b.floor + b.upper);
        else if (p.u >= st.minU && p.u <= st.maxU && p.v <= st.start)
          take(b.floor + (b.upper * (st.start - p.v)) / (st.start - st.end));
      }
    }
    return nearest === Infinity ? null : nearest;
  }
  function walkHeight(x, z, yHint, destroyed) {
    let floor = Math.max(
      groundHeight(x, z),
      publicHeight(district, x, z, yHint, destroyed),
    );
    const b = buildingAt(x, z, destroyed);
    for (const pad of platforms) {
      const u = localPoint(pad, x, z);
      if (
        Math.abs(u.u) <= pad.w &&
        Math.abs(u.v) <= pad.d &&
        (!Number.isFinite(yHint) || yHint >= pad.top - 0.38)
      )
        floor = Math.max(floor, pad.top);
    }
    const hero = buildings[2];
    if (id === "farm" && hero?.hero && !destroyed?.[hero.id]) {
      const p = localPoint(hero, x, z),
        W = hero.w / 2,
        D = hero.d / 2,
        H = hero.floor + hero.h;
      if (
        p.u > W - 0.14 &&
        p.u < W + 3.58 &&
        [-D * 0.5, D * 0.48].some(
          (v) =>
            (Math.abs(p.v - v) < 0.73 && !destroyed?.[hero.parts?.roof]) ||
            (Math.hypot(p.u - (W + 2.05), p.v - v) < 1.39 &&
              !destroyed?.[hero.parts?.[v < 0 ? "siloNorth" : "siloSouth"]]),
        ) &&
        (!Number.isFinite(yHint) || yHint > H - 0.4)
      )
        floor = Math.max(floor, H);
    }
    if (
      bridge &&
      Math.abs(z - bridge.z) <= bridge.width * 0.5 &&
      Math.abs(x - bridge.x) < bridge.span / 2 + 7
    ) {
      const d = Math.abs(x - bridge.x),
        level = bridge.level;
      const deck =
        d <= bridge.span / 2
          ? level
          : level +
            ((groundHeight(
              bridge.x + Math.sign(x - bridge.x) * (bridge.span / 2 + 7),
              z,
            ) -
              level) *
              (d - bridge.span / 2)) /
              7;
      if (!Number.isFinite(yHint) || yHint >= deck - 0.58)
        floor = Math.max(floor, deck);
    }
    if (dock) {
      const cs = Math.cos(dock.rot),
        sn = Math.sin(dock.rot),
        dx = x - dock.x,
        dz = z - dock.z,
        v = dx * sn + dz * cs;
      if (
        Math.abs(dx * cs - dz * sn) < 1.82 &&
        v >= -3.4 &&
        v <= 14.15 &&
        (!Number.isFinite(yHint) || yHint > 0.88)
      )
        floor = Math.max(floor, 1.42);
    }

    if (!b || !Number.isFinite(yHint)) return floor;
    const p = localPoint(b, x, z),
      roof = roofHeight(x, z, destroyed);
    if (b.hero) return heroFloor(b, p.u, p.v, yHint, destroyed);
    if (roof !== null && yHint >= roof - 0.17) return roof;
    if (b.interior) {
      venueSurfaces(b, p.u, p.v, destroyed, (surface) => {
        if (surface <= yHint + .42) floor = Math.max(floor, surface);
      });
      return floor;
    }
    if (!b.loft || destroyed?.[b.parts?.loft]) return floor;
    const ramp = b.ramp,
      rise = b.floor + b.upper;
    if (p.v <= ramp.end && yHint > rise - 0.38) return rise;
    if (
      p.u >= ramp.minU &&
      p.u <= ramp.maxU &&
      p.v <= ramp.start &&
      p.v >= ramp.end
    ) {
      const surface =
        b.floor + (b.upper * (ramp.start - p.v)) / (ramp.start - ramp.end);
      if (yHint > surface - 0.62) return surface;
    }
    return floor;
  }
  function protectedAt(type, x, z, destroyed, yHint) {
    const b = buildingAt(x, z, destroyed);
    if (type === "tsunami")
      return (
        (Number.isFinite(yHint)
          ? Math.max(groundHeight(x, z), yHint)
          : groundHeight(x, z)) >= 10.72
      );
    if (type === "tornado") return b?.role === "shelter";
    if (type === "quake") return dist({ x, z }, clearing) < 5.18;
    if (type === "hail")
      return Number.isFinite(yHint)
        ? ceilingHeight(x, z, yHint, destroyed) !== null
        : roofHeight(x, z, destroyed) !== null;
    if (type === "lightning")
      return b?.role === "grounded" || b?.role === "shelter";
    if (type === "landslide")
      return (
        Math.abs(x - berm.x) < 4.59 && z > berm.z - 1.13 && z < berm.z + 3.98
      );
    if (type === "wildfire") return Math.hypot(x - fire.x, z - fire.z) < 5.35;
    return false;
  }
  const obsCells = spatialGrid(obstacles, (o) => o.r + 4.5);
  function nearbyObstacles(x, z, r = 2) {
    if (r <= 4.5) return obsCells(x, z);
    return obstacles.filter(
      (o) => Math.abs(o.x - x) < r + o.r && Math.abs(o.z - z) < r + o.r,
    );
  }
  function nearestDoor(x, z, reach = 2.7, destroyed) {
    let best = null,
      near = reach;
    for (const door of doors) {
      if (destroyed?.[door.buildingId] || destroyed?.[door.wallId]) continue;
      const d = Math.hypot(x - door.x, z - door.z);
      if (d <= near) {
        near = d;
        best = door;
      }
    }
    return best;
  }
  for (const [key, v] of Object.entries(targets))
    signs.push(freeze({ key, label: v.label, x: v.x + 3.22, z: v.z + 3.12 }));
  return freeze({
    seed,
    id,
    region: regionId,
    name: profile.name,
    radius,
    mapKind: safe ? "safe" : "field",
    theme: profile.surface,
    profile,
    SPAWN: spawn,
    LIGHTHOUSE: high,
    SHELTER: bunker,
    CLEARING: clearing,
    CANOPY: canopy,
    STATION: office,
    BERM: berm,
    FIREBREAK: fire,
    HUT: buildings[2],
    targets,
    district,
    lookout: hero
      ? freeze({
          ...worldPoint(hero, 1.2, -hero.d * 0.32),
          y: hero.floor + hero.h + 1.64,
          yaw: Math.atan2(hero.x, hero.z) + Math.PI,
        })
      : null,
    spawnYaw: Math.atan2(
      spawn.x - (buildings.find((b) => b.hero)?.x ?? high.x),
      spawn.z - (buildings.find((b) => b.hero)?.z ?? high.z),
    ),
    junction: hub,
    ascent: freeze([spawn, hub, high]),
    buildings: freeze(buildings),
    doors: freeze(doors),
    parts: freeze(parts),
    landmark: buildings.find((b) => b.hero),
    lookAt: buildings.find((b) => b.hero) || high,
    props: freeze(props),
    obstacles: freeze(obstacles),
    roads: freeze(roads),
    scenery: freeze(scenery),
    signs: freeze(signs),
    shoreRocks: freeze([]),
    columns: freeze([]),
    groundHeight,
    floorHeight: groundHeight,
    groundRange,
    walkHeight,
    pathDistance,
    roofHeight,
    ceilingHeight,
    buildingAt,
    protectedAt,
    sheltered: (x, z) => protectedAt("tornado", x, z),
    nearestDoor,
    nearbyObstacles,
    vegetationFree: (x, z) =>
      buildingAt(x, z) != null ||
      pathDistance(x, z) < 3.15 ||
      ordered.some((p) => Math.hypot(p.x - x, p.z - z) < 5.45),
    worldPoint,
    localPoint,
    streamX,
  });
}
const cache = new Map();
export function getMap(value = 0, kind = "field") {
  const seed = Number(value) >>> 0,
    safe = kind === "safe",
    key = kind + "/" + seed;
  let map = cache.get(key);
  if (!map) {
    if (cache.size >= 22) cache.delete(cache.keys().next().value);
    map = kind === "cabin" ? createCabinMap(seed) : kind === "flight" ? createFlightMap(seed) : isCourse(kind) ? createCourseMap(kind, seed) : generate(seed, safe);
    cache.set(key, map);
  }
  return map;
}
export { FIELD_IDS };
export const {
  groundHeight,
  pathDistance,
  SPAWN,
  LIGHTHOUSE,
  SHELTER,
  CLEARING,
  obstacles,
  sheltered,
} = getMap(0);
export function waterHeight(x, z, t, base = 0) {
  return (
    base +
    0.19 * Math.sin(x * 0.19 + z * 0.14 - t * 1.45) +
    0.1 * Math.sin(x * 0.45 - z * 0.23 - t * 2.05)
  );
}
