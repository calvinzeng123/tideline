import { CABIN_ID, SUBWAY_ID, isCabinRide, CABIN_Y, cabinArrival, cabinBodyContact, cabinAirflow, cabinCeilingAt, GRIP_SECONDS, GRIP_REST_SECONDS,
  cabinConstrain, cabinFloorAt, cabinHandleAt, cabinHandlePoint, cabinWalkHeight,
  newCabin, updateCabin } from "./cabin.js";
import { FLIGHT_CHALLENGES, FLIGHT_DECK_Y, flightDeckHeight, flightFrame, flightContact, isFlightChallenge } from "./flight.js";
import { FAULT_COLLAPSE, openingFieldChoice, practiceFields } from "./practice-fields.js";
import { advanceCollapse, arrivalGround, lostAt, planCollapse, WARNING_TIME } from "./ground-collapse.js";
import { getMap, FIELD_IDS, airKind } from "./terrain.js";
import { keepOnLookout } from "./lookout.js";
import { COURSE_INFO, CASTLE_ID, RACE_ID, WALL_ID, HEX_ID, HILL_ID, TAG_ID, arenaKind, shoves, hillZone, inZone, hexKey, isArena, planArena, wallAt, wallPush, WALL_DEPTH, STAGE_BACK, ENERGY_MAX, FIRE_COST, courseConstrain, courseContact, courseFloor, courseFrame, courseLayout, isCourse, planTrap, trapById, trapReady, wardenMove, fireCost, trapRest, trapWants, PUSHER, pusherAt, pusherReady } from "./course.js";
import {
  DISASTERS,
  G,
  calmHazard,
  clamp,
  updateHazard,
  waterHeightAt,
  wallBreaches,
  weatherForces,
} from "./disasters.js";
import { panelSurfaceAt, nearbyRubble, resolveRubble, RUBBLE_STEP } from "./panels.js";
import { planCampaign, assignCompanions } from "./campaign.js";
import { collidePlayer, stepDebris } from "./debris.js";
import { obstaclePresent, stepDamage, stepFoundations } from "./structures.js";
import { makeCargo, stepCargo, contactCargo } from "./salvage.js";
import { cycleWarning, deckCrosswind, flightRate, flightTime, machineTime, pressureAt, roundBase, tempo, warpedTime } from "./pressure.js";
import { drawCycleStage, newCycleDeck } from "./cycle-deck.js";
import { SUITABLE_THEMES } from "./campaign.js";
import { stepMapPressure } from "./map-pressure.js";
import { damageFactor, floats, glides, gravityFactor, jumpFactor, resetItems, softLanding, speedFactor, stepItems, useItem, validItem } from "./items.js";
import { validSkin } from "./skins.js";

export { DISASTERS, waterHeightAt };
export const READY_SECONDS = 4;
export const UNKNOWN_SECONDS = 15;
export const WARNING_SECONDS = 8;
export const IMPACT_SECONDS = 26;
export const CLASSIC_IMPACT_SECONDS = 42;
export const RECOVERY_SECONDS = 5;
export const INTERMISSION_SECONDS = 9;
const campaigns = new WeakMap();
export const STEP = 1 / 60;
export const MAX_PLAYERS = 12;
export const EXPEDITION_PLAYERS = 4;
const spawnOffsets = [
  [0, 0],
  [-1.5, 1],
  [1.5, 1],
  [0, 2.2],
  [0, -1.6],
  [-1.45, -0.85],
  [1.45, -0.85],
  [-2.4, 0.05],
  [2.4, 0.05],
  [-1.15, 2.15],
  [1.15, 2.15],
  [0, 0.95],
];
const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Each room keeps one quiet physical outpost alive while its competition island changes.
function makeSafeWorld(seed) {
  const map = getMap(seed, "safe");
  const world = {
    seed,
    doors: {},
    destroyed: {},
    cargo: makeCargo(map),
    debris: [],
  };
  Object.defineProperties(world, {
    map: { value: map },
    phase: { value: "lobby" },
    mode: { value: "classic" },
    hazard: { value: calmHazard() },
  });
  return world;
}

function setMap(game, seed, kind, collapseChallenge = false, flight = null) {
  game.seed = Number(seed) >>> 0;
  game.mapKind = kind;
  game.flight = flight;
  game.cabin = isCabinRide(flight) ? newCabin(game.mode==="classic" ? CLASSIC_IMPACT_SECONDS : IMPACT_SECONDS,freshSeed(),false,flight===SUBWAY_ID ? "subway" : "plane") : null;
  const home = kind === "safe" ? game.safeWorld : null;
  Object.defineProperty(game, "map", {
    value: home?.map ?? getMap(game.seed, flight ? airKind(flight) : kind),
    configurable: true,
  });
  Object.defineProperty(game, "groundPlan", {
    value: collapseChallenge ? planCollapse(game.map, game.mode, freshSeed(), freshSeed() / 4294967296) : null,
    configurable: true,
  });
  game.groundNotices = [];
  game.collapse = null;
  game.sinkholes = [];
  game.doors = home?.doors ?? {};
  game.destroyed = home?.destroyed ?? {};
  game.hazard = calmHazard();
  game.strain = {};
  game.fractures = [];
  game.rubble = [];
  game.disaster = null;
  game.secondaryDisaster = null;
  game.secondaryHazard = null;
  game.objective = null;
  game.debris = home?.debris ?? [];
  game.falls = 0;
  game.cargo = flight ? [] : home?.cargo ?? makeCargo(game.map);
  game.course = isCourse(flight) ? newCourse(flight) : null;
}

export function newGame(code = "", seed = freshSeed(), mode = "classic") {
  const game = {
    code,
    mode: mode === "expedition" ? "expedition" : "classic",
    capacity: mode === "expedition" ? EXPEDITION_PLAYERS : MAX_PLAYERS,
    safeSeed: Number(seed) >>> 0,
    safeWorld: makeSafeWorld(Number(seed) >>> 0),
    lastOutcome: null,
    doubleHazards: false,
    openingField: null,
    secondaryHistory: {},
    hostId: "",
    phase: "lobby",
    departureIn: null,
    remaining: 0,
    duration: 0,
    elapsed: 0,
    round: 0,
    stage: 0,
    completed: 0,
    nextCycleIn: null,
    history: [],
    players: [],
    cycle: false,
    pressure: null,
  };
  campaigns.set(game, {
    deck: [],
    usedSeeds: new Set(),
    knockouts: [],
    roster: [],
    previousTheme: null,
    cycleDeck: newCycleDeck(),
  });
  setMap(game, seed, "safe");
  return game;
}

function spawnPlayer(map, id, name, slot) {
  // Two open boarding lanes down the middle of the cabin avoid starting inside fixed seats.
  const [dx, dz] = map.id==="cabin" ? (({x,z})=>[x,z])(cabinArrival(null,slot)) : spawnOffsets[slot];
  const x = map.SPAWN.x + dx,
    z = map.SPAWN.z + dz;
  return {
    id,
    name,
    slot,
    x,
    z,
    y: map.groundHeight(x, z),
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI,
    hp: 100,
    alive: true,
    grounded: true,
    revive: 0,
    rescues: 0,
    wins: 0,
    space: map.mapKind,
    spectating: false,
    elimination: null,
    grace: 0,
    ejectCooldown: 0,
    stormFall: false,
    dropFrom: null,
    lost: false,
    jumpBuffer: 0,
    coyote: 0,
    intent: 0,
    skin: "rescuer",
    item: null,
    itemStock: 0,
    itemUses: 0,
    itemCd: 0,
    itemUsed: true,
    effects: {},
    shield: false,
    stun: 0,
  };
}

function placeSpectatorOnLookout(p, map) {
  const h = map.landmark;
  const watch = map.lookout;
  // Twelve capsule slots on the exposed gallery, clear of the lantern, parapet and stairwell.
  const u = ((p.slot % 4) - 1.5) * 1.08;
  const v = (Math.floor(p.slot / 4) - 1) * 1.04;
  p.x = watch.x + u * h.cs + v * h.sn;
  p.z = watch.z - u * h.sn + v * h.cs;
  p.y = h.floor + h.h;
  p.yaw = watch.yaw + Math.PI;
  p.spectating = true;
}

export function addPlayer(game, id, requestedName) {
  // A full room makes way for a person by retiring its newest bot.
  if (game.players.length >= game.capacity) {
    const bot = game.players.filter((p) => p.isBot).at(-1);
    if (bot) {
      removePlayer(game, bot.id);
      game.botCount = Math.max(0, (game.botCount || 1) - 1);
    }
  }
  if (game.players.length >= game.capacity)
    throw new Error("房间已满，请加入其他房间");
  const slot = spawnOffsets.findIndex(
    (_, i) => !game.players.some((p) => p.slot === i),
  );
  const clean = String(requestedName || "")
    .replace(/[<>\p{C}]/gu, "")
    .trim();
  const name = Array.from(clean).slice(0, 12).join("") || "队员 " + (slot + 1);
  const late = game.mode === "classic" && game.mapKind === "field";
  const player = spawnPlayer(
    late ? game.safeWorld.map : game.map,
    id,
    name,
    slot,
  );
  if (!late && game.cabin && game.mode==="expedition") {
    Object.assign(player,cabinArrival(game.cabin,slot),{grace:1.75});
  }
  if (!late && game.collapse && game.mode === "expedition") {
    const arrival = arrivalGround(game);
    player.x = arrival.x;
    player.z = arrival.z;
    player.y = game.map.groundHeight(player.x, player.z);
    player.grace = 1.75;
  }
  if (late) placeSpectatorOnLookout(player, game.safeWorld.map);
  if (game.publicMatch && game.phase === "lobby" && game.departureIn == null)
    game.departureIn = 9;
  game.players.push(player);
  if (!game.hostId) game.hostId = id;
  return player;
}

export function removePlayer(game, id) {
  game.players = game.players.filter((p) => p.id !== id);
  if (game.hostId === id) game.hostId = game.players.find((p) => !p.isBot)?.id || "";
}

function enterPhase(game, phase, seconds) {
  game.phase = phase;
  game.duration = seconds;
  game.elapsed = 0;
  game.remaining = seconds;
}

function shuffledFlights() {
  const stages = FLIGHT_CHALLENGES.map(({id}) => ({kind:id, theme:"flight"}));
  for (let i = stages.length - 1; i > 0; i--) {
    const j = freshSeed() % (i + 1);
    [stages[i], stages[j]] = [stages[j], stages[i]];
  }
  return stages;
}

function arrive(game) {
  const privateState = campaigns.get(game);
  const last = game.history.at(-1);
  const exercise = privateState.practice;
  const courseId = isCourse(exercise) ? exercise : privateState.courseMode;
  if (courseId) return arriveCourse(game, courseId);
  // Classic rooms run the endless disaster cycle: one random card per round, harder every round.
  const cycle = game.mode === "classic" && !exercise;
  // A private host may still nominate the first card; every later card comes from the deck.
  const choice = openingFieldChoice(exercise ?? game.openingField);
  const drawn = cycle && !choice ? drawCycleStage(privateState.cycleDeck, () => freshSeed() / 4294967296) : null;
  const collapseChallenge = drawn ? Boolean(drawn.collapse) : choice?.form === "collapse";
  const kind = choice?.kind;
  privateState.standardField = choice?.form === "standard" || Boolean(exercise && privateState.standardPractice);
  const fixedSeed = practiceFields[kind]?.seed;
  const flightOpening = isFlightChallenge(kind);
  const opening = flightOpening ? {kind, theme:"flight"} : fixedSeed === undefined ? null : { kind, theme: FIELD_IDS[fixedSeed % FIELD_IDS.length] };
  if (cycle) {
    privateState.deck = [drawn ? { kind: drawn.kind, theme: drawn.theme } : opening];
    if (game.completed === 0) {
      game.history = [];
      game.secondaryHistory = {};
    }
  } else if (exercise) {
    privateState.deck = [opening];
    game.history = [];
    game.completed = 0;
  } else if (!privateState.deck.length) {
    if (flightOpening) {
      const rest = shuffledFlights().filter(stage => stage.kind !== kind);
      privateState.deck = [opening, ...rest.slice(0, 6)];
    } else {
      privateState.deck = planCampaign(freshSeed(), last, privateState.previousTheme, opening);
      if (game.publicMatch) {
        const flights = shuffledFlights();
        const firstFlight = 1 + freshSeed() % 2;
        for (let index = firstFlight; index < 7; index += 2) privateState.deck[index] = flights.pop();
      }
    }
    if (game.mode === "classic" && game.doubleHazards)
      assignCompanions(privateState.deck, freshSeed());
    game.history = [];
    game.secondaryHistory = {};
    game.completed = 0;
  }
  game.openingField = null;
  let seed = fixedSeed ?? freshSeed();
  const theme = privateState.deck[0].theme;
  while (fixedSeed === undefined && (
    privateState.usedSeeds.has(seed) ||
    seed === game.seed ||
    seed === game.safeSeed ||
    (theme !== "flight" && FIELD_IDS[seed % FIELD_IDS.length] !== theme)
  ))
    seed = (seed + 1) >>> 0;
  privateState.usedSeeds.add(seed);
  if (privateState.usedSeeds.size > 64)
    privateState.usedSeeds.delete(privateState.usedSeeds.values().next().value);
  setMap(game, seed, "field", collapseChallenge, theme === "flight" ? privateState.deck[0].kind : null);
  privateState.previousTheme = game.map.id;
  privateState.roster = game.players.map((p) => p.id);
  privateState.knockouts = [];
  game.round++;
  game.stage = game.completed + 1;
  game.cycle = cycle;
  game.pressure = cycle ? roundBase(game.stage) : null;
  // Breakup times are scheduled on the cabin's own clock, which runs faster as pressure rises.
  if (cycle && game.cabin)
    game.cabin = newCabin(warpedTime(CLASSIC_IMPACT_SECONDS, CLASSIC_IMPACT_SECONDS, game.stage), freshSeed(), true, game.cabin.kind);
  respawnTeam(game);
  resetItems(game);
  enterPhase(game, "unknown", UNKNOWN_SECONDS);
  if (exercise || game.flight) advancePhase(game);
}

// Put known cards on top of a room's cycle deck (tests and scripted demos).
export function stackCycleDeck(game, picks) {
  campaigns.get(game).cycleDeck.cards.unshift(...picks);
}

// The character and item a player brings, from their own shop inventory.
export function setLoadout(game, id, loadout = {}) {
  const p = game.players.find((q) => q.id === id);
  if (!p || typeof loadout !== "object") return false;
  if ("skin" in loadout) p.skin = validSkin(loadout.skin);
  // The client keeps the inventory; it says how many of the carried item it holds (older
  // clients send no count and carry one).
  if ("item" in loadout) p.item = validItem(loadout.item);
  if ("item" in loadout || "stock" in loadout) {
    const n = Math.floor(Number(loadout.stock ?? 1));
    p.itemStock = p.item ? Math.max(0, Math.min(99, Number.isFinite(n) ? n : 1)) : 0;
    p.itemUsed = !(p.itemStock > 0);
  }
  return true;
}

export function startFieldPractice(game, id, kind, form = "variant") {
  if (game.code || game.hostId !== id || game.phase !== "lobby" || (!Object.hasOwn(practiceFields, kind) && !isFlightChallenge(kind) && !isCourse(kind))) return false;
  const collapseChallenge = kind === "quake" && form === "collapse";
  if (!collapseChallenge && form !== "variant" && form !== "standard") return false;
  campaigns.get(game).practice = collapseChallenge ? FAULT_COLLAPSE : kind;
  campaigns.get(game).standardPractice = form === "standard";
  arrive(game);
  return true;
}

function respawn(p, map) {
  delete p.downAt;
  delete p.gripTime;
  delete p.gripRest;
  delete p.holdPanel; delete p.driftX; delete p.driftZ; delete p.lastHit; delete p.hitAt; delete p.hitUntil;
  const { wins, rescues, skin, item, itemUsed, itemStock, itemUses, itemCd } = p;
  Object.assign(p, spawnPlayer(map, p.id, p.name, p.slot), { wins, rescues, skin, item, itemUsed, itemStock, itemUses, itemCd });
}

function respawnTeam(game) {
  for (const p of game.players) respawn(p, game.map);
}

export function setMode(game, id, mode) {
  if (
    game.publicMatch ||
    game.hostId !== id ||
    game.phase !== "lobby" ||
    (mode === "expedition" && game.players.length > EXPEDITION_PLAYERS) ||
    !["classic", "expedition"].includes(mode)
  )
    return false;
  game.mode = mode;
  game.capacity = mode === "expedition" ? EXPEDITION_PLAYERS : MAX_PLAYERS;
  if (mode === "expedition") game.doubleHazards = false;
  return true;
}

export function setOpeningField(game, id, kind) {
  if (!game.code || game.publicMatch || game.phase !== "lobby" || game.hostId !== id) return false;
  if (kind !== null && !openingFieldChoice(kind)) return false;
  game.openingField = kind;
  return true;
}

export function setDoubleHazards(game, id, enabled) {
  if (
    game.publicMatch ||
    game.hostId !== id ||
    game.phase !== "lobby" ||
    game.mode !== "classic" ||
    typeof enabled !== "boolean"
  )
    return false;
  game.doubleHazards = enabled;
  return true;
}
function secondaryContext(game) {
  if (!game.secondaryDisaster) return null;
  const mem = campaigns.get(game);
  if (mem.secondary?.hazard !== game.secondaryHazard) {
    // The second atmosphere has its own seed, strike clock and ice flux, sharing this world's terrain and responders.
    mem.secondary = Object.assign(Object.create(game), {
      seed: (game.seed ^ 0x55c34a27) >>> 0,
      disaster: game.secondaryDisaster,
      hazard: game.secondaryHazard,
    });
    // A storm that rolls in mid-round starts its own clock from its arrival.
    const onset = game.secondaryHazard.onset;
    if (Number.isFinite(onset))
      Object.defineProperty(mem.secondary, "elapsed", { get: () => Math.max(0, game.elapsed - onset) });
  }
  return mem.secondary;
}

function completeClassicIsland(game) {
  const campaign = campaigns.get(game),
    survivors = game.players.filter(
      (p) =>
        p.alive &&
        p.space === "field" &&
        !p.spectating &&
        campaign.roster.includes(p.id),
    );
  for (const p of survivors) p.wins++;
  game.completed = game.stage;
  game.lastOutcome = {
    stage: game.stage,
    round: game.round,
    disaster: game.disaster,
    sceneName: game.map.name,
    survivors: survivors.map((p) => p.id),
    survivorNames: survivors.map((p) => p.name),
    total: campaign.roster.length,
    knockouts: campaign.knockouts,
  };
  if (game.groundPlan) game.lastOutcome.challenge = FAULT_COLLAPSE;
  if (game.secondaryDisaster)
    game.lastOutcome.secondaryDisaster = game.secondaryDisaster;
  setMap(game, game.safeSeed, "safe");
  for (const p of game.players) {
    if (p.space === "field") respawn(p, game.map);
    else {
      p.spectating = false;
      p.elimination = null;
    }
  }
  enterPhase(game, "intermission", INTERMISSION_SECONDS);
}

export function startRound(game, id) {
  if (
    !game.players.length ||
    (game.phase === "lobby" &&
      game.publicMatch &&
      (game.departureIn ?? 9) > 0.00001) ||
    id !== game.hostId ||
    !["lobby", "result"].includes(game.phase)
  )
    return false;
  if (game.phase === "result") {
    setMap(game, game.safeSeed, "safe");
    for (const p of game.players) {
      respawn(p, game.map);
      p.wins = p.rescues = 0;
    }
  }
  game.departureIn = null;
  game.nextCycleIn = null;
  game.stage = 0;
  game.history = [];
  game.secondaryHistory = {};
  game.completed = 0;
  campaigns.get(game).deck = [];
  // An obstacle course named as the opening field is played every round, not just the first.
  campaigns.get(game).courseMode = isCourse(game.openingField) ? game.openingField : null;
  enterPhase(game, "ready", READY_SECONDS);
  return true;
}

export function operateDoor(game, id, doorId, desired) {
  const p = game.players.find((player) => player.id === id);
  if (!p?.alive || game.phase === "result" || typeof doorId !== "string")
    return false;
  const world = worldForPlayer(game, p);
  const d = world.map.doors?.find((door) => door.id === doorId);
  if (
    !d ||
    lostAt(world, d.x, d.z) ||
    world.destroyed[d.buildingId] ||
    world.destroyed[d.wallId] ||
    world.destroyed[d.id] ||
    Math.hypot(d.x - p.x, d.z - p.z) > 2.9 ||
    Math.abs(p.y - world.map.groundHeight(d.x, d.z)) > d.height
  )
    return false;
  const open = typeof desired === "boolean" ? desired : !world.doors[d.id];
  if (!!world.doors[d.id] === open) return false;
  if (!open) {
    const c = Math.cos(d.rot ?? 0),
      s = Math.sin(d.rot ?? 0);
    if (
      game.players.some((q) => {
        const dx = q.x - d.x,
          dz = q.z - d.z;
        return (
          q.alive &&
          q.space === p.space &&
          Math.abs(q.y - (d.y ?? p.y)) < 2.1 &&
          Math.abs(dx * c - dz * s) < d.width / 2 + 0.31 &&
          Math.abs(dx * s + dz * c) < 0.5
        );
      })
    )
      return false;
  }
  if (open) world.doors[d.id] = true;
  else delete world.doors[d.id];
  return true;
}

export function toggleCabinHold(game,id,desired) {
  if (!game.cabin || !["warning","impact","recovery"].includes(game.phase) || typeof desired!=="boolean") return false;
  const p=game.players.find(p=>p.id===id);
  if (!p?.alive || p.spectating || p.space!=="field") return false;
  if (!desired) {
    if(p.holdPanel==null) return false;
    delete p.holdPanel;
    return true;
  }
  const panel=cabinHandleAt(game.cabin,p,game.players);
  if(panel==null || p.holdPanel===panel || (p.gripRest || 0) > 0) return false;
  // A fresh grab keeps the fatigue already in the hand: letting go and grabbing again
  // does not reset it, only time off the rail does.
  p.holdPanel=panel;
  return true;
}

function worldForPlayer(game, p) {
  return p.space === "safe" && game.mapKind === "field" ? game.safeWorld : game;
}

function constrainHorizontal(game, p, nx, nz) {
  const map = game.map;
  if (game.cabin) {
    const target=cabinConstrain(game.cabin,p,nx,nz);
    if(Math.abs(target.x-nx)>.00001) {p.vx=0;p.driftX=0;}
    if(Math.abs(target.z-nz)>.00001) {p.vz=0;p.driftZ=0;}
    p.x=target.x;p.z=target.z;return;
  }
  if (game.course) return courseConstrain(game, p, nx, nz);
  if (game.flight) { p.x = nx; p.z = nz; return; }
  const radius = Math.hypot(nx, nz);
  if (radius > map.radius) {
    nx *= map.radius / radius;
    nz *= map.radius / radius;
  }
  // Below the lip, the intact bank is a wall. A jumping player can still land on its top.
  if (
    lostAt(game, p.x, p.z) &&
    !lostAt(game, nx, nz) &&
    p.y < map.groundHeight(nx, nz) - 0.42
  ) {
    p.vx = p.vz = 0;
    return;
  }
  for (const o of map.nearbyObstacles?.(nx, nz, 1.2) ?? map.obstacles) {
    if (!obstaclePresent(game, o)) continue;
    const dx = nx - o.x,
      dz = nz - o.z,
      clearance = o.r + 0.32;
    if (Math.abs(dx) > clearance || Math.abs(dz) > clearance) continue;
    const d = Math.hypot(dx, dz);
    const base = map.groundHeight(o.x, o.z);
    if (
      (!o.bands ||
        o.bands.some(
          ([lo, hi]) => p.y + 1.65 > base + lo && p.y < base + hi - 0.02,
        )) &&
      d < clearance &&
      p.y < map.groundHeight(o.x, o.z) + (o.height ?? 3.1) - 0.02
    ) {
      const outwardX = d ? dx / d : 1,
        outwardZ = d ? dz / d : 0;
      const normalVelocity = p.vx * outwardX + p.vz * outwardZ;
      if (
        game.phase === "impact" &&
        ["tsunami", "tornado"].includes(game.disaster) &&
        normalVelocity < -4.8 &&
        !p.grace &&
        !(game.disaster === "tornado" && intactShelter(game, map, p))
      ) {
        p.hp -= Math.min(45, (-normalVelocity - 4.8) * 4.6);
        p.grace = 0.72;
        p.vx -= normalVelocity * outwardX * 1.18;
        p.vz -= normalVelocity * outwardZ * 1.18;
      }
      nx = o.x + (d ? dx / d : 1) * clearance;
      nz = o.z + (d ? dz / d : 0) * clearance;
    }
  }
  p.x = nx;
  p.z = nz;
  if (game.rubble?.length && !lostAt(game, p.x, p.z)) resolveRubble(game, p);
}

export const SHELTER_RELIEF = 0.75;
export function shelteredIndoors(game, map, p) {
  const house = map.buildingAt?.(p.x, p.z, game.destroyed);
  if (!house) return false;
  const roof = map.ceilingHeight
    ? map.ceilingHeight(p.x, p.z, p.y, game.destroyed)
    : map.roofHeight(p.x, p.z, game.destroyed);
  return roof != null && p.y < roof - 0.18;
}
// Blows (hail, strikes, wind, shaking, rockfall, flying debris) cannot reach someone inside an
// undamaged shell: the roof or a wall at their level has to be torn off first. Water and fire
// still get in, so they keep the partial relief above.
export const BLOWS_ONLY = new Set(["hail", "lightning", "tornado", "quake", "landslide"]);
const coveredThisStep = new Set();
export function intactShelter(game, map, p) {
  if (!shelteredIndoors(game, map, p)) return false;
  return !wallBreaches(map.buildingAt(p.x, p.z, game.destroyed), game.destroyed, p.y);
}

function movePlayer(
  game,
  p,
  input,
  dt,
  strikePulse,
  secondary,
  secondaryPulse,
  machinery,
) {
  const map = game.map;
  if (!p.alive && p.downAt != null && !p.lost) {
    // A knocked-out responder slumps where they fell, carried by momentum and gravity.
    const damp = Math.exp(-3 * dt);
    p.vx *= damp;
    p.vz *= damp;
    constrainHorizontal(game, p, p.x + p.vx * dt, p.z + p.vz * dt);
    const previousFeet = p.y;
    p.vy -= G * dt;
    p.y += p.vy * dt;
    const floor = game.cabin
      ? cabinWalkHeight(game.cabin, p.x, p.z, previousFeet)
      : lostAt(game, p.x, p.z)
        ? -Infinity
        : game.flight
          ? previousFeet >= FLIGHT_DECK_Y - 0.08 && Number.isFinite(flightDeckHeight(p.x, p.z)) ? FLIGHT_DECK_Y : -Infinity
          : map.walkHeight?.(p.x, p.z, previousFeet, game.destroyed) ?? map.groundHeight(p.x, p.z);
    if (p.y <= floor) {
      p.y = floor;
      p.vy = 0;
      p.grounded = true;
    } else p.grounded = false;
    return;
  }
  if (!p.alive) {
    if (game.cabin && !p.lost && !Number.isFinite(cabinFloorAt(game.cabin,p.x,p.z))) {
      p.grounded=false;p.revive=0;p.vy-=G*dt;p.y+=p.vy*dt;
      if(p.y<0) {p.lost=true;p.vy=0;}
    }
    if (lostAt(game, p.x, p.z) && !p.lost) {
      p.grounded = false;
      p.vy -= G * dt;
      p.y += p.vy * dt;
      p.revive = 0;
      if (p.y < map.groundHeight(p.x, p.z) - 7) {
        p.lost = true;
        p.vy = 0;
      }
    }
    return;
  }
  const unsupported = lostAt(game, p.x, p.z);
  if (unsupported) p.grounded = false;
  p.grace = Math.max(0, p.grace - dt);
  const ground = game.cabin ? CABIN_Y : map.groundHeight(p.x, p.z),
    surface = waterHeightAt(game.hazard, p.x, p.z);
  const wet = unsupported || game.cabin ? 0 : clamp((surface - p.y) / 1.4, 0, 1);
  let x = Number(input?.x),
    z = Number(input?.z);
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(z)) z = 0;
  if (input?.use) {
    input.use = false;
    useItem(game, p);
  }
  // A slip or a punch leaves a moment without control.
  if (p.stun > 0) {
    p.stun = Math.max(0, p.stun - dt);
    x = z = 0;
  }
  const length = Math.max(1, Math.hypot(x, z));
  x /= length;
  z /= length;
  if (game.cabin && p.holdPanel!=null && (input?.jump || !Number.isFinite(cabinFloorAt(game.cabin,p.x,p.z)))) delete p.holdPanel;
  // Any hold lasts five seconds, then the hand slips and must rest three before it grabs again.
  // Off the rail the hand recovers at one second of grip per second.
  if (game.cabin) {
    p.gripRest = Math.max(0, (p.gripRest || 0) - dt);
    if (p.holdPanel == null && p.gripTime > 0) p.gripTime = Math.max(0, p.gripTime - dt * GRIP_RECOVERY);
    const strain = p.holdPanel != null ? gripStrain() : 0;
    if (p.holdPanel != null && (p.gripTime = (p.gripTime || 0) + dt * strain) >= GRIP_SECONDS) {
      delete p.holdPanel;
      p.gripTime = 0;
      p.gripRest = GRIP_REST_SECONDS;
    }
  }
  const gripAnchor = p.holdPanel!=null && game.cabin ? cabinHandlePoint(p.holdPanel) : null;
  const speed = (input?.sprint ? 6.2 : 4.5) * (1 - 0.46 * wet) * speedFactor(p, game) * (game.course?.sharks?.[p.id] != null ? SHARK_SPEED : 1);
  // The gait the player asks for. Views pace footsteps by it, so a push alone never walks.
  p.intent = gripAnchor ? 0 : Math.round(Math.hypot(x, z) * speed * 100) / 100;
  const traction = wet > 0.4 ? 2.4 : p.grounded ? 9 : (x || z) ? 5.8 : 0.9,
    grip = 1 - Math.exp(-traction * dt);
  // External momentum decays separately so steering cannot instantly cancel a blow.
  const oldDriftX = p.driftX || 0, oldDriftZ = p.driftZ || 0;
  let steerX = p.vx - oldDriftX, steerZ = p.vz - oldDriftZ;
  steerX += (x * speed - steerX) * grip;
  steerZ += (z * speed - steerZ) * grip;
  p.vx = steerX;
  p.vz = steerZ;
  if (game.flight) {
    const decay = Math.exp(-dt * (gripAnchor ? 9 : p.grounded ? 1.5 : 0.6));
    p.driftX = oldDriftX * decay;
    p.driftZ = oldDriftZ * decay;
    p.vx += p.driftX;
    p.vz += p.driftZ;
    if (game.cabin && machinery) {
      // Ground friction damps sliding. A latched passenger braces on a damped, compliant handrail.
      const load=(gripAnchor ? .15 : p.grounded ? .83 : 1)*dt;
      const breach=cabinAirflow(game.cabin,p.x,p.y,p.z);
      p.driftX+=(machinery.ax+breach.ax)*load; p.driftZ+=(machinery.az+breach.az)*load;
    }
    if (gripAnchor) {
      steerX=(gripAnchor.x-Math.sign(gripAnchor.x)*.43-p.x)*5.5;
      steerZ=(gripAnchor.z-p.z)*5.5;
    }
    const hit = machinery && (game.cabin ? cabinBodyContact(game.cabin,p) : game.course ? courseContact(machinery,p) : flightContact(machinery,p));
    if (hit && (hit.continuous || p.lastHit !== hit.key || game.elapsed >= p.hitUntil)) {
      const scale = hit.continuous ? dt : 1;
      p.driftX += hit.vx * scale;
      p.driftZ += hit.vz * scale;
      p.vy += hit.vy * scale;
      p.hp -= hit.damage * scale;
      if (!hit.continuous) {
        if(hit.body) {
          // A light case rebounds more than a loaded trolley after transferring momentum.
          const recoil=hit.body.kind==="cart"?.82:1.5;
          hit.body.vx-=hit.vx*recoil; hit.body.vz-=hit.vz*recoil;
          hit.body.spin+=Math.min(2.4,Math.hypot(hit.vx,hit.vz)*.35);
        }
        if (hit.stun) p.stun = Math.max(p.stun || 0, hit.stun);
        if (hit.release && p.holdPanel != null) {
          delete p.holdPanel;
          p.gripRest = Math.max(p.gripRest || 0, GRIP_REST_SECONDS);
        }
        if (hit.lethal) p.fault = hit.lethal;
        p.lastHit = hit.key;
        p.hitUntil = game.elapsed + 0.85;
        p.hitAt = game.elapsed;
        if (hit.vy > 0) { p.grounded = false; p.coyote = 0; }
      }
    }
    p.vx = steerX + p.driftX;
    p.vz = steerZ + p.driftZ;
  }
  if (gripAnchor) p.yaw=Math.atan2(gripAnchor.x-p.x,gripAnchor.z-p.z);
  else if (x * x + z * z > 0.015) p.yaw = Math.atan2(x, z);
  p.jumpBuffer = input?.jump ? 0.13 : Math.max(0, (p.jumpBuffer || 0) - dt);
  if (input?.jump) input.jump = false;
  p.coyote = p.grounded ? 0.085 : Math.max(0, (p.coyote || 0) - dt);
  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = 5.5 * jumpFactor(p);
    p.grounded = false;
    p.jumpBuffer = p.coyote = 0;
  }
  const hpBefore = p.hp;
  const covered = !game.flight && !unsupported && coveredThisStep.has(p);
  const stormLift = game.flight || unsupported
    ? 0
    : weatherForces(game, map, p, wet, ground, dt, strikePulse);
  if (covered && BLOWS_ONLY.has(game.disaster)) p.hp = Math.max(p.hp, hpBefore);
  let cause = game.disaster;
  if (!unsupported && secondary && p.hp > 0) {
    const before = p.hp;
    weatherForces(secondary, map, p, 0, ground, dt, secondaryPulse);
    if (covered && BLOWS_ONLY.has(secondary.disaster)) p.hp = Math.max(p.hp, before);
    if (p.hp <= 0) cause = secondary.disaster;
  }
  if (!unsupported && game.debris.length) {
    const before = p.hp;
    collidePlayer(game, p);
    if (covered) p.hp = Math.max(p.hp, before);
    if (before > 0 && p.hp <= 0) cause = "debris";
  }
  // An intact roof overhead takes most of the weather and debris: hiding indoors buys time.
  if (game.cycle && !game.flight && !unsupported && p.hp < hpBefore && shelteredIndoors(game, map, p))
    p.hp = hpBefore - (hpBefore - p.hp) * (1 - SHELTER_RELIEF);
  // Helmet: less of every blow; lifebuoy: the water itself no longer drowns you.
  if (p.hp < hpBefore) p.hp = hpBefore - (hpBefore - p.hp) * damageFactor(p) * (floats(p) && wet > 0.3 ? 0.25 : 1);
  // A risen sea is cold open water: treading it wears a responder down; wading is safe.
  if (!game.flight && !unsupported && game.disaster !== "tsunami" && game.hazard.seaRise > 0 &&
      wet > 0.55 && p.grace <= 0 && p.hp > 0 && game.phase === "impact" && !floats(p)) {
    p.hp -= 10 * dt;
    if (p.hp <= 0) cause = "flood";
  }
  if (!game.flight && !unsupported) contactCargo(game, p);
  const beforeContact = p.hp;
  constrainHorizontal(game, p, p.x + p.vx * dt, p.z + p.vz * dt);
  if (beforeContact > 0 && p.hp <= 0) cause = "collision";
  // Submerged capsule volume controls buoyancy, relative vertical velocity damps the bob.
  const broken = lostAt(game, p.x, p.z);
  if (broken && p.dropFrom == null) p.dropFrom = p.y;
  if (!broken) p.dropFrom = null;
  const inertialLift=game.cabin && machinery ? machinery.ay*(gripAnchor ? .10 : 1) : 0;
  p.vy += (-G * gravityFactor(p) + inertialLift + (broken ? 0 : wet * ((floats(p) ? 19 : 14.6) - p.vy * 3.6) + stormLift)) * dt;
  if (glides(p) && p.vy < -2.2) p.vy = -2.2;
  const previousFeet = p.y;
  p.y += p.vy * dt;
  const floor = settleFeet(game, p, previousFeet, broken);
  if (game.phase === "impact" && p.y - floor > 2) p.stormFall = true;
  if (p.grounded) {
    if (
      (game.phase === "impact" || p.stormFall) &&
      p.vy < -10 &&
      p.grace === 0 &&
      p.hp > 0 &&
      !softLanding(p)
    ) {
      p.hp -= Math.min(70, (-p.vy - 10) * 7);
      if (p.hp <= 0) cause = "fall";
    }
    p.stormFall = false;
    p.y = floor;
    p.vy = 0;
  }
  if (broken && p.y < Math.min(p.dropFrom, ground) - 7) {
    p.hp = 0;
    p.lost = true;
    cause = "collapse";
  }
  if (game.flight && !game.course && p.y < 0) {
    p.hp = 0;
    p.lost = true;
    cause = game.cabin ? "cabin-fall" : "overboard";
  }
  // A shield turns one blow that would finish you into a close call (not a fall into the void).
  if (p.hp <= 0 && p.shield && !p.lost) {
    p.shield = false;
    p.hp = 40;
    p.grace = 1.5;
    cause = undefined;
  }
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    delete p.holdPanel;

    if (Number.isFinite(floor) && p.grounded) p.y = floor;
    p.vx = p.vy = p.vz = 0;
    return cause ?? "collision";
  }
}

// After a vertical move: what the feet stand on (ground or a floor, a fallen panel, a roof
// already under them), whether they are on it, and a head stopped by a ceiling on the way up.
function settleFeet(game, p, previousFeet, broken) {
  const map = game.map;
  let floor = game.cabin ? cabinWalkHeight(game.cabin,p.x,p.z,previousFeet) : broken ? -Infinity :
    game.course ? courseFloor(game, p.x, p.z, previousFeet) :
    map.walkHeight?.(p.x, p.z, previousFeet, game.destroyed) ??
    map.groundHeight(p.x, p.z);
  if (!broken && p.vy <= 0)
    for (const block of game.debris ?? []) {
      if (block.kind !== "panel") continue;
      const top = panelSurfaceAt(block, p.x, p.z);
      if (top != null && previousFeet >= top - 0.14)
        floor = Math.max(floor, top);
    }
  if (!broken && p.vy <= 0 && game.rubble?.length) {
    for (const block of nearbyRubble(game, p.x, p.z)) {
      const top = panelSurfaceAt(block, p.x, p.z);
      if (top != null && previousFeet >= top - RUBBLE_STEP)
        floor = Math.max(floor, top);
    }
  }
  if (game.flight && !game.course && previousFeet < FLIGHT_DECK_Y - .08) floor = -Infinity;
  const roof = game.cabin ? cabinCeilingAt(game.cabin,p.x,p.z) : broken ? null : map.roofHeight(p.x, p.z, game.destroyed);
  if (roof != null) {
    if (previousFeet >= roof - 0.025 && p.vy <= 0)
      floor = Math.max(floor, roof);
    else if (
      p.vy > 0 &&
      previousFeet < roof - 0.18 &&
      p.y + 1.72 > roof - 0.18
    ) {
      p.y = Math.max(floor, roof - 0.18 - 1.72);
      p.vy = 0;
    }
  }
  p.grounded = p.y <= floor + 0.018 && p.vy <= 0;
  return floor;
}

// One step of a client's own footwork, so its character answers the keys at once while the
// room's verdict is still a round trip away. It repeats movePlayer for a free, living player
// and leaves out what only the room decides: weather, blows, items, cargo and other players.
// `game` is the world the player is in; `machinery` is the cabin's pose this step, if any.
export function predictStep(game, p, input, dt = STEP, machinery = null) {
  const unsupported = lostAt(game, p.x, p.z);
  if (unsupported) p.grounded = false;
  const surface = waterHeightAt(game.hazard, p.x, p.z);
  const wet = unsupported || game.cabin ? 0 : clamp((surface - p.y) / 1.4, 0, 1);
  let x = Number(input?.x),
    z = Number(input?.z);
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(z)) z = 0;
  if (p.stun > 0) {
    p.stun = Math.max(0, p.stun - dt);
    x = z = 0;
  }
  const length = Math.max(1, Math.hypot(x, z));
  x /= length;
  z /= length;
  const speed = (input?.sprint ? 6.2 : 4.5) * (1 - 0.46 * wet) * speedFactor(p, game) * (game.course?.sharks?.[p.id] != null ? SHARK_SPEED : 1);
  p.intent = Math.round(Math.hypot(x, z) * speed * 100) / 100;
  const traction = wet > 0.4 ? 2.4 : p.grounded ? 9 : (x || z) ? 5.8 : 0.9,
    grip = 1 - Math.exp(-traction * dt);
  const oldDriftX = p.driftX || 0, oldDriftZ = p.driftZ || 0;
  let steerX = p.vx - oldDriftX, steerZ = p.vz - oldDriftZ;
  steerX += (x * speed - steerX) * grip;
  steerZ += (z * speed - steerZ) * grip;
  p.vx = steerX;
  p.vz = steerZ;
  if (game.flight) {
    const decay = Math.exp(-dt * (p.grounded ? 1.5 : 0.6));
    p.driftX = oldDriftX * decay;
    p.driftZ = oldDriftZ * decay;
    if (game.cabin && machinery) {
      const load = (p.grounded ? .83 : 1) * dt;
      const breach = cabinAirflow(game.cabin, p.x, p.y, p.z);
      p.driftX += (machinery.ax + breach.ax) * load;
      p.driftZ += (machinery.az + breach.az) * load;
    }
    p.vx = steerX + p.driftX;
    p.vz = steerZ + p.driftZ;
  }
  if (x * x + z * z > 0.015) p.yaw = Math.atan2(x, z);
  p.jumpBuffer = input?.jump ? 0.13 : Math.max(0, (p.jumpBuffer || 0) - dt);
  p.coyote = p.grounded ? 0.085 : Math.max(0, (p.coyote || 0) - dt);
  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = 5.5 * jumpFactor(p);
    p.grounded = false;
    p.jumpBuffer = p.coyote = 0;
  }
  constrainHorizontal(game, p, p.x + p.vx * dt, p.z + p.vz * dt);
  const broken = lostAt(game, p.x, p.z);
  const inertialLift = game.cabin && machinery ? machinery.ay : 0;
  p.vy += (-G * gravityFactor(p) + inertialLift + (broken ? 0 : wet * ((floats(p) ? 19 : 14.6) - p.vy * 3.6))) * dt;
  if (glides(p) && p.vy < -2.2) p.vy = -2.2;
  const previousFeet = p.y;
  p.y += p.vy * dt;
  const floor = settleFeet(game, p, previousFeet, broken);
  if (p.grounded) {
    p.y = floor;
    p.vy = 0;
  }
}

function separateResponders(game, players) {
  // Resolve overlapping standing capsules in the horizontal plane. A downed teammate stays reachable.
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (!b.alive || Math.abs(a.y - b.y) > 1.6) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d2 = dx * dx + dz * dz;
      if (d2 >= 0.68 * 0.68) continue;
      const d = Math.sqrt(d2),
        nx = d > 1e-6 ? dx / d : 1,
        nz = d > 1e-6 ? dz / d : 0;
      const correction = (0.68 - d) * 0.5;
      constrainHorizontal(
        game,
        a,
        a.x - correction * nx,
        a.z - correction * nz,
      );
      constrainHorizontal(
        game,
        b,
        b.x + correction * nx,
        b.z + correction * nz,
      );
      if (!game.flight && !lostAt(game, a.x, a.z))
        a.y = Math.max(a.y, game.map.groundHeight(a.x, a.z));
      if (!game.flight && !lostAt(game, b.x, b.z))
        b.y = Math.max(b.y, game.map.groundHeight(b.x, b.z));
      const approach = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (approach > 0) {
        const impulse = approach * 0.5;
        a.vx -= nx * impulse;
        a.vz -= nz * impulse;
        b.vx += nx * impulse;
        b.vz += nz * impulse;
      }
    }
  }
}

function rescueTeam(game, dt) {
  for (const p of game.players) {
    if (p.alive || p.lost || lostAt(game,p.x,p.z) ||
        (game.cabin && (!Number.isFinite(cabinFloorAt(game.cabin,p.x,p.z)) || p.y<CABIN_Y-.09))) continue;
    const helper = game.players.find(
      (h) =>
        h.alive &&
        !lostAt(game, h.x, h.z) &&
        (!game.cabin || (Number.isFinite(cabinFloorAt(game.cabin,h.x,h.z)) && h.y>=CABIN_Y-.09)) &&
        distance(h, p) <= 2.6 &&
        Math.abs(h.y - p.y) < 2.3,
    );
    p.revive = helper ? Math.min(1, p.revive + dt / 3) : 0;
    if (p.revive >= 1) {
      p.alive = true;
      p.hp = 48;
      p.revive = 0;
      p.grace = 2.5;
      helper.rescues++;
    }
  }
}

function advancePhase(game) {
  if (["ready", "recovery", "intermission"].includes(game.phase))
    return arrive(game);
  if (game.phase === "unknown") {
    const stage = campaigns.get(game).deck.shift();
    game.disaster = stage.kind;
    if (game.groundPlan || campaigns.get(game).standardField) game.hazard.variant = null;
    if (stage.secondary) {
      game.secondaryDisaster = stage.secondary;
      game.secondaryHazard = calmHazard();
      game.secondaryHistory[game.stage] = stage.secondary;
    }
    game.history.push(game.disaster);
    if (game.groundPlan) advanceCollapse(game, 0);
    if (game.cycle && game.history.length > 12) game.history.splice(0, game.history.length - 12);
    const warningSeconds = game.course ? COURSE_INFO[game.course.id].warning : game.groundPlan ? WARNING_TIME : game.cycle ? cycleWarning(game.stage) : WARNING_SECONDS - Math.floor((game.stage - 1) / 2);
    enterPhase(game, "warning", warningSeconds);
    if (game.cabin) game.cabin.t=-warningSeconds;
    if (!game.flight) updateHazard(game, game.map);
    if (game.secondaryDisaster) updateHazard(secondaryContext(game), game.map);
    return;
  }
  if (game.phase === "warning") {
    game.fractures = [];
    enterPhase(
      game,
      "impact",
      game.course ? COURSE_INFO[game.course.id].impact : game.mode === "classic" ? CLASSIC_IMPACT_SECONDS : IMPACT_SECONDS,
    );
    if(game.cabin) game.cabin.t=0;
    if (!game.flight) updateHazard(game, game.map);
    if (game.secondaryDisaster) updateHazard(secondaryContext(game), game.map);
    return;
  }
  if (game.course) return completeCourse(game);
  if (game.mode === "classic") return completeClassicIsland(game);
  game.completed = game.stage;
  if (game.completed === 7) {
    enterPhase(game, "result", 12);
    game.nextCycleIn = 12;
    return;
  }
  game.debris = [];
  game.hazard = calmHazard();
  enterPhase(game, "recovery", RECOVERY_SECONDS);
}

// A round of the cycle ends early only once nobody is still standing; a last survivor plays on.
function cycleDecided(game) {
  const roster = campaigns.get(game).roster;
  if (!roster.length) return false;
  const standing = game.players.filter(
    (p) => p.alive && p.space === "field" && !p.spectating && roster.includes(p.id),
  ).length;
  return standing === 0;
}

// Machines keep their choreography but run on a faster clock, hit harder, and the
// last ten seconds add a crosswind across the whole deck.
function pressuredFlightFrame(game) {
  const frame = flightFrame(game.flight, game.seed, flightTime(game, game.elapsed));
  if (!game.cycle) return frame;
  const rate = flightRate(game, game.elapsed);
  for (const b of frame.bodies) {
    b.vx *= rate;
    b.vy *= rate;
    b.vz *= rate;
  }
  if (!frame.wind) frame.wind = deckCrosswind(game, game.elapsed, game.remaining);
  return frame;
}

// Weather companions supported by the paired-storm renderer and physics.
const STORM_FIELDS = ["harbor", "farm", "freight", "research", "forest", "downtown", "oldtown", "tramway", "shipyard", "hillside"];
const STORM_ONSET = 0.7;
const DECIDED_HOLD_SECONDS = 2.5;
export const KNOCKDOWN_SECONDS = 2.2;
const GRIP_RECOVERY = 1;
export { GRIP_SECONDS, GRIP_REST_SECONDS };
// How fast a held rail tires the hand (1 = one second of grip per second).
export function gripStrain() {
  return 1;
}
function addPressureStorm(game) {
  if (game.secondaryDisaster || game.flight || game.groundPlan || !DISASTERS.includes(game.disaster)) return;
  if (game.pressure < STORM_ONSET || !STORM_FIELDS.includes(game.map.id)) return;
  // Hail only needs roofs; lightning also needs the grounded stations its fields provide.
  const lightningOk = SUITABLE_THEMES.lightning.includes(game.map.id);
  let kind =
    game.disaster === "hail" ? "lightning"
    : game.disaster === "lightning" ? "hail"
    : (game.seed + game.stage) % 2 ? "hail" : "lightning";
  if (kind === "lightning" && !lightningOk) kind = game.disaster === "hail" ? null : "hail";
  if (!kind) return;
  game.secondaryDisaster = kind;
  game.secondaryHazard = calmHazard();
  game.secondaryHazard.onset = game.elapsed;
  game.secondaryHistory[game.stage] = kind;
}

export function stepGame(game, inputs, dt = STEP) {
  if (!game.players.length) return;
  if (game.phase === "result") {
    if (game.nextCycleIn !== null) {
      game.nextCycleIn = Math.max(0, game.nextCycleIn - dt);
      game.remaining = game.nextCycleIn;
      if (game.nextCycleIn < 0.00001) {
        game.nextCycleIn = null;
        inputs.clear();
        arrive(game);
      }
    }
    return;
  }
  const timed = game.phase !== "lobby";
  if (timed) {
    game.elapsed += dt;
    game.remaining = Math.max(0, game.duration - game.elapsed);
  }
  const violent = game.phase === "impact";
  if (game.course) courseTick(game, dt);
  // Shelter is judged before anything breaks this step, so a blow that tears the roof
  // off cannot also land on the person under it in the same instant.
  coveredThisStep.clear();
  if (violent && !game.flight)
    for (const p of game.players)
      if (p.alive && worldForPlayer(game, p) === game && intactShelter(game, game.map, p)) coveredThisStep.add(p);
  if (game.cycle) {
    game.pressure = violent ? pressureAt(game.elapsed, game.duration, game.stage) : roundBase(game.stage);
    if (violent) {
      addPressureStorm(game);
      stepMapPressure(game);
    }
  }
  if (game.collapse && (violent || game.phase === "warning")) {
    advanceCollapse(game, (violent ? machineTime(game, game.elapsed) : game.elapsed) + (violent ? WARNING_TIME : 0));
    stepFoundations(game);
    for (const [id, at] of game.groundPlan.buildings)
      if (at <= game.collapse.t) game.destroyed[id] = true;
  }
  if (game.mapKind === "field") stepItems(game, dt);
  const pulse =
    !game.flight && (violent || game.phase === "warning") && updateHazard(game, game.map);
  const secondary = secondaryContext(game),
    secondaryPulse =
      secondary &&
      (violent || game.phase === "warning") &&
      updateHazard(secondary, game.map);
  const machinery = game.cabin ? updateCabin(game,dt) :
    game.course ? courseFrame(game.flight, game.course, game.course.t) :
    game.flight && violent ? pressuredFlightFrame(game) : null;
  if (!game.flight) {
    if (violent) stepDamage(game, dt, pulse, secondary, secondaryPulse);
    stepDebris(game, game.map, dt);
    stepCargo(game, game.map, dt);
  }
  const residents = [],
    competitors = [];
  for (const p of game.players) {
    (worldForPlayer(game, p) === game ? competitors : residents).push(p);
  }
  if (game.mapKind === "field") {
    const home = game.safeWorld;
    stepCargo(home, home.map, dt);
    for (const p of residents) {
      movePlayer(home, p, inputs.get(p.id), dt, false);
      if (p.spectating) keepOnLookout(home.map, p);
    }
    separateResponders(home, residents);
  }
  for (const p of competitors) {
    if (game.course) {
      // The warden stays on the tower; runners lose a life instead of the round.
      if (game.course.warden === p.id) { p.vx = p.vy = p.vz = 0; continue; }
      const input = inputs.get(p.id);
      if (shoves(game.course.id) && input?.use) { input.use = false; courseShove(game, p, input); }
      // A shark waits in its pen for the first seconds.
      const turned = game.course.sharks?.[p.id];
      const penned = turned != null && (game.course.t < (game.course.release ?? 0) || (game.course.t - turned < SHARK_TURN && !game.course.first?.includes(p.id)));
      courseAfterMove(game, p, movePlayer(game, p, penned ? null : input, dt, false, null, false, machinery));
      continue;
    }
    const cause = movePlayer(
      game,
      p,
      inputs.get(p.id),
      dt,
      pulse,
      secondary,
      secondaryPulse,
      machinery,
    );
    const missed = !cause && violent && game.remaining<.00001 && p.alive && (
      (game.collapse && lostAt(game,p.x,p.z)) ||
      (game.cabin && (!Number.isFinite(cabinFloorAt(game.cabin,p.x,p.z)) || p.y<CABIN_Y-.09)));
    const eliminationCause=cause || (game.cabin ? "cabin-fall" : "collapse");
    if(missed){p.hp=0;p.alive=false;p.lost=true;}
    if ((cause || missed) && game.mode === "classic" && p.space === "field") {
      const elapsed = Math.round(game.elapsed * 10) / 10;
      campaigns
        .get(game)
        .knockouts.push({
          id: p.id,
          name: p.name,
          cause: eliminationCause,
          elapsed,
        });
      p.elimination = { cause: eliminationCause, elapsed };
      inputs.delete(p.id);
      // Play the fall where it happened, then send the responder to the outpost gallery.
      p.alive = false;
      p.hp = 0;
      p.downAt = game.elapsed;
    }
    if (p.downAt != null && game.mode === "classic" && game.elapsed - p.downAt >= KNOCKDOWN_SECONDS) {
      const elimination = p.elimination;
      respawn(p, game.safeWorld.map);
      placeSpectatorOnLookout(p, game.safeWorld.map);
      p.elimination = elimination;
      inputs.delete(p.id);
    }
  }
  if (game.cycle && violent) {
    // Hold the decided round briefly so the last fall and its cause are seen by everyone.
    if (!cycleDecided(game)) game.decidedAt = null;
    else if (game.decidedAt == null) game.decidedAt = game.elapsed;
    else if (game.elapsed - game.decidedAt >= DECIDED_HOLD_SECONDS) {
      game.decidedAt = null;
      inputs.clear();
      completeClassicIsland(game);
      return;
    }
  }
  if (game.course && violent) {
    const course = game.course;
    if (!courseDecided(game)) course.decidedAt = null;
    else if (course.decidedAt == null) course.decidedAt = game.elapsed;
    else if (game.elapsed - course.decidedAt >= DECIDED_HOLD_SECONDS) {
      inputs.clear();
      completeCourse(game);
      return;
    }
  }
  if (competitors.length > 1)
    separateResponders(
      game,
      competitors.filter((p) => p.space === game.mapKind),
    );
  if (game.mode === "expedition") rescueTeam(game, dt);
  if (
    game.mode === "expedition" &&
    (violent || game.phase === "recovery") &&
    game.players.every((p) => !p.alive)
  ) {
    enterPhase(game, "result", 0);
    return;
  }
  if (!timed && game.publicMatch) {
    game.departureIn = Math.max(0, (game.departureIn ?? 9) - dt);
    if (game.departureIn < 0.00001) {
      inputs.clear();
      startRound(game, game.hostId);
    }
  }
  if (timed && game.remaining < 0.00001) {
    if (
      ["ready", "recovery", "intermission"].includes(game.phase) ||
      (violent && game.mode === "classic")
    )
      inputs.clear();
    advancePhase(game);
  }
}

// ---- Obstacle courses (race and castle) ----
function newCourse(id) {
  return {
    id, t: 0, traps: [], trapSeq: 0, energy: id === CASTLE_ID ? ENERGY_MAX : 0,
    warden: null, runners: {}, events: [], eventSeq: 0, firstFinish: null, decidedAt: null, notice: null,
  };
}
function courseEvent(game, kind, p, detail = null) {
  const c = game.course;
  c.events.push({ n: ++c.eventSeq, t: Math.round(c.t * 100) / 100, kind, id: p?.id ?? null, name: p?.name ?? "", detail });
  if (c.events.length > 10) c.events.splice(0, c.events.length - 10);
}
function arriveCourse(game, id) {
  const privateState = campaigns.get(game);
  privateState.deck = [{ kind: id, theme: "course" }];
  if (game.completed === 0) {
    game.history = [];
    game.secondaryHistory = {};
  }
  game.openingField = null;
  let seed = freshSeed();
  while (seed === game.seed || seed === game.safeSeed) seed = (seed + 1) >>> 0;
  setMap(game, seed, "field", false, id);
  privateState.roster = game.players.map((p) => p.id);
  privateState.knockouts = [];
  game.round++;
  game.stage = game.completed + 1;
  game.cycle = false;
  game.pressure = null;
  respawnTeam(game);
  resetItems(game);
  const c = game.course, L = courseLayout(id);
  for (const p of game.players)
    c.runners[p.id] = { cp: 0, lives: id === CASTLE_ID ? 3 : arenaKind(id) === "survive" ? 1 : 0, finishedAt: null, falls: 0, out: false, best: p.z, outAt: null,
      ...(id === HILL_ID ? { score: 0 } : {}), ...(id === TAG_ID ? { caughtAt: null } : {}) };
  if (isArena(id)) c.plan = planArena(id, game.seed, COURSE_INFO[id].warning);
  if (id === HEX_ID) c.cracked = {};
  if (id === TAG_ID) { c.sharks = {}; c.release = null; }
  // The castle needs a warden: the last round's winner, else the next in line.
  if (id === CASTLE_ID && game.players.length >= 2) {
    const order = game.players.map((p) => p.id);
    let warden = order.includes(privateState.nextWarden) ? privateState.nextWarden : null;
    if (!warden) {
      const i = order.indexOf(privateState.lastWarden);
      warden = i < 0 ? order.at(-1) : order[(i + 1) % order.length];
    }
    privateState.lastWarden = warden;
    privateState.nextWarden = null;
    c.warden = warden;
    delete c.runners[warden];
    const w = game.players.find((p) => p.id === warden);
    Object.assign(w, { x: L.tower.x, y: L.tower.y, z: L.tower.z, vx: 0, vy: 0, vz: 0, yaw: -Math.PI / 2, grounded: true });
  }
  enterPhase(game, "unknown", UNKNOWN_SECONDS);
  advancePhase(game);
}
const wardenOf = (game, id) => (game.course.warden ? game.course.warden === id : id === null);
// The warden puts a trap down (build time or during the run).
export function placeTrap(game, id, kind, x, z, auto = false) {
  const c = game.course;
  if (!c || c.id !== CASTLE_ID || !["warning", "impact"].includes(game.phase) || !wardenOf(game, id)) return false;
  const trap = planTrap(c, courseLayout(c.id), kind, Number(x), Number(z));
  if (typeof trap === "string") {
    c.notice = { t: Math.round(c.t * 100) / 100, text: trap };
    return false;
  }
  c.energy -= trapById[kind].cost;
  trap.auto = auto === true;
  c.traps.push(trap);
  return true;
}
// The big pusher: a whole charge, swept from the throne back to the gate.
export function firePusher(game, id) {
  const c = game.course;
  if (!c || c.id !== CASTLE_ID || game.phase !== "impact" || !wardenOf(game, id)) return false;
  if (c.push != null && pusherAt(c, courseLayout(c.id), c.t) || !pusherReady(c, c.t) || c.energy < PUSHER.cost) {
    c.notice = { t: Math.round(c.t * 100) / 100, text: c.energy < PUSHER.cost ? "能量不足（大推板要满能量）" : "大推板还在冷却" };
    return false;
  }
  const L = courseLayout(c.id);
  c.push = Math.round(c.t * 1000) / 1000;
  c.pushReady = c.push + PUSHER.warn + (L.gateZ - L.finishZ) / PUSHER.speed + PUSHER.rest;
  c.energy -= PUSHER.cost;
  courseEvent(game, "pusher", null, null);
  return true;
}
// A trap set to fire itself, with its usual cost, as soon as someone walks into its range.
function fireAuto(game, trap) {
  const c = game.course, cost = fireCost(trap.kind), def = trapById[trap.kind];
  if (!trapReady(trap, c.t) || c.energy < cost) return;
  const runners = game.players.filter((p) => c.runners[p.id] && !c.runners[p.id].out && c.runners[p.id].finishedAt == null && p.space === "field");
  if (!trapWants(trap, runners)) return;
  trap.firedAt = Math.round(c.t * 1000) / 1000;
  trap.readyAt = trap.firedAt + def.warn + def.run + trapRest(trap.kind);
  c.energy -= cost;
}
// ... and springs one once the runners are loose.
export function fireTrap(game, id, trapId) {
  const c = game.course;
  if (!c || c.id !== CASTLE_ID || game.phase !== "impact" || !wardenOf(game, id)) return false;
  const trap = c.traps.find((t) => t.id === trapId);
  if (!trap) return false;
  const cost = fireCost(trap.kind);
  if (!trapReady(trap, c.t) || c.energy < cost) {
    c.notice = { t: Math.round(c.t * 100) / 100, text: c.energy < cost ? "能量不足" : "机关还在冷却" };
    return false;
  }
  const def = trapById[trap.kind];
  trap.firedAt = Math.round(c.t * 1000) / 1000;
  trap.readyAt = trap.firedAt + def.warn + def.run + trapRest(trap.kind);
  c.energy -= cost;
  return true;
}
function courseTick(game, dt) {
  const c = game.course;
  c.t += dt;
  if (c.id === WALL_ID) {
    // A wall that has crossed the stage counts for everyone still on it.
    for (const w of c.plan.waves) {
      if (w.n <= (c.wave || 0)) continue;
      const z = wallAt(w, c.t);
      if (!(z == null ? c.t > w.at : z > STAGE_BACK + WALL_DEPTH)) break;
      c.wave = w.n;
      for (const p of game.players) {
        const rec = c.runners[p.id];
        if (rec && !rec.out && p.space === "field") rec.cp = w.n;
      }
      courseEvent(game, "wave", null, w.n);
    }
  }
  if (c.id === HILL_ID && game.phase === "impact") {
    // The circle pays one point a second, shared among everyone in it.
    const zone = hillZone(courseLayout(HILL_ID), c.plan, c.t);
    const inside = game.players.filter((p) => c.runners[p.id] && p.space === "field" && p.alive && inZone(zone, p));
    c.hold = inside.length === 1 ? inside[0].id : inside.length ? "contested" : null;
    for (const p of inside) c.runners[p.id].score += dt / inside.length;
  }
  if (c.id === TAG_ID && game.phase === "impact") tagTick(game);
  if (c.id !== CASTLE_ID) return;
  if (game.phase === "impact") for (const trap of c.traps) if (trap.auto) fireAuto(game, trap);
  const regen = game.phase === "impact" ? 7 : game.phase === "warning" ? 5 : 0;
  c.energy = Math.min(ENERGY_MAX, c.energy + regen * dt);
  // No warden (a lone runner), a bot warden or one who left: the castle plays itself.
  const w = c.warden && game.players.find((p) => p.id === c.warden);
  if (c.warden && w && !w.isBot) return;
  c.brainIn = (c.brainIn ?? 0) - dt;
  if (c.brainIn > 0) return;
  c.brainIn = 0.25;
  const move = wardenMove(game);
  if (move?.place) placeTrap(game, c.warden, ...move.place);
  else if (move?.fire) fireTrap(game, c.warden, move.fire);
  else if (move?.push) firePusher(game, c.warden);
}
function courseAfterMove(game, p, cause) {
  const c = game.course, L = courseLayout(c.id), rec = c.runners[p.id];
  const fault = p.fault;
  delete p.fault;
  if (!rec || rec.out) return;
  if (c.id === WALL_ID && wallPush(c, L, c.t, p)) p.wallAt = game.elapsed;
  if (c.id === CASTLE_ID && rec.finishedAt == null) {
    // The pusher scoops a runner up and carries them, held off the floor's gaps, back to the gate.
    const plate = pusherAt(c, L, c.t);
    if (plate && !plate.warn && p.z <= plate.z + 0.7) {
      p.z = plate.z + 0.75;
      p.y = Math.max(p.y, L.floorY);
      p.vy = Math.max(0, p.vy || 0);
      p.vz = PUSHER.speed; p.driftZ = 0;
      p.grace = Math.max(p.grace || 0, 0.6);
      rec.cp = 0;
      if (!rec.pushedAt || game.elapsed - rec.pushedAt > 3) courseEvent(game, "pushed", p, null);
      rec.pushedAt = game.elapsed;
      return;
    }
  }
  if (c.id === HEX_ID && game.phase === "impact" && p.grounded) {
    // A floe cracks under the first foot to touch it.
    const key = hexKey(L, p.x, p.z, p.y);
    if (key && c.cracked[key] == null) c.cracked[key] = Math.round(c.t * 1000) / 1000;
  }
  if (p.y < L.killY || (fault && !(p.grace > 0)) || cause || p.hp <= 0)
    return loseCourseLife(game, p, rec, p.y < L.killY ? "splash" : fault || "hit");
  if (p.z < rec.best) rec.best = p.z;
  if (!p.grounded) return;
  while (rec.cp < L.checkpoints.length && p.z < L.checkpoints[rec.cp].z) {
    rec.cp++;
    courseEvent(game, "checkpoint", p, rec.cp);
  }
  if (rec.finishedAt == null && p.z < L.finishZ && game.phase === "impact") {
    rec.finishedAt = Math.round(game.elapsed * 100) / 100;
    c.firstFinish ??= rec.finishedAt;
    rec.place = Object.values(c.runners).filter((r) => r.finishedAt != null).length;
    courseEvent(game, "finish", p, rec.place);
  }
}
// Shark tag: the first shark is picked as the run starts and waits three seconds; then a touch turns a runner.
export const SHARK_RELEASE = 3, SHARK_REACH = 0.95, SHARK_SPEED = 1.04, SHARK_TURN = 4;
function tagTick(game) {
  const c = game.course, L = courseLayout(TAG_ID);
  const field = game.players.filter((p) => c.runners[p.id] && p.space === "field");
  if (c.release == null) {
    c.release = c.t + SHARK_RELEASE;
    if (field.length < 2) return;
    const shark = field[Math.floor((c.plan.pick ?? 0) * field.length) % field.length];
    c.sharks[shark.id] = c.t;
    c.runners[shark.id].caughtAt = Math.round(game.elapsed * 100) / 100;
    c.first = [shark.id];
    Object.assign(shark, { x: L.sharkSpawn.x, z: L.sharkSpawn.z, y: L.floorY, vx: 0, vy: 0, vz: 0, driftX: 0, driftZ: 0 });
    courseEvent(game, "shark", shark, null);
    return;
  }
  if (c.t < c.release) return;
  for (const shark of field) {
    // A new shark spends a moment turning before it hunts.
    if (c.sharks[shark.id] == null || shark.grace > 0 || (c.t - c.sharks[shark.id] < SHARK_TURN && !c.first.includes(shark.id))) continue;
    for (const q of field) {
      const r = c.runners[q.id];
      if (c.sharks[q.id] != null || q.grace > 0 || Math.abs(q.y - shark.y) > 1.3 || Math.hypot(q.x - shark.x, q.z - shark.z) > SHARK_REACH) continue;
      c.sharks[q.id] = c.t;
      r.caughtAt = Math.round(game.elapsed * 100) / 100;
      courseEvent(game, "caught", q, shark.name);
    }
  }
}
// Last stand: Q shoves whoever stands in front, within reach, once a second.
export const SHOVE_REACH = 1.75, SHOVE_COOLDOWN = 1;
function courseShove(game, p, input = null) {
  const c = game.course, rec = c.runners[p.id];
  if (game.phase !== "impact" || !rec || rec.out || p.space !== "field" || (p.shoveReadyAt ?? 0) > game.elapsed) return false;
  p.shoveReadyAt = game.elapsed + SHOVE_COOLDOWN;
  p.shoveAt = game.elapsed;
  // Face the way the stick points, else the way the body faces.
  const ix = Number(input?.x) || 0, iz = Number(input?.z) || 0, steer = Math.hypot(ix, iz) > 0.1;
  if (steer) p.yaw = Math.atan2(ix, iz);
  const fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0);
  let target = null, best = Infinity;
  for (const q of game.players) {
    const r = c.runners[q.id];
    if (q === p || !r || r.out || q.space !== "field" || Math.abs(q.y - p.y) > 1.4) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > SHOVE_REACH || d < 1e-6 || (dx * fx + dz * fz) / d < 0.35) continue;
    if (d < best) { best = d; target = q; }
  }
  if (!target) return false;
  const d = Math.max(best, 1e-6), nx = (target.x - p.x) / d, nz = (target.z - p.z) / d;
  target.driftX = (target.driftX || 0) + nx * 8.5;
  target.driftZ = (target.driftZ || 0) + nz * 8.5;
  target.vy = Math.max(target.vy || 0, 3.2);
  target.grounded = false;
  target.coyote = 0;
  target.stun = Math.max(target.stun || 0, 0.4);
  target.hitAt = game.elapsed;
  p.driftX = (p.driftX || 0) - nx * 1.5;
  p.driftZ = (p.driftZ || 0) - nz * 1.5;
  courseEvent(game, "shove", p, target.id);
  return true;
}
function loseCourseLife(game, p, rec, why) {
  const c = game.course, L = courseLayout(c.id);
  rec.falls++;
  const limited = c.id === CASTLE_ID || arenaKind(c.id) === "survive";
  if (limited) rec.lives--;
  courseEvent(game, rec.lives <= 0 && limited ? "out" : why === "splash" ? "splash" : "hit", p, why);
  if (limited && rec.lives <= 0) {
    rec.out = true;
    rec.outAt = Math.round(game.elapsed * 100) / 100;
    const elapsed = Math.round(game.elapsed * 10) / 10, cause = "course-" + why;
    campaigns.get(game).knockouts.push({ id: p.id, name: p.name, cause, elapsed });
    respawn(p, game.safeWorld.map);
    placeSpectatorOnLookout(p, game.safeWorld.map);
    p.elimination = { cause, elapsed };
    return;
  }
  respawn(p, game.map);
  const spot = rec.cp ? L.checkpoints[rec.cp - 1] : c.sharks?.[p.id] != null ? L.sharkSpawn : null;
  if (spot) {
    p.x = spot.x + ((p.slot % 3) - 1) * 1.1;
    p.z = spot.z - 1.6 - Math.floor(p.slot / 3) * 0.5;
    p.y = L.floorY;
  }
  p.grace = 1.6;
}
function courseDecided(game) {
  const c = game.course;
  const recs = game.players.filter((p) => c.runners[p.id]).map((p) => c.runners[p.id]);
  if (!recs.length) return true;
  if (arenaKind(c.id) === "score") return false;
  if (arenaKind(c.id) === "tag") return recs.length > 1 && c.release != null && recs.every((r) => r.caughtAt != null);
  if (isArena(c.id)) {
    // The clock decides: a lone survivor plays on to the end, unless nobody is left at all.
    return !recs.some((r) => !r.out);
  }
  if (c.id !== CASTLE_ID)
    return recs.every((r) => r.finishedAt != null) || (c.firstFinish != null && game.elapsed - c.firstFinish >= 15);
  return recs.every((r) => r.out || r.finishedAt != null);
}
// Ranking: finishers by time, then the furthest along.
export function courseRanking(game) {
  const c = game.course, L = courseLayout(c.id);
  const arena = isArena(c.id), kind = arenaKind(c.id);
  return game.players.filter((p) => c.runners[p.id]).map((p) => ({ p, r: c.runners[p.id] }))
    .sort((a, b) => kind === "score" ? b.r.score - a.r.score
      : kind === "tag" ? Number(a.r.caughtAt != null) - Number(b.r.caughtAt != null) || (b.r.caughtAt ?? 0) - (a.r.caughtAt ?? 0)
      : arena
      ? Number(a.r.out) - Number(b.r.out) || (b.r.outAt ?? Infinity) - (a.r.outAt ?? Infinity) || b.r.cp - a.r.cp
      : (a.r.finishedAt ?? Infinity) - (b.r.finishedAt ?? Infinity) ||
      Number(a.r.out) - Number(b.r.out) || b.r.cp - a.r.cp || a.r.best - b.r.best)
    .map(({ p, r }, i) => ({
      id: p.id, name: p.name, place: i + 1, time: r.finishedAt, cp: r.cp, falls: r.falls,
      lives: c.id === CASTLE_ID ? Math.max(0, r.lives) : null, out: r.out,
      progress: kind === "score" ? Math.floor(r.score) : kind === "tag" ? (r.caughtAt == null ? null : Math.round(Math.max(0, r.caughtAt - (c.release ?? 0)) * 10) / 10)
        : arena ? (c.id === WALL_ID ? r.cp : Math.round((r.outAt ?? game.elapsed) * 10) / 10) : Math.round(Math.max(0, L.spawn.z - r.best)),
      shark: kind === "tag" ? (c.first ?? []).includes(p.id) : undefined,
    }));
}
function completeCourse(game) {
  const c = game.course, L = courseLayout(c.id), campaign = campaigns.get(game);
  const ranking = courseRanking(game);
  const warden = c.warden && game.players.find((p) => p.id === c.warden);
  let winners, verdict;
  if (arenaKind(c.id) === "score") {
    const top = ranking[0]?.progress ?? 0;
    winners = top > 0 ? ranking.filter((r) => r.progress === top) : [];
    verdict = "score";
  } else if (arenaKind(c.id) === "tag") {
    // The ones never caught; if everyone was, the first sharks.
    winners = ranking.filter((r) => r.progress == null && !r.shark);
    verdict = winners.length ? "escaped" : "sharks";
    if (!winners.length) winners = ranking.filter((r) => r.shark);
  } else if (isArena(c.id)) {
    // Everyone still standing wins; if nobody is, the one who lasted longest.
    winners = ranking.filter((r) => !r.out);
    if (!winners.length) winners = ranking.slice(0, 1);
    verdict = "survive";
  } else if (c.id !== CASTLE_ID) {
    winners = ranking.filter((r) => r.time != null).slice(0, 1);
    verdict = "race";
  } else {
    const home = ranking.find((r) => r.time != null);
    verdict = home ? "runners" : "warden";
    winners = home ? [home] : warden ? [{ id: warden.id, name: warden.name }] : [];
    if (home) campaign.nextWarden = home.id;
  }
  for (const w of winners) {
    const p = game.players.find((q) => q.id === w.id);
    if (p) p.wins++;
  }
  game.completed = game.stage;
  game.lastOutcome = {
    stage: game.stage, round: game.round, disaster: c.id, sceneName: L.name,
    survivors: winners.map((w) => w.id), survivorNames: winners.map((w) => w.name),
    total: ranking.length + (warden ? 1 : 0), knockouts: campaign.knockouts,
    course: { id: c.id, verdict, ranking, wardenId: warden?.id ?? null, wardenName: warden?.name ?? null, traps: c.traps.length,
      waves: c.id === WALL_ID ? (c.wave || 0) : null },
  };
  setMap(game, game.safeSeed, "safe");
  for (const p of game.players) {
    if (p.space === "field") respawn(p, game.map);
    else {
      p.spectating = false;
      p.elimination = null;
    }
  }
  enterPhase(game, "intermission", INTERMISSION_SECONDS);
}
