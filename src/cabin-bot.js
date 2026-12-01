import {CABIN_PANELS, cabinNeighbors, cabinPanelAt, cabinPose, cabinHandleAt, cabinHandlePoint} from "./cabin.js";

function aisleSpot(panel, slot) {
  return {x:panel.col===0 ? -1.02 : 1.02, z:panel.z + ((slot%3)-1)*.83};
}

// Search only the published floor. A passage through a bay already under
// warning is available if peeling has temporarily split the safe neighbours.
function nextPanel(cabin, start, p) {
  const broken = new Set(cabin.breaks.map(b=>b.id));
  const warned = new Set(cabin.warnings.map(b=>b.id));
  if (start>=0 && !broken.has(start) && !warned.has(start)) return start;
  const distance = new Map(), firstStep = new Map();
  const queue = [];
  function consider(id, cost, step) {
    if (broken.has(id) || cost >= (distance.get(id) ?? Infinity)) return;
    distance.set(id,cost); firstStep.set(id,step); queue.push(id);
  }
  if (start>=0) {
    for (const id of cabinNeighbors(start)) {
      const spot=aisleSpot(CABIN_PANELS[id],p.slot);
      consider(id,Math.hypot(spot.x-p.x,spot.z-p.z),id);
    }
  } else {
    for (const panel of CABIN_PANELS) {
      const spot=aisleSpot(panel,p.slot);
      consider(panel.id,Math.hypot(spot.x-p.x,spot.z-p.z),panel.id);
    }
  }
  // There are ten floor bays. Visiting by cost lets an accessible side aisle
  // win over a route through already fractured bays.
  while (queue.length) {
    queue.sort((a,b)=>distance.get(a)-distance.get(b));
    const at=queue.shift();
    if (!warned.has(at)) return firstStep.get(at);
    for (const id of cabinNeighbors(at)) {
      if (id===start) continue;
      consider(id,distance.get(at)+6,firstStep.get(at));
    }
  }
  return start;
}

export function cabinBotInput(game,p, toggleHold) {
  const cabin=game.cabin;
  const here=cabinPanelAt(p.x,p.z);
  if (!cabin) return {x:0,z:0,jump:false,sprint:false};
  const warned=cabin.warnings.some(mark=>mark.id===here);
  if (Number.isInteger(p.holdPanel)) {
    if (!warned) return {x:0,z:0,jump:false,sprint:false};
    toggleHold(game,p.id,false);
  }
  const target=nextPanel(cabin,here,p);
  if (target<0) return {x:0,z:0,jump:false,sprint:false};
  const bay=CABIN_PANELS[target];
  const spot=aisleSpot(bay,p.slot);
  const force=game.phase==="impact" ? cabinPose(game.seed,cabin.t,cabin.kind) : {ax:0,az:0};
  // Move behind the trolley's line of travel without stepping into an adjacent gap.
  for(const body of cabin.loose){
    if (Math.abs(body.y-p.y) > 2 || Math.hypot(body.vx,body.vz)<1.5) continue;
    const bx=body.x+body.vx*.42, bz=body.z+body.vz*.42;
    if (Math.abs(bx-spot.x)<1.05 && Math.abs(bz-spot.z)<1.38)
      spot.z=bay.z+(spot.z>=bz?1:-1)*1.3;
  }
  // In the aircraft's rotating frame the usual ground friction damps drift.
  // Command opposing velocity with a short acceleration lead, just as a human
  // pushing the touch stick against a gust can hold position.
  const brace = here===target && !warned && (p.slot===1 || cabin.breaks.length===9) &&
    !game.players.some(q=>q!==p && q.alive && q.space===p.space && q.holdPanel===target);
  if (brace) {
    if (cabinHandleAt(cabin,p)===target && toggleHold(game,p.id,true))
      return {x:0,z:0,jump:false,sprint:false};
    const rail=cabinHandlePoint(target);
    spot.z=rail.z;
    // First take the central aisle to the gap behind the seat, then cross the row.
    if (Math.abs(p.z-rail.z)<.34 || Math.abs(p.x)>1.65)
      spot.x=rail.x*.82;
  }
  const vx=(spot.x-p.x)*2.05-(p.driftX||0)-force.ax*.14;
  const vz=(spot.z-p.z)*2.05-(p.driftZ||0)-force.az*.14;
  const norm=Math.max(6.2,Math.hypot(vx,vz));
  return {x:vx/norm,z:vz/norm,jump:false,sprint:true};
}
