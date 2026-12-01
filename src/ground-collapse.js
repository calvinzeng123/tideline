// The simulation owns the schedule. Renderers receive only tiles whose warning has started.
export const CELL = 5;
export const WARNING_TIME = 12;
export const CRACK_LEAD = 4;
export const STANDING = 512;
const views = new WeakMap();
const layouts = new WeakMap();
const hash = (seed, n) => {
  let x = Math.imul((seed ^ n) >>> 0, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
function blankBoard(map) {
  const half = Math.ceil((map.radius + 10) / CELL),
    side = half * 2;
  return {
    half,
    side,
    fails: new Float32Array(side * side).fill(STANDING),
    revision: 0,
  };
}
// Offset each row's two lips together. Adjacent slabs share the very same inclined fracture.
export function faultShift(z) {
  const row = Math.floor(z / CELL),
    mix = z / CELL - row;
  const offset = (i) => 1.28 * Math.sin(i * 2.31) + 0.34 * Math.sin(i * 0.63);
  return offset(row) * (1 - mix) + offset(row + 1) * mix;
}
export function tileIndex(plan, x, z) {
  const i = Math.floor((x - faultShift(z)) / CELL) + plan.half,
    j = Math.floor(z / CELL) + plan.half;
  return i < 0 || j < 0 || i >= plan.side || j >= plan.side
    ? -1
    : j * plan.side + i;
}
export function failureAt(plan, x, z) {
  return plan ? (plan.fails[tileIndex(plan, x, z)] ?? 0) : STANDING;
}
export function lostAt(game, x, z) {
  if (game.sinkholes?.length) {
    for (const s of game.sinkholes)
      if (game.elapsed >= s.at && Math.hypot(x - s.x, z - s.z) <= s.r) return true;
  }
  return !!game.collapse && failureAt(game.groundPlan, x, z) <= game.collapse.t;
}
export function cellCenter(board, i) {
  const z = (Math.floor(i / board.side) - board.half + 0.5) * CELL;
  return { x: ((i % board.side) - board.half + 0.5) * CELL + faultShift(z), z };
}
function neighbours(side, i) {
  const a = [];
  if (i % side) a.push(i - 1);
  if (i % side < side - 1) a.push(i + 1);
  if (i >= side) a.push(i - side);
  if (i < side * (side - 1)) a.push(i + side);
  return a;
}
function walkable(map, x, z) {
  return (
    map.groundHeight(x, z) > 1.25 &&
    !map.buildingAt(x, z) &&
    map
      .nearbyObstacles(x, z, 1.5)
      .every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 0.68)
  );
}
// Cache public topography only. Every room draws an independent collapse pattern.
function islandLayout(map, board) {
  if (layouts.has(map)) return layouts.get(map);
  const centers = Array.from(board.fails, (_, i) => cellCenter(board, i));
  const heights = centers.map((p) => map.groundHeight(p.x, p.z));
  const near = centers.map((_, i) => neighbours(board.side, i));
  const open = centers.map((p) => walkable(map, p.x, p.z));
  const paths = near.map((links, i) =>
    open[i]
      ? links.filter((j) => {
          if (!open[j] || Math.abs(heights[j] - heights[i]) > CELL * 0.78)
            return false;
          const a = centers[i],
            b = centers[j];
          return [0.24, 0.5, 0.76].every((f) =>
            walkable(map, a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f),
          );
        })
      : [],
  );
  const bySpawn = centers
    .map((_, i) => i)
    .filter((i) => paths[i].length)
    .sort(
      (a, b) =>
        Math.hypot(centers[a].x - map.SPAWN.x, centers[a].z - map.SPAWN.z) -
        Math.hypot(centers[b].x - map.SPAWN.x, centers[b].z - map.SPAWN.z),
    );
  let layout;
  for (const start of bySpawn) {
    const parent = new Int32Array(centers.length).fill(-1),
      depth = new Int16Array(centers.length);
    parent[start] = start;
    const queue = [start],
      candidates = [];
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (depth[i] >= 5 && depth[i] <= 10) candidates.push(i);
      if (depth[i] >= 10) continue;
      for (const j of paths[i])
        if (parent[j] === -1) {
          parent[j] = i;
          depth[j] = depth[i] + 1;
          queue.push(j);
        }
    }
    if (!candidates.length && layout && layout.reach >= queue.length) continue;
    layout = {
      centers,
      near,
      heights,
      open,
      start,
      parent,
      candidates: candidates.length ? candidates : queue.slice(1),
      reach: queue.length,
    };
    if (candidates.length) break;
  }
  if (!layout?.candidates.length)
    throw Error("Island requires adjacent walkable ground");
  layouts.set(map, layout);
  return layout;
}
function updateFootings(map, plan) {
  plan.buildings = new Map();
  plan.anchors = new Map();
  for (const b of map.buildings) {
    const feet = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]
      .map(([dx, dz]) => {
        const p = map.worldPoint(b, dx * b.w * 0.44, dz * b.d * 0.44);
        return failureAt(plan, p.x, p.z);
      })
      .sort((a, b) => a - b);
    const at = Math.min(feet[2], failureAt(plan, b.x, b.z));
    plan.buildings.set(b.id, at);
    plan.anchors.set(b.id, { x: b.x, z: b.z, y: b.floor, at });
  }
  for (const part of map.parts) {
    const at = Math.min(
      failureAt(plan, part.x, part.z),
      plan.buildings.get(part.buildingId) ?? STANDING,
    );
    plan.anchors.set(part.id, {
      x: part.x,
      z: part.z,
      y: map.groundHeight(part.x, part.z),
      at,
    });
  }
  for (const p of map.props)
    if (!plan.anchors.has(p.id))
      plan.anchors.set(p.id, {
        x: p.x,
        z: p.z,
        y: map.groundHeight(p.x, p.z),
        at: failureAt(plan, p.x, p.z),
      });
}
function releaseSchedule(map, plan) {
  plan.releases = [];
  for (const house of map.buildings) {
    const at = plan.buildings.get(house.id);
    if (at >= STANDING) continue;
    const pieces = map.parts.filter((p) => p.buildingId === house.id);
    const wall = pieces
      .filter((p) => p.role === "wall")
      .sort((a, b) => failureAt(plan, a.x, a.z) - failureAt(plan, b.x, b.z))[0];
    const roof = pieces.find((p) => p.role === "roof");
    for (const [part, lead] of [
      [wall, 0.47],
      [roof, 0.12],
    ]) {
      if (!part) continue;
      const release = plan.anchors.get(part.id).at - lead;
      plan.releases.push(
        { time: release - 0.86, part, crack: true },
        { time: release, part, crack: false },
      );
    }
  }
  plan.releases.sort((a, b) => a.time - b.time);
}
// Propagate the time a neighbour can still support an escape. Uneven rates produce
// fingers and bays rather than a geometric border. The last pair has equal priority.
export function planCollapse(map, mode, seed, finalDraw = hash(seed, 81201)) {
  if (map.mapKind !== "field") return null;
  const board = blankBoard(map),
    layout = islandLayout(map, board);
  const { centers, near, heights, start, parent, candidates } = layout;
  const end = candidates[Math.floor(hash(seed, 149) * candidates.length)];
  const spine = [end];
  while (spine.at(-1) !== start) spine.push(parent[spine.at(-1)]);
  spine.reverse();
  const pair = spine.slice(-2);
  const duration = WARNING_TIME + (mode === "expedition" ? 26 : 42);
  const lastFall = duration - 4.5,
    penultimate = lastFall - CRACK_LEAD - 2;
  const maxScore = 11,
    scores = new Float32Array(centers.length).fill(-10000);
  const queue = [];
  for (let n = 0; n < spine.length; n++) {
    const id = spine[n];
    scores[id] = maxScore - Math.max(0, spine.length - 2 - n) * 1.6;
    queue.push(id);
  }
  const costs = centers.map((p, i) => {
    const block = (Math.floor(p.x / 17) + 32) * 89 + Math.floor(p.z / 17) + 32;
    const grain = hash(seed, block + 259);
    return (
      0.8 +
      grain * 2.8 +
      hash(seed, i + 16173) * 1.65 +
      (heights[i] < 0.8 ? 2 : 0)
    );
  });
  const queued = new Uint8Array(centers.length);
  for (const i of queue) queued[i] = 1;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    queued[i] = 0;
    for (const j of near[i]) {
      const score = scores[i] - costs[j];
      if (score <= scores[j] + 0.001) continue;
      scores[j] = score;
      if (!queued[j]) {
        queued[j] = 1;
        queue.push(j);
      }
    }
  }
  let min = maxScore;
  for (let i = 0; i < scores.length; i++)
    if (heights[i] > -0.4) min = Math.min(min, scores[i]);
  const span = Math.max(1, maxScore - min);
  for (let i = 0; i < scores.length; i++) {
    // Quantized groups keep the room messages and GPU uploads small.
    const u = Math.min(1, Math.max(0, (scores[i] - min) / span));
    board.fails[i] = Math.round((5 + (penultimate - 5) * u ** 2.2) * 4) / 4;
  }
  // Early, small faults near the arrival area let players learn the warning in person.
  const protectedTiles = new Set(spine);
  const localPatches = [];
  for (let i = 0; i < centers.length; i++) {
    const p = centers[i],
      d = Math.hypot(p.x - map.SPAWN.x, p.z - map.SPAWN.z);
    if (d >= 10 && d <= 24 && heights[i] > 1 && !protectedTiles.has(i))
      localPatches.push(i);
  }
  localPatches.sort((a, b) => hash(seed, a + 66401) - hash(seed, b + 66401));
  for (const [n, i] of localPatches.slice(0, 3).entries())
    for (const j of [
      i,
      ...near[i].filter((j) => hash(seed, j + 3411) > 0.44),
    ]) {
      const p = centers[j];
      if (
        protectedTiles.has(j) ||
        Math.hypot(p.x - map.SPAWN.x, p.z - map.SPAWN.z) < 7
      )
        continue;
      board.fails[j] = Math.min(board.fails[j], 5.75 + n * 2.5);
    }
  const final = pair[finalDraw < 0.5 ? 0 : 1],
    other = pair.find((i) => i !== final);
  board.fails[other] = lastFall;
  board.fails[final] = STANDING;
  const byTime = new Map();
  for (let i = 0; i < board.fails.length; i++) {
    const time = board.fails[i];
    if (time === STANDING) continue;
    if (!byTime.has(time)) byTime.set(time, [time]);
    byTime.get(time).push(i);
  }
  board.groups = [...byTime.values()].sort((a, b) => a[0] - b[0]);
  board.duration = duration;
  board.centers = centers;
  board.finalPair = pair;
  board.open = layout.open;
  updateFootings(map, board);
  releaseSchedule(map, board);
  return board;
}
export function advanceCollapse(game, t) {
  const plan = game.groundPlan;
  game.collapse = { t: Math.min(t, plan.duration), duration: plan.duration };
  let n = game.groundNotices.length;
  while (
    n < plan.groups.length &&
    plan.groups[n][0] <= game.collapse.t + CRACK_LEAD + 1e-8
  )
    game.groundNotices.push(plan.groups[n++]);
}
// A joining player is shown the same history as everyone else, never unrevealed tiles.
export function visibleGround(map, state) {
  if (!state.collapse || map.mapKind !== "field" || !state.groundNotices)
    return null;
  const notices = state.groundNotices;
  let view = views.get(notices);
  if (!view) {
    view = blankBoard(map);
    views.set(notices, view);
    updateFootings(map, view);
  }
  if (view.revision !== notices.length) {
    for (let n = view.revision; n < notices.length; n++) {
      const group = notices[n];
      for (let k = 1; k < group.length; k++) view.fails[group[k]] = group[0];
    }
    view.revision = notices.length;
    updateFootings(map, view);
  }
  return view;
}
export function arrivalGround(game) {
  const plan = game.groundPlan,
    now = game.collapse.t;
  // A late arrival uses only currently visible ground conditions, just like teammates.
  const living = game.players.find(
    (p) =>
      p.alive &&
      p.space === "field" &&
      failureAt(plan, p.x, p.z) > now + CRACK_LEAD,
  );
  const origin = living || game.map.SPAWN;
  let best = null,
    dist = Infinity;
  for (let id = 0; id < plan.centers.length; id++) {
    if (!plan.open[id] || plan.fails[id] <= now + CRACK_LEAD) continue;
    const p = plan.centers[id],
      d = Math.hypot(p.x - origin.x, p.z - origin.z);
    if (d < dist) {
      best = p;
      dist = d;
    }
  }
  return best;
}
