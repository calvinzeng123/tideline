import { flightContact } from "./flight.js";

// Two obstacle courses over open water, shared by the room, its bots, prediction and both views.
// Courses run toward -z: the start pad sits at z ≈ 0 and the finish far down the track.
//  · 竞速闯关 (race): fixed machines keep their own rhythm; first across the finish wins.
//  · 机关古堡 (castle): one player, the warden, places and springs traps from a tower; the rest
//    run the castle on three lives. The first runner home wins and wardens the next round.

export const RACE_ID = "course-race";
export const CASTLE_ID = "course-castle";
export const WALL_ID = "course-wall";
export const PLANK_ID = "course-plank";
export const COLOR_ID = "course-color";
export const HEX_ID = "course-hex";
export const HILL_ID = "course-hill";
export const TAG_ID = "course-tag";
export const COURSE_IDS = Object.freeze([RACE_ID, CASTLE_ID, WALL_ID, PLANK_ID, COLOR_ID, HEX_ID, HILL_ID, TAG_ID]);
export const isCourse = (id) => COURSE_IDS.includes(id);
// Arenas are survival rounds on one stage: no finish line, the last ones standing win.
export const isArena = (id) => [WALL_ID, PLANK_ID, COLOR_ID, HEX_ID, HILL_ID, TAG_ID].includes(id);
// How an arena is won: the last ones standing, the most points, or never being caught.
export const arenaKind = (id) => id === HILL_ID ? "score" : id === TAG_ID ? "tag" : isArena(id) ? "survive" : null;
// Modes where Q shoves the player in front.
export const shoves = (id) => id === HILL_ID;

export const COURSE_INFO = Object.freeze({
  [RACE_ID]: Object.freeze({
    id: RACE_ID, title: "竞速闯关", english: "OBSTACLE RACE", icon: "flag", art: "course-race",
    action: "冲过机关赛道，第一个到终点",
    line: "海上长赛道：跳石、扫杆、摆锤桥、活塞走廊、滚球坡、滑墙和冲压阵，掉进水里从检查点重来。",
    tip: "跳石和缺口要助跑起跳；摆锤桥看准锤头摆开再冲；活塞亮橙光就要伸出，快速横穿。掉水不出局，从最近的检查点继续。第一名冲线后，其余人还有 15 秒。",
    warning: 5, impact: 60,
  }),
  [CASTLE_ID]: Object.freeze({
    id: CASTLE_ID, title: "机关古堡", english: "TRAP CASTLE", icon: "castle", art: "course-castle",
    action: "一人操控机关，其余人闯过古堡",
    line: "一名操控者在塔楼上布置滚石、弹簧拳、翻板、地刺等机关并亲手触发，其余挑战者各有 3 条命，闯到王座即赢。",
    tip: "操控者：开局 35 秒先布置，点地面放机关，点已放好的机关触发，能量会慢慢回满。挑战者：机关触发前会闪光预警，看准时机冲过去；第一个到终点的人下一回合当操控者。",
    warning: 35, impact: 60,
  }),
  [WALL_ID]: Object.freeze({
    id: WALL_ID, title: "人形穿墙", english: "HOLE IN THE WALL", icon: "wall", art: "course-wall",
    action: "站进墙洞，别被墙推下水",
    line: "一面面挖了洞的墙从海上推过舞台：站进门洞、跳过窗洞，没对上就被推进海里。墙越来越快，洞越来越窄。",
    tip: "看地面的提示框：绿色是门洞，站进去别动；橙色是窗洞，墙到面前时起跳。在门洞里跳起来会撞到门楣。被推下台就出局，坚持到最后一面墙或成为最后一人即获胜。",
    warning: 5, impact: 60,
  }),
  [PLANK_ID]: Object.freeze({
    id: PLANK_ID, title: "伸缩独木桥", english: "PLANK BRIDGES", icon: "plank", art: "course-plank",
    action: "过独木桥换平台，别被收回的桥带下水",
    line: "九座石台立在海上，中间连着窄窄的独木桥。木桥会缩回石台再伸出来，石台也会轮流沉下水，最后只剩两座台和一座桥。",
    tip: "石台闪红两秒半后下沉，赶紧过桥去别的台；木桥闪黄就要缩回，桥上的人往桥根（缩进去的那头）跑。掉进海里就出局，最后留下的人获胜。",
    warning: 5, impact: 60,
  }),
  [COLOR_ID]: Object.freeze({
    id: COLOR_ID, title: "颜色站位", english: "COLOR RUSH", icon: "grid", art: "course-color",
    action: "看清颜色，站对地块",
    line: "霓虹舞台铺满彩色地块，大屏喊出一种颜色，倒数结束后其它颜色的地块全部落下。一轮比一轮快，安全的地块越来越少。",
    tip: "看大屏和屏幕上方的提示，倒数结束前站到那种颜色的地块上，别站在两块之间。掉下去就出局，坚持到最后的人获胜。",
    warning: 5, impact: 60,
  }),
  [HEX_ID]: Object.freeze({
    id: HEX_ID, title: "碎冰层层", english: "ICE LAYERS", icon: "hex", art: "course-hex",
    action: "冰块一踩就碎，别停下",
    line: "三层六边形浮冰叠在海上，每块冰被踩过不到一秒就碎裂落下。掉到下一层还能接着跑，掉进海里就出局。",
    tip: "一直移动，往没人踩过的冰上走；要碎的冰会先发白抖动。可以故意跳到下一层甩开别人。最后一个还站在冰上的人获胜。",
    warning: 5, impact: 60,
  }),
  [HILL_ID]: Object.freeze({
    id: HILL_ID, title: "抢占山头", english: "KING OF THE HILL", icon: "crown", art: "course-hill",
    action: "站进光圈得分，把别人推出去",
    line: "古庙山顶上有一个发光的圈，一个人独占时每秒得一分；几个人挤在圈里就平分这一分。光圈每 12 秒换个位置。",
    tip: "Q（手机上点「推」）把人推出光圈。光圈要移动前，新位置会先亮起虚线圈。掉下山会在山顶重生。时间到时分数最高的人获胜。",
    warning: 5, impact: 60,
  }),
  [TAG_ID]: Object.freeze({
    id: TAG_ID, title: "鲨鱼来了", english: "SHARK TAG", icon: "fin", art: "course-tag",
    action: "躲开鲨鱼，被碰到就变成鲨鱼",
    line: "集装箱码头里藏着一条鲨鱼：被它碰到的人也会变成鲨鱼。坚持到时间结束还没被抓的人获胜。",
    tip: "鲨鱼脚下有红圈、跑得比你快一点，开局 3 秒后才出发。绕着集装箱跑，跳上木箱和箱顶甩开它。掉进海里会在码头重生。",
    warning: 5, impact: 60,
  }),
});

const STEP_UP = 0.45, RADIUS = 0.36, HEIGHT = 1.74;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function rect(kind, cx, cz, w, d, top, extra = {}) {
  return { kind, x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, top, ...extra };
}
const span = (kind, x0, x1, z0, z1, top, extra = {}) => ({ kind, x0, x1, z0, z1, top, ...extra });

function raceLayout() {
  const T = 3;
  const blocks = [
    span("floor", -8, 8, -14, 6, T, { tone: "start" }),
    rect("pad", 2, -18.5, 4, 4, T), rect("pad", -2, -25, 4, 4, T),
    rect("pad", 2, -31.5, 4, 4, T), rect("pad", -2, -38, 4, 4, T),
    span("floor", -7, 7, -66, -42.5, T),
    span("bridge", -2, 2, -96, -66, T),
    span("floor", -6, 6, -136, -96, T),
    span("floor", -8, 8, -180, -139, T, { tone: "ramp" }),
    span("floor", -7, 7, -206, -180, T),
    span("floor", -6, 6, -234, -206, T),
    span("floor", -8, 8, -252, -234, T, { tone: "finish" }),
  ];
  const machines = [
    { type: "sweeper", x: 0, z: -51, length: 13, omega: 1.45, phase: 0.4, top: T },
    ...[-72, -80, -88].map((z, i) => ({ type: "hammer", x: 0, z, phase: i * 2.1, top: T })),
    ...[-102, -109, -116, -123].map((z, i) => ({ type: "piston", z, dir: i % 2 ? -1 : 1, wall: i % 2 ? 6.6 : -6.6, reach: 12, phase: i * 0.9, top: T })),
    { type: "balls", lanes: [-5, 0, 5], from: -180, to: -139, speed: 8.5, period: 3.1, r: 1.5, top: T },
    ...[-188, -198].map((z, i) => ({ type: "slider", z, amp: 4, period: 4.2, phase: i * Math.PI * 0.7, top: T })),
    { type: "press", cells: [-4, 0, 4].flatMap((x, ix) => [-211, -215.5, -220, -224.5, -229].map((z, iz) => ({ x, z, ix, iz }))), top: T },
  ];
  return {
    id: RACE_ID, name: "海上机关赛道", floorY: T, killY: 0.6, gateZ: -12.5, finishZ: -240,
    spawn: { x: 0, z: -3 }, lookAt: { x: 0, z: -40 },
    checkpoints: [{ x: 0, z: -60 }, { x: 0, z: -130 }, { x: 0, z: -204 }],
    path: [[0, -10], [2, -18.5], [-2, -25], [2, -31.5], [-2, -38], [0, -45], [0, -63], [0, -68], [0, -94],
      [0, -99], [0, -133], [0, -141], [0, -178], [0, -182], [0, -204], [0, -208], [0, -236], [0, -246]].map(([x, z]) => ({ x, z })),
    blocks, machines, tower: null,
    hints: [[-14, "跳石之间有缺口：助跑到边缘再起跳"], [-42, "扫杆贴地转过来，杆身靠近时跳起"], [-66, "摆锤桥：等锤头摆开再冲过去"],
      [-96, "活塞走廊：橙光亮起就要伸出，横穿过去"], [-139, "前方缺口跳过去，滚球迎面而来，躲到两球之间"], [-180, "滑墙左右移动，从绿灯缺口穿过"],
      [-206, "冲压阵：避开闪烁的格子，压头抬起再走"], [-234, "冲线！"]],
  };
}

function castleLayout() {
  const T = 4, W = T + 3.6;
  const wall = (x0, x1, z0, z1) => span("wall", x0, x1, z0, z1, W);
  const blocks = [
    span("floor", -7, 7, -12, 6, T, { tone: "court" }),
    wall(-8.5, -7, -13.5, 7.5), wall(7, 8.5, -13.5, 7.5), wall(-8.5, 8.5, 6, 7.5),
    wall(-8.5, -3.5, -13.5, -12), wall(3.5, 8.5, -13.5, -12),
    span("floor", -3.5, 3.5, -50, -12, T),
    wall(-5, -3.5, -50, -13.5), wall(3.5, 5, -50, -13.5),
    span("bridge", -2, 2, -74, -50, T),
    span("floor", -6, 6, -86, -74, T, { tone: "hall" }),
    rect("pad", 1.8, -90, 3.5, 3.5, T), rect("pad", -1.8, -96.5, 3.5, 3.5, T), rect("pad", 1.8, -103, 3.5, 3.5, T),
    span("floor", -9, 9, -150, -107.5, T, { tone: "hall" }),
    wall(-10.5, -9, -150, -107.5), wall(9, 10.5, -150, -107.5),
    ...[[-5, -118], [5, -118], [0, -129], [-5, -140], [5, -140]].map(([x, z]) => rect("pillar", x, z, 1.6, 1.6, W)),
    span("floor", -5, 5, -160, -150, T),
    span("floor", -1.6, 1.6, -196, -160, T, { tone: "ledge" }),
    wall(-3.1, -1.6, -196, -160),
    span("floor", -8, 8, -218, -196, T, { tone: "throne" }),
    wall(-9.5, 9.5, -219.5, -218), wall(-9.5, -8, -219.5, -200), wall(8, 9.5, -219.5, -200),
    span("tower", 13, 17, -104, -96, 16),
  ];
  return {
    id: CASTLE_ID, name: "机关古堡", floorY: T, killY: 1.4, gateZ: -11, finishZ: -210,
    spawn: { x: 0, z: -3 }, lookAt: { x: 0, z: -40 },
    checkpoints: [{ x: 0, z: -80 }, { x: 0, z: -155 }],
    path: [[0, -8], [0, -48], [0, -72], [0, -84], [1.8, -90], [-1.8, -96.5], [1.8, -103], [0, -110],
      [-2.5, -123], [-2.5, -135], [0, -148], [0, -158], [0, -194], [0, -213]].map(([x, z]) => ({ x, z })),
    blocks, machines: [], tower: { x: 15, y: 16, z: -100 },
    hints: [[-12, "长廊两侧是墙：留意地面闪光，机关会突然弹出"], [-50, "吊桥两侧没有护栏，小心被打下护城河"], [-86, "跳过石柱，别在柱子上停太久"],
      [-107, "大殿：绕开石柱，躲开操控者的机关"], [-160, "窄道一侧是深水，贴着墙走"], [-196, "冲向王座！"]],
  };
}

// ---- Hole in the wall: a square stage; walls rise from the sea ahead and sweep across it ----
export const WALL_DEPTH = 0.6, WALL_TOP = 4.4, DOOR_TOP = 2.4, SILL_TOP = 0.9, WINDOW_TOP = 3.6;
export const WALL_FROM = -36, WALL_TO = 14, STAGE_FRONT = -7, STAGE_BACK = 8, WALL_HALF = 8.5;
function wallLayout() {
  const T = 3;
  return {
    id: WALL_ID, name: "穿墙舞台", floorY: T, killY: 0.6, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 2 }, lookAt: { x: 0, z: -20 },
    checkpoints: [], path: [], machines: [], tower: null,
    blocks: [span("floor", -7, 7, STAGE_FRONT, STAGE_BACK, T, { tone: "stage" })],
    hints: [[Infinity, "看地面提示框：绿框站进去，橙框到时起跳"]],
  };
}
// ---- Plank bridges: nine stone pads joined by planks that slide in and out ----
export const PAD_AT = Object.freeze([-8, 0, 8]), PAD_SIZE = 3.2, PLANK_W = 1, PAD_WARN = 2.5, PLANK_WARN = 1.5, RETRACT = 1.4, SINK = 0.7, RISE = 1.2;
function plankLayout() {
  const T = 3, H = PAD_SIZE / 2;
  const pads = [], planks = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) pads.push({ i: pads.length, row, col, x: PAD_AT[col], z: PAD_AT[row] });
  for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) {
    const a = row * 3 + col, b = a + 1, z = PAD_AT[row];
    planks.push({ i: planks.length, a, b, axis: "x", from: PAD_AT[col] + H, to: PAD_AT[col + 1] - H, at: z });
  }
  for (let col = 0; col < 3; col++) for (let row = 0; row < 2; row++) {
    const a = row * 3 + col, b = a + 3, x = PAD_AT[col];
    planks.push({ i: planks.length, a, b, axis: "z", from: PAD_AT[row] + H, to: PAD_AT[row + 1] - H, at: x });
  }
  return {
    id: PLANK_ID, name: "独木桥海湾", floorY: T, killY: 0.6, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 0 }, lookAt: { x: 0, z: -14 }, checkpoints: [], path: [], machines: [], tower: null, pads, planks,
    blocks: [
      ...pads.map((q) => rect("pad", q.x, q.z, PAD_SIZE, PAD_SIZE, T, { pad: q.i, bottom: T - 0.6, tone: "stone" })),
      ...planks.map((k) => k.axis === "x"
        ? span("plank", k.from, k.to, k.at - PLANK_W / 2, k.at + PLANK_W / 2, T, { plank: k.i, bottom: T - 0.3 })
        : span("plank", k.at - PLANK_W / 2, k.at + PLANK_W / 2, k.from, k.to, T, { plank: k.i, bottom: T - 0.3 })),
    ],
    hints: [[Infinity, "红台要沉、黄桥要收：过桥换台，桥上往桥根跑"]],
  };
}
// A pad at time t: how far through its warning, whether it is gone, and how far down it sits (0..1).
export function padState(plan, i, t) {
  for (const e of plan?.sinks ?? []) {
    if (e.pad !== i || t < e.at - PAD_WARN || t >= e.back + RISE) continue;
    if (t < e.at) return { warn: 1 - (e.at - t) / PAD_WARN, gone: false, down: 0, at: e.at, back: e.back };
    const down = t < e.back ? Math.min(1, (t - e.at) / SINK) : 1 - (t - e.back) / RISE;
    return { warn: 0, gone: true, down, at: e.at, back: e.back };
  }
  return { warn: 0, gone: false, down: 0, at: null, back: null };
}
// Half the side of a pad's top at time t: the centre pad shrinks in the finale.
export function padHalf(plan, i, t) {
  const sh = plan?.shrink, H = PAD_SIZE / 2;
  if (i !== 4 || !sh || t <= sh.from) return H;
  return H - (H - sh.min) * Math.min(1, (t - sh.from) / (sh.to - sh.from));
}
// A plank at time t: how much of it reaches out from its anchor pad (0..1), and its warning.
export function plankState(plan, i, t) {
  for (const e of plan?.slides?.[i] ?? []) {
    if (t < e.at - PLANK_WARN || t >= e.back + RETRACT) continue;
    if (t < e.at) return { extent: 1, warn: 1 - (e.at - t) / PLANK_WARN, at: e.at, back: e.back };
    const extent = t < e.at + RETRACT ? 1 - (t - e.at) / RETRACT : t < e.back ? 0 : (t - e.back) / RETRACT;
    return { extent, warn: t < e.back ? 1 : 0, at: e.at, back: e.back };
  }
  return { extent: 1, warn: 0, at: null, back: null };
}
// The stretch of a plank that is out, along its axis.
export function plankSpan(L, plan, k, extent) {
  const len = k.to - k.from, home = plan?.anchor?.[k.i] ?? k.a;
  return home === k.a ? [k.from, k.from + extent * len] : [k.to - extent * len, k.to];
}
function plankFloor(L, course, x, z, feet) {
  const t = course?.t ?? 0, plan = course?.plan;
  for (const b of L.blocks) {
    if (b.top > feet + STEP_UP || !inside(b, x, z)) continue;
    if (b.pad != null) {
      const q = L.pads[b.pad], half = padHalf(plan, b.pad, t);
      if (!padState(plan, b.pad, t).gone && Math.abs(x - q.x) <= half && Math.abs(z - q.z) <= half) return b.top;
      continue;
    }
    const k = L.planks[b.plank], [lo, hi] = plankSpan(L, plan, k, plankState(plan, k.i, t).extent);
    const u = k.axis === "x" ? x : z;
    if (u >= lo && u <= hi) return b.top;
  }
  return -Infinity;
}

// ---- Color rush: an 8 x 8 floor of coloured tiles ----
export const COLORS = Object.freeze([
  { name: "红色", hex: "#ff4d5a" }, { name: "橙色", hex: "#ff9f1c" }, { name: "黄色", hex: "#ffe14d" },
  { name: "绿色", hex: "#3ddc84" }, { name: "蓝色", hex: "#3a86ff" }, { name: "紫色", hex: "#b15cff" },
]);
export const GRID = 8, CELL = 2;
function colorLayout() {
  const T = 3, H = GRID * CELL / 2;
  return {
    id: COLOR_ID, name: "霓虹舞台", floorY: T, killY: 0.6, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 0 }, lookAt: { x: 0, z: -14 }, checkpoints: [], path: [], machines: [], tower: null,
    blocks: [span("floor", -H, H, -H, H, T, { tone: "neon" })],
    hints: [[Infinity, "看大屏的颜色，倒数结束前站好"]],
  };
}
export function colorCell(x, z) {
  const H = GRID * CELL / 2, cx = Math.floor((x + H) / CELL), cz = Math.floor((z + H) / CELL);
  return cx < 0 || cz < 0 || cx >= GRID || cz >= GRID ? -1 : cz * GRID + cx;
}
export const cellCenter = (i) => ({ x: -GRID * CELL / 2 + (i % GRID + 0.5) * CELL, z: -GRID * CELL / 2 + (Math.floor(i / GRID) + 0.5) * CELL });
// ---- Ice layers: three stacked layers of hexagonal floes ----
export const HEX_SIZE = 1.15, HEX_RINGS = 6, HEX_TOPS = Object.freeze([12, 8, 4]), CRACK = 0.9;
function hexLayout() {
  const cells = [], index = new Map();
  for (let q = -HEX_RINGS; q <= HEX_RINGS; q++)
    for (let r = -HEX_RINGS; r <= HEX_RINGS; r++) {
      if (Math.abs(q + r) > HEX_RINGS) continue;
      index.set(q + "," + r, cells.length);
      cells.push({ i: cells.length, q, r, x: HEX_SIZE * 1.5 * q, z: HEX_SIZE * Math.sqrt(3) * (r + q / 2) });
    }
  const R = HEX_SIZE * (1.5 * HEX_RINGS + 1);
  return {
    id: HEX_ID, name: "层层浮冰", floorY: HEX_TOPS[0], killY: 1, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 0 }, lookAt: { x: 0, z: -14 }, checkpoints: [], path: [], machines: [], tower: null,
    cells, index, layers: HEX_TOPS,
    blocks: HEX_TOPS.map((top, layer) => span("disc", -R, R, -R, R, top, { r: R, cx: 0, cz: 0, bottom: top - 0.5, layer, tone: "ice" })),
    hints: [[Infinity, "一直移动，冰块被踩过半秒就会碎"]],
  };
}
export function hexCell(L, x, z) {
  const fq = x / (1.5 * HEX_SIZE), fr = z / (Math.sqrt(3) * HEX_SIZE) - fq / 2, fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr);
  const s = Math.round(fs), dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return L.index.get(q + "," + r) ?? -1;
}
// ---- King of the hill: a temple summit with a moving circle ----
export const HILL_SPOTS = Object.freeze([[0, 0], [-7.5, -7.5], [7.5, -7.5], [-7.5, 7.5], [7.5, 7.5], [0, -9.5], [-9.5, 0], [9.5, 0]]);
export const ZONE_R = 2.8, ZONE_EVERY = 12, ZONE_NOTICE = 3.5;
function hillLayout() {
  const T = 4, P = T + 4.6;
  const pillar = (x, z) => rect("pillar", x, z, 1.3, 1.3, P);
  return {
    id: HILL_ID, name: "古庙山顶", floorY: T, killY: 1, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 10 }, lookAt: { x: 0, z: -12 }, checkpoints: [], path: [], machines: [], tower: null,
    blocks: [
      span("floor", -13, 13, -13, 13, T, { tone: "court" }),
      rect("pad", 0, 0, 8, 8, T + 0.45, { tone: "step" }), rect("pad", 0, 0, 5.6, 5.6, T + 0.9, { tone: "dais" }),
      ...[[-4, -11], [4, -11], [-4, 11], [4, 11], [-11, -4], [-11, 4], [11, -4], [11, 4]].map(([x, z]) => pillar(x, z)),
      ...[[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]].map(([x, z]) => pillar(x, z)),
      rect("ruin", -7.5, -2.5, 3, 0.8, T + 1), rect("ruin", 7.5, 2.5, 3, 0.8, T + 1),
      rect("ruin", 2.5, -7.5, 0.8, 3, T + 1), rect("ruin", -2.5, 7.5, 0.8, 3, T + 1),
    ],
    hints: [[Infinity, "独占光圈得分，按 Q 把人推出去"]],
  };
}
// ---- Shark tag: a container yard on a pier ----
function tagLayout() {
  const T = 3, C = T + 2.6, C2 = T + 5.2;
  const box = (x, z, w, d, top = C, tone = 0) => rect("container", x, z, w, d, top, { tone });
  const crate = (x, z, top = T + 1) => rect("crate", x, z, 1.6, 1.6, top);
  return {
    id: TAG_ID, name: "集装箱码头", floorY: T, killY: 0.6, gateZ: null, finishZ: -Infinity, arena: true,
    spawn: { x: 0, z: 2 }, lookAt: { x: 0, z: -14 }, checkpoints: [], path: [], machines: [], tower: null,
    sharkSpawn: { x: 4.8, z: 15 },
    blocks: [
      span("floor", -17, 17, -17, 17, T, { tone: "pier" }),
      box(-10, -10, 7, 2.4, C, 0), box(10, -10, 7, 2.4, C, 1), box(-10, 10, 7, 2.4, C, 2), box(10, 10, 7, 2.4, C, 3),
      box(-4.5, -4, 2.4, 6, C, 1), box(4.5, 4, 2.4, 6, C, 0),
      box(-12.5, 1.5, 2.4, 6, C, 3), box(12.5, -1.5, 2.4, 6, C, 2),
      box(5.5, -6.5, 2.4, 5, C2, 2), box(-5.5, 6.5, 2.4, 5, C2, 3),
      box(0, -11.5, 6, 2.4, C, 0), box(0, 11.5, 6, 2.4, C, 1),
      crate(-1.8, 0), crate(1.8, 0, T + 2), crate(-8, -6.2), crate(8, 6.2), crate(-8, 6.4, T + 2), crate(8, -6.4, T + 2),
      crate(-14, -5), crate(14, 5), crate(3.3, -4.6, T + 2), crate(-3.3, 4.6, T + 2),
    ],
    hints: [[Infinity, "躲开鲨鱼，利用集装箱绕圈"]],
  };
}

const layouts = { [RACE_ID]: raceLayout(), [CASTLE_ID]: castleLayout(), [WALL_ID]: wallLayout(), [PLANK_ID]: plankLayout(),
  [COLOR_ID]: colorLayout(), [HEX_ID]: hexLayout(), [HILL_ID]: hillLayout(), [TAG_ID]: tagLayout() };
export const courseLayout = (id) => layouts[id] || null;

const inside = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 &&
  (b.r == null || Math.hypot(x - b.cx, z - b.cz) <= b.r);
export const walkable = (b) => b.kind === "floor" || b.kind === "pad" || b.kind === "bridge" || b.kind === "disc" || b.kind === "plank";

// The highest top of any block at (x, z): the terrain as a map sees it.
export function courseGround(L, x, z) {
  let top = -Infinity;
  for (const b of L.blocks) if (b.top > top && inside(b, x, z)) top = b.top;
  return top;
}
// The surface feet at `feet` can stand on, a step up included.
export function courseStatic(L, x, z, feet) {
  let top = -Infinity;
  for (const b of L.blocks) if (b.top > top && b.top <= feet + STEP_UP && inside(b, x, z)) top = b.top;
  return top;
}

// ---- Traps (castle) ----
export const TRAPS = Object.freeze([
  { id: "boulder", name: "滚石", icon: "●", cost: 30, warn: 0.6, run: 3.8, tip: "巨石从前方迎面滚来" },
  { id: "punch", name: "弹簧拳", icon: "✊", cost: 18, warn: 0.45, run: 1.2, tip: "墙里弹出铁拳，把人打飞" },
  { id: "pendulum", name: "摆锤", icon: "⚲", cost: 26, warn: 0.5, run: 6, tip: "头顶巨锤横扫 6 秒" },
  { id: "darts", name: "飞镖墙", icon: "➶", cost: 20, warn: 0.5, run: 1.3, tip: "一排低飞镖横穿，要跳过去" },
  { id: "trapdoor", name: "翻板", icon: "▤", cost: 24, warn: 0.5, run: 2.6, tip: "地板突然翻开掉下去" },
  { id: "spikes", name: "地刺", icon: "▲", cost: 22, warn: 0.55, run: 1.1, tip: "地面冒出尖刺，跳起来躲" },
  { id: "sweeper", name: "横扫棍", icon: "⟲", cost: 28, warn: 0.5, run: 6, tip: "低位旋转棍，跳过它" },
  { id: "anvil", name: "落锤", icon: "▼", cost: 22, warn: 0.8, run: 1.6, tip: "铁锤从天而降，看影子躲开" },
  { id: "fan", name: "大风扇", icon: "✣", cost: 20, warn: 0.5, run: 4, tip: "强风把人往一侧吹" },
  // The heavy one: a whole charge to set, a big bite to fire, a long rest after.
  { id: "dragon", name: "龙焰", icon: "♨", cost: 100, fire: 30, cooldown: 10, warn: 1.2, run: 3, tip: "石龙喷火烧满整段走廊，挡在里面直接掉一条命" },
]);
export const DRAGON_DEPTH = 7;
// The big pusher: a plate the width of the castle that sweeps from the throne back to the gate,
// carrying every runner it meets to the start. A whole charge, then a long rest.
export const PUSHER = Object.freeze({ cost: 100, warn: 2, speed: 17, rest: 20 });
export function pusherAt(course, L, t) {
  const at = course?.push;
  if (at == null || !L || L.finishZ === -Infinity) return null;
  const s = t - at;
  if (s < 0) return null;
  if (s < PUSHER.warn) return { warn: 1 - s / PUSHER.warn, z: L.finishZ + 1 };
  const z = L.finishZ + 1 + PUSHER.speed * (s - PUSHER.warn);
  return z > L.gateZ - 1.5 ? null : { warn: 0, z };
}
export const pusherReady = (course, t) => !(t < (course?.pushReady ?? 0));
// Whether a trap would catch someone now: the range ahead of a runner it is worth firing at.
export function trapWants(trap, runners) {
  return runners.some((p) => {
    const ahead = p.z - trap.z, wide = Math.abs(p.x - trap.cx) < trap.hw + 1;
    const [lo, hi] = trap.kind === "boulder" ? [3, 10] : trap.kind === "anvil" ? [2.6, 4.4]
      : trap.kind === "dragon" ? [-1, 5.5]
      : trap.kind === "pendulum" || trap.kind === "sweeper" ? [0.5, 4.5] : [1.6, 3.8];
    return wide && ahead > lo && ahead < hi;
  });
}
// What firing a trap costs, and how long it rests once it has run.
export const fireCost = (kind) => trapById[kind]?.fire ?? FIRE_COST;
export const trapRest = (kind) => trapById[kind]?.cooldown ?? COOLDOWN;
export const trapById = Object.fromEntries(TRAPS.map((t) => [t.id, t]));
export const ENERGY_MAX = 100;
export const FIRE_COST = 6;
export const MAX_TRAPS = 16;
const TRAP_SPACING = 4;
const COOLDOWN = 2.2;
// Areas a trap may not cover: the start pen, the checkpoints and the throne.
export function placeable(L, x, z) {
  if (!(z < L.gateZ - 4.5) || z < L.finishZ + 5) return null;
  if (L.checkpoints.some((c) => Math.abs(z - c.z) < 4.5)) return null;
  for (const b of L.blocks) if (walkable(b) && b.top === L.floorY && inside(b, x, z)) return b;
  return null;
}
// Validate and snap a placement. Returns the trap or a reason.
export function planTrap(course, L, kind, x, z) {
  const def = trapById[kind];
  if (!def || !Number.isFinite(x) || !Number.isFinite(z)) return "无效的机关";
  const b = placeable(L, x, z);
  if (!b) return "这里不能放机关";
  if (course.traps.length >= MAX_TRAPS) return "机关已经放满了";
  if (course.energy < def.cost) return "能量不足";
  const cx = (b.x0 + b.x1) / 2, hw = (b.x1 - b.x0) / 2;
  const sx = hw > 1.7 ? clamp(x, b.x0 + 1.6, b.x1 - 1.6) : cx;
  const sz = clamp(z, b.z0 + 1.6, b.z1 - 1.6);
  if (course.traps.some((t) => Math.hypot(t.x - sx, t.z - sz) < TRAP_SPACING)) return "离别的机关太近";
  return { id: ++course.trapSeq, kind, x: sx, z: sz, cx, hw, floor: b.top,
    side: sx >= cx ? 1 : -1, firedAt: null, readyAt: 0, auto: false };
}
export const trapReady = (trap, t) => t >= trap.readyAt;
export function trapLive(trap, t) {
  if (trap.firedAt == null) return null;
  const def = trapById[trap.kind], s = t - trap.firedAt;
  if (s < 0 || s > def.warn + def.run) return null;
  return { s, warn: def.warn, u: s - def.warn, def };
}

// ---- Frames: what moves, where it hits, and what lights up first ----
function stripe(f, key, x, z, w, d, level = 1, style = "amber", y = null) {
  f.warnings.push({ key, x, z, w, d, level, style, y });
}
function body(f, key, model, shape, x, y, z, dims, vx, vy, vz, opts = {}) {
  f.bodies.push({ key, model, shape, x, y, z, ...dims, vx, vy, vz, damage: 0, lift: 5.4, power: 1, active: true, ...opts });
}
const MACHINES = {
  sweeper(f, m, t) {
    const a = m.phase + t * m.omega;
    body(f, "sweep", "sweeper", "bar", m.x, m.top + 0.55, m.z, { length: m.length, r: 0.26 }, 0, 0, 0,
      { angle: a, omega: m.omega, lift: 5.5, power: 1.12, stun: 0.25 });
  },
  hammer(f, m, t) {
    const L = 6.5, py = m.top + 8, w = 1.9;
    const a = 1.05 * Math.sin(t * w + m.phase), da = 1.05 * w * Math.cos(t * w + m.phase);
    body(f, "hammer" + m.z, "hammer", "box", m.x + L * Math.sin(a), py - L * Math.cos(a), m.z, { w: 1.5, h: 1.7, d: 2.6 },
      L * Math.cos(a) * da, L * Math.sin(a) * da, 0, { pivot: [m.x, py, m.z], tilt: a, hitTilt: a, arm: L, lift: 5.5, power: 1.05, stun: 0.35 });
  },
  piston(f, m, t) {
    const period = 3.6, s = (t + m.phase) % period, i = Math.floor((t + m.phase) / period);
    const run = s < 1 ? 0 : s < 1.5 ? (s - 1) / 0.5 : s < 2.1 ? 1 : s < 3.2 ? 1 - (s - 2.1) / 1.1 : 0;
    const x = m.wall + m.dir * m.reach * run;
    if (s < 1) stripe(f, "pw" + m.z + "-" + i, 0, m.z, 12, 4, 1 - s * 0.4);
    body(f, "piston" + m.z + "-" + i, "piston", "box", x, m.top + 1.3, m.z, { w: 1.4, h: 2.6, d: 4 },
      s >= 1 && s < 1.5 ? m.dir * m.reach / 0.5 : s >= 2.1 && s < 3.2 ? -m.dir * m.reach / 1.1 : 0, 0, 0,
      { active: s >= 1 && s < 2.1, originX: m.wall, sign: m.dir, lift: 4.6, power: 1, stun: 0.3 });
  },
  balls(f, m, t) {
    const length = m.to - m.from;
    m.lanes.forEach((x, j) => {
      const local = t + j * m.period / m.lanes.length;
      for (let n = 0; n < 3; n++) {
        const cycleIndex = Math.floor(local / m.period) - n, s = local - (cycleIndex * m.period);
        if (cycleIndex < 0 || s * m.speed > length) continue;
        const z = m.from + s * m.speed;
        body(f, "ball" + j + "-" + cycleIndex, "ball", "sphere", x, m.top + m.r, z, { r: m.r }, 0, 0, m.speed,
          { spin: -s * m.speed / m.r, alongX: false, power: 1.1, lift: 5, stun: 0.3 });
      }
      const next = m.period - (local % m.period);
      if (next < 0.9) stripe(f, "bw" + j, x, m.from + 3, 3.2, 6, 1);
    });
  },
  slider(f, m, t) {
    const w = TAU / m.period, c = m.amp * Math.sin(t * w + m.phase), vc = m.amp * w * Math.cos(t * w + m.phase);
    for (const [j, off] of [[0, -4], [1, 4]])
      body(f, "slide" + m.z + "-" + j, "slider", "box", c + off, m.top + 1.25, m.z, { w: 5, h: 2.5, d: 1.2 }, vc, 0, 0,
        { lift: 3, power: 1.2, stun: 0.2 });
    stripe(f, "gap" + m.z, c, m.z + 1.4, 3, 0.8, 1, "mint");
  },
  press(f, m, t) {
    const period = 3.05, i = Math.floor(t / period), s = t % period, sequence = i % 3;
    for (const c of m.cells) {
      if ((c.ix + 2 * c.iz + 30) % 3 !== sequence) continue;
      const key = i + "-press-" + c.ix + "-" + c.iz;
      const drop = s < 1.3 ? 6 : s < 1.75 ? 6 * (1 - ((s - 1.3) / 0.45) ** 2) : s < 2.1 ? 0 : 6 * clamp((s - 2.1) / 0.8, 0, 1);
      stripe(f, key, c.x, c.z, 3.6, 3.6, s < 1.75 ? 1 : 0.35);
      body(f, key, "press", "box", c.x, m.top + 0.75 + drop, c.z, { w: 3.6, h: 1.5, d: 3.6 }, 0, s < 1.75 ? -13 : 0, 0,
        { active: s >= 1.3 && s < 2.1, radial: true, fallbackX: c.ix % 2 ? 1 : -1, lift: 6.5, stun: 0.3 });
    }
  },
};

const TRAP_FX = {
  boulder(f, trap, L, { u, warn, s }) {
    if (u < 0) { stripe(f, "tw" + trap.id, trap.x, trap.z - 2, 3.4, 10, 1); return; }
    const z = trap.z - 5 + 9.5 * u;
    body(f, "boulder" + trap.id, "boulder", "sphere", trap.x, trap.floor + 1.45, z, { r: 1.45 }, 0, 0, 9.5,
      { spin: -9.5 * u / 1.45, power: 1.15, lift: 5.5, stun: 0.6 });
  },
  punch(f, trap, L, { u }) {
    const from = trap.cx + trap.side * (trap.hw + 0.4), reach = trap.hw * 2 - 0.6;
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, trap.hw * 2, 1.8, 1); return; }
    const ext = u < 0.18 ? u / 0.18 : u < 0.55 ? 1 : u < 1.1 ? 1 - (u - 0.55) / 0.55 : 0;
    const x = from - trap.side * reach * ext;
    body(f, "punch" + trap.id, "punch", "box", x, trap.floor + 1.1, trap.z, { w: 1.1, h: 1.3, d: 1.6 },
      u < 0.18 ? -trap.side * reach / 0.18 : 0, 0, 0,
      { active: u < 0.55, originX: from, sign: -trap.side, power: 1.05, lift: 4.2, stun: 0.8 });
  },
  pendulum(f, trap, L, { u }) {
    const Larm = 5.6, py = trap.floor + 7;
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, trap.hw * 2, 2.6, 1); return; }
    const ramp = Math.min(1, u / 0.35), a = 1.15 * ramp * Math.sin(u * 2.7), da = 1.15 * 2.7 * Math.cos(u * 2.7) * ramp;
    body(f, "pendulum" + trap.id, "pendulum", "box", trap.cx + Larm * Math.sin(a), py - Larm * Math.cos(a), trap.z, { w: 1.4, h: 1.5, d: 2.4 },
      Larm * Math.cos(a) * da, Larm * Math.sin(a) * da, 0, { pivot: [trap.cx, py, trap.z], tilt: a, hitTilt: a, arm: Larm, power: 1.3, lift: 6.5, stun: 0.5 });
  },
  darts(f, trap, L, { u }) {
    const from = trap.cx + trap.side * (trap.hw + 0.3);
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, trap.hw * 2, 5.4, 1); return; }
    [-2.2, -1.1, 0, 1.1, 2.2].forEach((dz, j) => {
      const k = u - j * 0.06;
      if (k < 0) return;
      const x = from - trap.side * 24 * k;
      if (Math.abs(x - trap.cx) > trap.hw + 0.5) return;
      body(f, "dart" + trap.id + "-" + j, "dart", "box", x, trap.floor + 0.45, trap.z + dz, { w: 0.9, h: 0.22, d: 0.22 },
        -trap.side * 24, 0, 0, { power: 0.55, lift: 3.5, stun: 0.55 });
    });
  },
  trapdoor(f, trap, L, { u }) {
    if (u < 0) stripe(f, "tw" + trap.id, trap.x, trap.z, 3.2, 3.2, 1);
    else f.holes.push({ key: "hole" + trap.id, x: trap.x, z: trap.z, w: 3.2, d: 3.2, open: Math.min(1, u / 0.18) });
  },
  spikes(f, trap, L, { u, def }) {
    if (u < 0) { stripe(f, "tw" + trap.id, trap.x, trap.z, 3, 3, 1); return; }
    const rise = Math.min(1, u / 0.08) * Math.min(1, (def.run - u) / 0.15);
    body(f, "spikes" + trap.id, "spikes", "box", trap.x, trap.floor + 0.45 * rise, trap.z, { w: 3, h: 0.9 * rise, d: 3 }, 0, 6, 0,
      { active: rise > 0.6, lethal: "spikes", lift: 6, power: 0.5 });
  },
  sweeper(f, trap, L, { u }) {
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, trap.hw * 2, trap.hw * 2, 0.8); return; }
    const omega = 2.3, length = Math.max(6, trap.hw * 2 - 0.4);
    body(f, "sweep" + trap.id, "sweeper", "bar", trap.cx, trap.floor + 0.55, trap.z, { length, r: 0.24 }, 0, 0, 0,
      { angle: u * omega, omega, power: 1.1, lift: 5.5, stun: 0.35 });
  },
  anvil(f, trap, L, { u, warn, s }) {
    if (u < 0) { stripe(f, "tw" + trap.id, trap.x, trap.z, 2.6, 2.6, 0.4 + 0.6 * (s / warn), "shadow"); return; }
    const fall = u < 0.32 ? 1 - (u / 0.32) ** 2 : 0;
    const lift = u > 1.1 ? (u - 1.1) / 0.5 : 0;
    const y = trap.floor + 0.7 + 9 * fall + 9 * lift;
    body(f, "anvil" + trap.id, "anvil", "box", trap.x, y, trap.z, { w: 2.6, h: 1.4, d: 2.6 }, 0, u < 0.32 ? -28 : 0, 0,
      { active: u < 0.36, lethal: "anvil", radial: true, lift: 2, power: 0.6 });
  },
  dragon(f, trap, L, { u, s, warn, def }) {
    const w = trap.hw * 2;
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, w, DRAGON_DEPTH, 0.5 + 0.5 * (s / warn), "fire"); return; }
    // The jet crosses the corridor from the dragon's mouth in a third of a second, then holds.
    const reach = Math.min(1, u / 0.3), fade = Math.min(1, (def.run - u) / 0.3);
    body(f, "dragon" + trap.id, "flame", "box", trap.cx, trap.floor + 1.4, trap.z, { w, h: 2.8, d: DRAGON_DEPTH }, 0, 0, 0,
      { active: u > 0.12 && fade > 0.3, lethal: "fire", reach, fade, side: trap.side, power: 0.4, lift: 2.5 });
  },
  fan(f, trap, L, { u }) {
    const push = -trap.side;
    if (u < 0) { stripe(f, "tw" + trap.id, trap.cx, trap.z, trap.hw * 2, 6, 1); return; }
    const gain = Math.min(1, u / 0.4);
    f.zones.push({ key: "fan" + trap.id, x: trap.cx, z: trap.z, w: trap.hw * 2 + 6, d: 6, top: trap.floor + 3,
      ax: push * 17 * gain, az: 0, from: trap.cx + trap.side * (trap.hw + 0.6) });
  },
};

// Everything moving on the course at its clock `t`.
export function courseFrame(id, course, t) {
  const L = layouts[id];
  const f = { id, time: Number.isFinite(t) ? Math.max(0, t) : 0, bodies: [], warnings: [], zones: [], holes: [], wind: null, walls: [], tiles: [] };
  if (!L) return f;
  if (id === WALL_ID) wallFrame(f, course, L, f.time);
  if (id === PLANK_ID) {
    f.pads = L.pads.map((q) => ({ i: q.i, ...padState(course?.plan, q.i, f.time), half: padHalf(course?.plan, q.i, f.time) }));
    f.planks = L.planks.map((k) => ({ i: k.i, ...plankState(course?.plan, k.i, f.time), anchor: course?.plan?.anchor?.[k.i] ?? k.a }));
  }
  if (id === CASTLE_ID) f.pusher = pusherAt(course, L, f.time);
  if (id === COLOR_ID) f.board = colorBoard(course?.plan, f.time);
  if (id === HILL_ID) f.zone = hillZone(L, course?.plan, f.time);
  if (id === HEX_ID) for (const [key, at] of Object.entries(course?.cracked ?? {})) {
    const [layer, i] = key.split(":").map(Number), age = f.time - at;
    f.tiles.push({ key, layer, i, crack: Math.min(1, age / CRACK), fall: age >= CRACK ? age - CRACK : null });
  }
  for (const m of L.machines) MACHINES[m.type](f, m, f.time);
  for (const trap of course?.traps ?? []) {
    const live = trapLive(trap, f.time);
    if (live) TRAP_FX[trap.kind](f, trap, L, live);
  }
  return f;
}

// ---- Arena plans: made once a round from its seed, replayed by every client ----
function lcg(seed) {
  let x = (seed >>> 0) || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}
export const WAVES = 10;
export function planArena(id, seed, start) {
  const rand = lcg(seed);
  if (id === WALL_ID) {
    const waves = [];
    let at = start + 2;
    for (let n = 0; n < WAVES; n++) {
      const speed = Math.min(8, 4 + 0.45 * n);
      const width = Math.max(1.35, 2 - 0.07 * n);
      const count = n < 3 ? 2 : rand() < 0.5 ? 2 : 1;
      const holes = [];
      for (let tries = 0; holes.length < count && tries < 40; tries++) {
        const x = Math.round((-5.2 + rand() * 10.4) * 10) / 10;
        if (holes.some((h) => Math.abs(h.x - x) < 3.2)) continue;
        holes.push({ x, w: width, kind: n >= 2 && rand() < 0.45 ? "window" : "door" });
      }
      holes.sort((a, b) => a.x - b.x);
      waves.push({ n: n + 1, at: Math.round(at * 100) / 100, speed, holes });
      at += 26 / speed;
    }
    return { waves };
  }
  if (id === PLANK_ID) {
    // Corners go for good first, then three of the edges: the centre and one edge are left.
    // Meanwhile pads sink for a few seconds in turn, and planks slide in and out.
    const L = layouts[PLANK_ID], end = start + COURSE_INFO[PLANK_ID].impact;
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const corners = shuffle([0, 2, 6, 8]), edges = shuffle([1, 3, 5, 7]), keep = edges.pop();
    const gone = {};
    corners.forEach((q, k) => { gone[q] = start + 13 + 4 * k; });
    edges.forEach((q, k) => { gone[q] = start + 31 + 4.5 * k; });
    // The finale: the last edge goes, and the centre pad shrinks until someone falls.
    gone[keep] = end - 12;
    const shrink = { from: end - 10, to: end - 1, min: 0.3 };
    const r2 = (v) => Math.round(v * 100) / 100;
    const sinks = Object.entries(gone).map(([q, at]) => ({ pad: Number(q), at: r2(at), back: Infinity }));
    // A pad and its neighbours never warn or sink together, so there is always a pad to cross to.
    const near = (q, n) => q === n || L.planks.some((k) => (k.a === q && k.b === n) || (k.b === q && k.a === n));
    const window = (e) => e.back === Infinity ? [e.at - PAD_WARN - 0.5, e.at + 1.5] : [e.at - PAD_WARN, e.back + RISE];
    const busy = (q, a, b) => sinks.some((e) => { const [x, y] = window(e); return near(q, e.pad) && a < y + 0.3 && b > x - 0.3; });
    let last = -1;
    for (let at = start + 5; at < end - 3;) {
      const live = L.pads.map((q) => q.i).filter((q) => (gone[q] ?? Infinity) > at + 6);
      if (live.length < 2) { at += 1; continue; }
      const dur = Math.max(3, 4.6 - 0.04 * (at - start));
      const count = live.length >= 6 && at > start + 8 ? 2 : 1;
      let made = 0;
      for (const q of shuffle(live.filter((q) => q !== last))) {
        if (made >= count || busy(q, at - PAD_WARN, at + dur + RISE)) continue;
        sinks.push({ pad: q, at: r2(at), back: r2(at + dur) });
        last = q;
        made++;
      }
      at += made ? dur + RISE + PAD_WARN + 0.4 : 1;
    }
    sinks.sort((a, b) => a.at - b.at);
    // A plank is anchored in the pad that lasts longer, and goes with the other one.
    const life = (q) => gone[q] ?? Infinity;
    const anchor = L.planks.map((k) => (life(k.a) > life(k.b) || (life(k.a) === life(k.b) && rand() < 0.5) ? k.a : k.b));
    // Never slide a plank while either of its pads is warning or under water: that is the way out.
    const clash = (k, a, b) => sinks.some((e) => (e.pad === k.a || e.pad === k.b) && e.back !== Infinity && a < e.back + RISE && b > e.at - PAD_WARN - 0.5);
    const slides = L.planks.map((k) => {
      const out = [], stop = Math.min(life(k.a), life(k.b));
      for (let at = start + 2 + rand() * 5; at < Math.min(stop, end) - 2;) {
        const back = at + RETRACT + 2.2 + rand() * 2.6;
        if (back + RETRACT > stop - 1 || clash(k, at - PLANK_WARN, back + RETRACT)) { at += 1.5; continue; }
        out.push({ at: r2(at), back: r2(back) });
        at = back + RETRACT + Math.max(2.5, 6 - 0.08 * (at - start)) + rand() * 3;
      }
      if (Number.isFinite(stop)) out.push({ at: r2(stop + 0.3), back: Infinity });
      return out;
    });
    return { sinks, slides, anchor, keep, shrink };
  }
  if (id === COLOR_ID) {
    const rounds = [];
    let at = start + 1.5;
    for (let k = 0; k < 20; k++) {
      const show = Math.max(1.6, 3.8 - 0.24 * k), drop = 2.2, rest = 1;
      const used = Math.min(COLORS.length, 3 + Math.floor(k / 2)), safe = Math.floor(rand() * used);
      const cells = Array.from({ length: GRID * GRID }, () => Math.floor(rand() * used));
      const want = Math.max(3, Math.round(12 - k * 0.9));
      const order = cells.map((_, i) => i).sort(() => rand() - 0.5);
      let count = cells.filter((c) => c === safe).length;
      for (const i of order) {
        if (count < want && cells[i] !== safe) { cells[i] = safe; count++; }
        else if (count > want + 3 && cells[i] === safe) { cells[i] = (safe + 1 + Math.floor(rand() * (used - 1))) % used; count--; }
      }
      rounds.push({ k: k + 1, at: Math.round(at * 100) / 100, show: Math.round(show * 100) / 100, drop, rest, safe, cells: cells.join("") });
      at += show + drop + rest;
    }
    return { rounds };
  }
  if (id === HILL_ID) {
    const zones = [{ at: start, spot: 0 }];
    for (let at = start + ZONE_EVERY; at < start + 120; at += ZONE_EVERY) {
      let spot = Math.floor(rand() * HILL_SPOTS.length);
      if (spot === zones.at(-1).spot) spot = (spot + 1 + Math.floor(rand() * (HILL_SPOTS.length - 1))) % HILL_SPOTS.length;
      zones.push({ at, spot });
    }
    return { zones };
  }
  if (id === TAG_ID) return { pick: rand() };
  return {};
}
// Where a wall of wave `w` stands at time t, or null before it rises / after it has gone.
export function wallAt(w, t) {
  if (t < w.at) return null;
  const z = WALL_FROM + w.speed * (t - w.at);
  return z > WALL_TO ? null : z;
}
// The solid parts of a wall, as x/y spans over the floor (y relative to the floor).
export function wallPieces(w) {
  const pieces = [];
  let x = -WALL_HALF;
  for (const h of w.holes) {
    const a = h.x - h.w / 2, b = h.x + h.w / 2;
    pieces.push({ x0: x, x1: a, y0: -3, y1: WALL_TOP });
    if (h.kind === "door") pieces.push({ x0: a, x1: b, y0: DOOR_TOP, y1: WALL_TOP });
    else pieces.push({ x0: a, x1: b, y0: -3, y1: SILL_TOP }, { x0: a, x1: b, y0: WINDOW_TOP, y1: WALL_TOP });
    x = b;
  }
  pieces.push({ x0: x, x1: WALL_HALF, y0: -3, y1: WALL_TOP });
  return pieces;
}
function wallFrame(f, course, L, t) {
  for (const w of course?.plan?.waves ?? []) {
    const z = wallAt(w, t);
    if (z == null) continue;
    f.walls.push({ key: "wall" + w.n, n: w.n, z, speed: w.speed, holes: w.holes, rise: Math.min(1, (t - w.at) / 1.4) });
    // The holes show on the stage floor while the wall is on its way.
    if (z < STAGE_BACK - 1)
      for (const h of w.holes) stripe(f, "hole" + w.n + "-" + h.x, h.x, clamp(z + 6, STAGE_FRONT + 1.2, STAGE_BACK - 1.2), h.w - 0.1, 1.6,
        clamp((z - WALL_FROM) / 8, 0.25, 1), h.kind === "door" ? "mint" : "amber");
  }
}
// Color rush: which round is on, its colours, and what the board says.
export function colorBoard(plan, t) {
  const rounds = plan?.rounds;
  if (!rounds?.length) return null;
  const r = rounds.find((q) => t < q.at + q.show + q.drop + q.rest) ?? null;
  if (!r) return { round: null, phase: "done", left: 0, cells: rounds.at(-1).cells, safe: null };
  if (t < r.at) return { round: r.k, phase: "idle", left: r.at - t, cells: r.cells, safe: null };
  const u = t - r.at;
  const phase = u < r.show ? "show" : u < r.show + r.drop ? "drop" : "rest";
  const left = phase === "show" ? r.show - u : phase === "drop" ? r.show + r.drop - u : r.show + r.drop + r.rest - u;
  return { round: r.k, phase, left, cells: r.cells, safe: r.safe, show: r.show };
}
// King of the hill: the circle now, and where it goes next once that is announced.
export function hillZone(L, plan, t) {
  const zones = plan?.zones;
  if (!zones?.length || t < zones[0].at) return null;
  let k = 0;
  while (k + 1 < zones.length && zones[k + 1].at <= t) k++;
  const spot = (n) => { const [x, z] = HILL_SPOTS[n]; return { x, z, y: courseGround(L, x, z) }; };
  const next = zones[k + 1] && zones[k + 1].at - t <= ZONE_NOTICE ? spot(zones[k + 1].spot) : null;
  return { ...spot(zones[k].spot), r: ZONE_R, next, left: zones[k + 1] ? zones[k + 1].at - t : 0 };
}
export function inZone(zone, p) {
  return !!zone && Math.hypot(p.x - zone.x, p.z - zone.z) <= zone.r && p.y > zone.y - 0.6 && p.y < zone.y + 2.2;
}
// Ice layers: the floe a player stands on, as a key "layer:cell".
export function hexKey(L, x, z, y) {
  const layer = L.layers.findIndex((top) => Math.abs(y - top) < 0.05);
  if (layer < 0) return null;
  const i = hexCell(L, x, z);
  return i < 0 ? null : layer + ":" + i;
}
// A wall meets a player: shove them along with it (or back, if they are behind it).
export const ARENA_RADIUS = RADIUS, ARENA_HEIGHT = HEIGHT;
export function wallPush(course, L, t, p) {
  let pushed = false;
  for (const w of course?.plan?.waves ?? []) {
    const z = wallAt(w, t);
    if (z == null || Math.abs(p.z - z) >= WALL_DEPTH / 2 + RADIUS) continue;
    const feet = p.y - L.floorY;
    const hit = wallPieces(w).some((q) => p.x + RADIUS > q.x0 && p.x - RADIUS < q.x1 && feet < q.y1 && feet + HEIGHT > q.y0);
    if (!hit) continue;
    p.z = p.z >= z ? z + WALL_DEPTH / 2 + RADIUS + 0.001 : z - WALL_DEPTH / 2 - RADIUS - 0.001;
    pushed = true;
  }
  return pushed;
}

// One hit (or a push from a fan) on a runner's capsule, with the extras of a course.
export function courseContact(frame, p) {
  const hit = flightContact(frame, p);
  if (hit) {
    const b = frame.bodies.find((q) => q.key === hit.key);
    if (b?.stun) hit.stun = b.stun;
    if (b?.lethal) hit.lethal = b.lethal;
    // Every hit hurts: three castle traps cost a life, five race obstacles send you back a checkpoint.
    hit.damage = frame.id === CASTLE_ID ? 34 : 20;
    return hit;
  }
  for (const z of frame.zones) {
    if (Math.abs(p.x - z.x) > z.w / 2 || Math.abs(p.z - z.z) > z.d / 2 || p.y > z.top) continue;
    const gain = p.grounded === false ? 1.3 : 1;
    return { key: z.key, vx: z.ax * gain, vy: 0, vz: z.az * gain, damage: 0, continuous: true };
  }
  return null;
}

// The open trapdoors: their floor is gone.
function holeAt(course, t, x, z) {
  for (const trap of course?.traps ?? []) {
    if (trap.kind !== "trapdoor") continue;
    const live = trapLive(trap, t);
    if (live && live.u >= 0 && Math.abs(x - trap.x) < 1.6 && Math.abs(z - trap.z) < 1.6) return true;
  }
  return false;
}
// What the feet can stand on at (x, z) this moment, trapdoors included.
export function courseFloor(game, x, z, feet) {
  const L = layouts[game.flight];
  const top = courseStatic(L, x, z, feet);
  if (top === L.floorY && game.course?.traps?.length && holeAt(game.course, game.course.t, x, z)) return -Infinity;
  if (game.flight === PLANK_ID) return plankFloor(L, game.course, x, z, feet);
  if (top === L.floorY && game.flight === COLOR_ID) {
    const b = colorBoard(game.course?.plan, game.course?.t ?? 0), i = colorCell(x, z);
    if (b?.phase === "drop" && i >= 0 && Number(b.cells[i]) !== b.safe) return -Infinity;
  }
  if (game.flight === HEX_ID) return hexFloor(L, game.course, x, z, feet);
  return top;
}

// The highest floe at or below the feet that is still there.
export function hexFloor(L, course, x, z, feet) {
  const i = hexCell(L, x, z), t = course?.t ?? 0;
  if (i < 0) return -Infinity;
  for (let layer = 0; layer < L.layers.length; layer++) {
    const top = L.layers[layer];
    if (top > feet + STEP_UP) continue;
    const at = course?.cracked?.[layer + ":" + i];
    if (at != null && t >= at + CRACK) continue;
    return top;
  }
  return -Infinity;
}
const gateShut = (game, p) => game.phase !== "impact" && game.course?.warden !== p.id;
// Walls, pillars, platform sides and the start gate. Slides along what it meets.
export function courseConstrain(game, p, nx, nz) {
  const L = layouts[game.flight];
  const shut = L.gateZ != null && gateShut(game, p) && p.z >= L.gateZ;
  const blocked = (x, z) => {
    if (shut && z < L.gateZ + RADIUS) return true;
    for (const b of L.blocks)
      if (b.top > p.y + STEP_UP && (b.bottom ?? -Infinity) < p.y + HEIGHT &&
          x > b.x0 - RADIUS && x < b.x1 + RADIUS && z > b.z0 - RADIUS && z < b.z1 + RADIUS) return true;
    return false;
  };
  if (!blocked(nx, nz)) { p.x = nx; p.z = nz; return; }
  if (!blocked(nx, p.z)) { p.x = nx; p.vz = 0; p.driftZ = 0; return; }
  if (!blocked(p.x, nz)) { p.z = nz; p.vx = 0; p.driftX = 0; return; }
  p.vx = p.vz = 0;
  p.driftX = p.driftZ = 0;
}

// How far down the course a point is, in metres from the start (for ranks and bots).
export function courseProgress(L, x, z) {
  return Math.max(0, L.spawn.z - z);
}

export function createCourseMap(id, seed = 0) {
  const L = layouts[id];
  const empty = Object.freeze([]), none = () => null;
  const ground = (x, z) => courseGround(L, x, z);
  return {
    seed, id, name: L.name, radius: 300, mapKind: "field", course: true,
    SPAWN: L.spawn, lookAt: L.lookAt, spawnYaw: 0,
    groundHeight: ground, walkHeight: (x, z, feet = Infinity) => courseStatic(L, x, z, feet),
    nearbyObstacles: () => empty, obstacles: empty, buildings: empty, doors: empty,
    roofHeight: none, ceilingHeight: none, nearestDoor: none, buildingAt: none, protectedAt: () => false,
  };
}

// ---- The warden's brain: bots and the empty tower both play it ----
// Returns one action: {place:[kind,x,z]} or {fire:trapId} or null.
export function wardenMove(game, random = Math.random) {
  const c = game.course, L = layouts[game.flight];
  if (!c || !L) return null;
  const runners = game.players.filter((p) => c.runners[p.id] && !c.runners[p.id].out && c.runners[p.id].finishedAt == null && p.space === "field");
  const lead = runners.reduce((m, p) => Math.min(m, p.z), 0);
  if (game.phase === "impact") {
    for (const trap of c.traps) {
      if (trap.auto || !trapReady(trap, c.t) || c.energy < fireCost(trap.kind)) continue;
      if (trapWants(trap, runners) && random() < 0.55) return { fire: trap.id };
    }
    // Save a full charge for the pusher once someone is past halfway.
    const half = (L.gateZ + L.finishZ) / 2;
    if (c.energy >= PUSHER.cost && pusherReady(c, c.t) && runners.some((p) => p.z < half) && random() < 0.02) return { push: true };
  }
  const budget = game.phase === "impact" ? 70 : 0;
  if (c.traps.length < 11 && c.energy > budget + 22 && random() < (game.phase === "impact" ? 0.08 : 0.35)) {
    const from = game.phase === "impact" ? lead - 14 : L.gateZ - 6;
    for (let tries = 0; tries < 8; tries++) {
      const z = from - random() * (game.phase === "impact" ? 50 : (L.gateZ - L.finishZ));
      const xs = L.blocks.filter((b) => walkable(b) && z >= b.z0 && z <= b.z1);
      if (!xs.length) continue;
      const b = xs[Math.floor(random() * xs.length)];
      const x = b.x0 + random() * (b.x1 - b.x0);
      const affordable = TRAPS.filter((t) => t.cost <= c.energy);
      if (!affordable.length) return null;
      const kind = affordable[Math.floor(random() * affordable.length)].id;
      const plan = planTrap({ ...c, traps: c.traps, trapSeq: c.trapSeq }, L, kind, x, z);
      if (typeof plan === "object") return { place: [kind, x, z] };
    }
  }
  return null;
}

// The stretch of course ahead of z, in words.
export function courseHint(L, z) {
  let text = "";
  for (const [from, line] of L.hints) if (z <= from) text = line;
  return text || L.hints[0][1];
}
