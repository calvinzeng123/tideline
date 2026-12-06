// Items bought in the shop. A player carries one kind at a time and fires one per press of
// the item key while any are left, with a short cooldown between uses. Durations are seconds; the room applies every effect.
export const ITEMS = Object.freeze([
  { id: "shield", name: "护盾", cat: "保命", price: 40, icon: "◎", blurb: "挡下一次致命伤害，本回合有效" },
  { id: "lifebuoy", name: "救生圈", cat: "保命", price: 30, duration: 25, icon: "○", blurb: "25 秒内在水里不掉体力，浮得更高" },
  { id: "helmet", name: "钢盔", cat: "保命", price: 35, duration: 20, icon: "▲", blurb: "20 秒内受到的伤害减少六成" },
  { id: "spring", name: "弹簧鞋", cat: "行动", price: 20, duration: 15, icon: "⇡", blurb: "15 秒内跳得更高" },
  { id: "dash", name: "冲刺靴", cat: "行动", price: 20, duration: 6, icon: "»", blurb: "6 秒内跑得快六成" },
  { id: "glider", name: "滑翔伞", cat: "行动", price: 25, duration: 15, icon: "⌒", blurb: "15 秒内从高处慢慢飘落，不会摔伤" },
  { id: "grapple", name: "钩爪", cat: "行动", price: 25, icon: "↗", blurb: "把自己往前上方猛拉一段" },
  { id: "banana", name: "香蕉皮", cat: "恶作剧", price: 15, icon: "◗", blurb: "丢在身后，别人踩到会滑倒" },
  { id: "glue", name: "粘胶地雷", cat: "恶作剧", price: 15, duration: 12, icon: "◍", blurb: "铺开一滩粘胶，12 秒内让经过的人变慢" },
  { id: "smoke", name: "烟雾弹", cat: "恶作剧", price: 10, duration: 12, icon: "☁", blurb: "放出一团浓烟，挡住大家的视线" },
  { id: "boxing", name: "弹开拳套", cat: "恶作剧", price: 20, icon: "✊", blurb: "把身边的人一拳推开" },
  { id: "giant", name: "变大药水", cat: "好玩", price: 15, duration: 15, icon: "⬆", blurb: "15 秒内变大一半，跳得更高" },
  { id: "tiny", name: "变小药水", cat: "好玩", price: 15, duration: 15, icon: "⬇", blurb: "15 秒内缩小，跑得更快" },
  { id: "antigrav", name: "反重力", cat: "好玩", price: 20, duration: 10, icon: "◌", blurb: "10 秒内重力只剩三分之一" },
  { id: "firework", name: "烟花", cat: "好玩", price: 5, icon: "✸", blurb: "在头顶放一朵烟花" },
  { id: "horn", name: "喇叭", cat: "好玩", price: 5, icon: "♪", blurb: "按一下，全场都听得到" },
]);
export const itemById = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const ITEM_COOLDOWN = 4;
export const validItem = (id) => (id && Object.hasOwn(itemById, id) ? id : null);

const effect = (p, id) => (p.effects?.[id] || 0) > 0;

export function speedFactor(p, game) {
  let f = 1;
  if (effect(p, "dash")) f *= 1.6;
  if (effect(p, "tiny")) f *= 1.15;
  if (effect(p, "giant")) f *= 1.08;
  for (const t of game.traps ?? [])
    if (t.kind === "glue" && t.owner !== p.id && Math.hypot(p.x - t.x, p.z - t.z) < t.r) f *= 0.42;
  return f;
}
export const jumpFactor = (p) => (effect(p, "spring") ? 1.6 : 1) * (effect(p, "giant") ? 1.2 : 1);
export const gravityFactor = (p) => (effect(p, "antigrav") ? 0.34 : 1);
export const glides = (p) => effect(p, "glider");
export const softLanding = (p) => effect(p, "glider") || effect(p, "grapple");
export const floats = (p) => effect(p, "lifebuoy");
export const damageFactor = (p) => (effect(p, "helmet") ? 0.4 : 1);

let serial = 0;
function event(game, kind, p, extra = {}) {
  game.itemEvents ??= [];
  game.itemEvents.push({ id: ++serial, kind, owner: p.id, x: round(p.x), y: round(p.y), z: round(p.z), clock: round(game.elapsed), phase: game.phase, ...extra });
  if (game.itemEvents.length > 24) game.itemEvents.splice(0, game.itemEvents.length - 24);
}
const round = (v) => Math.round(v * 100) / 100;

export function useItem(game, p) {
  const id = validItem(p.item);
  if (!id || !(p.itemStock > 0) || p.itemCd > 0 || !p.alive || p.spectating || p.space === "safe") return false;
  if (game.phase !== "impact" && game.phase !== "warning") return false;
  p.itemStock--;
  p.itemUses = (p.itemUses || 0) + 1;
  p.itemCd = ITEM_COOLDOWN;
  p.itemUsed = p.itemStock <= 0;
  const def = itemById[id];
  p.effects ??= {};
  if (def.duration) p.effects[id] = def.duration;
  const fx = Math.sin(p.yaw ?? 0),
    fz = Math.cos(p.yaw ?? 0);
  game.traps ??= [];
  if (id === "shield") p.shield = true;
  if (id === "grapple") {
    p.vx += fx * 13;
    p.vz += fz * 13;
    p.vy = Math.max(p.vy, 8.5);
    p.grounded = false;
    p.effects.grapple = 2.5;
  }
  if (id === "banana") game.traps.push({ id: ++serial, kind: "banana", owner: p.id, x: round(p.x - fx * 1.3), z: round(p.z - fz * 1.3), y: round(p.y), r: 0.9, ttl: 45 });
  if (id === "glue") game.traps.push({ id: ++serial, kind: "glue", owner: p.id, x: round(p.x), z: round(p.z), y: round(p.y), r: 2.6, ttl: def.duration });
  if (id === "smoke") game.traps.push({ id: ++serial, kind: "smoke", owner: p.id, x: round(p.x), z: round(p.z), y: round(p.y), r: 6, ttl: def.duration });
  if (id === "boxing")
    for (const q of game.players) {
      if (q === p || !q.alive || q.spectating || q.space !== p.space) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > 3.6) continue;
      q.vx += (dx / (d || 1)) * 12;
      q.vz += (dz / (d || 1)) * 12;
      q.vy = Math.max(q.vy, 4);
      q.grounded = false;
      q.stun = Math.max(q.stun || 0, 0.6);
    }
  event(game, id, p);
  return true;
}

// Timers and traps, once per simulation step.
export function stepItems(game, dt) {
  for (const p of game.players) if (p.itemCd > 0) p.itemCd = Math.max(0, p.itemCd - dt);
  for (const p of game.players)
    if (p.effects)
      for (const k of Object.keys(p.effects)) {
        p.effects[k] = Math.max(0, p.effects[k] - dt);
        if (!p.effects[k]) delete p.effects[k];
      }
  if (!game.traps?.length) return;
  for (const t of game.traps) t.ttl -= dt;
  for (const t of game.traps) {
    if (t.kind !== "banana" || t.ttl <= 0) continue;
    for (const q of game.players) {
      if (q.id === t.owner || !q.alive || q.spectating || q.space === "safe" || q.grounded === false) continue;
      if (Math.hypot(q.x - t.x, q.z - t.z) > t.r) continue;
      const v = Math.hypot(q.vx, q.vz) || 1;
      q.vx = (q.vx / v) * 9;
      q.vz = (q.vz / v) * 9;
      q.vy = 3.2;
      q.grounded = false;
      q.stun = 1.2;
      t.ttl = 0;
      event(game, "slip", q);
      break;
    }
  }
  game.traps = game.traps.filter((t) => t.ttl > 0);
}

export function resetItems(game) {
  game.traps = [];
  game.itemEvents = [];
  for (const p of game.players) {
    p.itemCd = 0;
    p.itemUsed = !(p.itemStock > 0);
    p.effects = {};
    p.shield = false;
    p.stun = 0;
  }
}
