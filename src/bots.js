import { deckCrosswind, flightTime } from "./pressure.js";
// Local crew members use the same input map, doors and player capsules as a human.
import { addPlayer, removePlayer, operateDoor, toggleCabinHold, STEP, MAX_PLAYERS } from "./sim.js";
import { obstaclePresent } from "./structures.js";
import { failureAt, visibleGround, tileIndex, cellCenter } from "./ground-collapse.js";
import { wildfireExposureAt, waterHeightAt } from "./disasters.js";
import { flightDeckHeight, flightFrame, flightContact } from "./flight.js";
import { CABIN_ID, isCabinRide } from "./cabin.js";
import { cabinBotInput } from "./cabin-bot.js";
import { localThreatAt } from "./evolving-hazards.js";
import { courseContact, courseFloor, courseFrame, courseLayout, WALL_ID, LAST_ID, wallAt, WALL_DEPTH, RINGS, TILE_WARN, sweepAngle } from "./course.js";

const NAMES = ["BOT · 白帆", "BOT · 海燕", "BOT · 灯塔", "BOT · 浪花", "BOT · 礁石", "BOT · 海鸥", "BOT · 锚链", "BOT · 潮声", "BOT · 星港", "BOT · 渔火", "BOT · 风帆"];
// A room always keeps one seat for a person.
export const BOT_LIMIT = MAX_PLAYERS - 1;
const TAU = Math.PI * 2;
const bearings = Array.from({length: 16}, (_, i) => [Math.cos(i * TAU / 16), Math.sin(i * TAU / 16)]);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const WAIT = {x: 0, z: 0, jump: false, sprint: false};

function refuge(game, p, clock) {
  if (game.mode === "expedition") {
    const victim = game.players.find(q => !q.alive && !q.lost && q.space === p.space);
    if (victim) return {point: victim, stop: 1.4};
  }
  const {map, disaster} = game;
  const spot = map.targets?.[disaster];
  if (!spot) {
    const leader = game.players.find(q => !q.isBot && q.alive && q.space === p.space && !q.spectating);
    const hub = leader || map.SPAWN;
    const angle = p.slot * 2.1 + Math.floor(clock / 5) * .8;
    return {point: {x: hub.x + Math.cos(angle) * 3.6, z: hub.z + Math.sin(angle) * 3.6}, stop: .8};
  }
  const building = map.buildingAt(spot.x, spot.z, game.destroyed);
  if (building?.door && map.buildingAt(p.x, p.z, game.destroyed) !== building) {
    if (distance(p, building.door) > 2.55) return {point: building.access, stop: .1};
    if (!game.doors[building.door.id]) operateDoor(game, p.id, building.door.id, true);
  }
  // Choose separate spots with enough room to revive and move past one another.
  const angle = p.slot * 2.1;
  return {point: {x: spot.x + Math.cos(angle) * 1.24, z: spot.z + Math.sin(angle) * 1.24}, stop: .7};
}

function isBlocked(game, p, x, z) {
  for (const o of game.map.nearbyObstacles(x, z)) {
    if (o.doorId || Math.hypot(o.x - x, o.z - z) > o.r + .36) continue;
    if (!obstaclePresent(game, o)) continue;
    const base = game.map.groundHeight(o.x, o.z);
    if (p.y >= base + (o.height ?? 3.1) - .02) continue;
    if (!o.bands || o.bands.some(([lo, hi]) => p.y + 1.65 > base + lo && p.y < base + hi - .02)) return true;
  }
  return false;
}

function danger(game, x, z, y, board) {
  const h = game.hazard, map = game.map;
  let risk = 0;
  if (board) {
    const time = failureAt(board, x, z) - game.collapse.t;
    if (time < 4.1) risk += time <= 0 ? 100 : 10 + (4.1 - time) * 2;
  }
  if (game.phase === "impact" && h) {
    if (h.fire) risk += wildfireExposureAt(map, h.fire, x, z, y, game.destroyed, game.doors) * 14;
    if (h.strike?.time < .12) risk += Math.max(0, h.strike.radius + 1 - distance(h.strike, {x,z})) * 1.65;
    if (h.crest) risk += Math.max(0, waterHeightAt(h, x, z) - y) * 1.45;
    if (Number.isFinite(h.twisterX) && !map.protectedAt("tornado", x, z, game.destroyed)) {
      risk += Math.max(0, h.radius - Math.hypot(h.twisterX - x, h.twisterZ - z)) * .54;
    }
  }
  return risk;
}

function tileExit(game, p, board) {
  if (!board || failureAt(board, p.x, p.z) - game.collapse.t > 4.1) return null;
  const index = tileIndex(board, p.x, p.z);
  if (index < 0) return null;
  const row = Math.floor(index / board.side), col = index % board.side;
  let closest = null, best = Infinity;
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const i = col + dx, j = row + dz;
      if (i < 0 || i >= board.side || j < 0 || j >= board.side) continue;
      const dest = cellCenter(board, j * board.side + i);
      if (failureAt(board, dest.x, dest.z) - game.collapse.t <= 4.1 ||
          game.map.groundHeight(dest.x, dest.z) <= .2 || isBlocked(game, p, dest.x, dest.z)) continue;
      const d = distance(p, dest);
      if (d < best) { best = d; closest = dest; }
    }
  }
  return closest;
}

function islandInput(game, p, memory, clock) {
  const map = game.map;
  const board = game.collapse && visibleGround(map, game);
  const threat = localThreatAt(game, p);
  const exit = tileExit(game, p, board);
  const task = refuge(game, p, clock);
  // Finish the crossing before returning to a shelter on the other side of a live front.
  if (game.phase !== "impact" || (memory.dodge && game.elapsed > memory.dodge.until)) memory.dodge = null;
  if (threat) {
    const e = threat.event;
    const cross = Math.abs((p.z - e.z) * e.dx - (p.x - e.x) * e.dz);
    const stride = Math.max(1, e.radius + 2.7 - cross);
    memory.dodge = {x:p.x + threat.escapeX * stride, z:p.z + threat.escapeZ * stride,
      until:e.start + e.lead + e.duration};
  }
  let goal = task.point;
  if (exit) goal = exit;
  else if (memory.dodge) goal = memory.dodge;

  const hereRisk = danger(game, p.x, p.z, p.y, board);
  const fromGoal = distance(p, goal);
  if (!exit && !threat && fromGoal < task.stop && hereRisk < 1) return WAIT;

  let best = null, bestScore = -Infinity;
  const ux = fromGoal > .01 ? (goal.x - p.x) / fromGoal : 1;
  const uz = fromGoal > .01 ? (goal.z - p.z) / fromGoal : 0;
  const nearDoor = map.nearestDoor(p.x, p.z, 1.95, game.destroyed);
  if (nearDoor && !game.doors[nearDoor.id]) {
    const doorX = nearDoor.x - p.x, doorZ = nearDoor.z - p.z;
    if (doorX * ux + doorZ * uz > .1 && Math.abs(doorX * uz - doorZ * ux) < .95)
      operateDoor(game, p.id, nearDoor.id, true);
  }
  // The short probe models the capsule, the long probe steers around wall ends and open cracks.
  for (const [cos, sin] of bearings) {
    const dx = cos * ux - sin * uz, dz = cos * uz + sin * ux;
    const x = p.x + dx * 4.4, z = p.z + dz * 4.4;
    let score = (fromGoal - Math.hypot(goal.x - x, goal.z - z)) * 1.2 +
      (memory.x * dx + memory.z * dz) * .9;
    if (isBlocked(game, p, p.x + dx * .9, p.z + dz * .9)) score -= 19;
    if (isBlocked(game, p, p.x + dx * 2.1, p.z + dz * 2.1)) score -= 8;
    if (isBlocked(game, p, x, z)) score -= 2.8;
    const height = map.groundHeight(x, z);
    if (height < .25) score -= 15;
    score -= danger(game, x, z, height, board);
    if (board && failureAt(board, p.x + dx * 2, p.z + dz * 2) <= game.collapse.t) score -= 70;
    if (score > bestScore) { bestScore = score; best = {x: dx, z: dz}; }
  }
  const speed = Math.hypot(p.vx, p.vz);
  return {...best, sprint: !!(threat || exit || hereRisk > 1 || fromGoal > 5),
    jump: p.grounded && speed < 1 && clock - memory.lastJump > 1.7 && fromGoal > 2.5};
}

const flightPatrol = [
  {x:0,z:-12}, {x:0,z:1}, {x:-14,z:4}, {x:0,z:3},
  {x:0,z:15}, {x:0,z:4}, {x:15,z:5}, {x:0,z:2},
];
const arrivalTimes = [.19, .39, .61, .83, 1.05, 1.28];
function flightInput(game, p, memory) {
  const sec = game.phase === "impact" ? game.elapsed : -game.remaining;
  const frames = arrivalTimes.map(t => {
    const frame = flightFrame(game.flight, game.seed, flightTime(game, sec + t));
    if (!frame.wind) frame.wind = deckCrosswind(game, sec + t, game.remaining - t);
    return frame;
  });
  let goal = flightPatrol[memory.patrol % flightPatrol.length];
  if (distance(p, goal) < 4.1) goal = flightPatrol[++memory.patrol % flightPatrol.length];
  const {wind, warnings} = frames[0];
  if (wind) goal = {x:-wind.dx * 15, z:3 - wind.dz * 13};
  if (game.flight === "flight-gate") {
    const gap = warnings.find(mark => mark.style === "mint");
    const gate = frames[0].bodies[0];
    if (gate && gap && (p.z - gate.z) * Math.sign(gate.vz) > -1.1)
      goal = {x:gap.x, z:Math.max(-12,Math.min(12,p.z))};
  }
  const advance = distance(p, goal);
  let bestScore = -Infinity, best = WAIT;
  const canJump = !wind && p.grounded && memory.clock - memory.lastJump > 1;
  for (const [dx, dz] of [[0, 0], ...bearings]) {
    for (const jump of (canJump ? [false,true] : [false])) {
      let score = (memory.x * dx + memory.z * dz) * .54 - (jump ? 1.8 : 0);
      for (let i = 0; i < frames.length; i++) {
        const t = arrivalTimes[i];
        // Blend out present velocity rather than granting the bot an instantaneous turn.
        const inertia = (1 - Math.exp(-7 * t)) / 7;
        const damping = p.grounded && !jump ? 1.5 : .6;
        const driftTime = (1 - Math.exp(-damping * t)) / damping;
        const driftX = p.driftX || 0, driftZ = p.driftZ || 0;
        const gust = frames[i].wind;
        const windTravel = (t - driftTime) / damping * (gust?.acceleration || 0);
        const x = p.x + (p.vx - driftX) * inertia + dx * (t - inertia) * 6.2 +
          driftX * driftTime + (gust?.dx || 0) * windTravel;
        const z = p.z + (p.vz - driftZ) * inertia + dz * (t - inertia) * 6.2 +
          driftZ * driftTime + (gust?.dz || 0) * windTravel;
        const deck = flightDeckHeight(x, z);
        if (!Number.isFinite(deck)) {score -= 85 / (i + 1); break;}
        const y = Math.max(deck, p.y + (jump ? 5.5 : p.vy) * t - 4.905 * t * t);
        const hit = flightContact(frames[i], {x, y, z, grounded:y <= deck + .01});
        if (sec >= 0 && frames[i].warnings.some(mark => mark.style === "amber" && mark.level > .9 &&
          Math.abs(x - mark.x) < mark.w * .5 + .35 && Math.abs(z - mark.z) < mark.d * .5 + .35))
          score -= .9;
        if (hit) {
          if (hit.continuous) {
            // Into-wind travel helps only when the gust would otherwise carry the bot off the edge.
            const blown = flightDeckHeight(x + hit.vx * .6, z + hit.vz * .6);
            score -= Number.isFinite(blown) ? .7 : 18;
            score -= (dx * hit.vx + dz * hit.vz) * .14;
          } else score -= (14 + Math.min(20, hit.damage || 0)) / (1 + i * .38);
        }
        if (i === frames.length - 1) score += advance - Math.hypot(x - goal.x, z - goal.z);
      }
      if (score > bestScore) { bestScore = score; best = {x:dx,z:dz,jump,sprint:true}; }
    }
  }
  return best;
}

// Obstacle courses: follow the course line, look ahead through the coming second step by step,
// and pick the heading, pace and jump that keeps feet on stone and the body out of the machines.
const SUB = 0.05, SAMPLES = 24, CHECKS = new Map([[4, 0], [8, 1], [13, 2], [18, 3], [23, 4]]);
const paces = [[6.2, true, 1], [4.5, false, 1], [3, false, 0.67]];
const toward = (p, goal, slack = 0.25, sprint = true) => {
  const d = distance(p, goal);
  return d < slack ? WAIT : { x: (goal.x - p.x) / d, z: (goal.z - p.z) / d, jump: false, sprint: sprint && d > 1.2 };
};
// Hole in the wall: pick a hole of the coming wall, stand in line with it, jump for a window.
// Each bot misreads a wall now and then, more often as the walls speed up.
function wallBotInput(game, p, memory) {
  const c = game.course, L = courseLayout(c.id);
  const coming = (c.plan?.waves ?? []).map((w) => ({ w, z: wallAt(w, c.t) }))
    .find(({ w, z }) => (z == null ? w.at > c.t : z + WALL_DEPTH / 2 < p.z + 0.3));
  if (!coming) return toward(p, { x: 0, z: 2 });
  const { w } = coming, z = coming.z ?? -36;
  if (memory.wave !== w.n) {
    memory.wave = w.n;
    const pick = w.holes.reduce((a, h) => (Math.abs(h.x - p.x) < Math.abs(a.x - p.x) ? h : a), w.holes[0]);
    // A slip: the bot freezes where it stands, or forgets to jump.
    memory.slip = Math.random() < 0.03 + w.n * 0.018 ? (Math.random() < 0.5 ? "freeze" : "nojump") : null;
    memory.hole = pick;
    memory.offset = (Math.random() - 0.5) * 0.3;
  }
  const h = memory.hole;
  const gap = p.z - 0.36 - (z + WALL_DEPTH / 2), eta = gap / w.speed;
  if (memory.slip === "freeze" && eta < 2.5) return WAIT;
  const goal = { x: h.x + memory.offset, z: 2.2 };
  const move = toward(p, goal, 0.12, Math.abs(p.x - goal.x) > 1.2);
  if (Math.abs(p.x - goal.x) < 0.25) { move.x *= 0.3; move.z *= 0.3; }
  if (h.kind === "window" && memory.slip !== "nojump" && p.grounded && eta > 0 && eta < 0.36) move.jump = true;
  return move;
}
// Last stand: keep to tiles that are not about to fall, nearer the middle; hop the sweeper;
// shove a rival who is closer to the edge.
function lastBotInput(game, p, memory) {
  const c = game.course, L = courseLayout(c.id), t = c.t, drops = c.plan?.drops ?? [];
  const safe = (x, z, ahead) => {
    const r = Math.hypot(x, z);
    if (r > L.radius - 0.5) return false;
    const ring = RINGS.findIndex(([r0, r1]) => r >= r0 && r < r1);
    if (ring <= 0) return true;
    const n = RINGS[ring][2], first = RINGS.slice(0, ring).reduce((s, q) => s + q[2], 0);
    const at = drops[first + Math.min(n - 1, Math.floor(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2 / n)))];
    return at == null || at - TILE_WARN - ahead > t;
  };
  memory.home ??= { a: p.slot * 2.1, r: 1.2 + (p.slot % 3) * 0.6 };
  let goal = null;
  for (const r of [7.8, 5, 2.2, 0.9]) {
    const x = Math.cos(memory.home.a) * r, z = Math.sin(memory.home.a) * r;
    if (safe(x, z, 4)) { goal = { x, z }; break; }
  }
  if (!goal) goal = { x: 0, z: 0 };
  if (!safe(p.x, p.z, 0.6)) goal = { x: p.x * 0.3, z: p.z * 0.3 };
  const move = toward(p, goal, 0.4);
  // The sweeper: jump when the bar is about to pass under.
  const a = sweepAngle(c.plan, t + 0.28);
  if (a != null && p.grounded) {
    const r = Math.hypot(p.x, p.z), off = Math.abs(p.x * Math.sin(a) - p.z * Math.cos(a));
    if (r < RINGS[2][1] + 0.4 && off < 0.75) move.jump = true;
  }
  // A rival in reach, nearer the edge than us: shove.
  if (game.phase === "impact" && memory.clock - (memory.shoved ?? -9) > 1.2) {
    const rival = game.players.find((q) => q !== p && c.runners[q.id] && !c.runners[q.id].out && q.space === "field" &&
      distance(p, q) < 1.6 && Math.hypot(q.x, q.z) > Math.hypot(p.x, p.z) - 0.3);
    if (rival && Math.random() < 0.55) {
      memory.shoved = memory.clock;
      const d = distance(p, rival);
      return { x: (rival.x - p.x) / d * 0.4, z: (rival.z - p.z) / d * 0.4, jump: false, sprint: false, use: true };
    }
  }
  return move;
}
function courseInput(game, p, memory) {
  const c = game.course, L = courseLayout(c.id), rec = c.runners[p.id];
  if (!rec || rec.out || rec.finishedAt != null && c.id !== "course-castle") return WAIT;
  if (c.id === WALL_ID) return game.phase === "impact" ? wallBotInput(game, p, memory) : toward(p, { x: ((p.slot % 4) - 1.5) * 2.4, z: 2 + Math.floor(p.slot / 4) });
  if (c.id === LAST_ID) return game.phase === "impact" ? lastBotInput(game, p, memory)
    : toward(p, { x: Math.cos(p.slot * 2.1) * 6, z: Math.sin(p.slot * 2.1) * 6 });
  if (game.phase !== "impact") {
    const goal = { x: ((p.slot % 4) - 1.5) * 1.6, z: L.gateZ + 1 + Math.floor(p.slot / 4) * 1.2 };
    const d = distance(p, goal);
    return d < 0.4 ? WAIT : { x: (goal.x - p.x) / d, z: (goal.z - p.z) / d, jump: false, sprint: false };
  }
  const next = L.path.findIndex((w) => w.z < p.z - 1.2);
  const goal = next < 0 ? L.path.at(-1) : distance(p, L.path[next]) < 2.5 && L.path[next + 1] ? L.path[next + 1] : L.path[next];
  const frames = [0.2, 0.4, 0.65, 0.9, 1.15].map((t) => courseFrame(c.id, c, c.t + t));
  const canJump = p.grounded && memory.clock - memory.lastJump > 0.45;
  let bestScore = -Infinity, best = WAIT;
  for (const [dx, dz] of [[0, 0], ...bearings]) {
    for (const [speed, sprint, scale] of (dx || dz ? paces : [[0, false, 0]])) {
      for (const jump of canJump ? [false, true] : [false]) {
        let x = p.x, z = p.z, y = p.y, vx = p.vx - (p.driftX || 0), vz = p.vz - (p.driftZ || 0);
        let driftX = p.driftX || 0, driftZ = p.driftZ || 0, vy = jump ? 5.5 : p.grounded ? 0 : p.vy, air = jump || !p.grounded;
        let score = (memory.x * dx + memory.z * dz) * 0.4 - (jump ? 0.8 : 0) - (sprint ? 0 : 0.3);
        let fell = false, landed = !jump;
        for (let k = 0; k < SAMPLES && !fell; k++) {
          // The choice is held through a jump or for the next third of a second, then the bot brakes.
          const held = jump ? !landed : k < 7;
          const grip = 1 - Math.exp(-(air ? (held ? 5.8 : 0.9) : 9) * SUB);
          vx += ((held ? dx * speed : 0) - vx) * grip;
          vz += ((held ? dz * speed : 0) - vz) * grip;
          const decay = Math.exp(-SUB * (air ? 0.6 : 1.5));
          driftX *= decay;
          driftZ *= decay;
          x += (vx + driftX) * SUB;
          z += (vz + driftZ) * SUB;
          if (air) {
            vy -= 9.81 * SUB;
            y += vy * SUB;
          }
          const floor = courseFloor(game, x, z, air ? y + 0.05 : y);
          if (air) {
            if (Number.isFinite(floor) && y <= floor && vy <= 0) { y = floor; air = false; vy = 0; landed = true; }
            else if (y < L.floorY - 0.5) fell = true;
          } else if (!Number.isFinite(floor)) { air = true; vy = 0; }
          const check = CHECKS.get(k);
          if (check == null) continue;
          const frame = frames[check];
          const hit = courseContact(frame, { x, y, z, vx, vz, grounded: !air });
          if (hit) score -= hit.lethal ? 60 : hit.continuous ? 1.5 : 16 / (1 + check * 0.35);
          if (frame.warnings.some((m) => m.style !== "mint" && m.level > 0.9 &&
              Math.abs(x - m.x) < m.w / 2 + 0.3 && Math.abs(z - m.z) < m.d / 2 + 0.3)) score -= 1.1;
        }
        if (fell) score -= 90;
        score -= Math.hypot(x - goal.x, z - goal.z) * 1.1;
        if (score > bestScore) { bestScore = score; best = { x: dx * scale, z: dz * scale, jump, sprint }; }
      }
    }
  }
  return best;
}

// The host sets how many bots share the room (solo or a private room, never a public match).
// Bots fill free seats; asking for fewer removes the newest ones.
export function setBotCount(game, requesterId, count) {
  if (game.publicMatch || !game.hostId || requesterId !== game.hostId) return false;
  const people = game.players.filter((p) => !p.isBot).length;
  const want = Math.max(0, Math.min(BOT_LIMIT, (game.capacity || MAX_PLAYERS) - people, Math.floor(Number(count) || 0)));
  let bots = game.players.filter((p) => p.isBot);
  while (bots.length > want) {
    removePlayer(game, bots.at(-1).id);
    bots = bots.slice(0, -1);
  }
  for (let i = 1; bots.length < want && i <= NAMES.length; i++) {
    const id = "bot-" + i;
    if (game.players.some((p) => p.id === id)) continue;
    const p = addPlayer(game, id, NAMES[i - 1]);
    p.isBot = true;
    bots.push(p);
  }
  game.botCount = bots.length;
  return bots.length;
}
export function addSoloBots(game, count) {
  if (game.code || !game.hostId) return 0;
  return setBotCount(game, game.hostId, count) || 0;
}

export function createBotController(game) {
  // Bots can join and leave at any time; each keeps its own steering memory.
  const memory = new Map();
  let clock = 0, previousPhase;
  return (inputs, dt = STEP) => {
    clock += dt;
    const crew = [];
    for (const p of game.players) {
      if (!p.isBot) continue;
      let member = memory.get(p.id);
      if (!member || member.p !== p) memory.set(p.id, member = { p, x:0, z:0, lastJump:-10, clock:0, due:p.slot * .055, patrol:p.slot * 2 - 1 });
      crew.push(member);
    }
    for (const id of memory.keys()) if (!game.players.some((p) => p.id === id)) memory.delete(id);
    for (const member of crew) {
      const p = member.p;
      if (!p.alive || p.spectating || game.phase === "result") {
        inputs.delete(p.id);
        continue;
      }
      if (clock < member.due && previousPhase === game.phase && inputs.has(p.id)) continue;
      member.due = clock + .17 + p.slot * .018;
      member.clock = clock;
      if (game.course?.warden === p.id) { inputs.delete(p.id); continue; }
      const move = game.course ? courseInput(game,p,member) : isCabinRide(game.flight) ? cabinBotInput(game,p,toggleCabinHold)
        : game.flight ? flightInput(game,p,member) : islandInput(game,p,member,clock);
      if (move.jump) member.lastJump = clock;
      member.x = move.x;
      member.z = move.z;
      inputs.set(p.id, {...move});
    }
    previousPhase = game.phase;
  };
}
