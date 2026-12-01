import { CABIN_LENGTH, CABIN_PANELS, CABIN_WIDTH, CABIN_Y, cabinPose } from "./cabin.js";

// The cabin is narrow. A wider transverse scale keeps the port and starboard
// floor panels distinct on the small circular touch-control display.
export function drawCabinRadar(ctx, size, state, selfId, yaw) {
  const cabin = state.cabin;
  const expanded = size > 300;
  const sx = size * .48 / CABIN_WIDTH, sz = size * .77 / CABIN_LENGTH;
  const x = meters => size / 2 + meters * sx;
  const z = meters => size / 2 + meters * sz;
  const gaps = new Set(cabin?.breaks?.map(mark => mark.id));
  const warnings = new Map(cabin?.warnings?.map(mark => [mark.id, mark]));
  const time = cabin?.t ?? 0;
  ctx.save();
  ctx.fillStyle = "#112c37";
  ctx.fillRect(0, 0, size, size);
  for (const panel of CABIN_PANELS) {
    const left = x(panel.x - panel.w/2), top = z(panel.z - panel.d/2);
    const w = panel.w*sx, h = panel.d*sz, gone = gaps.has(panel.id);
    const mark = warnings.get(panel.id);
    ctx.fillStyle = gone ? "#193b4a" : mark ? "#b96525" : "#607d80";
    ctx.fillRect(left+1, top+1, w-2, h-2);
    ctx.strokeStyle = gone ? "#658690" : mark ? "#ffe8a0" : "#b1caca";
    ctx.lineWidth = expanded ? 2.2 : 1.3;
    ctx.setLineDash(gone ? [3,4] : []);
    ctx.strokeRect(left+1.2, top+1.2, w-2.4, h-2.4);
    ctx.setLineDash([]);
    if (mark && !gone) {
      ctx.save();
      ctx.beginPath(); ctx.rect(left+2,top+2,w-4,h-4); ctx.clip();
      ctx.strokeStyle = Math.sin(time*6)>0 ? "#fadc83" : "#e4b160";
      ctx.lineWidth = expanded ? 2.5 : 1.6;
      const spacing = Math.max(5,size*.032);
      ctx.beginPath();
      for (let i = -h; i < w; i += spacing) {
        ctx.moveTo(left+i,top+h);
        ctx.lineTo(left+i+h,top);
      }
      ctx.stroke(); ctx.restore();
      if (expanded) {
        const seconds = Math.max(0,Math.ceil(mark.fall-time));
        ctx.font = "bold 15px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#532d19";
        ctx.fillRect(left+w*.5-14,top+h*.5-10,28,20);
        ctx.fillStyle = "#fff5c9";
        ctx.fillText(seconds+"s",left+w*.5,top+h*.5);
      }
    } else if (!gone) {
      // Two seat rows along each window; the clear strip always faces the aisle.
      ctx.fillStyle = "#809b99";
      const seatX = left + (panel.col===0 ? .11 : .49) * w;
      for (const fraction of [.24,.61])
        ctx.fillRect(seatX,top+fraction*h,w*.40,Math.max(2,h*.12));
    }
  }
  if (expanded) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 15px sans-serif"; ctx.fillStyle = "#d8e8e7";
    ctx.fillText("机头",size/2,size*.06);
    ctx.fillText("机尾",size/2,size*.945);
  } else {
    ctx.beginPath(); ctx.moveTo(size*.5,size*.072);
    ctx.lineTo(size*.47,size*.096); ctx.lineTo(size*.53,size*.096);
    ctx.fillStyle="#b8d1ce"; ctx.fill();
  }

  if (cabin && state.phase==="impact") {
    const force = cabinPose(state.seed,time,state.cabin?.kind);
    const strength = Math.hypot(force.ax,force.az);
    if (strength > 1.2) {
      const angle = Math.atan2(force.az*sz,force.ax*sx);
      const length=size*Math.min(.13,.055+.007*strength);
      ctx.save(); ctx.translate(size*.84,size*.5); ctx.rotate(angle);
      ctx.lineWidth=expanded?3.5:2.8; ctx.strokeStyle="#9eeaff";
      ctx.lineCap="round"; ctx.lineJoin="round";
      ctx.beginPath(); ctx.moveTo(-length*.5,0); ctx.lineTo(length*.5,0);
      ctx.moveTo(length*.15,-length*.26); ctx.lineTo(length*.5,0); ctx.lineTo(length*.15,length*.26);
      ctx.stroke();ctx.restore();
      if (expanded) {
        ctx.font="14px sans-serif";ctx.fillStyle="#bcecf3";
        ctx.fillText("推力",size*.84,size*.60);
      }
    }
    for (const body of cabin.loose || []) {
      if (body.y < CABIN_Y-1 || Math.abs(body.x)>CABIN_WIDTH/2 || Math.abs(body.z)>CABIN_LENGTH/2) continue;
      ctx.fillStyle="#f3bd77";
      const side = expanded?7:4;
      ctx.fillRect(x(body.x)-side/2,z(body.z)-side/2,side,side);
    }
  }
  for (const signal of state.signals || []) {
    ctx.beginPath(); ctx.arc(x(signal.x), z(signal.z), expanded ? 8 : 5, 0, 2*Math.PI);
    ctx.strokeStyle = signal.kind==="danger" ? "#ff816b" : "#c8f69d";
    ctx.lineWidth=2; ctx.stroke();
  }
  // Render the viewed player last so overlapping players cannot obscure their heading.
  const roster=state.players.filter(p=>!p.spectating && p.space!=="safe");
  for (const p of [...roster.filter(p=>p.id!==selfId), ...roster.filter(p=>p.id===selfId)]) {
    ctx.save(); ctx.translate(x(p.x),z(p.z));
    ctx.fillStyle = !p.alive ? "#ff8e7a" : p.id===selfId ? "#f6fff0" : "#79e0ff";
    ctx.strokeStyle = "#163e47"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (p.id===selfId) {
      ctx.rotate(Math.atan2(-Math.sin(yaw)*sx,Math.cos(yaw)*sz));
      const r = expanded ? 11 : 8;
      ctx.moveTo(0,-r);ctx.lineTo(r*.68,r*.62);ctx.lineTo(0,r*.33);
      ctx.lineTo(-r*.68,r*.62);ctx.closePath();
    } else ctx.arc(0,0,expanded?5:3.9,0,Math.PI*2);
    ctx.fill();ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
