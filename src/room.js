import { emitSignal, liveSignals } from "./crew-signals.js";
import { createBotController, setBotCount } from "./bots.js";
import {
  operateDoor, toggleCabinHold,
  setMode,
  setOpeningField,
  setDoubleHazards,
  setLoadout,
  STEP,
  newGame,
  addPlayer,
  removePlayer,
  startRound,
  stepGame,
  placeTrap,
  fireTrap,
  firePusher,
} from "./sim.js";

const CODE_SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_PATH = /^\/api\/rooms\/([A-HJ-NP-Z2-9]{6})\/socket$/;
export const roomCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => CODE_SYMBOLS[n % 32],
  ).join("");
export const roomSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");

export function normalizeInput(previous, data) {
  const axis = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : 0);
  const input = {
    x: axis(data.x),
    z: axis(data.z),
    jump: !!previous?.jump || data.jump === true,
    use: !!previous?.use || data.use === true,
    sprint: data.sprint === true,
  };
  // A client numbers its movement messages; the room tells it which one it last moved it by.
  if (Number.isSafeInteger(data.seq) && data.seq > 0) input.seq = data.seq;
  return input;
}
// The most movement messages a player can have waiting for the room's next steps.
const QUEUED_INPUTS = 24;
const fine = (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : 0);

function roundedCargo(cargo) {
  return cargo.map((body) =>
    Object.fromEntries(
      Object.entries(body).map(([k, v]) => [
        k,
        typeof v === "number" ? Math.round(v * 100) / 100 : v,
      ]),
    ),
  );
}

// Players travel as deltas: each broadcast carries only the fields that changed since the
// previous one (positions to the centimetre). A removed field is sent as null.
const centimetre = (v) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
function playerDeltas(players, sent) {
  const seen = new Set();
  const out = players.map((p) => {
    seen.add(p.id);
    const prev = sent.get(p.id);
    const now = {};
    for (const [k, v] of Object.entries(p)) now[k] = typeof v === "object" && v !== null ? JSON.stringify(v) : centimetre(v);
    sent.set(p.id, now);
    if (!prev) return { ...p, full: true };
    const delta = { id: p.id };
    for (const k of Object.keys(now)) if (prev[k] !== now[k]) delta[k] = typeof p[k] === "number" ? centimetre(p[k]) : p[k];
    for (const k of Object.keys(prev)) if (!(k in now)) delta[k] = null;
    return delta;
  });
  for (const id of [...sent.keys()]) if (!seen.has(id)) sent.delete(id);
  return out;
}
// Rarely changing parts are only sent when they change; the client keeps its last copy.
const STICKY = ["lastOutcome", "history", "secondaryHistory", "sinkholes", "traps", "itemEvents"];

function encodeState(state, replacements) {
  return JSON.stringify(
    { type: "state", state: { ...state, ...replacements } },
    (_, value) =>
      typeof value === "number" ? Math.round(value * 1000) / 1000 : value,
  );
}

export class Room {
  constructor(code, ownerKey, onEmpty) {
    this.game = newGame(code);
    this.ownerKey = ownerKey;
    this.onEmpty = onEmpty;
    this.peers = new Map();
    this.inputs = new Map();
    // Movement waits here, stamped with its arrival, until the step that stands for that moment.
    this.queued = new Map();
    // Per player: the last movement message a step used and how many steps since it was first used.
    this.acks = new Map();
    this.timer = null;
    this.previous = 0;
    this.accumulator = 0;
    this.lastCargoAt = -Infinity;
    this.lastCargoSignature = "";
    this.lastCargoRound = -1;
    this.lastDebrisAt = -Infinity;
    this.lastDebrisCount = -1;
    this.sentPanelShapes = new Set();
    this.lastLobbyPayload = "";
    this.lastDoors = "";
    this.lastDestroyed = "";
    this.lastHomeDoors = "";
    this.lastHomeCargo = "";
    this.lastHomeAt = -Infinity;
    this.lastGroundNoticeCount = 0;
    this.lastRubbleCount = 0;
    this.lastStrain = "";
    this.lastFractureId = -1;
  }

  attach(socket) {
    let id = "";
    let detached = false;
    let rateStart = 0,
      messages = 0;
    const send = (data) => {
      if (socket.readyState !== 1) return;
      try {
        socket.send(data);
      } catch {
        detach();
      }
    };
    const fail = (message) => {
      send(JSON.stringify({ type: "error", message }));
      try {
        socket.close(1008, "Room unavailable");
      } catch {
        /* already closing */
      }
    };
    const handshakeTimeout = setTimeout(() => {
      if (!id) fail("加入超时，请重新连接");
    }, 10000);
    const detach = () => {
      if (detached) return;
      detached = true;
      clearTimeout(handshakeTimeout);
      if (!id) return;
      this.peers.delete(id);
      this.inputs.delete(id);
      this.queued.delete(id);
      this.acks.delete(id);
      removePlayer(this.game, id);
      if (this.peers.size === 0) {
        this.stop();
        this.onEmpty();
      } else {
        this.broadcast();
      }
    };
    socket.addEventListener("close", detach);
    socket.addEventListener("error", detach);
    socket.addEventListener("message", (event) => {
      if (
        detached ||
        typeof event.data !== "string" ||
        event.data.length > 1024
      )
        return;
      const now = Date.now();
      if (now - rateStart >= 1000) {
        messages = 0;
        rateStart = now;
      }
      if (++messages > 90) return;
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!data || typeof data !== "object") return;
      if (!id) {
        if (data.type !== "hello") return;
        if (!this.game.hostId && data.ownerKey !== this.ownerKey) {
          fail("房主尚未加入，请稍后重试");
          return;
        }
        const playerId = roomSecret().slice(0, 16);
        try {
          addPlayer(this.game, playerId, data.name);
        } catch (error) {
          fail(error.message);
          return;
        }
        id = playerId;
        setLoadout(this.game, id, data.loadout);
        clearTimeout(handshakeTimeout);
        this.peers.set(id, send);
        send(
          JSON.stringify({
            type: "welcome",
            id,
            state: { ...this.game, signals: liveSignals(this.game) },
          }),
        );
        this.broadcast();
        this.run();
        return;
      }
      if (data.type === "input") {
        let queue = this.queued.get(id);
        if (!queue) this.queued.set(id, (queue = []));
        queue.push({ ...normalizeInput(null, data), at: now });
        // A stalled room keeps the newest few; a waiting jump or use folds into the next one.
        while (queue.length > QUEUED_INPUTS) {
          const [first, second] = queue.splice(0, 2);
          queue.unshift({ ...normalizeInput(first, second), at: second.at });
        }
      } else if (
        data.type === "doubleHazards" &&
        setDoubleHazards(this.game, id, data.enabled)
      ) {
        this.broadcast();
      } else if (
        data.type === "signal" &&
        emitSignal(this.game, id, data.kind)
      ) {
        this.broadcast();
      } else if (data.type === "cabinHold" && typeof data.held === "boolean" && toggleCabinHold(this.game,id,data.held)) {
        this.broadcast();
      } else if (data.type === "openingField" && setOpeningField(this.game, id, data.kind)) {
        this.broadcast();
      } else if (data.type === "bots" && setBotCount(this.game, id, data.count) !== false) {
        this.broadcast();
      } else if (data.type === "loadout" && setLoadout(this.game, id, data.loadout)) {
        this.broadcast();
      } else if (data.type === "mode" && setMode(this.game, id, data.mode)) {
        this.broadcast();
      } else if (data.type === "start" && startRound(this.game, id)) {
        this.inputs.clear();
        this.queued.clear();
        this.acks.clear();
        this.broadcast();
        this.run();
      } else if (
        data.type === "door" &&
        operateDoor(this.game, id, data.id, data.open)
      ) {
        this.broadcast();
      } else if (data.type === "trap") {
        if (data.action === "place" && typeof data.kind === "string") placeTrap(this.game, id, data.kind, data.x, data.z, data.auto === true);
        else if (data.action === "push") firePusher(this.game, id);
        else if (data.action === "fire" && Number.isSafeInteger(data.id)) fireTrap(this.game, id, data.id);
      } else if (data.type === "ping" && Number.isFinite(data.time)) {
        send(JSON.stringify({ type: "pong", time: data.time }));
      }
    });
  }

  broadcast() {
    const now = Date.now();
    const newMap = this.game.seed !== this.lastCargoRound;
    if (newMap) this.sentPanelShapes.clear();
    let cargo;
    if (
      this.game.seed !== this.lastCargoRound ||
      now - this.lastCargoAt >= 125
    ) {
      // Stationary freight costs no repeated bytes. Dynamic transforms travel at up to 8 Hz.
      const rounded = roundedCargo(this.game.cargo);
      const signature = JSON.stringify(rounded);
      if (
        this.game.seed !== this.lastCargoRound ||
        signature !== this.lastCargoSignature
      )
        cargo = rounded;
      this.lastCargoSignature = signature;
      this.lastCargoAt = now;
      this.lastCargoRound = this.game.seed;
    }
    this.sentPlayers ??= new Map();
    this.sentSticky ??= {};
    const sticky = {};
    for (const k of STICKY) {
      const json = JSON.stringify(this.game[k] ?? null);
      if (!newMap && this.sentSticky[k] === json) sticky[k] = undefined;
      this.sentSticky[k] = json;
    }
    const changed = {
      ...sticky,
      players: playerDeltas(this.game.players, this.sentPlayers),
      playersDelta: true,
      groundNotices: undefined,
      safeWorld: undefined,
      rubble: undefined,
      strain: undefined,
      fractures: undefined,
      signals: liveSignals(this.game),
      cargo,
      doors: undefined,
      destroyed: undefined,
      debris: undefined,
    };
    const notices = this.game.groundNotices;
    if (newMap) changed.groundNotices = notices;
    else if (notices.length > this.lastGroundNoticeCount) {
      changed.groundFrom = this.lastGroundNoticeCount;
      changed.groundAdds = notices.slice(this.lastGroundNoticeCount);
    }
    this.lastGroundNoticeCount = notices.length;
    if (this.game.mapKind === "field") {
      const home = this.game.safeWorld,
        doors = JSON.stringify(home.doors);
      if (
        newMap ||
        doors !== this.lastHomeDoors ||
        now - this.lastHomeAt >= 125
      ) {
        const cargo = roundedCargo(home.cargo);
        const signature = JSON.stringify(cargo);
        if (
          newMap ||
          doors !== this.lastHomeDoors ||
          signature !== this.lastHomeCargo
        )
          changed.safeWorld = { ...home, cargo };
        this.lastHomeDoors = doors;
        this.lastHomeCargo = signature;
        this.lastHomeAt = now;
      }
    }
    if (newMap || this.lastRubbleArray !== this.game.rubble)
      changed.rubble = this.game.rubble;
    else if (this.game.rubble.length > this.lastRubbleCount)
      changed.rubbleAdded = this.game.rubble.slice(this.lastRubbleCount);
    this.lastRubbleCount = this.game.rubble.length;
    this.lastRubbleArray = this.game.rubble;
    const strain = JSON.stringify(this.game.strain);
    const fractures = this.game.fractures;
    if (newMap) {
      changed.fractures = fractures;
      this.lastFractureId = -1;
    } else if (fractures.length && fractures.at(-1).id > this.lastFractureId) {
      changed.fractureAdds = fractures.filter(
        (e) => e.id > this.lastFractureId,
      );
    }
    if (fractures.length) this.lastFractureId = fractures.at(-1).id;
    if (newMap || strain !== this.lastStrain) changed.strain = this.game.strain;
    this.lastStrain = strain;
    const doors = JSON.stringify(this.game.doors),
      destroyed = JSON.stringify(this.game.destroyed);
    if (newMap || doors !== this.lastDoors) changed.doors = this.game.doors;
    if (destroyed !== this.lastDestroyed) {
      // Within one map damage only accumulates: send the newly failed parts.
      const before = newMap ? null : this.lastDestroyedKeys;
      const keys = Object.keys(this.game.destroyed).filter((k) => this.game.destroyed[k]);
      if (before && keys.length >= before.size && [...before].every((k) => this.game.destroyed[k]))
        changed.destroyedAdds = keys.filter((k) => !before.has(k));
      else changed.destroyed = this.game.destroyed;
      this.lastDestroyedKeys = new Set(keys);
    } else if (newMap) {
      changed.destroyed = this.game.destroyed;
      this.lastDestroyedKeys = new Set(Object.keys(this.game.destroyed));
    }
    this.lastDoors = doors;
    this.lastDestroyed = destroyed;
    if (
      newMap ||
      this.game.debris.length !== this.lastDebrisCount ||
      (this.game.debris.length && now - this.lastDebrisAt >= 112)
    ) {
      // Resting bodies are not resent: the client keeps their last transform by id.
      this.sentDebris ??= new Map();
      if (newMap) this.sentDebris.clear();
      changed.debrisIds = this.game.debris.map((b) => b.id);
      // Packed as plain number arrays (centimetres): [id, kind, x, y, z, vx, vy, vz, radius, rx, ry, rz, shape?]
      const cm = (v) => Math.round((v || 0) * 100) / 100;
      changed.debris = undefined;
      changed.debrisPacked = this.game.debris.filter((b) => {
        const key = [b.x, b.y, b.z, b.rx, b.ry, b.rz].map((v) => Math.round((v || 0) * 50)).join(",");
        if (this.sentDebris.get(b.id) === key) return false;
        this.sentDebris.set(b.id, key);
        return true;
      }).map((b) => {
        const row = [b.id, b.kind, cm(b.x), cm(b.y), cm(b.z), cm(b.vx), cm(b.vy), cm(b.vz), cm(b.radius)];
        if (b.kind === "panel") {
          row.push(cm(b.rx), cm(b.ry), cm(b.rz));
          if (!this.sentPanelShapes.has(b.id)) {
            row.push({ partId: b.partId, brokenAt: b.brokenAt, role: b.role, material: b.material, width: b.width, height: b.height, depth: b.depth });
            this.sentPanelShapes.add(b.id);
          }
        }
        return row;
      });
      this.lastDebrisAt = now;
      this.lastDebrisCount = this.game.debris.length;
      if (this.sentDebris.size > 400) for (const id of [...this.sentDebris.keys()]) if (!changed.debrisIds.includes(id)) this.sentDebris.delete(id);
    }
    // Local storm cells only change when a new cell forms.
    for (const key of ["hazard", "secondaryHazard"]) {
      const h = this.game[key];
      if (!h) continue;
      const cells = JSON.stringify(h.localEvents ?? null);
      this.sentCells ??= {};
      if (!newMap && this.sentCells[key] === cells) {
        const { localEvents, ...rest } = h;
        changed[key] = { ...rest, cellsKept: true };
      }
      this.sentCells[key] = cells;
    }
    const payload = encodeState(this.game, changed);
    // An idle lobby sends nothing new, but someone holding a direction (against a wall, say)
    // still hears from the room: their client corrects its prediction by these states.
    if (this.game.phase === "lobby" && this.lastLobbyPayload === payload &&
        ![...this.inputs.values()].some((input) => input.x || input.z))
      return;
    this.lastLobbyPayload = this.game.phase === "lobby" ? payload : "";
    // Each player also hears which of its own movement messages this state has played and for
    // how many steps, so its client can line the state up with its own record and replay the
    // rest, and where that left it more finely than the centimetres everyone else gets.
    for (const [id, send] of this.peers) {
      const ack = this.acks.get(id),
        p = ack && this.game.players.find((q) => q.id === id);
      send(p ? '{"ack":[' + [ack.seq, ack.steps, p.x, p.y, p.z, p.vx, p.vy, p.vz].map(fine).join(",") + "]," + payload.slice(1) : payload);
    }
  }

  run() {
    if (this.timer !== null) return;
    this.previous = Date.now();
    this.accumulator = 0;
    this.timer = setInterval(() => this.tick(), 67);
  }

  tick() {
    const now = Date.now();
    this.accumulator += Math.max(0, Math.min(0.25, (now - this.previous) / 1000));
    this.previous = now;
    for (const [id, input] of this.inputs)
      if (now - input.at > 750) this.inputs.delete(id);
    // The room drives its own bots, so every client sees the same crew.
    if (this.botGame !== this.game) {
      this.botGame = this.game;
      this.driveBots = createBotController(this.game);
    }
    // The steps catch the simulation up to now. Each stands for a moment of the last interval
    // and takes the movement that had arrived by then, so a key is held on the room's clock
    // for as long as it was held on the player's.
    let clock = now - this.accumulator * 1000;
    while (this.accumulator >= STEP) {
      this.admitInputs(clock);
      if (this.game.players.some((p) => p.isBot)) this.driveBots(this.inputs);
      stepGame(this.game, this.inputs);
      this.acknowledge();
      this.accumulator -= STEP;
      clock += STEP * 1000;
    }
    this.broadcast();
    if (this.game.phase === "result" && this.game.nextCycleIn == null)
      this.stop();
  }

  admitInputs(clock) {
    for (const [id, queue] of this.queued)
      while (queue.length && queue[0].at <= clock) {
        const next = queue.shift(),
          held = this.inputs.get(id);
        // A jump or use not yet taken by a step carries over to the newer message.
        const input = { ...normalizeInput(held, next), at: next.at };
        // A heartbeat repeating what is held changes nothing a client has to line up with:
        // the receipt stays with the message that started the movement.
        if (held?.seq != null && !next.jump && !next.use &&
            next.x === held.x && next.z === held.z && next.sprint === held.sprint)
          input.seq = held.seq;
        this.inputs.set(id, input);
      }
  }

  acknowledge() {
    for (const id of this.peers.keys()) {
      const seq = this.inputs.get(id)?.seq,
        ack = this.acks.get(id);
      // Steps keep counting while no input is held (a cleared or expired one): they still
      // passed on the player's clock.
      if (seq != null && seq !== ack?.seq) this.acks.set(id, { seq, steps: 1 });
      else if (ack) ack.steps++;
    }
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
}
