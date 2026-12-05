import { CASTLE_ID, courseFrame, courseLayout, trapById, trapLive, trapReady } from "./course.js";

// The course from above, scrolled to follow you (or the warden's view), up the track.
export function drawCourseRadar(ctx, size, state, selfId, yaw, large, focus = null) {
  const c = state.course, L = courseLayout(state.flight);
  if (!L) return;
  const self = state.players.find((p) => p.id === selfId);
  const center = focus || self || { x: 0, z: L.spawn.z };
  const scale = large ? size / 120 : size / 70, mid = size / 2;
  const sx = (x) => mid + (x - center.x) * scale, sz = (z) => mid + (z - center.z) * scale;
  ctx.save();
  ctx.fillStyle = state.flight === CASTLE_ID ? "#0f2b2a" : "#0c3550";
  ctx.fillRect(0, 0, size, size);
  for (const b of L.blocks) {
    ctx.fillStyle = b.kind === "wall" || b.kind === "pillar" || b.kind === "tower" ? "#8c7a66"
      : b.kind === "bridge" ? "#b88a58" : b.kind === "pad" ? "#e8935a" : state.flight === CASTLE_ID ? "#b9b3a4" : "#d7e3e8";
    ctx.fillRect(sx(b.x0), sz(b.z0), (b.x1 - b.x0) * scale, (b.z1 - b.z0) * scale);
  }
  ctx.lineWidth = 2;
  L.checkpoints.forEach((cp, i) => {
    const passed = c?.runners?.[selfId]?.cp > i;
    ctx.strokeStyle = passed ? "#8cffc8" : "#ffb34a";
    ctx.beginPath();
    ctx.moveTo(sx(-9), sz(cp.z));
    ctx.lineTo(sx(9), sz(cp.z));
    ctx.stroke();
  });
  ctx.strokeStyle = "#ffffff";
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(sx(-9), sz(L.finishZ));
  ctx.lineTo(sx(9), sz(L.finishZ));
  ctx.stroke();
  ctx.setLineDash([]);
  if (c) {
    const frame = courseFrame(state.flight, c, c.t);
    for (const w of frame.warnings) {
      ctx.fillStyle = w.style === "mint" ? "#78eab8aa" : "#ff973f99";
      ctx.fillRect(sx(w.x - w.w / 2), sz(w.z - w.d / 2), w.w * scale, w.d * scale);
    }
    ctx.fillStyle = "#ffb561";
    for (const b of frame.bodies) {
      if (b.shape === "sphere") {
        ctx.beginPath();
        ctx.arc(sx(b.x), sz(b.z), b.r * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.shape === "bar") {
        const dx = Math.cos(b.angle) * b.length / 2, dz = Math.sin(b.angle) * b.length / 2;
        ctx.strokeStyle = "#ffce64";
        ctx.beginPath();
        ctx.moveTo(sx(b.x - dx), sz(b.z - dz));
        ctx.lineTo(sx(b.x + dx), sz(b.z + dz));
        ctx.stroke();
      } else ctx.fillRect(sx(b.x - b.w / 2), sz(b.z - b.d / 2), b.w * scale, b.d * scale);
    }
    ctx.font = "bold " + (large ? 15 : 11) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const trap of c.traps) {
      ctx.fillStyle = trapLive(trap, c.t) ? "#ff6a3a" : trapReady(trap, c.t) ? "#ffe08a" : "#8b9296";
      ctx.fillText(trapById[trap.kind].icon, sx(trap.x), sz(trap.z));
    }
  }
  for (const p of state.players) {
    if (p.space !== "field" || p.spectating) continue;
    const me = p.id === selfId;
    ctx.fillStyle = me ? "#cdff69" : c?.warden === p.id ? "#e8b64a" : "#ffffff";
    ctx.beginPath();
    if (me) {
      const a = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
      ctx.save();
      ctx.translate(sx(p.x), sz(p.z));
      ctx.rotate(-yaw);
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      void a;
    } else {
      ctx.arc(sx(p.x), sz(p.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
