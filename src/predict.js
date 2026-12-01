// Online, your own character answers your keys at once instead of waiting a network round
// trip. The predicted position runs ahead with your input and is continuously pulled toward
// where the room says you are (extrapolated by your velocity over the network delay).
const SNAP = 3.5; // metres: beyond this the prediction is wrong (teleport, knock-back) — snap.

export function createSelfPredictor() {
  let x = null, z = null, round = null, heading = null, fresh = 0;
  return {
    reset() {
      x = z = null;
    },
    // move: {x, z, sprint} as sent to the room; latency in seconds (half RTT + tick spacing).
    apply(state, id, move, dt, latency) {
      const own = state?.players?.find((p) => p.id === id);
      const key = state ? state.seed + "/" + state.phase : null;
      const free = own && own.alive !== false && !own.spectating && own.holdPanel == null && !(own.stun > 0) && own.grounded !== false;
      if (!own || !free || key !== round) {
        round = key;
        x = z = null;
        return state;
      }
      const lead = Math.min(0.35, Math.max(0, latency));
      const tx = own.x + (own.vx || 0) * lead,
        tz = own.z + (own.vz || 0) * lead;
      if (x == null || Math.hypot(x - tx, z - tz) > SNAP) {
        x = tx;
        z = tz;
      }
      const mx = move?.x || 0, mz = move?.z || 0, len = Math.max(1, Math.hypot(mx, mz));
      // A new direction is trusted fully until the room can have answered (~0.3 s);
      // after that, move only as fast as the room actually moves you (walls stop you).
      const dir = Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : null;
      if (dir == null) fresh = 0;
      else if (heading == null || Math.abs(Math.atan2(Math.sin(dir - heading), Math.cos(dir - heading))) > 0.5) fresh = 0.3;
      heading = dir;
      fresh = Math.max(0, fresh - dt);
      // The room's last word on your gait (water, items, slow-downs), else the plain pace.
      const speed = own.intent > 0 ? own.intent : move?.sprint ? 6.2 : 4.5;
      const along = dir == null ? 0 : ((own.vx || 0) * mx + (own.vz || 0) * mz) / len / speed;
      const trust = fresh > 0 ? 1 : Math.max(0, Math.min(1, along));
      x += (mx / len) * speed * trust * dt;
      z += (mz / len) * speed * trust * dt;
      const pull = 1 - Math.exp(-dt * 7);
      x += (tx - x) * pull;
      z += (tz - z) * pull;
      const yaw = dir ?? own.yaw;
      return { ...state, players: state.players.map((p) => (p === own ? { ...p, x, z, yaw } : p)) };
    },
  };
}
