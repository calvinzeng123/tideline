// Shared by the room and both views. One number per instant says how hard the
// current round has become: 0 at the start of round one, 1 from the final
// ten seconds onward. Hazards read it instead of their own fixed tuning.
export const FINAL_SECONDS = 10;
const CURVE = 1.15;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Later rounds of one cycle start part of the way up the curve.
export function roundBase(round) {
  return Math.min(0.36, Math.max(0, (round - 1) * 0.06));
}

function rampSeconds(duration) {
  return Math.max(0.001, duration - FINAL_SECONDS);
}

export function pressureAt(elapsed, duration, round = 1) {
  const base = roundBase(round);
  const u = clamp(elapsed / rampSeconds(duration), 0, 1);
  return u >= 1 ? 1 : base + (1 - base) * u ** CURVE;
}

// Natural force multiplier: softer than the old fixed tuning at first, harsher at the end.
export const severity = (p) => 0.55 + 0.55 * p;
// Machinery tempo multiplier.
export const tempo = (p) => 1 + 0.8 * p;

// Integral of tempo over time: a machine clock that runs faster as pressure rises.
export function warpedTime(elapsed, duration, round = 1) {
  if (!(elapsed > 0)) return Number.isFinite(elapsed) ? elapsed : 0;
  const base = roundBase(round),
    ramp = rampSeconds(duration);
  const inRamp = Math.min(elapsed, ramp),
    u = inRamp / ramp;
  const area = base * inRamp + ((1 - base) * ramp * u ** (CURVE + 1)) / (CURVE + 1) + Math.max(0, elapsed - ramp);
  return elapsed + 0.8 * area;
}

export function cycleWarning(round) {
  return Math.max(4, 8 - Math.floor((round - 1) / 2));
}

export function pressureLabel(p, remaining) {
  if (remaining <= FINAL_SECONDS + 1e-6 || p >= 1) return "绝境";
  return p < 0.4 ? "起势" : "扩张";
}

// The clock machines, cabin breakup and ground collapse follow during impact.
export function machineTime(state, elapsed) {
  if (!state?.cycle || state.phase !== "impact" || !(elapsed >= 0)) return elapsed;
  return warpedTime(elapsed, state.duration, state.stage);
}

// Repeating launches (waves, shocks, strikes) whose period shrinks from `slow` to `fast`.
// Returns the latest launch at or before `t`, the one before it, and its index.
export function pulseClock(t, duration, round, slow, fast) {
  let index = 0,
    last = 0,
    prev = -Infinity;
  for (;;) {
    const next = last + slow + (fast - slow) * pressureAt(last, duration, round);
    if (next > t) return { index, last, prev };
    prev = last;
    last = next;
    index++;
  }
}

// First moment of a round at which pressure reaches `target`.
export function timeAtPressure(target, duration, round) {
  const base = roundBase(round);
  if (target <= base) return 0;
  if (target >= 1) return Math.max(0, duration - FINAL_SECONDS);
  return ((target - base) / (1 - base)) ** (1 / CURVE) * Math.max(0.001, duration - FINAL_SECONDS);
}

// Wing machinery does not level off: after reaching 1.8x as the final ten seconds begin,
// it keeps accelerating to about 3.2x when the round ends.
const SURGE = 1.4, SURGE_CURVE = 1.3;
export function flightRate(state, elapsed) {
  if (!state?.cycle || state.phase !== "impact") return 1;
  const into = Math.max(0, elapsed - (state.duration - FINAL_SECONDS));
  return tempo(pressureAt(elapsed, state.duration, state.stage)) + SURGE * (Math.min(into, FINAL_SECONDS) / FINAL_SECONDS) ** SURGE_CURVE;
}
export function flightTime(state, elapsed) {
  const base = machineTime(state, elapsed);
  if (!state?.cycle || state.phase !== "impact" || !(elapsed >= 0)) return base;
  const into = Math.min(FINAL_SECONDS, Math.max(0, elapsed - (state.duration - FINAL_SECONDS)));
  return base + (SURGE * FINAL_SECONDS * (into / FINAL_SECONDS) ** (SURGE_CURVE + 1)) / (SURGE_CURVE + 1);
}

// Rotation rounds close every flight deck with a crosswind over its last FINAL_SECONDS,
// turning a quarter every CROSSWIND_TURN seconds. The room pushes players with it; the
// views read the same rule to warn, draw and sound it. `remaining` is the round's time left.
export const CROSSWIND_TURN = 3.5;
export const CROSSWIND_LEAD = 4;
const CROSSWIND_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function crosswindAt(seed, turn) {
  const [dx, dz] = CROSSWIND_DIRS[(turn + (seed % 4)) % 4];
  return { dx, dz };
}
export function deckCrosswind(state, elapsed, remaining) {
  if (!state?.cycle || state.phase !== "impact" || !(remaining <= FINAL_SECONDS)) return null;
  const turn = Math.floor(elapsed / CROSSWIND_TURN);
  const { dx, dz } = crosswindAt(state.seed, turn);
  return { dx, dz, acceleration: 7.5, warning: 0, key: "final-" + (turn + (state.seed % 4)),
    turnIn: CROSSWIND_TURN * (turn + 1) - elapsed, next: crosswindAt(state.seed, turn + 1) };
}
// Before it starts: seconds until the crosswind and the way it will first blow.
export function crosswindAhead(state, elapsed, remaining) {
  if (!state?.cycle || state.phase !== "impact" || !(remaining > FINAL_SECONDS) || remaining > FINAL_SECONDS + CROSSWIND_LEAD)
    return null;
  const start = elapsed + remaining - FINAL_SECONDS;
  return { in: remaining - FINAL_SECONDS, ...crosswindAt(state.seed, Math.floor(start / CROSSWIND_TURN)) };
}
