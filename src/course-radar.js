import { CASTLE_ID, PLANK_ID, PAD_SIZE, PLANK_W, plankSpan, WALL_ID, COLOR_ID, HEX_ID, TAG_ID, COLORS, GRID, CELL, HEX_SIZE, courseFrame, courseLayout, trapById, trapLive, trapReady, wallPieces, WALL_DEPTH } from "./course.js";

// The course from above, scrolled to follow you (or the warden's view), up the track.
export function drawCourseRadar(ctx, size, state, selfId, yaw, large, focus = null) {
  const c = state.course, L = courseLayout(state.flight);
  if (!L) return;
  const self = state.players.find((p) => p.id === selfId);
  const arena = L.arena;
  const center = arena ? { x: 0, z: state.flight === WALL_ID ? -2 : 0 } : focus || self || { x: 0, z: L.spawn.z };
  const span = state.flight === TAG_ID ? 38 : state.flight === HEX_ID ? 26 : 30;
  const scale = arena ? size / (large ? span : span - 2) : large ? size / 120 : size / 70, mid = size / 2;
  const sx = (x) => mid + (x - center.x) * scale, sz = (z) => mid + (z - center.z) * scale;
  ctx.save();
  ctx.fillStyle = state.flight === CASTLE_ID ? "#0f2b2a" : "#0c3550";
  ctx.fillRect(0, 0, size, size);
  const frame = c ? courseFrame(state.flight, c, c.t) : null;
  if (state.flight === PLANK_ID && frame?.pads) {
    for (const st of frame.planks) {
      const k = L.planks[st.i], [lo, hi] = plankSpan(L, c.plan, k, st.extent);
      if (hi - lo < 0.05) continue;
      ctx.fillStyle = st.warn > 0 ? "#ffd24a" : "#c99a62";
      if (k.axis === "x") ctx.fillRect(sx(lo), sz(k.at - PLANK_W / 2), (hi - lo) * scale, PLANK_W * scale);
      else ctx.fillRect(sx(k.at - PLANK_W / 2), sz(lo), PLANK_W * scale, (hi - lo) * scale);
    }
    for (const st of frame.pads) {
      if (st.gone) continue;
      const q = L.pads[st.i], h = st.half;
      ctx.fillStyle = st.warn > 0 ? "#ff6a4a" : "#9fd8cf";
      ctx.fillRect(sx(q.x - h), sz(q.z - h), 2 * h * scale, 2 * h * scale);
    }
  }
  if (state.flight === COLOR_ID) {
    const board = frame?.board, H = GRID * CELL / 2;
    for (let i = 0; i < GRID * GRID; i++) {
      const k = board ? Number(board.cells[i]) : i % COLORS.length;
      if (board?.phase === "drop" && board.safe != null && k !== board.safe) continue;
      ctx.globalAlpha = board?.phase === "show" && board.safe != null && k !== board.safe ? 0.45 : 1;
      ctx.fillStyle = COLORS[k].hex;
      ctx.fillRect(sx(-H + (i % GRID) * CELL) + 0.5, sz(-H + Math.floor(i / GRID) * CELL) + 0.5, CELL * scale - 1, CELL * scale - 1);
    }
    ctx.globalAlpha = 1;
  }
  if (state.flight === HEX_ID) {
    // The layer you are on (or the highest still standing below you).
    const y = self?.y ?? L.layers[0];
    const layer = Math.max(0, L.layers.findIndex((top) => top <= y + 0.6));
    const gone = new Map((frame?.tiles ?? []).filter((t) => t.layer === layer).map((t) => [t.i, t]));
    const r = HEX_SIZE * scale * 0.92;
    for (const cell of L.cells) {
      const st = gone.get(cell.i);
      if (st?.fall != null) continue;
      ctx.fillStyle = st ? "#ff8a6a" : ["#e9f7ff", "#9fe3f0", "#6fb4ea"][layer];
      ctx.beginPath();
      for (let k = 0; k < 6; k++) ctx.lineTo(sx(cell.x) + Math.cos(k * Math.PI / 3) * r, sz(cell.z) + Math.sin(k * Math.PI / 3) * r);
      ctx.fill();
    }
  }
  for (const b of L.blocks) {
    if (b.kind === "disc" || b.tone === "neon" || state.flight === PLANK_ID) continue;
    ctx.fillStyle = b.kind === "container" ? ["#c8402f", "#2f6fb8", "#3c9a5a", "#e08a2a"][b.tone ?? 0] : b.kind === "crate" ? "#c9925a"
      : b.tone === "court" ? "#cdb48a" : b.tone === "pier" ? "#8f8070" : b.kind === "ruin" ? "#a88a66"
      : b.kind === "wall" || b.kind === "pillar" || b.kind === "tower" ? "#8c7a66"
      : b.kind === "bridge" ? "#b88a58" : b.kind === "pad" ? "#e8935a" : state.flight === CASTLE_ID ? "#b9b3a4" : "#d7e3e8";
    ctx.fillRect(sx(b.x0), sz(b.z0), (b.x1 - b.x0) * scale, (b.z1 - b.z0) * scale);
  }
  if (frame?.zone) {
    const z = frame.zone, held = c?.hold;
    ctx.fillStyle = held === "contested" ? "#ff7a4a66" : held ? "#8cffc866" : "#ffd25a66";
    ctx.strokeStyle = held === "contested" ? "#ff7a4a" : held ? "#8cffc8" : "#ffd25a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx(z.x), sz(z.z), z.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (z.next) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(sx(z.next.x), sz(z.next.z), z.r * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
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
  if (Number.isFinite(L.finishZ)) {
    ctx.strokeStyle = "#ffffff";
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx(-9), sz(L.finishZ));
    ctx.lineTo(sx(9), sz(L.finishZ));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const w of frame?.walls ?? []) {
    ctx.fillStyle = "#ff8a3d";
    for (const q of wallPieces(w)) if (q.y0 < 0.5) ctx.fillRect(sx(q.x0), sz(w.z - WALL_DEPTH / 2) - 1, (q.x1 - q.x0) * scale, Math.max(2, WALL_DEPTH * scale));
  }
  if (c) {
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
    if (frame.pusher) {
      ctx.fillStyle = "#ff4a2a";
      ctx.fillRect(sx(-22), sz(frame.pusher.z) - 2, 44 * scale, 4);
    }
    for (const trap of c.traps) {
      ctx.fillStyle = trapLive(trap, c.t) ? "#ff6a3a" : trap.auto ? "#7fe8ff" : trapReady(trap, c.t) ? "#ffe08a" : "#8b9296";
      ctx.fillText(trapById[trap.kind].icon, sx(trap.x), sz(trap.z));
    }
  }
  for (const p of state.players) {
    if (p.space !== "field" || p.spectating) continue;
    const me = p.id === selfId;
    const shark = c?.sharks?.[p.id] != null;
    ctx.fillStyle = me ? (shark ? "#ff5a4a" : "#cdff69") : shark ? "#ff3a2a" : c?.warden === p.id ? "#e8b64a" : "#ffffff";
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
      ctx.arc(sx(p.x), sz(p.z), shark ? 4.4 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
