import { STEP, predictStep } from "./sim.js";
import { calmHazard } from "./disasters.js";
import { cabinPose } from "./cabin.js";
import { framedPanel } from "./panels.js";
import { machineTime } from "./pressure.js";
import { WALL_ID, courseLayout, wallPush } from "./course.js";

// Online, the room that moves you is a round trip away. Your own character is moved here at
// once, step for step, by the room's own footwork (predictStep) and the movement you sent.
// Each state from the room says which of your messages it last played and for how many steps
// (state.ack); the prediction restarts from that state at the matching step and replays what
// the room has not played yet. What that changes on screen is eased out, not jumped.

const STEP_MS = STEP * 1000;
// Further off than this, the room has moved you (a respawn, a blast): go straight there.
const SNAP = 3;
// Per second: how quickly a correction is eased out.
const EASE = 9;
// The most steps (two seconds) replayed after a state; anything older starts from there.
const LONGEST_REPLAY = 120;
const CALM = calmHazard();
const STILL = Object.freeze({ x: 0, z: 0, sprint: false, jump: false });
const firstStep = (entry) => Math.ceil(entry.at / STEP_MS);

// Prediction pauses while the room alone moves you: knocked out, watching, on a handrail.
function free(state, p) {
  return p.alive !== false && !p.spectating && !p.lost && p.downAt == null &&
    p.holdPanel == null && state.phase !== "result" && state.course?.warden !== p.id && Number.isFinite(p.x + p.y + p.z);
}

// The fields of a player its footwork reads and changes.
function bodyOf(p) {
  return {
    id: p.id, alive: true, effects: p.effects, hp: p.hp, grace: p.grace,
    x: p.x, y: p.y, z: p.z, vx: p.vx || 0, vy: p.vy || 0, vz: p.vz || 0,
    grounded: p.grounded, coyote: p.coyote || 0, jumpBuffer: p.jumpBuffer || 0,
    driftX: p.driftX || 0, driftZ: p.driftZ || 0, stun: p.stun || 0, yaw: p.yaw, intent: p.intent,
  };
}

// Fallen panels arrive without their frames: framed copies, made once per list the room sent.
// (Rubble's walking index is kept by list, so an unchanged list keeps its copy and its index.)
const framed = new WeakMap();
function framedList(list) {
  if (!Array.isArray(list) || !list.length) return [];
  let copy = framed.get(list);
  if (!copy) framed.set(list, (copy = list.map(framedPanel).filter(Boolean)));
  return copy;
}

// The world the room moves this player in: a waiting player is in the harbor's own copy.
function worldOf(state, own, map, plan) {
  if (own.space === "safe" && state.mapKind === "field") {
    const home = state.safeWorld || {};
    return { map, phase: "lobby", mode: "classic", hazard: CALM,
      doors: home.doors || {}, destroyed: home.destroyed || {}, debris: framedList(home.debris) };
  }
  return { ...state, map, groundPlan: state.collapse ? plan : null,
    debris: framedList(state.debris), rubble: framedList(state.rubble) };
}

// The cabin's pose for a step that ends the ride's clock at `elapsed`, as the room works it out.
export function machineryAt(world, elapsed) {
  const cabin = world.cabin;
  if (!cabin || world.phase !== "impact") return null;
  const pose = cabinPose(world.seed, machineTime(world, elapsed), cabin.kind);
  if (cabin.hard) {
    const gain = cabin.gain || 1;
    pose.ax *= gain;
    pose.az *= gain;
    pose.ay *= gain;
  }
  return pose;
}

export function createSelfPredictor() {
  let place = null, // the world being predicted in
    body = null, // predicted state at the start of step `at`
    before = null, // ... and at the start of step `at - 1`
    at = 0,
    seen = null, // the room's copy of us the prediction last restarted from
    played = 0, // the newest of our messages the room had played by then
    origin = 0, // the step that state stood for
    originElapsed = 0,
    world = null,
    worldState = null,
    shown = null; // where we were drawn last frame, and in which place
  const offset = { x: 0, y: 0, z: 0 };
  const scratch = { x: 0, z: 0, sprint: false, jump: false };

  // What step k plays: the newest message sent by its start. A jump plays once, on the first
  // step after it was sent, or on the replay's first step if the room is yet to play it.
  function inputAt(sent, k) {
    let latest = null;
    scratch.jump = false;
    for (let i = sent.length - 1; i >= 0; i--) {
      const e = sent[i], first = firstStep(e);
      if (!latest && first <= k) latest = e;
      if (e.seq <= played) {
        if (latest) break;
        continue;
      }
      if (e.jump && Math.max(first, origin) === k) scratch.jump = true;
    }
    if (!latest) return scratch.jump ? { ...STILL, jump: true } : STILL;
    scratch.x = latest.x;
    scratch.z = latest.z;
    scratch.sprint = latest.sprint;
    return scratch;
  }
  // The room's clock moves on before a step, so step k ends at the state's time plus k - origin + 1 steps.
  const step = (sent, s, k) => {
    predictStep(world, s, inputAt(sent, k), STEP, machineryAt(world, originElapsed + (k - origin + 1) * STEP));
    // The walls of hole-in-the-wall move on their own clock: push as the room will.
    const course = world.course;
    if (course?.id === WALL_ID && world.phase === "impact")
      wallPush(course, courseLayout(WALL_ID), course.t + (k - origin + 1) * STEP, s);
  };

  return {
    reset() {
      place = body = before = seen = shown = null;
    },
    // `sent`: the movement log from the session; `now`: performance.now(); `map`: the terrain
    // of the player's space; `plan`: the client's ground-collapse plan, when there is one.
    apply(state, id, { sent = [], now = performance.now(), rtt = 0, map = null, plan = null } = {}, dt = 0) {
      const own = state?.players?.find((p) => p.id === id);
      if (!own || !map || !free(state, own)) {
        body = null;
        if (own) shown = { x: own.x, y: own.y, z: own.z, place: [state.seed, state.mapKind, state.flight, own.space].join("/") };
        return state;
      }
      const here = [state.seed, state.mapKind, state.flight, own.space].join("/");
      if (here !== place) {
        place = here;
        body = null;
      }
      if (state !== worldState) {
        world = worldOf(state, own, map, plan);
        worldState = state;
      }
      const target = Math.floor(now / STEP_MS) + 1;
      // Back after a long pause (a hidden tab): start again from the room's word.
      if (body && target - at > LONGEST_REPLAY) body = null;
      if (own !== seen || !body) {
        // Line the room's state up with our own steps and replay what it has not played yet.
        const current = body ? at : target;
        const ack = state.ack, entry = ack && sent.find((e) => e.seq === ack[0]);
        let from = entry ? firstStep(entry) + ack[1] : current - Math.round(rtt / STEP_MS);
        from = Math.max(current - LONGEST_REPLAY, Math.min(current, from));
        if (entry) played = entry.seq;
        else {
          // Without a receipt, take everything sent before that step as played.
          played = 0;
          for (const e of sent) if (firstStep(e) < from) played = e.seq;
        }
        origin = from;
        originElapsed = state.elapsed || 0;
        const s = bodyOf(own);
        // The receipt carries our own position and velocity finer than the shared state.
        if (ack?.length >= 8) [s.x, s.y, s.z, s.vx, s.vy, s.vz] = ack.slice(2, 8);
        let prior = null;
        for (let k = from; k < current; k++) {
          if (k === current - 1) prior = { ...s };
          step(sent, s, k);
        }
        if (body) {
          const dx = body.x - s.x, dy = body.y - s.y, dz = body.z - s.z;
          if (dx * dx + dy * dy + dz * dz > SNAP * SNAP) offset.x = offset.y = offset.z = 0;
          else {
            offset.x += dx;
            offset.y += dy;
            offset.z += dz;
          }
        } else if (shown && shown.place === here &&
            (shown.x - s.x) ** 2 + (shown.y - s.y) ** 2 + (shown.z - s.z) ** 2 < SNAP * SNAP) {
          // Taking over from the room's own position (after a handrail, say): ease, don't jump.
          offset.x = shown.x - s.x;
          offset.y = shown.y - s.y;
          offset.z = shown.z - s.z;
        } else offset.x = offset.y = offset.z = 0;
        body = s;
        before = prior ?? { ...s };
        at = current;
        seen = own;
      }
      while (at < target) {
        before = { ...body };
        step(sent, body, at);
        at++;
      }
      const ease = Math.exp(-EASE * dt);
      offset.x *= ease;
      offset.y *= ease;
      offset.z *= ease;
      const f = Math.min(1, Math.max(0, now / STEP_MS - (target - 1)));
      const x = before.x + (body.x - before.x) * f + offset.x,
        y = before.y + (body.y - before.y) * f + offset.y,
        z = before.z + (body.z - before.z) * f + offset.z;
      shown = { x, y, z, place: here };
      const predicted = {
        ...own, x, y, z, vx: body.vx, vy: body.vy, vz: body.vz, grounded: body.grounded,
        intent: body.intent, yaw: body.yaw ?? own.yaw, predicted: true,
      };
      return { ...state, players: state.players.map((p) => (p === own ? predicted : p)) };
    },
  };
}
