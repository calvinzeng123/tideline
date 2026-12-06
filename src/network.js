import {
  STEP,
  addPlayer,
  newGame,
  startRound,
  startFieldPractice,
  setMode,setDoubleHazards,setLoadout,
  operateDoor, toggleCabinHold,
  stepGame,
  placeTrap,
  fireTrap,
  firePusher,
} from "./sim.js";
import { normalizeInput } from "./room.js";
import { emitSignal, liveSignals } from "./crew-signals.js";
import { addSoloBots, createBotController, setBotCount } from "./bots.js";
import { CASTLE_ID, HILL_ID, TAG_ID } from "./course.js";

function soloSession({ name, onState, practice, practiceForm, bots = false, botCount = bots ? 3 : 0, loadout }) {
  const id = "solo";
  // The castle wants a warden and rivals: a lone player gets three bots.
  if ([CASTLE_ID, HILL_ID, TAG_ID].includes(practice) && botCount < 2) botCount = 3;
  const state = newGame("");
  const inputs = new Map();
  addPlayer(state, id, name);
  setLoadout(state, id, loadout);
  addSoloBots(state, botCount);
  const driveCrew = createBotController(state);
  if (practice) startFieldPractice(state, id, practice, practiceForm);
  let previous = performance.now(),
    accumulator = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    accumulator += Math.min(0.2, (now - previous) / 1000);
    previous = now;
    while (accumulator >= STEP) {
      if (state.players.some((p) => p.isBot)) driveCrew(inputs);
      stepGame(state, inputs);
      accumulator -= STEP;
    }
    state.signals = liveSignals(state);
    onState?.(state);
  }, 33);
  return {
    id,
    state,
    code: "",
    practice,
    practiceForm,
    get bots() { return state.players.some((p) => p.isBot); },
    get botCount() { return state.players.filter((p) => p.isBot).length; },
    setBots(count) { const n = setBotCount(state, id, count); if (n !== false) onState?.(state); return n; },
    hostId: id,
    rtt: 0,
    signal(kind) { return emitSignal(state, id, kind); },
    start() {
      inputs.clear();
      startRound(state, id);
      onState?.(state);
    },
    setDoubleHazards(enabled){const changed=setDoubleHazards(state,id,enabled);if(changed)onState?.(state);return changed;},
    setMode(mode) {
      const changed = setMode(state, id, mode);
      if (changed) onState?.(state);
      return changed;
    },
    cabinHold(held) { return toggleCabinHold(state,id,held); },
    placeTrap(kind, x, z, auto) { return placeTrap(state, id, kind, x, z, auto); },
    fireTrap(trapId) { return fireTrap(state, id, trapId); },
    firePusher() { return firePusher(state, id); },
    setLoadout(next) { const changed = setLoadout(state, id, next); if (changed) onState?.(state); return changed; },
    door(doorId, open) {
      return operateDoor(state, id, doorId, open);
    },
    input(data) {
      inputs.set(id, normalizeInput(inputs.get(id), data));
    },
    close() {
      clearInterval(timer);
    },
  };
}

function baseUrl() {
  const configured =
    import.meta.env?.VITE_ROOM_SERVER ||
    document.querySelector('meta[name="room-server"]')?.content;
  if (configured) return configured;
  if (location.hostname.endsWith(".chatgpt.site"))
    return "https://tideline-coastal-survival.45q6mmm655.workers.dev";
  return location.origin;
}

export async function openSession(options = {}) {
  const { mode = "solo", name, onState, onClose } = options;
  if (mode === "solo") return soloSession(options);
  let code = String(options.code || "")
      .trim()
      .toUpperCase(),
    ownerKey;
  if (mode === "create" || mode==="match") {
    let response;
    try {
      response = await fetch(new URL(mode==="match"?"/api/match":"/api/rooms", baseUrl()), {
        method: "POST",
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      throw new Error("无法连接房间服务器，请检查网络后再试");
    }
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/json")
    )
      throw new Error("房间服务器暂不可用，请稍后重试");
    ({ code, ownerKey } = await response.json());
  }
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code))
    throw new Error("请输入正确的 6 位房间码");
  const url = new URL("/api/rooms/" + code + "/socket", baseUrl());
  url.protocol =
    url.protocol === "https:" || url.protocol === "wss:" ? "wss:" : "ws:";
  // Some mobile browsers drop a pending upgrade when resuming a previously idle tab.
  // Reuse the allocation; application errors (including a full room) are final.
  for (let attempt = 0; ; attempt++) {
    try { return await connectSocket(url, code, ownerKey, name, onState, onClose, options.loadout); }
    catch (e) {
      if (!e.transient || attempt >= 2) throw e;
      await new Promise(resolve => setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
}

// Movement leaves as soon as it changes (at most every 30 ms) and otherwise as a heartbeat.
// Each message is numbered and kept in `log`, so the predictor can replay what the room has
// not answered yet, step for step as the room will play it.
export function createInputSender(send) {
  let seq = 0,
    latest = {},
    pendingJump = false,
    pendingUse = false,
    lastKey = "",
    lastAt = -Infinity;
  const log = [];
  return {
    log,
    set(data) {
      latest = data;
      if (data.jump) pendingJump = true;
      if (data.use) pendingUse = true;
    },
    flush(now) {
      const payload = normalizeInput(null, { ...latest, jump: pendingJump, use: pendingUse });
      const key = payload.x + "," + payload.z + "," + payload.sprint;
      const changed = pendingJump || pendingUse || key !== lastKey;
      if (changed ? now - lastAt < 30 : now - lastAt <= 340) return false;
      payload.seq = ++seq;
      send(payload);
      log.push({ seq, at: now, x: payload.x, z: payload.z, sprint: payload.sprint, jump: payload.jump });
      if (log.length > 240) log.splice(0, log.length - 200);
      lastKey = key;
      lastAt = now;
      pendingJump = pendingUse = false;
      return true;
    },
  };
}

function connectSocket(url, code, ownerKey, name, onState, onClose, loadout) {
  const ws = new WebSocket(url);
  return new Promise((resolve, reject) => {
    let joined = false,
      quit = false;
    let keepalive, movement;
    const send = (object) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(object));
    };
    const sender = createInputSender((payload) => send({ type: "input", ...payload }));
    const moving = () => joined && session.state && session.state.phase !== "result";
    const timeout = setTimeout(() => {
      ws.close();
      reject(Object.assign(new Error("连接超时，请检查房间码或网络"), {transient:true}));
    }, 12000);
    const session = {
      id: "",
      code,
      state: null,
      rtt: 0,
      // Movement sent and not yet forgotten: { seq, at, x, z, sprint, jump }, oldest first.
      sent: sender.log,
      get hostId() {
        return session.state?.hostId;
      },
      input(data) {
        sender.set(data);
        if (moving()) sender.flush(performance.now());
      },
      start() {
        send({ type: "start" });
      },
      setOpeningField(kind){send({type:"openingField",kind});},
      setDoubleHazards(enabled){send({type:"doubleHazards",enabled});},
      signal(kind) { send({ type: "signal", kind }); },
      setMode(mode) {
        send({ type: "mode", mode });
      },
      cabinHold(held) { send({type:"cabinHold",held}); },
      placeTrap(kind, x, z, auto) { send({ type: "trap", action: "place", kind, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, auto: auto === true }); },
      fireTrap(trapId) { send({ type: "trap", action: "fire", id: trapId }); },
      firePusher() { send({ type: "trap", action: "push" }); },
      setLoadout(next) { send({ type: "loadout", loadout: next }); },
      setBots(count) { send({ type: "bots", count }); },
      door(id, open) {
        send({ type: "door", id, open });
      },
      close() {
        quit = true;
        ws.close();
      },
    };
    ws.addEventListener("open", () => send({ type: "hello", ownerKey, name, loadout }));
    ws.addEventListener("message", (event) => {
      let packet;
      try {
        packet = JSON.parse(event.data);
      } catch {
        return;
      }
      if (packet.type === "error") {
        reject(new Error(packet.message));
        return;
      }
      if (packet.type === "welcome") {
        clearTimeout(timeout);
        joined = true;
        session.id = packet.id;
        session.state = packet.state;
        send({ type: "ping", time: performance.now() });
        keepalive = setInterval(
          () => send({ type: "ping", time: performance.now() }),
          8000,
        );
        // Frames send changes at once (see input); this keeps the heartbeat going in a
        // background tab, where frames stop.
        movement = setInterval(() => {
          if (moving()) sender.flush(performance.now());
        }, 33);
        resolve(session);
      } else if (packet.type === "state") {
        session.state = mergeState(session.state, packet.state);
        // [seq, steps, x, y, z, vx, vy, vz]: the last of our movement messages this state played,
        // for how many steps, and where it left us (see predict.js).
        if (Array.isArray(packet.ack)) session.state.ack = packet.ack;
        onState?.(session.state);
      } else if (packet.type === "pong")
        session.rtt = Math.max(0, Math.round(performance.now() - packet.time));
    });
    ws.addEventListener("error", () => {
      if (!joined) reject(Object.assign(new Error("未能连接房间，请确认房间码及网络"), {transient:true}));
    });
    ws.addEventListener("close", (event) => {
      clearTimeout(timeout);
      clearInterval(keepalive);
      clearInterval(movement);
      if (!joined) reject(Object.assign(new Error("房间不存在或连接已过期"), {transient:event.code === 1006}));
      else if (!quit) onClose?.("与房间断开连接，请重新加入");
    });
  });
}

// Rebuilds a full room state from a broadcast, which omits or abbreviates what has not
// changed since the previous one. `prev` is the last full state this client holds.
export function mergeState(prev, next) {
  if (!next.groundNotices) {
    const notices = prev?.seed === next.seed ? prev.groundNotices : [];
    if (next.groundAdds) {
      // A just-joined peer's welcome may already contain part of this broadcast.
      const overlap = Math.max(0, notices.length - next.groundFrom);
      notices.push(...next.groundAdds.slice(overlap));
    }
    next.groundNotices = notices;
  }
  delete next.groundFrom;
  delete next.groundAdds;
  // Rigid shapes are announced once; subsequent transforms reuse their geometry.
  if(next.debris?.length && prev?.seed===next.seed){
    const prior = new Map(
      [...(prev.rubble || []), ...(prev.debris || [])]
        .filter((b) => b.kind === "panel")
        .map((b) => [b.id, b]),
    );
    for(let i=0;i<next.debris.length;i++){
      const b=next.debris[i];
      if(b.kind==="panel" && b.width===undefined && prior.has(b.id))next.debris[i]={...prior.get(b.id),...b};
    }
  }
  // Players arrive as per-field deltas; null removes a field.
  if (next.playersDelta) {
    const prior = new Map((prev?.players || []).map((p) => [p.id, p]));
    next.players = next.players.map((d) => {
      const merged = d.full ? {} : { ...(prior.get(d.id) || {}) };
      for (const [k, v] of Object.entries(d)) {
        if (k === "full") continue;
        if (v === null) delete merged[k];
        else merged[k] = v;
      }
      return merged;
    });
    delete next.playersDelta;
  }
  // Rarely changing parts are omitted while unchanged.
  for (const k of ["lastOutcome", "history", "secondaryHistory"])
    if (!(k in next) || next[k] === undefined) next[k] = prev?.[k] ?? (k === "lastOutcome" ? null : k === "history" ? [] : {});
  for (const k of ["sinkholes", "traps", "itemEvents"])
    if (next[k] === undefined) next[k] = prev?.seed === next.seed ? prev?.[k] ?? [] : [];
  const sameMap = prev?.seed === next.seed;
  // Debris: the id list is authoritative; bodies at rest keep their last transform.
  if (next.debrisPacked) {
    next.debris = next.debrisPacked.map(([id, kind, x, y, z, vx, vy, vz, radius, rx, ry, rz, shape]) =>
      kind === "panel" ? { id, kind, x, y, z, vx, vy, vz, radius, rx, ry, rz, ...(shape || {}) } : { id, kind, x, y, z, vx, vy, vz, radius });
    delete next.debrisPacked;
  }
  if (next.debrisIds) {
    const latest = new Map((sameMap ? prev.debris || [] : []).map((b) => [b.id, b]));
    for (const b of next.debris || []) latest.set(b.id, { ...latest.get(b.id), ...b });
    next.debris = next.debrisIds.map((id) => latest.get(id)).filter(Boolean);
    delete next.debrisIds;
  }
  // Damage only accumulates within a map: merge newly failed parts.
  if (next.destroyedAdds) {
    const merged = { ...(sameMap ? prev.destroyed || {} : {}) };
    for (const k of next.destroyedAdds) merged[k] = true;
    next.destroyed = merged;
    delete next.destroyedAdds;
  }
  for (const key of ["hazard", "secondaryHazard"]) {
    const h = next[key];
    if (h?.cellsKept) {
      delete h.cellsKept;
      const prior = sameMap ? prev?.[key]?.localEvents : undefined;
      if (prior) h.localEvents = prior;
    }
  }
  // The room omits its freight array between movement keyframes.
  for (const k of ["cargo", "debris", "destroyed", "doors", "strain", "fractures"]) {
    if (next[k] === undefined)
      next[k] =
        (prev?.seed === next.seed ? prev[k] : undefined) ??
        (k === "doors" || k === "destroyed" || k === "strain" ? {} : []);
  }
  const marks = next.fractures;
  if (next.fractureAdds?.length || marks.length) {
    const current = new Map(marks.map(event => [event.id, event]));
    for (const event of next.fractureAdds || []) current.set(event.id, event);
    next.fractures = [...current.values()].filter(event =>
      next.phase === "impact" && next.elapsed >= event.at - .06 && next.elapsed - event.at <= 3.2);
  }
  if (!Array.isArray(next.rubble)) {
    const prior = prev?.seed === next.seed ? prev.rubble || [] : [];
    if (next.rubbleAdded?.length) {
      const merged = new Map(prior.map(b => [b.id, b]));
      for (const b of next.rubbleAdded) merged.set(b.id, b);
      next.rubble = [...merged.values()];
    } else next.rubble = prior;
  }
  if (next.mapKind === "safe") {
    const {safeSeed, seed, doors, destroyed, debris, cargo} = next;
    next.safeWorld = { seed: safeSeed ?? seed, doors, destroyed, debris, cargo };
  } else if (!next.safeWorld) {
    next.safeWorld = prev?.safeWorld;
  }
  return next;
}
