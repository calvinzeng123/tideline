import { CABIN_DOORS, CABIN_LENGTH, CABIN_PANELS, CABIN_PARTITIONS, CABIN_SEATS, CABIN_WIDTH, CABIN_Y, PARTITION_GAP, cabinAirflow, cabinDoorOpen, cabinHandlePoint, cabinPose } from "./cabin.js";

// The cabin is narrow. A wider transverse scale keeps the port and starboard
// floor panels distinct on the small circular touch-control display.
export function drawCabinRadar(ctx, size, state, selfId, yaw) {
  const cabin = state.cabin;
  const expanded = size > 300;
  const sx = size * .48 / CABIN_WIDTH, sz = size * .77 / CABIN_LENGTH;
  const x = meters => size / 2 + meters * sx;
  const z = meters => size / 2 + meters * sz;
  const warned = new Set(cabin?.warnings?.map(mark => mark.id));
  const time = cabin?.t ?? 0;
  ctx.save();
  ctx.fillStyle = "#112c37";
  ctx.fillRect(0, 0, size, size);
  // Floor, tinted by the draught: calm is the floor colour, a stream turns red.
  const step = .6;
  for (let gx = -CABIN_WIDTH/2; gx < CABIN_WIDTH/2 - 1e-6; gx += step) {
    for (let gz = -CABIN_LENGTH/2; gz < CABIN_LENGTH/2 - 1e-6; gz += step) {
      const k = cabin ? Math.min(1, cabinAirflow(cabin, gx+step/2, CABIN_Y+1, gz+step/2).strength / 14) : 0;
      ctx.fillStyle = `rgb(${Math.round(96+150*k)},${Math.round(125-70*k)},${Math.round(128-80*k)})`;
      ctx.fillRect(x(gx), z(gz), step*sx+.6, step*sz+.6);
    }
  }
  ctx.fillStyle = "#809b99";
  for (const seat of CABIN_SEATS)
    ctx.fillRect(x(seat.x-seat.w/2), z(seat.z-seat.d/2), seat.w*sx, Math.max(2, seat.d*sz));
  // Bulkheads with the aisle open in the middle.
  ctx.fillStyle = "#e6efe9";
  for (const wall of CABIN_PARTITIONS) for (const side of [-1,1]) {
    const a = side*PARTITION_GAP, b = side*CABIN_WIDTH/2;
    ctx.fillRect(Math.min(x(a),x(b)), z(wall)-1.5, Math.abs(x(b)-x(a)), 3);
  }
  // Grab rails.
  for (const panel of CABIN_PANELS) {
    const rail = cabinHandlePoint(panel.id);
    ctx.fillStyle = "#ffc34f";
    ctx.fillRect(x(rail.x)-(expanded?4:2.5), z(rail.z)-(expanded?7:4.5), expanded?8:5, expanded?14:9);
  }
  // Doors: grey shut, flashing while warned, red once open.
  for (const door of CABIN_DOORS) {
    const isOpen = cabinDoorOpen(cabin, door.id), alarm = warned.has(door.id);
    ctx.fillStyle = isOpen ? "#ff5a3c" : alarm ? (Math.sin(time*12) > 0 ? "#ffd65c" : "#ff8a2c") : "#9db2b5";
    const w = expanded ? 9 : 6;
    ctx.fillRect(door.side > 0 ? x(CABIN_WIDTH/2) - w/2 : x(-CABIN_WIDTH/2) - w/2, z(door.z-door.half), w, door.half*2*sz);
    if (alarm && expanded) {
      const mark = cabin.warnings.find(w => w.id === door.id);
      ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff5c9";
      ctx.fillText(Math.max(0, Math.ceil(mark.fall-time)) + "s", x(door.side*CABIN_WIDTH/2) - door.side*18, z(door.z));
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
