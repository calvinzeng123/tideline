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
import { courseContact, courseFloor, courseFrame, courseLayout, courseGround, colorBoard, colorCell, cellCenter as colorCellCenter, hillZone, inZone, hexCell, CRACK, COLOR_ID, HEX_ID, HILL_ID, TAG_ID, WALL_ID, PLANK_ID, wallAt, WALL_DEPTH, padState, padHalf, plankState, plankSpan, PAD_SIZE, PAD_WARN } from "./course.js";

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
// Plank bridges: stay on a pad that is not sinking; when it warns, cross a plank that will stay
// out to a pad that will stay up. On a plank that is pulling in, run for its anchor.
// Bots react late now and then, and sometimes trust a plank that is about to go.
function plankBotInput(game, p, memory) {
  const c = game.course, L = courseLayout(c.id), plan = c.plan, t = c.t, H = PAD_SIZE / 2;
  const onPad = L.pads.find((q) => Math.abs(p.x - q.x) <= H && Math.abs(p.z - q.z) <= H);
  const onPlank = onPad ? null : L.planks.find((k) => k.axis === "x"
    ? Math.abs(p.z - k.at) <= 0.6 && p.x >= k.from - 0.1 && p.x <= k.to + 0.1
    : Math.abs(p.x - k.at) <= 0.6 && p.z >= k.from - 0.1 && p.z <= k.to + 0.1);
  // What the bot has noticed: warnings it has seen for a moment.
  memory.react ??= 0.35 + Math.random() * 0.6;
  const seen = (warnAt) => t >= warnAt + memory.react;
  const padBad = (i, ahead = 0) => {
    const st = padState(plan, i, t + ahead);
    return st.gone || (st.at != null && st.warn > 0 && seen(st.at - PAD_WARN));
  };
  // A plank to cross toward `to`: out now, and either staying out for the crossing or pulling in
  // toward `to` (then it carries you the right way if you step on at once).
  const plankOk = (k, to, ahead) => {
    const now = plankState(plan, k.i, t);
    if (now.extent < 1) return false;
    if (memory.trusting) return true;
    if ((plan?.anchor?.[k.i] ?? k.a) === to && (now.warn === 0 || now.at - t > 0.5)) return true;
    const soon = plankState(plan, k.i, t + ahead);
    return soon.extent >= 1 && soon.warn === 0;
  };
  const centre = (i) => { const k = Math.min(1, padHalf(plan, i, t) / (PAD_SIZE / 2)); return { x: L.pads[i].x + memory.offX * k * k, z: L.pads[i].z + memory.offZ * k * k }; };
  memory.offX ??= (Math.random() - 0.5) * 1.6;
  memory.offZ ??= (Math.random() - 0.5) * 1.6;
  if (onPlank) {
    const st = plankState(plan, onPlank.i, t), anchor = plan?.anchor?.[onPlank.i] ?? onPlank.a;
    let dest = memory.dest != null && (memory.dest === onPlank.a || memory.dest === onPlank.b) ? memory.dest : null;
    if (st.warn > 0 && seen(st.at - 1.5) || st.extent < 1) dest = anchor;
    if (dest == null) dest = padBad(onPlank.a) ? onPlank.b : onPlank.a;
    const q = L.pads[dest], along = onPlank.axis === "x" ? { x: q.x, z: onPlank.at } : { x: onPlank.at, z: q.z };
    // Keep to the middle of the plank, with a little wobble that grows over the round.
    const wobble = (memory.wobble ??= 0) + Math.sin(memory.clock * 3 + p.slot) * Math.min(0.35, 0.08 + t * 0.002);
    const goal = onPlank.axis === "x" ? { x: along.x, z: along.z + wobble } : { x: along.x + wobble, z: along.z };
    const move = toward(p, goal, 0.2, st.extent < 1 || st.warn > 0);
    return move;
  }
  if (!onPad) return toward(p, { x: 0, z: 0 }, 0.3, false);
  memory.dest = null;
  if (!padBad(onPad.i)) {
    // Not sinking: drift toward a calm spot on the pad.
    memory.trusting = false;
    return toward(p, centre(onPad.i), 0.35, false);
  }
  // Pick a way off: a plank that stays out to a pad that stays up, preferring the busier hubs.
  if (memory.plannedAt !== onPad.i + ":" + Math.floor(t)) {
    memory.plannedAt = onPad.i + ":" + Math.floor(t);
    memory.trusting = Math.random() < 0.12;
  }
  const ways = L.planks.filter((k) => k.a === onPad.i || k.b === onPad.i).map((k) => {
    const other = k.a === onPad.i ? k.b : k.a;
    const ok = plankOk(k, other, 2.2) && !padBad(other, 0) && !padState(plan, other, t + 2.5).gone;
    const hub = L.planks.filter((q) => q.a === other || q.b === other).length;
    return { k, other, score: (ok ? 10 : 0) + hub - distance(p, L.pads[other]) * 0.1 };
  }).sort((a, b) => b.score - a.score);
  const way = ways[0];
  if (!way || way.score < 10) return toward(p, centre(onPad.i), 0.35, false);
  memory.dest = way.other;
  const k = way.k, end = k.a === onPad.i ? k.from : k.to;
  const mouth = k.axis === "x" ? { x: end, z: k.at } : { x: k.at, z: end };
  // Line up with the plank before stepping on.
  const lined = k.axis === "x" ? Math.abs(p.z - k.at) < 0.25 : Math.abs(p.x - k.at) < 0.25;
  const goal = lined ? (k.axis === "x" ? { x: L.pads[way.other].x, z: k.at } : { x: k.at, z: L.pads[way.other].z })
    : { x: k.axis === "x" ? mouth.x - Math.sign(mouth.x - onPad.x) * 0.6 : mouth.x, z: k.axis === "z" ? mouth.z - Math.sign(mouth.z - onPad.z) * 0.6 : mouth.z };
  return toward(p, goal, 0.15, true);
}
// Walk toward a goal (or away from a threat) along whichever of 16 headings keeps the feet on
// the floor and does not run into a container or pillar in the next stretch.
function steer(game, p, { goal = null, flee = null, reach = 2.2, jumpy = true } = {}) {
  const L = courseLayout(game.flight);
  let best = WAIT, bestScore = -Infinity;
  for (const [dx, dz] of bearings) {
    let x = p.x, z = p.z, feet = p.y, ok = true, climbed = false;
    for (let k = 1; k <= 6 && ok; k++) {
      const nx = p.x + dx * reach * k / 6, nz = p.z + dz * reach * k / 6;
      const top = courseGround(L, nx, nz);
      if (top > feet + 1.3) break;
      const floor = courseFloor(game, nx, nz, feet + 1.3);
      if (!Number.isFinite(floor) || floor < L.floorY - 0.5) { ok = false; break; }
      if (floor > feet + 0.45) climbed = true;
      x = nx; z = nz; feet = floor;
    }
    if (!ok) continue;
    const moved = Math.hypot(x - p.x, z - p.z);
    let score = moved * 0.2;
    if (goal) score -= Math.hypot(goal.x - x, goal.z - z);
    if (flee) for (const f of flee) score += Math.min(9, Math.hypot(f.x - x, f.z - z)) * f.weight;
    if (moved < 0.3) score -= 3;
    if (score > bestScore) { bestScore = score; best = { x: dx, z: dz, jump: jumpy && climbed && p.grounded, sprint: true }; }
  }
  if (goal && distance(p, goal) < 0.35) return WAIT;
  return best;
}
const colorClaims = new WeakMap();
// Color rush: after a short read of the board, head for the nearest tile of the called colour.
function colorBotInput(game, p, memory) {
  const c = game.course, b = colorBoard(c.plan, c.t);
  if (!b || b.safe == null) return memory.spot ? toward(p, memory.spot, 0.3, false) : WAIT;
  if (memory.round !== b.round) {
    memory.round = b.round;
    memory.react = c.t + 0.35 + Math.random() * 0.7;
    // Now and then a bot misreads the board, more often as the rounds speed up.
    memory.wrong = Math.random() < 0.02 + b.round * 0.012;
    memory.spot = null;
  }
  if (c.t < memory.react) return WAIT;
  if (!memory.spot) {
    const want = memory.wrong ? (b.safe + 1) % 3 : b.safe;
    // Bots spread out: a tile another bot has claimed this round counts as further away.
    const claimed = colorClaims.get(c) ?? new Map();
    colorClaims.set(c, claimed);
    const mine = claimed.get(b.round) ?? new Set();
    claimed.set(b.round, mine);
    let best = null, bestD = Infinity, bestI = -1;
    for (let i = 0; i < b.cells.length; i++) {
      if (Number(b.cells[i]) !== want) continue;
      const cc = colorCellCenter(i), d = distance(p, cc) + Math.random() * 0.8 + (mine.has(i) ? 4 : 0);
      if (d < bestD) { bestD = d; best = cc; bestI = i; }
    }
    if (bestI >= 0) mine.add(bestI);
    memory.spot = best && { x: best.x + (Math.random() - 0.5) * 0.5, z: best.z + (Math.random() - 0.5) * 0.5 };
  }
  if (!memory.spot) return WAIT;
  const move = toward(p, memory.spot, 0.2, distance(p, memory.spot) > 1.5);
  if (b.phase === "drop" && Number(b.cells[colorCell(p.x, p.z)]) === b.safe) return WAIT;
  return move;
}
// Ice layers: keep stepping onto floes nobody has cracked, nearer the middle of the layer.
function hexBotInput(game, p, memory) {
  const c = game.course, L = courseLayout(HEX_ID), t = c.t;
  const layer = L.layers.findIndex((top) => Math.abs(p.y - top) < 0.6);
  let best = WAIT, bestScore = -Infinity;
  memory.wander ??= Math.random() * Math.PI * 2;
  memory.wander += (Math.random() - 0.5) * 0.5;
  for (const [dx, dz] of bearings) {
    let score = 0;
    for (const d of [1.2, 2.4, 3.6]) {
      const x = p.x + dx * d, z = p.z + dz * d, i = hexCell(L, x, z);
      if (i < 0) { score -= 6; break; }
      const at = layer >= 0 ? c.cracked?.[layer + ":" + i] : null;
      score += at == null ? 1.2 : t < at + CRACK ? -0.6 : -4;
    }
    score -= Math.hypot(p.x + dx * 2, p.z + dz * 2) * 0.12;
    score += Math.cos(Math.atan2(dz, dx) - memory.wander) * 0.4;
    if (score > bestScore) { bestScore = score; best = { x: dx, z: dz, jump: false, sprint: Math.random() < 0.25 }; }
  }
  return best;
}
// King of the hill: get into the circle (or where it is going), shove anyone sharing it.
function hillBotInput(game, p, memory) {
  const c = game.course, L = courseLayout(HILL_ID), zone = hillZone(L, c.plan, c.t);
  if (!zone) return WAIT;
  const target = zone.next && zone.left < 1.8 ? zone.next : zone;
  memory.hillOffset ??= { x: (Math.random() - 0.5) * 2, z: (Math.random() - 0.5) * 2 };
  const goal = { x: target.x + memory.hillOffset.x, z: target.z + memory.hillOffset.z };
  if (inZone(zone, p) && memory.clock - (memory.shoved ?? -9) > 1.1) {
    const rival = game.players.find((q) => q !== p && c.runners[q.id] && q.space === "field" && distance(p, q) < 1.6);
    if (rival && Math.random() < 0.6) {
      memory.shoved = memory.clock;
      const d = Math.max(0.01, distance(p, rival));
      return { x: (rival.x - p.x) / d * 0.4, z: (rival.z - p.z) / d * 0.4, jump: false, sprint: false, use: true };
    }
  }
  return steer(game, p, { goal });
}
// Shark tag: a walking grid of the pier (1 m cells), and path distances across it.
const NAV = 17, navCache = new Map();
function navGrid(L) {
  let grid = navCache.get(L.id);
  if (grid) return grid;
  const n = NAV * 2 + 1;
  grid = { n, open: new Uint8Array(n * n) };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i - NAV, z = j - NAV;
    let ok = true;
    for (const [ox, oz] of [[0, 0], [0.45, 0.45], [-0.45, 0.45], [0.45, -0.45], [-0.45, -0.45]]) {
      const top = courseGround(L, x + ox, z + oz);
      if (!(top >= L.floorY - 0.1 && top <= L.floorY + 0.1)) ok = false;
    }
    grid.open[j * n + i] = ok ? 1 : 0;
  }
  navCache.set(L.id, grid);
  return grid;
}
const navCell = (g, x, z) => {
  const i = Math.round(x) + NAV, j = Math.round(z) + NAV;
  return i < 0 || j < 0 || i >= g.n || j >= g.n ? -1 : j * g.n + i;
};
const STEPS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function navField(g, sources) {
  const dist = new Float32Array(g.n * g.n).fill(Infinity), queue = [];
  for (const s of sources) if (s >= 0) { dist[s] = 0; queue.push(s); }
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h], i = c % g.n, j = (c - i) / g.n;
    for (const [di, dj] of STEPS8) {
      const ni = i + di, nj = j + dj, k = nj * g.n + ni;
      if (ni < 0 || nj < 0 || ni >= g.n || nj >= g.n || !g.open[k]) continue;
      if (di && dj && (!g.open[j * g.n + ni] || !g.open[nj * g.n + i])) continue;
      const d = dist[c] + (di && dj ? 1.41 : 1);
      if (d < dist[k] - 1e-6) { dist[k] = d; queue.push(k); }
    }
  }
  return dist;
}
// The open cell nearest to a point (a player standing on a crate or by a wall).
function nearestOpen(g, x, z) {
  let best = -1, bestD = Infinity;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const k = navCell(g, x + di, z + dj);
    if (k < 0 || !g.open[k]) continue;
    const i = k % g.n - NAV, j = Math.floor(k / g.n) - NAV, d = Math.hypot(i - x, j - z);
    if (d < bestD) { bestD = d; best = k; }
  }
  return best;
}
// Walk down (or up) a distance field: the best cell within two steps, then head for it.
function followField(g, p, dist, sign) {
  const here = nearestOpen(g, p.x, p.z);
  if (here < 0) return null;
  let best = here, bestV = sign * dist[here];
  const hi = here % g.n, hj = (here - hi) / g.n;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const ni = hi + di, nj = hj + dj, k = nj * g.n + ni;
    if (ni < 0 || nj < 0 || ni >= g.n || nj >= g.n || !g.open[k] || !Number.isFinite(dist[k])) continue;
    const v = sign * dist[k] - Math.hypot(di, dj) * 0.05;
    if (v < bestV) { bestV = v; best = k; }
  }
  const x = best % g.n - NAV, z = Math.floor(best / g.n) - NAV;
  return { x, z };
}
// Sharks run down the nearest runner along the grid; runners move to where sharks are furthest.
function tagBotInput(game, p, memory) {
  const c = game.course, sharks = c.sharks ?? {}, L = courseLayout(TAG_ID), g = navGrid(L);
  const field = game.players.filter((q) => q !== p && c.runners[q.id] && q.space === "field");
  if (sharks[p.id] != null) {
    if (c.t < (c.release ?? 0) || (c.t - sharks[p.id] < 2.5 && !c.first?.includes(p.id))) return WAIT;
    const prey = field.filter((q) => sharks[q.id] == null).sort((a, b) => distance(p, a) - distance(p, b))[0];
    if (!prey) return WAIT;
    if (distance(p, prey) < 2.2 && Math.abs(prey.y - p.y) < 0.6) return toward(p, prey, 0.05, true);
    const step = followField(g, p, navField(g, [nearestOpen(g, prey.x, prey.z)]), 1);
    if (!step) return toward(p, prey, 0.05, true);
    const move = toward(p, step, 0.05, true);
    // Hop onto a crate when the runner is up on one.
    if (prey.y > p.y + 0.5 && distance(p, prey) < 3 && p.grounded) move.jump = true;
    return move;
  }
  const hunters = field.filter((q) => sharks[q.id] != null);
  if (!hunters.length) return steer(game, p, { goal: { x: Math.cos(p.slot) * 6, z: Math.sin(p.slot) * 6 } });
  const near = hunters.reduce((m, q) => Math.min(m, distance(p, q)), Infinity);
  if (near > 9 && memory.idleGoal && distance(p, memory.idleGoal) > 0.6) return toward(p, memory.idleGoal, 0.3, false);
  const step = followField(g, p, navField(g, hunters.map((q) => nearestOpen(g, q.x, q.z))), -1);
  memory.idleGoal = step;
  return step ? toward(p, step, 0.05, near < 6) : WAIT;
}
function courseInput(game, p, memory) {
  const c = game.course, L = courseLayout(c.id), rec = c.runners[p.id];
  if (!rec || rec.out || rec.finishedAt != null && c.id !== "course-castle") return WAIT;
  if (c.id === WALL_ID) return game.phase === "impact" ? wallBotInput(game, p, memory) : toward(p, { x: ((p.slot % 4) - 1.5) * 2.4, z: 2 + Math.floor(p.slot / 4) });
  if (c.id === COLOR_ID) return game.phase === "impact" ? colorBotInput(game, p, memory) : toward(p, { x: ((p.slot % 4) - 1.5) * 3, z: Math.floor(p.slot / 4) * 3 - 2 });
  if (c.id === HEX_ID) return game.phase === "impact" ? hexBotInput(game, p, memory) : WAIT;
  if (c.id === HILL_ID) return game.phase === "impact" ? hillBotInput(game, p, memory) : WAIT;
  if (c.id === TAG_ID) return game.phase === "impact" ? tagBotInput(game, p, memory) : WAIT;
  if (c.id === PLANK_ID) return game.phase === "impact" ? plankBotInput(game, p, memory)
    : toward(p, { x: ((p.slot % 3) - 1) * 0.9, z: (Math.floor(p.slot / 3) % 3 - 1) * 0.9 }, 0.3, false);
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
