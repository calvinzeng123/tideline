import {CABIN_DOORS} from "./cabin.js";
import {nearestVortex,quakeMotionAt} from "./storm-variants.js";
import { CELL, CRACK_LEAD, failureAt, faultShift } from "./ground-collapse.js";
import { waterHeightAt, vortexAt } from "./disasters.js";

let context,
  level,
  wind,
  windFilter,
  enabled = false;

function noiseBuffer(duration) {
  const frames = Math.round(context.sampleRate * duration);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  let prior = 0;
  for (let i = 0; i < frames; i++) {
    prior = (prior + 0.025 * (Math.random() * 2 - 1)) / 1.025;
    data[i] = prior * 4.2;
  }
  return buffer;
}

export async function setAudio(active) {
  enabled = active;
  if (impactBus)
    impactBus.gain.setTargetAtTime(active ? 1 : 0, context.currentTime, 0.04);
  if (active && !context) {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) throw new Error("此浏览器无法播放环境音");
    context = new AudioEngine();
    level = context.createGain();
    level.gain.value = 0;
    level.connect(context.destination);
    windFilter = context.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 530;
    windFilter.connect(level);
    wind = context.createBufferSource();
    wind.buffer = noiseBuffer(5);
    wind.loop = true;
    wind.connect(windFilter);
    wind.start();
  }
  if (enabled && context?.state !== "running") await context?.resume();
  if (context)
    level.gain.setTargetAtTime(enabled ? 0.13 : 0, context.currentTime, 0.16);
}
export function weatherSound(intensity = 0) {
  if (!context || !enabled) return;
  windFilter.frequency.setTargetAtTime(
    480 + intensity * 1400,
    context.currentTime,
    0.4,
  );
  level.gain.setTargetAtTime(0.13 + intensity * 0.26, context.currentTime, 0.4);
}
export function cue(type) {
  if (!context || !enabled) return;
  const oscillator = context.createOscillator(),
    gain = context.createGain(),
    t = context.currentTime;
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(type === "impact" ? 184 : 570, t);
  oscillator.frequency.exponentialRampToValueAtTime(
    type === "impact" ? 66 : 340,
    t + 0.22,
  );
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(t + 0.34);
}

// Impact sounds are scheduled by distance and material; the graph is created after user opt-in.
let impactBuffer,
  impactBus,
  strikeToken = "",
  lastGrain = 0;
function grain(delay, duration, cutoff, strength, type = "lowpass", pan = 0) {
  if (!impactBuffer) {
    impactBuffer = noiseBuffer(2.0);
    impactBus = context.createGain();
    impactBus.connect(context.destination);
  }
  const start = context.currentTime + delay;
  const source = context.createBufferSource(),
    filter = context.createBiquadFilter(),
    gain = context.createGain();
  source.buffer = impactBuffer;
  filter.type = type;
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(
    strength,
    start + Math.min(0.045, duration / 4),
  );
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  const stereo = context.createStereoPanner?.();
  if (stereo) {
    stereo.pan.value = pan;
    gain.connect(stereo);
    stereo.connect(impactBus);
  } else gain.connect(impactBus);
  source.start(start, Math.random() * 0.18, duration);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
    stereo?.disconnect();
  };
}
function stereoSide(me, x, z, yaw) {
  const dx = x - me.x,
    dz = z - me.z;
  return (
    (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz))
  );
}
let lastBreak = "", lastDeckHit = "";
let lastCabinWarning="", lastCabinBreak="";
export function cabinSound(game,player,yaw,haptics) {
  const cabin=game.cabin;
  if (!cabin || game.phase!=="impact") return;
  // Play the nearest door alarm, and the nearest door blowing, once each, from its direction.
  for(const breaking of [false,true]) {
    const events=breaking ? (cabin.open||[]) : cabin.warnings;
    let near=null, distance=Infinity;
    for(const event of events) {
      const age=cabin.t-event.at;
      if(age<-.02 || age>.48)continue;
      const p=CABIN_DOORS[event.id], d=Math.hypot(p.x-player.x,p.z-player.z);
      if (d<distance) {near=event; distance=d;}
    }
    if(!near)continue;
    const token=[game.seed,game.round,near.at].join("/");
    if(token===(breaking?lastCabinBreak:lastCabinWarning))continue;
    if(breaking)lastCabinBreak=token;else lastCabinWarning=token;
    if(haptics && breaking && distance<6 && typeof navigator!=="undefined")navigator.vibrate?.([38,28,75]);
    if(!enabled || context?.state!=="running")continue;
    const p=CABIN_DOORS[near.id], pan=stereoSide(player,p.x,p.z,yaw);
    const gain=.22/(1+distance*.09);
    if(breaking) {
      grain(0,.7,1240,gain,"lowpass",pan);
      resonance(0,128,36,.69,gain,pan);
      grain(.12,.25,2350,gain*.44,"bandpass",pan);
    } else {
      grain(0,.26,1840,gain*.55,"bandpass",pan);
      resonance(.09,615,419,.25,gain*.44,pan,"triangle");
    }
  }
}
export function deckSound(game,player,haptics) {
  if (game.phase!=="impact" || player.hitAt==null || game.elapsed-player.hitAt>.45) return;
  const token=[game.seed,player.id,player.hitAt].join("/");
  if(token===lastDeckHit)return;
  lastDeckHit=token;
  if(haptics && typeof navigator!=="undefined")navigator.vibrate?.(42);
  if(!enabled || context?.state!=="running")return;
  grain(0,.27,850,.18);
  resonance(0,120,44,.24,.23,0);
}
export function impactSound(game, me, map, yaw = 0) {
  if (
    !enabled ||
    !context ||
    context.state !== "running" ||
    game.phase !== "impact"
  )
    return;
  const h = game.hazard,
    now = context.currentTime;
  if (
    game.disaster === "lightning" &&
    h.strike &&
    h.strike.time >= 0 &&
    h.strike.time < 0.55
  ) {
    const token = game.seed + "/" + game.stage + "/" + h.strike.id;
    if (token === strikeToken) return;
    strikeToken = token;
    const distance = Math.hypot(me.x - h.strike.x, me.z - h.strike.z);
    grain(
      distance / 343,
      1.7,
      Math.max(150, 660 - distance * 5),
      0.58 / (1 + distance * 0.025),
    );
  }
  const breaking = !game.fractures?.length && h.impacts?.findLast(
    (e) => e.type === "collapse" && Math.hypot(e.x - me.x, e.z - me.z) < 32,
  );
  if (breaking && lastBreak !== game.seed + "/" + breaking.id) {
    lastBreak = game.seed + "/" + breaking.id;
    const dist = Math.hypot(breaking.x - me.x, breaking.z - me.z);
    const pan = stereoSide(me, breaking.x, breaking.z, yaw);
    grain(dist / 343, 0.55, 280, 0.42 / (1 + dist * 0.045), "lowpass", pan);
    grain(
      dist / 343 + 0.07,
      0.18,
      1600,
      0.14 / (1 + dist * 0.045),
      "bandpass",
      pan,
    );
  }
  if (now < lastGrain) return;
  if (game.disaster === "tsunami") {
    const d = me.x * h.dirX + me.z * h.dirZ - h.front;
    const pressure = Math.exp(-Math.abs(d) / 40);
    const pan = stereoSide(me, me.x - h.dirX, me.z - h.dirZ, yaw);
    grain(
      0,
      0.9,
      170 + 600 * pressure,
      0.04 + 0.29 * pressure,
      "lowpass",
      pan * 0.7,
    );
    lastGrain = now + 0.58;
    return;
  }
  if (game.disaster === "tornado") {
    const core=nearestVortex(h,me.x,me.z);
    const d = Math.hypot(me.x - core.x, me.z - core.z);
    const intensity = Math.min(1, (core.radius || 12) / Math.max(1, d));
    grain(
      0,
      0.72,
      200 + 620 * intensity,
      0.04 + 0.28 * intensity,
      "bandpass",
      stereoSide(me, core.x, core.z, yaw),
    );
    lastGrain = now + 0.42;
    return;
  }
  if (game.disaster === "hail") {
    const roof = map.roofHeight(me.x, me.z, game.destroyed);
    grain(
      0,
      0.064,
      roof === null ? 1400 : 3100,
      roof === null ? 0.2 : 0.33,
      "bandpass",
    );
    lastGrain = now + 0.1 + 0.12 * Math.random();
  } else if (
    (game.disaster === "landslide" || game.disaster === "quake") &&
    game.debris.length
  ) {
    const near = game.debris.find(
      (b) =>
        Math.hypot(b.x - me.x, b.z - me.z) < 12 &&
        Math.hypot(b.vx, b.vy, b.vz) > 1,
    );
    if (near)
      grain(0, 0.42, 240, 0.37, "lowpass", stereoSide(me, near.x, near.z, yaw));
    lastGrain = now + 0.45;
  } else if (
    game.disaster === "wildfire" &&
    h.fire &&
    Math.hypot(me.x - h.fire.x, me.z - h.fire.z) < h.fire.length + 6
  ) {
    grain(0, 0.09, 1800, 0.17, "bandpass");
    lastGrain = now + 0.16 + Math.random() * 0.18;
  }
}

const heard = new Set();
let audioIsland = "", lastHaptic = 0, lastRumble = 0;

function resonance(delay, hz, endHz, duration, volume, pan, wave = "sine") {
  if (!impactBus) return;
  const t = context.currentTime + delay;
  const source = context.createOscillator(), envelope = context.createGain();
  const stereo = context.createStereoPanner?.();
  source.type = wave;
  source.frequency.setValueAtTime(hz, t);
  source.frequency.exponentialRampToValueAtTime(endHz, t + duration);
  envelope.gain.setValueAtTime(.0001, t);
  envelope.gain.exponentialRampToValueAtTime(Math.max(.001, volume), t + .018);
  envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
  source.connect(envelope);
  if (stereo) {
    stereo.pan.value = pan;
    envelope.connect(stereo); stereo.connect(impactBus);
  } else envelope.connect(impactBus);
  source.start(t); source.stop(t + duration + .01);
  source.onended = () => { source.disconnect(); envelope.disconnect(); stereo?.disconnect(); };
}

export function structuralSound(game, me, yaw, allowHaptics) {
  if (game.phase !== "impact") return;
  const key = game.seed + "/" + game.round;
  if (key !== audioIsland) { heard.clear(); audioIsland = key; }
  const events = (game.fractures || []).filter((e) => !heard.has(e.id) && Math.abs(game.elapsed - e.at) < .95)
    .map((e) => ({e, distance:Math.hypot(me.x-e.x, (me.y + 1) - e.y, me.z-e.z)}))
    .sort((a,b) => a.distance-b.distance);
  for (const {e} of events) heard.add(e.id);
  for (const {e,distance} of events.slice(0, 3)) {
    if (distance > 88) break;
    if (allowHaptics && e.stage === "break" && distance < 8 && performance.now() > lastHaptic + 800) {
      navigator.vibrate?.(20); lastHaptic = performance.now();
    }
    if (!enabled || context?.state !== "running") continue;
    const pan = stereoSide(me, e.x, e.z, yaw), delay = distance / 343;
    const loud = 1 / (1 + distance * .073);
    if (e.stage === "crack") {
      grain(delay,.21,1250,.42*loud,"bandpass",pan);
      resonance(delay+.05,310,178,.42,.11*loud,pan,"triangle");
    } else if (e.stage === "break") {
      grain(delay,.105,2600,.76*loud,"highpass",pan);
      grain(delay+.045,.54,610,.48*loud,"lowpass",pan);
      resonance(delay,100,37,.47,.22*loud,pan);
    } else if (e.stage === "slide" || e.stage === "drop") {
      grain(delay,.58,440,.42*loud,"bandpass",pan);
      resonance(delay,73,33,.67,.16*loud,pan);
    } else if (e.stage === "lift") {
      grain(delay,.47,960,.29*loud,"bandpass",pan);
    }
  }
}

export function coastalSound(game, me, map, yaw, lens, movement) {
  const h = game.hazard || {};
  let kind = "", opacity = 0, rumble = 0, pan = 0;
  if (game.mapKind === "field" && ["warning","impact"].includes(game.phase)) {
    if (game.disaster === "tsunami" && Number.isFinite(h.front)) {
      const head = me.y + 1.46;
      const depth = waterHeightAt(h, me.x, me.z) - head;
      const offset = me.x*h.dirX + me.z*h.dirZ - h.front;
      kind = depth > 0 ? "submerged" : "spray";
      opacity = depth > 0 ? Math.min(.84,.42+.13*depth)
        : h.intensity*Math.exp(-Math.abs(offset)/8)*Math.min(.52, Math.max(0,.58 + depth*.055));
      rumble = h.intensity * Math.exp(-Math.abs(offset)/42);
      pan = stereoSide(me, me.x-h.dirX, me.z-h.dirZ, yaw);
    } else if (game.disaster === "tornado" && h.radius) {
      const w = vortexAt(h, me.x, me.z, Math.max(0, me.y-map.groundHeight(me.x,me.z)));
      const roof = map.roofHeight(me.x,me.z,game.destroyed);
      const sheltered = roof != null && me.y + 1.4 < roof && map.protectedAt("tornado",me.x,me.z,game.destroyed);
      kind = "wind"; rumble = Math.min(1, w.wind/31) * (sheltered ? .34 : 1);
      opacity = rumble * .56;
      const source=nearestVortex(h,me.x,me.z);
      pan = stereoSide(me, source.x, source.z, yaw);
    } else if (game.disaster === "quake" || game.disaster === "landslide") {
      kind = "dust";
      for (const e of game.fractures || []) {
        if (e.stage === "crack") continue;
        const age = game.elapsed-e.at, dist = Math.hypot(me.x-e.x,me.z-e.z);
        if (age >= 0 && age < 2) opacity = Math.max(opacity,.56 * Math.exp(-dist/8-age/1.1));
      }
      const q = h.quake;
      if(q?.aftershock && game.phase==="impact"){
        const pulse=quakeMotionAt(q,game.elapsed,me.x,me.z);
        rumble=Math.min(1,h.intensity*pulse.level);
        const src=pulse.after>.05?q.aftershock:q;
        pan=stereoSide(me,src.x,src.z,yaw);
      } else if (q && game.phase === "impact") {
        const distance = Math.hypot(me.x-q.x,me.z-q.z);
        const arrival = ((q.pulse-distance/q.speed)%q.cycle + q.cycle)%q.cycle;
        rumble = h.intensity*Math.exp(-arrival*1.9-distance/190);
        pan = stereoSide(me,q.x,q.z,yaw);
      }
    }
  }
  lens.dataset.kind = kind; lens.style.opacity = String(opacity*(movement ? 1 : .55));
  if (rumble < .08 || !enabled || context?.state !== "running" || context.currentTime < lastRumble) return;
  lastRumble = context.currentTime + .34;
  grain(0,.62,240 + 170*rumble,.09*rumble,"lowpass",pan);
  resonance(0, game.disaster === "quake" ? 64 : 80,44,.54,.14*rumble,pan);
}

let groundIsland = -1,
  groundTick = -1;
export function groundSound(state, me, plan, yaw, haptics) {
  if (groundIsland !== state.seed) {
    groundIsland = state.seed;
    groundTick = state.collapse.t - 0.16;
  }
  const t = state.collapse.t;
  if (t - groundTick < 0.28) return;
  const from = Math.max(t - 0.55, groundTick);
  groundTick = t;
  let nearest = null;
  const cx = Math.floor(me.x / CELL),
    cz = Math.floor(me.z / CELL);
  for (let j = cz - 5; j <= cz + 5; j++)
    for (let i = cx - 5; i <= cx + 5; i++) {
      const z = (j + 0.5) * CELL,
        x = (i + 0.5) * CELL + faultShift(z),
        at = failureAt(plan, x, z);
      const snap = at > from && at <= t,
        warning = at - CRACK_LEAD > from && at - CRACK_LEAD <= t;
      if (!snap && !warning) continue;
      const distance = Math.hypot(me.x - x, me.z - z);
      if (!nearest || distance < nearest.distance)
        nearest = { x, z, snap, distance };
    }
  if (!nearest) return;
  const { x, z, snap, distance } = nearest;
  if (haptics && snap && distance < 6 && performance.now() > lastHaptic + 850) {
    navigator.vibrate?.(24);
    lastHaptic = performance.now();
  }
  if (!enabled || context?.state !== "running") return;
  const gain = 1 / (1 + distance * 0.15),
    side = stereoSide(me, x, z, yaw),
    delay = distance / 343;
  grain(
    delay,
    snap ? 0.39 : 0.12,
    snap ? 540 : 1650,
    (snap ? 0.62 : 0.37) * gain,
    snap ? "lowpass" : "highpass",
    side,
  );
  if (snap) resonance(delay + 0.03, 82, 30, 0.65, 0.25 * gain, side);
}

// Short synthesized sounds for item effects: a two-tone horn, a firework crackle, a pop.
export function itemSound(kind) {
  if (!context || !enabled) return;
  const t = context.currentTime;
  const tone = (freq, start, length, type = "square", level = 0.08) => {
    const o = context.createOscillator(), g = context.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t + start);
    g.gain.setValueAtTime(0.0001, t + start);
    g.gain.exponentialRampToValueAtTime(level, t + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + start + length);
    o.connect(g);
    g.connect(context.destination);
    o.start(t + start);
    o.stop(t + start + length + 0.02);
  };
  if (kind === "horn") {
    tone(392, 0, 0.32);
    tone(523, 0.3, 0.42);
  } else if (kind === "firework") {
    tone(180, 0, 0.5, "sine", 0.05);
    for (let i = 0; i < 6; i++) tone(900 + i * 140, 0.55 + i * 0.05, 0.12, "triangle", 0.03);
  } else tone(kind === "slip" ? 260 : 640, 0, 0.16, "sine", 0.06);
}
