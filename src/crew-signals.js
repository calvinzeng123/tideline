export const SIGNALS = Object.freeze({
  regroup: "到我这里集合",
  high: "这边能上高处",
  shelter: "这里可以躲避",
  danger: "避开这个位置",
});

const rooms = new WeakMap();

export function liveSignals(game, now = Date.now()) {
  const entries = rooms.get(game);
  if (!entries) return [];
  const signals = [];
  for (const [id, entry] of entries) {
    const player = game.players.find((p) => p.id === id);
    if (entry.until <= now || !player || entry.round !== game.round ||
        entry.space !== (player.space || game.mapKind) ||
        entry.seed !== (entry.space === "safe" ? game.safeSeed ?? game.seed : game.seed)) {
      entries.delete(id);
    } else {
      signals.push(entry);
    }
  }
  return signals;
}

export function emitSignal(game, id, kind, now = Date.now()) {
  if (!Object.hasOwn(SIGNALS, kind) || game.phase === "result") return false;
  const player = game.players.find((p) => p.id === id);
  if (!player?.alive) return false;
  if (!rooms.has(game)) rooms.set(game, new Map());
  const entries = rooms.get(game);
  liveSignals(game, now);
  if ((entries.get(id)?.at ?? -Infinity) + 2000 > now) return false;
  const space = player.space || game.mapKind;
  entries.set(id, {
    id, kind, space, round: game.round,
    seed: space === "safe" ? game.safeSeed ?? game.seed : game.seed,
    x: Math.round(player.x * 10) / 10, z: Math.round(player.z * 10) / 10,
    at: now, until: now + 6000,
  });
  return true;
}
