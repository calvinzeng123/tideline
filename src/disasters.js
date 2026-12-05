import { SPARE_SHELTER_UNTIL, boreLevelAt, localWeatherForces, updateLocalWeather } from "./evolving-hazards.js";
import { surveyRunout } from "./runout.js";
import {aftershockSource, nearestVortex, quakeMotionAt, slideLane, VOLLEY_SECONDS} from "./storm-variants.js";
import { pulseClock, severity, timeAtPressure, warpedTime } from "./pressure.js";
// Cycle rounds publish a pressure from 0 to 1; other rounds keep the original fixed tuning.
const pressureOf = (game) => (Number.isFinite(game.pressure) ? game.pressure : null);
// Shared by the authority and renderer. Distances are metres, time is seconds.
export const DISASTERS = Object.freeze([
  "tsunami",
  "tornado",
  "quake",
  "hail",
  "lightning",
  "landslide",
  "wildfire",
]);
export const HAZARD_VARIANTS = Object.freeze({
  "satellite-vortex": {
    kind: "tornado", name: "卫星龙卷",
    action: "躲开两个风柱，进屋关门",
    tip: "较小的风柱绕主风柱移动，两条风带都会卷起碎片。观察小地图上的两个风柱，再进屋关门。",
  },
  "aftershock-sequence": {
    kind: "quake", name: "迁移余震",
    action: "余震换位置，远离外墙",
    tip: "主震减弱后，余震会从新的位置沿断层方向传来。留意开裂的柱脚，远离可能掉落的外墙和楼板。",
  },
  "split-chute": {
    kind: "landslide", name: "双沟岩崩",
    action: "横向撤出两条滚石沟",
    tip: "两条坡沟交替落石。查看小地图上正在落石的沟口，横向撤到两条滚石路线外。",
  },
  "wave-train": {
    kind: "tsunami",
    name: "后续浪列",
    action: "浪不止一道，留在高地",
    tip: "第一道浪过后仍有较高的洪峰，等海水退去再离开高地。",
  },
  "spot-fire": {
    kind: "wildfire",
    name: "飞火山火",
    action: "提防下风向新起的火头",
    tip: "风会把余烬带到火线前方，注意下风向新冒出的火头。",
  },
  "hail-squalls": {
    kind: "hail",
    name: "移动雹带",
    action: "从雹带侧边撤到楼板下",
    tip: "冰雹集中在移动的云带下。沿雹带侧边撤离，或躲在完整楼板下。",
  },
  "double-strike": {
    kind: "lightning",
    name: "连击雷暴",
    action: "落雷会连击，别回落点",
    tip: "同一落点可能连续放电两次，第一道闪电过后继续避开落点。",
  },
});
const variantsFor = Object.fromEntries(
  Object.entries(HAZARD_VARIANTS).map(([id, variant]) => [variant.kind, id]),
);

export function hazardVariant(seed, stage, kind) {
  return variantsFor[kind] &&
    randomAt(seed, 490 + stage * 13 + DISASTERS.indexOf(kind)) < 0.5
    ? variantsFor[kind]
    : null;
}

export const G = 9.81;
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function randomAt(seed, index) {
  let z = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
}

export function disasterOrder(seed) {
  const deck = [...DISASTERS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(randomAt(seed, i) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function calmHazard() {
  return { water: 0, crest: 0, intensity: 0, windX: 0, windZ: 0 };
}

export function waveDistance(h, x, z) {
  return h.front - (x * h.dirX + z * h.dirZ);
}

function offshoreWaterHeight(h, x, z) {
  if (!h.crest && !h.water && !h.trailCrest && !h.returnCrest) return 0;
  const wake = waveDistance(h, x, z);
  return (
    h.water * clamp((wake + 1) / 18, 0, 1) +
    h.crest * Math.exp(-((wake / h.width) ** 2)) +
    trailCrestAt(h, x, z) +
    returnCrestAt(h, x, z)
  );
}

export function waterHeightAt(h,x,z) {
  // A cycle round's rising sea floods everything below one level, whatever the disaster.
  return Math.max(offshoreWaterHeight(h,x,z),boreLevelAt(h,x,z),h.seaRise || 0);
}
function trailCrestAt(h, x, z) {
  if (!h.trailCrest) return 0;
  const local = x * h.dirX + z * h.dirZ;
  return (
    h.trailCrest * Math.exp(-(((local - h.trailFront) / (h.width * 0.82)) ** 2))
  );
}
function returnCrestAt(h, x, z) {
  if (!h.returnCrest) return 0;
  return (
    h.returnCrest *
    Math.exp(
      -(((x * h.dirX + z * h.dirZ - h.returnFront) / (h.width * 1.35)) ** 2),
    )
  );
}
export function surgeAt(h, x, z) {
  const primary = h.crest
    ? Math.exp(-((waveDistance(h, x, z) / (h.width * 1.5)) ** 2))
    : 0;
  const opposing = h.returnCrest ? returnCrestAt(h, x, z) / h.amplitude : 0;
  return (
    ((h.backwash ? -2.1 : 2.9) +
      8.6 *
        (primary + (h.trailCrest ? trailCrestAt(h, x, z) / h.amplitude : 0)) -
      15 * opposing) *
    h.intensity
  );
}

export function vortexAt(h, x, z, y = 0) {
  const main = coreWind(h.twisterX,h.twisterZ,h.radius,h.peakWind,h.updraft,h.intensity,x,z,y);
  if (!h.satellite) return main;
  const s = h.satellite;
  const other = coreWind(s.x,s.z,s.radius,s.peakWind,s.updraft,h.intensity,x,z,y);
  // Superpose horizontal velocity vectors before calculating pressure on people and panels.
  main.ux += other.ux; main.uz += other.uz; main.up += other.up;
  main.wind = Math.hypot(main.ux,main.uz);
  return main;
}
function coreWind(cx,cz,radius,peakWind,updraft,intensity,x,z,y) {
  const dx = x - cx,
    dz = z - cz,
    r = Math.max(0.3, Math.hypot(dx, dz));
  const core = radius * 0.43;
  const wind = peakWind * Math.min(r / core, core / r) * intensity;
  const inward = y > 12 ? -0.58 : 0.75;
  return {
    ux: ((-dz - dx * inward) * wind) / r,
    uz: ((dx - dz * inward) * wind) / r,
    up: Math.max(0, 1 - r / (radius * 1.15)) * updraft * intensity,
    wind,
    r,
  };
}

// One ground heat field feeds fuel damage, players, flame sprites and both maps.
export function fireSources(fire) {
  return fire ? (fire.spot ? [fire, fire.spot] : [fire]) : [];
}
function ellipseDistance(along,cross,length,spread) {
  return Math.hypot((along-length*.43)/(length*.62+1),cross/Math.max(.1,spread));
}
// A wind-stretched ellipse gives arrival at the perimeter. Fuel that a smaller,
// earlier ellipse has already crossed burns down, leaving cooled ground behind.
function sourceBurn(source, x, z, scar, spot = false) {
  const px = x - source.x, pz = z - source.z;
  const along = px * source.dx + pz * source.dz;
  const cross = -px * source.dz + pz * source.dx;
  const ratio = ellipseDistance(along,cross,source.length,source.spread);
  if (ratio >= 1.12) return 0;
  const coverage = clamp((1.12 - ratio) * 4.5, 0, 1);
  if (scar) return coverage;
  const freshHeat = coverage * (.70 + .30 * Math.exp(-(((ratio - .78) / .26) ** 2)));
  const residence = spot ? 9 : 14;
  if (source.length <= residence) return freshHeat;
  const earlier = ellipseDistance(along,cross,source.length-residence,source.spread-residence*(spot ? .31 : .32));
  const consumed = clamp((1.10 - earlier) * 3.5, 0, 1);
  return freshHeat * (1 - consumed * consumed * (3 - 2 * consumed));
}
const emberLandings = new WeakMap();
const fireOrigins = new WeakMap();
const urbanSites = new Set(["downtown", "oldtown", "tramway","shipyard","hillside"]);
const streetFuels = new Set([
  "civicTimber",
  "tree",
  "woodpile",
  "pallet",
  "crates",
  "rope",
  "fence",
]);
const fuelOwners = new WeakMap();
export function citySurfaceFuelAt(map, x, z, destroyed = {}) {
  if (!urbanSites.has(map.id)) return 1;
  // pathDistance includes the rotated paved square and the surveyed width of each street.
  const verge = clamp((map.pathDistance(x, z) - 1.87) / 1.65, 0, 1);
  if (verge === 1) return 1;
  let factor = verge * verge;
  let owners = fuelOwners.get(map);
  if (!owners) {
    owners = new Set(
      map.props.filter((p) => streetFuels.has(p.type)).map((p) => p.id),
    );
    fuelOwners.set(map, owners);
  }
  for (const item of map.nearbyObstacles(x, z)) {
    if (!owners.has(item.propId) || destroyed[item.propId]) continue;
    const distance = Math.hypot(x - item.x, z - item.z) - item.r;
    const fuel = clamp(1 - Math.max(0, distance) / 2.15, 0, 1);
    factor = Math.max(factor, fuel * fuel);
  }
  if (factor < 1 && map.buildingAt(x, z, destroyed)?.style === "timber")
    return 1;
  return factor;
}
function fireOrigin(game, map, dx, dz) {
  const spawn = map.SPAWN;
  const nominal = { x: spawn.x - 16 * dx, z: spawn.z - 16 * dz };
  const cached = fireOrigins.get(game.hazard);
  if (cached) return cached;
  for (const cross of [0, 3, -3, 6, -6, 10, -10, 15, -15, 20, -20]) {
    for (const upwind of [16, 20, 24, 28, 32, 36, 40, 44, 48]) {
      const x = spawn.x - upwind * dx - cross * dz;
      const z = spawn.z - upwind * dz + cross * dx;
      if (
        map.groundHeight(x, z) < 0.45 ||
        map.roofHeight(x, z, game.destroyed) != null ||
        map.protectedAt("wildfire", x, z, game.destroyed) ||
        citySurfaceFuelAt(map, x, z, game.destroyed) < 0.65 ||
        citySurfaceFuelAt(map, x + 2 * dx, z + 2 * dz, game.destroyed) < 0.5
      )
        continue;
      const source = { x, z, smoulders: true };
      fireOrigins.set(game.hazard, source);
      return source;
    }
  }
  fireOrigins.set(game.hazard, nominal);
  return nominal;
}
function emberLanding(game, map, origin, dx, dz, advect) {
  const h = game.hazard;
  if (emberLandings.has(h)) return emberLandings.get(h);
  const side = randomAt(game.seed, 218) < 0.5 ? -1 : 1;
  let site = null;
  for (const extra of [22, 16, 27, 10]) {
    const ahead = advect * 8.5 + extra;
    for (const offset of [11, -11, 6, -6, 16, -16, 0]) {
      const cross = side * offset;
      const x = origin.x + dx * ahead - dz * cross;
      const z = origin.z + dz * ahead + dx * cross;
      if (
        map.groundHeight(x, z) < 0.45 ||
        citySurfaceFuelAt(map, x, z, game.destroyed) < 0.4 ||
        map.protectedAt("wildfire", x, z, game.destroyed)
      )
        continue;
      site ??= { x, z };
      if (map.roofHeight(x, z, game.destroyed) == null) {
        const openSite = { x, z };
        emberLandings.set(h, openSite);
        return openSite;
      }
    }
  }
  emberLandings.set(h, site);
  return site;
}
function fuelAt(map, x, z, destroyed, structure) {
  if (map.protectedAt("wildfire", x, z, destroyed) || map.groundHeight(x, z) < .45) return 0;
  if (!structure && map.roofHeight(x, z, destroyed) != null) return 0;
  return citySurfaceFuelAt(map, x, z, destroyed);
}
function sourceField(fire, x, z, scar) {
  if (!fire) return 0;
  return Math.max(sourceBurn(fire,x,z,scar), fire.spot ? sourceBurn(fire.spot,x,z,scar,true) : 0);
}
export function fireHeatAt(map, fire, x, z, destroyed, structure = false) {
  const heat = sourceField(fire, x, z, false);
  return heat && heat * fuelAt(map, x, z, destroyed, structure);
}
// The fire envelopes grow monotonically. Their current footprints are a compact
// burn history that a newly joined browser can reconstruct from a single snapshot.
export function sampleBurnGround(map, fire, x, z, destroyed, out) {
  const footprint = sourceField(fire, x, z, true);
  const fuel = footprint && fuelAt(map,x,z,destroyed,false);
  out.scar = footprint * fuel;
  out.heat = fuel && sourceField(fire, x, z, false) * fuel;
  return out;
}
// Ground fuel can keep smouldering after the flame front passes. This surface
// plume advects from its source and disperses laterally with distance downwind.
export function smokeDensityAt(fire, x, z) {
  if (!fire?.smokeReach) return 0;
  const px = x - fire.x, pz = z - fire.z;
  const along = px * fire.dx + pz * fire.dz;
  if (along < 0 || along > fire.smokeReach) return 0;
  const cross = px * fire.dz - pz * fire.dx;
  const width = 3.2 + .19 * along;
  const edge = clamp((fire.smokeReach - along) / 8, 0, 1);
  return edge * Math.exp(-((cross / width) ** 2)) / (1 + along / 48);
}
export function wildfireExposureAt(map, fire, x, z, feet, destroyed = {}, doors = {}) {
  if (!fire || map.protectedAt("wildfire",x,z,destroyed)) return 0;
  const heat = fireHeatAt(map, fire, x, z, destroyed, true);
  const smoke = smokeDensityAt(fire,x,z);
  if (heat <= 0 && smoke <= 0) return 0;
  const house = map.buildingAt?.(x, z, destroyed);
  const roof = map.ceilingHeight
    ? map.ceilingHeight(x, z, feet, destroyed)
    : map.roofHeight(x, z, destroyed);
  const shelter = roof != null && feet + 0.18 < roof;
  const height = Math.max(0, feet - map.groundHeight(x, z));
  const heightFactor = 1 / (1 + (height / 4.0) ** 2);
  const opening = shelter ? 0.17 * wallBreaches(house, destroyed, feet) : 1;
  const openDoor = house?.door && doors[house.door.id] &&
    (!house.hero || feet < house.floor + house.rise - .3);
  const openCanopy = shelter && map.buildingAt && !house;
  const ventilation = openCanopy ? 1 : Math.max(opening, openDoor ? .58 : 0);
  // Heated timber can ignite around a sheltered player before a facade lets go.
  const interiorHeat = shelter && house?.style === "timber" ? .30 * heat : 0;
  return Math.min(1, Math.max(heat * opening + interiorHeat, smoke * .75 * ventilation)) * heightFactor;
}
export function hailCoverageAt(h, x, z) {
  if (!h.squall) return 1;
  const { dx, dz, front, width } = h.squall;
  const cross = x * dx + z * dz - front;
  return Math.exp(-((cross / width) ** 2));
}

function lightning(game, map) {
  const h = game.hazard,
    P = pressureOf(game),
    calm = 3.35 + randomAt(game.seed, 200) * 0.55;
  let group, sinceGroup, interval, lead;
  if (P == null) {
    interval = calm;
    group = Math.floor(game.elapsed / interval);
    sinceGroup = game.elapsed - group * interval;
    lead = 1.9;
  } else {
    // Under pressure the gap between discharges shrinks from the calm cadence to about 1.5 s.
    const clock = pulseClock(game.elapsed, game.duration, game.stage, calm, 1.5);
    group = clock.index;
    sinceGroup = game.elapsed - clock.last;
    interval = calm + (1.5 - calm) * P;
    lead = Math.min(1.9, 0.62 * interval);
  }
  const double = h.variant === "double-strike" && interval >= 3.2;
  const sequence = double && sinceGroup >= 2.23 ? 1 : 0;
  const id = double ? group * 2 + sequence : group;
  const time = sinceGroup - (sequence ? 2.85 : lead);
  const sw = game.seed ^ (game.stage * 917);
  if (!h.strike || h.strike.group !== group) {
    // After the first leader forms, its attachment point stays fixed until discharge.
    const exposed = game.players.filter(p => {
      if (!p.alive || p.spectating || p.space === "safe") return false;
      const roof = map.ceilingHeight
        ? map.ceilingHeight(p.x, p.z, p.y, game.destroyed)
        : map.roofHeight(p.x, p.z, game.destroyed);
      if (roof == null || p.y >= roof - .18) return true;
      // Until the final stretch, any intact roof keeps the leader off you; then only a grounded one does.
      if (P != null && P < SPARE_SHELTER_UNTIL && map.buildingAt?.(p.x, p.z, game.destroyed)) return false;
      return !map.protectedAt("lightning", p.x, p.z, game.destroyed);
    });
    const localProps = (map.props ?? []).filter(p => p.destructible && !game.destroyed[p.id] &&
      Math.hypot(p.x - map.SPAWN.x, p.z - map.SPAWN.z) < 42);
    const scenery = localProps[Math.floor(randomAt(sw, group) * localProps.length)] ?? map.LIGHTHOUSE;
    // Sweep the exposed group between occasional strikes on nearby structures.
    const turn = group - Math.floor(group / 4) + Math.floor(randomAt(sw, 700) * exposed.length);
    const target = group % 4 === 3 || !exposed.length ? scenery : exposed[turn % exposed.length];
    const angle = randomAt(sw, group * 7 + 2) * Math.PI * 2,
      offset = 1 + randomAt(sw, group * 7 + 3) * 2;
    h.strike = {
      id,
      group,
      sequence,
      x: target.x + Math.cos(angle) * offset,
      z: target.z + Math.sin(angle) * offset,
      radius: (8.0 + randomAt(sw, group + 91) * 1.8) * (P == null ? 1 : 0.9 + 0.45 * P),
      time: -2,
    };
  }
  if (h.strike.id !== id) {
    h.strike.id = id;
    h.strike.sequence = sequence;
    h.strike.time = -1;
  }
  const pulse = h.strike.time < 0 && time >= 0;
  h.strike.time = time;
  return pulse;
}

export function updateHazard(game, map) {
  const h = game.hazard,
    t = game.elapsed,
    active = game.phase === "impact";
  if (h.variant === undefined)
    h.variant = hazardVariant(game.seed, game.stage, game.disaster);
  const warningFraction = active ? 1 : clamp(t / game.duration, 0, 1);
  const P = pressureOf(game);
  // Pressured rounds build without the closing fade: the final seconds are the harshest.
  h.intensity = active
    ? P == null
      ? Math.min(1, t / 2.8 + 0.2, Math.max(0.05, game.remaining / 3.6))
      : Math.min(1, t / 2.8 + 0.2) * severity(P)
    : warningFraction * 0.24;
  const spawn = map.SPAWN,
    phaseAngle = randomAt(game.seed, game.stage * 19) * Math.PI * 2;
  switch (game.disaster) {
    case "tsunami": {
      const angle = randomAt(game.seed, 117) * Math.PI * 2;
      h.dirX = Math.cos(angle);
      h.dirZ = Math.sin(angle);
      const nearshoreDepth = 6 + randomAt(game.seed, 118) * 12;
      h.speed = Math.sqrt(G * nearshoreDepth);
      h.width = 11 + randomAt(game.seed, 119) * 5;
      h.amplitude = 8.1 + randomAt(game.seed, 120) * 2.3;
      const center = spawn.x * h.dirX + spawn.z * h.dirZ;
      const start = center - h.speed * (7.5 + randomAt(game.seed, 121) * 2);
      h.front = active
        ? start + h.speed * t
        : start - 56 * (1 - warningFraction);
      const drain = active ? clamp(game.remaining / 4.5, 0, 1) : 0;
      h.water = active ? h.amplitude * 0.82 * drain : 0;
      if (h.variant === "wave-train") {
        h.trailFront = h.front - h.speed * 5.7;
        h.trailCrest = h.amplitude * 0.8 * (active ? drain : warningFraction);
      }
      const rebound = game.mode === "expedition" ? 11.8 : 19;
      if (active && t > rebound) {
        h.returnFront = center + h.speed * 7 - h.speed * 0.81 * (t - rebound);
        h.returnCrest = h.amplitude * 0.78 * clamp((t - rebound) / 3, 0, 1) * drain;
        h.backwash = t > rebound + 8;
      }
      h.crest = active
        ? h.amplitude * drain
        : 1 + (h.amplitude - 1) * warningFraction;
      if (P != null && active) {
        // Waves keep arriving, closer together, over floodwater that only rises.
        const waves = pulseClock(t, game.duration, game.stage, 13, 6);
        h.water = h.amplitude * (0.3 + 0.8 * P);
        h.crest = h.amplitude * (0.85 + 0.35 * P);
        h.trailFront = start + h.speed * (t - waves.last);
        h.trailCrest = waves.index ? h.amplitude * (0.7 + 0.4 * P) : 0;
        h.returnCrest = 0;
        h.backwash = false;
      }
      break;
    }
    case "tornado": {
      const angle = randomAt(game.seed, 125) * Math.PI * 2;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const speed = 3.2 + randomAt(game.seed, 126) * 2.8;
      const offset = randomAt(game.seed, 127) * Math.PI * 2;
      const time = active ? (P == null ? t : warpedTime(t, game.duration, game.stage)) : -(1 - warningFraction) * 10;
      // A pressured vortex sweeps back and forth across the island on a quickening clock.
      const along =
        P != null
          ? 30 * Math.sin(((time - 9) * speed) / 30) + 5 * Math.sin(time * 0.35 + offset)
          : (time - 9) * speed -
            (time > 22
              ? 2 * speed * (time - 22 - 2.5 * (1 - Math.exp(-(time - 22) / 2.5)))
              : 0) +
            5 * Math.sin(time * 0.35 + offset);
      const cross =
        Math.sin(time * 0.22 + offset) * (4 + randomAt(game.seed, 128) * 7);
      h.radius =
        (19 + randomAt(game.seed, 129) * 9) *
        (1 + 0.17 * Math.sin(time * 0.37 + offset));
      h.peakWind = 51 + randomAt(game.seed, 130) * 12;
      h.updraft = 50 + randomAt(game.seed, 131) * 12;
      h.twisterX = h.x = spawn.x + dx * along - dz * cross;
      h.twisterZ = h.z = spawn.z + dz * along + dx * cross;
      if (P != null) h.radius *= 0.8 + 0.55 * P;
      if (h.variant === "satellite-vortex" || (P != null && P >= 0.3)) {
        const orbit=phaseAngle+.23*time, arm=h.radius*1.27;
        const size = P == null ? .41 : .35 + .35 * P;
        h.satellite = {x:h.x+Math.cos(orbit)*arm,z:h.z+Math.sin(orbit)*arm,
          radius:h.radius*size,peakWind:h.peakWind*.8,updraft:h.updraft*.76};
      } else delete h.satellite;
      break;
    }
    case "hail": {
      // Terminal fall speed from weight balanced by quadratic drag on an ice sphere.
      const stormPulse = 0.82 + 0.18 * Math.sin(t * 0.62 + phaseAngle);
      if (h.variant === "hail-squalls") {
        const dx = Math.cos(phaseAngle),
          dz = Math.sin(phaseAngle);
        const front =
          spawn.x * dx +
          spawn.z * dz +
          (active
            ? 40 * Math.sin((t - 7) * 0.205)
            : 40 * Math.sin(-7 * .205) - 12 * (1 - warningFraction));
        h.squall = { dx, dz, front, width: 15 + randomAt(game.seed, 219) * 5 };
      }
      h.hailRadius =
        (0.027 + (0.012 + randomAt(game.seed, 217) * 0.006) * stormPulse) * (P == null ? 1 : 0.85 + 0.45 * P);
      h.hailSpeed = Math.sqrt(
        (8 * 917 * G * h.hailRadius) / (3 * 1.225 * 0.48),
      );
      // A squall concentrates its ice in the advancing band; the flanks stay traversable.
      h.hailFlux = (0.70 + 0.52 * stormPulse) * (h.squall ? 1.65 : 1) * h.intensity;
      const windSpeed = 4.4 + randomAt(game.seed, 211) * 7 * stormPulse;
      h.windX = Math.cos(phaseAngle) * windSpeed;
      h.windZ = Math.sin(phaseAngle) * windSpeed;
      break;
    }
    case "quake": {
      const range = 18 + randomAt(game.seed, 155) * 24;
      const cycle = (3.6 + randomAt(game.seed, 156) * 1.5) * (P == null ? 1 : 1.15 - 0.6 * P);
      const sourceX = spawn.x + Math.cos(phaseAngle) * range,
        sourceZ = spawn.z + Math.sin(phaseAngle) * range;
      h.quake = {
        x: sourceX,
        z: sourceZ,
        cycle,
        // Low-velocity surface waves in soft coastal sediments.
        speed: 145 + randomAt(game.seed, 157) * 180,
        pulse: active ? t % cycle : 0,
      };
      if (!game.collapse) {
        const runout = surveyRunout(map, {x:sourceX,z:sourceZ,dx:-Math.cos(phaseAngle),dz:-Math.sin(phaseAngle),width:4});
        if (runout.run) h.quake.runout = runout;
      }
      if(h.variant === "aftershock-sequence")
        h.quake.aftershock = aftershockSource(spawn,phaseAngle,range,active?t:0,8.2+randomAt(game.seed,480)*1.4);
      break;
    }
    case "lightning":
      if (active) {
        const pulse=lightning(game,map);
        updateLocalWeather(game,map);
        return pulse;
      }
      break;
    case "landslide": {
      const high = map.LIGHTHOUSE;
      const dx = spawn.x - high.x,
        dz = spawn.z - high.z,
        d = Math.max(0.01, Math.hypot(dx, dz));
      const along = 0.17 + randomAt(game.seed, 159) * 0.25;
      const lateral = (randomAt(game.seed, 160) - 0.5) * 12;
      const x = high.x + dx * along - (dz / d) * lateral,
        z = high.z + dz * along + (dx / d) * lateral;
      const theta =
        Math.atan2(spawn.z - z, spawn.x - x) +
        (randomAt(game.seed, 162) - 0.5) * 0.52;
      h.slide = {
        x,
        z,
        dx: Math.cos(theta),
        dz: Math.sin(theta),
        width: 5 + 7 * randomAt(game.seed, 164),
      };
      const {branch, ...first} = surveyRunout(map,h.slide);
      if (P != null) {
        // Wider debris lanes as the slope keeps failing.
        const widen = 0.8 + 0.9 * P;
        first.width *= widen;
        if (branch) branch.width *= widen;
      }
      h.slide = (h.variant === "split-chute" || (P != null && P >= 0.35)) && branch
        ? {...first, branch, activeLane:active ? slideLane(Math.floor(t/VOLLEY_SECONDS)) : 0}
        : first;
      break;
    }
    case "wildfire": {
      const dx = Math.cos(phaseAngle),
        dz = Math.sin(phaseAngle);
      const origin = fireOrigin(game, map, dx, dz);
      const slope =
        (map.groundHeight(origin.x + dx * 4, origin.z + dz * 4) -
          map.groundHeight(origin.x, origin.z)) /
        4;
      const advect =
        (1.4 + 0.92 * randomAt(game.seed, 215)) *
        (1 + 0.38 * clamp(slope, -0.6, 0.6));
      // Under pressure the front runs on a quickening clock.
      const burn = active && P != null ? warpedTime(t, game.duration, game.stage) * 1.1 : t;
      const length = active ? 3.8 + burn * advect : 1 + 2.8 * warningFraction;
      const smokeReach = origin.smoulders
        ? Math.min(85, active ? 4 + burn * advect * 3.8 : 4 * warningFraction)
        : 0;
      h.fire = { x: origin.x, z: origin.z, dx, dz, length, spread: 2.6 + length * 0.32, smokeReach };
      const spotAt = h.variant === "spot-fire" ? 8.5 : P != null ? timeAtPressure(0.35, game.duration, game.stage) : Infinity;
      if (active && t >= spotAt) {
        const age = t - spotAt;
        const site = emberLanding(game, map, origin, dx, dz, advect);
        if (site) {
          const length = 0.8 + age * advect * 0.72;
          h.fire.spot = {
            ...site,
            dx,
            dz,
            length,
            spread: 1.25 + length * 0.31,
          };
        }
      }
      h.windX = advect * 3 * dx;
      h.windZ = advect * 3 * dz;
      break;
    }
  }
  updateLocalWeather(game,map);
  return false;
}

// Use the responder's actual storey when checking shelter after a local facade breach.
export function wallBreaches(house, destroyed, feet) {
  if (!house?.parts) return 0;
  const storey = house.hero
    ? clamp(
        Math.floor((feet - house.floor + 0.3) / house.rise),
        0,
        house.stories - 1,
      )
    : 0;
  return ["front", "rear", "left", "right"].filter(
    (k) => destroyed[house.parts[k + (storey || "")]],
  ).length;
}

const boreDirection={x:0,z:0};
export function weatherForces(game, map, p, wet, ground, dt, strikePulse) {
  const h = game.hazard,
    active = game.phase === "impact",
    vulnerable = active && p.grace <= 0;
  let ay = 0;
  const belowRoof = () => {
    const roof = map.ceilingHeight
      ? map.ceilingHeight(p.x, p.z, p.y, game.destroyed)
      : map.roofHeight(p.x, p.z, game.destroyed);
    return roof != null && p.y < roof - 0.18;
  };
  if (wet > 0 && game.disaster === "tsunami") {
    const nearCrest = Math.max(
      Math.exp(-((waveDistance(h, p.x, p.z) / (1.4 * h.width)) ** 2)),
      h.trailCrest ? trailCrestAt(h, p.x, p.z) / h.amplitude : 0,
    );
    const localRise=Math.max(0,boreLevelAt(h,p.x,p.z,boreDirection)-offshoreWaterHeight(h,p.x,p.z));
    const surge=surgeAt(h,p.x,p.z), boreSpeed=Math.sqrt(G*localRise)*.95;
    const flowX=h.dirX*surge+boreDirection.x*boreSpeed, flowZ=h.dirZ*surge+boreDirection.z*boreSpeed;
    const current=Math.hypot(flowX,flowZ);
    p.vx+=flowX*1.85*wet*dt;
    p.vz+=flowZ*1.85*wet*dt;
    const headDepth = waterHeightAt(h, p.x, p.z) - (p.y + 1.5);
    if (vulnerable) {
      // Breaking bores tumble a partially buoyant capsule. Dynamic pressure
      // scales with squared local current; only the immersed body is exposed.
      const unsteady = clamp((wet - .33) / .67, 0, 1);
      const battering = Math.min(48, .47 * current * current) * unsteady * unsteady;
      const drowning = (7 + 8 * nearCrest) * clamp(headDepth, 0, 1);
      p.hp -= (battering + drowning) * dt;
    }
  } else if (vulnerable && wet > 0.8 && ground < -1.1) p.hp -= 2 * dt;
  if (!active) return ay;
  switch (game.disaster) {
    case "tornado": {
      const house = map.buildingAt?.(p.x, p.z, game.destroyed);
      let exposure = 1;
      if (
        belowRoof() &&
        (house || map.protectedAt("tornado", p.x, p.z, game.destroyed))
      ) {
        const opening =
          house?.door &&
          (!house.hero || p.y < house.floor + house.rise - 0.3) &&
          (game.doors[house.door.id] || game.destroyed[house.door.wallId]);
        const missing = wallBreaches(house, game.destroyed, p.y);
        if (
          !opening &&
          !missing &&
          (house?.role === "shelter" || game.mode !== "classic")
        )
          break;
        exposure = missing
          ? Math.min(0.9, 0.24 + 0.17 * missing)
          : opening
            ? Math.hypot(p.x - house.door.x, p.z - house.door.z) < 3.65
              ? 0.86
              : 0.25
            : 0.12;
      }
      const wind = vortexAt(h, p.x, p.z, p.y - ground);
      wind.ux *= exposure;
      wind.uz *= exposure;
      wind.up *= exposure;
      wind.wind *= exposure;
      const relX = wind.ux - p.vx,
        relZ = wind.uz - p.vz;
      const drag = 0.017 * Math.hypot(relX, relZ);
      p.vx += relX * drag * dt;
      p.vz += relZ * drag * dt;
      // Vertical coupling fades as the capsule leaves the updraft; ejected players resume ballistic descent.
      if (wind.up > 0)
        ay += Math.max(0, wind.up - p.vy) * 0.96 * Math.min(1, wind.up / 4);
      // Damage from windborne grit and debris rises with local dynamic pressure.
      const excessPressure = .5 * 1.225 * Math.max(0, wind.wind ** 2 - 15 ** 2);
      if (vulnerable) p.hp -= excessPressure * .021 * dt;
      const core = h.satellite ? nearestVortex(h,p.x,p.z) : h;
      const distance = Math.max(.3,Math.hypot(p.x-core.x,p.z-core.z));
      if (p.y - ground > 10 && distance < core.radius * 0.98 && !p.ejectCooldown) {
        const dx = (p.x - core.x) / distance,
          dz = (p.z - core.z) / distance;
        p.vx += dx * 16;
        p.vz += dz * 16;
        p.vy += 3;
        p.ejectCooldown = 3;
      }
      if (p.ejectCooldown) p.ejectCooldown = Math.max(0, p.ejectCooldown - dt);
      break;
    }
    case "quake":
      if (p.grounded && h.quake.aftershock) {
        const motion=quakeMotionAt(h.quake,game.elapsed,p.x,p.z);
        p.vx+=12*h.intensity*motion.ax*dt;
        p.vz+=12*h.intensity*motion.az*dt;
      } else if (p.grounded) {
        const wave = h.quake,
          distance = Math.hypot(p.x - wave.x, p.z - wave.z);
        const arrival = game.elapsed - distance / wave.speed;
        const envelope =
          arrival < 0
            ? 0
            : Math.exp(-(arrival % wave.cycle) * 0.95) / (1 + 0.007 * distance);
        p.vx += 11 * envelope * h.intensity * Math.sin(arrival * 11.2) * dt;
        p.vz += 8.5 * envelope * h.intensity * Math.sin(arrival * 9.7) * dt;
      }
      break;
    case "hail": {
      if (!vulnerable || belowRoof()) break;
      const mass = (4 / 3) * Math.PI * 917 * h.hailRadius ** 3;
      const energy =
        0.5 *
        mass *
        (h.hailSpeed * h.hailSpeed + h.windX * h.windX + h.windZ * h.windZ);
      // Expected kinetic-energy flux across a 0.48 m² projected area; scaled into game HP.
      p.hp -=
        energy * h.hailFlux * hailCoverageAt(h, p.x, p.z) * 0.48 * 0.18 * dt;
      break;
    }
    case "lightning": {
      if (
        !strikePulse ||
        !vulnerable ||
        (map.protectedAt("lightning", p.x, p.z, game.destroyed) && belowRoof())
      )
        break;
      const distance = Math.hypot(h.strike.x - p.x, h.strike.z - p.z);
      const coupling = clamp(1 - (distance / h.strike.radius) ** 2, 0, 1);
      // Indoors under an intact roof a strike only reaches you once the round is nearly
      // over; until then the threat is the roof being knocked off.
      const spared = Number.isFinite(game.pressure) && game.pressure < SPARE_SHELTER_UNTIL;
      const roofAttenuation = belowRoof()
        ? (map.buildingAt?.(p.x, p.z, game.destroyed) ? (spared ? 0 : 0.42) : 0.74)
        : 1;
      p.hp -= 86 * coupling * roofAttenuation;
      break;
    }
    case "wildfire":
      if (vulnerable)
        p.hp -=
          26 *
          h.intensity *
          wildfireExposureAt(map, h.fire, p.x, p.z, p.y, game.destroyed, game.doors) *
          dt;
      break;
  }
  return ay + localWeatherForces(game,map,p,dt);
}
