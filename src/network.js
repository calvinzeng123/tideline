import {
  STEP,
  addPlayer,
  newGame,
  startRound,
  startFieldPractice,
  setMode,setDoubleHazards,setLoadout,
  operateDoor, toggleCabinHold,
  stepGame,
} from "./sim.js";
import { normalizeInput } from "./room.js";
import { emitSignal, liveSignals } from "./crew-signals.js";
import { addSoloBots, createBotController, setBotCount } from "./bots.js";

function soloSession({ name, onState, practice, practiceForm, bots = false, botCount = bots ? 3 : 0, loadout }) {
  const id = "solo";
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

function connectSocket(url, code, ownerKey, name, onState, onClose, loadout) {
  const ws = new WebSocket(url);
  return new Promise((resolve, reject) => {
    let joined = false,
      quit = false,
      pendingJump = false,
      pendingUse = false,
      latest = {},
      lastSent = "",
      lastSentAt = 0;
    let keepalive, movement;
    const send = (object) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(object));
    };
    const timeout = setTimeout(() => {
      ws.close();
      reject(Object.assign(new Error("连接超时，请检查房间码或网络"), {transient:true}));
    }, 12000);
    const session = {
      id: "",
      code,
      state: null,
      rtt: 0,
      get hostId() {
        return session.state?.hostId;
      },
      input(data) {
        latest = data;
        if (data.jump) pendingJump = true;
        if (data.use) pendingUse = true;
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
        movement = setInterval(() => {
          if (!session.state || session.state.phase === "result") return;
          const payload = normalizeInput(null, {
            ...latest,
            jump: pendingJump,
            use: pendingUse,
          });
          const key = [payload.x, payload.z, payload.sprint].join(",");
          const now = performance.now();
          if (pendingJump || pendingUse || key !== lastSent || now - lastSentAt > 340) {
            send({ type: "input", ...payload });
            lastSent = key;
            lastSentAt = now;
            pendingJump = false;
            pendingUse = false;
          }
        }, 33);
        resolve(session);
      } else if (packet.type === "state") {
        if (!packet.state.groundNotices) {
          const notices = session.state?.seed === packet.state.seed ? session.state.groundNotices : [];
          if (packet.state.groundAdds) {
            // A just-joined peer's welcome may already contain part of this broadcast.
            const overlap = Math.max(0, notices.length - packet.state.groundFrom);
            notices.push(...packet.state.groundAdds.slice(overlap));
          }
          packet.state.groundNotices = notices;
        }
        delete packet.state.groundFrom;
        delete packet.state.groundAdds;
        // Rigid shapes are announced once; subsequent transforms reuse their geometry.
        if(packet.state.debris?.length && session.state?.seed===packet.state.seed){
          const prior = new Map(
            [...(session.state.rubble || []), ...(session.state.debris || [])]
              .filter((b) => b.kind === "panel")
              .map((b) => [b.id, b]),
          );
          for(let i=0;i<packet.state.debris.length;i++){
            const b=packet.state.debris[i];
            if(b.kind==="panel" && b.width===undefined && prior.has(b.id))packet.state.debris[i]={...prior.get(b.id),...b};
          }
        }
        // The room omits its freight array between movement keyframes.
        for (const k of ["cargo", "debris", "destroyed", "doors", "strain", "fractures"]) {
          if (packet.state[k] === undefined)
            packet.state[k] =
              (session.state?.seed === packet.state.seed ? session.state[k] : undefined) ??
              (k === "doors" || k === "destroyed" || k === "strain" ? {} : []);
        }
        const marks = packet.state.fractures;
        if (packet.state.fractureAdds?.length || marks.length) {
          const current = new Map(marks.map(event => [event.id, event]));
          for (const event of packet.state.fractureAdds || []) current.set(event.id, event);
          packet.state.fractures = [...current.values()].filter(event =>
            packet.state.phase === "impact" && packet.state.elapsed >= event.at - .06 && packet.state.elapsed - event.at <= 3.2);
        }
        if (!Array.isArray(packet.state.rubble)) {
          const prior = session.state?.seed === packet.state.seed ? session.state.rubble || [] : [];
          if (packet.state.rubbleAdded?.length) {
            const merged = new Map(prior.map(b => [b.id, b]));
            for (const b of packet.state.rubbleAdded) merged.set(b.id, b);
            packet.state.rubble = [...merged.values()];
          } else packet.state.rubble = prior;
        }
        if (packet.state.mapKind === "safe") {
          const {safeSeed, seed, doors, destroyed, debris, cargo} = packet.state;
          packet.state.safeWorld = { seed: safeSeed ?? seed, doors, destroyed, debris, cargo };
        } else if (!packet.state.safeWorld) {
          packet.state.safeWorld = session.state?.safeWorld;
        }
        session.state = packet.state;
        onState?.(packet.state);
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
