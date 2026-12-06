import { machineTime } from "./pressure.js";
// Cabin-local axes: right, up, aft. Metres and seconds throughout.
export const CABIN_ID = "flight-cabin";
// The subway car shares the cabin's bays, rails and breakup physics with its own ride.
export const SUBWAY_ID = "subway-car";
export const isCabinRide = (id) => id === CABIN_ID || id === SUBWAY_ID;
export const CABIN_Y = 12, CABIN_WIDTH = 7.2, CABIN_ROWS = 8, CABIN_BAY = 4.6;
export const CABIN_LENGTH = CABIN_ROWS * CABIN_BAY;
export const CABIN_CEILING = CABIN_Y + 3.35;
const W = CABIN_WIDTH / 2, D = CABIN_BAY, G = 9.81;
export const CABIN_PANELS = Array.from({length:CABIN_ROWS*2}, (_,id) => ({
  id, row:Math.floor(id/2), col:id%2, w:W, d:D,
  x:(id%2-.5)*W, z:(Math.floor(id/2)-(CABIN_ROWS-1)/2)*D,
}));
// Bulkheads split the fuselage into four sections. Each leaves the central aisle open,
// so air drawn towards an open door funnels through the aisle; the window bays behind
// a bulkhead stay in its lee.
export const PARTITION_GAP = .85, PARTITION_DEPTH = .24;
export const CABIN_PARTITIONS = [-2*D, 0, 2*D];
export const cabinSection = z => CABIN_PARTITIONS.filter(p => z > p).length;
// Plug doors in the side wall: front, over-wing and rear, on both sides.
export const DOOR_ROWS = [0, 3, 7], DOOR_HALF = .62, DOOR_HEIGHT = 2.05;
export const CABIN_DOORS = DOOR_ROWS.flatMap((row,i) => [-1,1].map((side,j) => ({
  id:i*2+j, row, side, x:side*W, z:(row-(CABIN_ROWS-1)/2)*D-1.3, half:DOOR_HALF,
})));
const doorRow = new Set(DOOR_ROWS);
// A bay whose forward end meets a bulkhead has its first seat row replaced by a galley.
const behindBulkhead = row => CABIN_PARTITIONS.some(p => Math.abs((row-(CABIN_ROWS-1)/2)*D - D/2 - p) < .01);
export const CABIN_SEATS = CABIN_PANELS.flatMap(p => [0,-1.65]
  .filter(offset => offset===0 || !(doorRow.has(p.row) || behindBulkhead(p.row)))
  .map((offset,i)=>({
    id:p.id*2+i,panel:p.id,x:p.col ? 2.39 : -2.39,z:p.z+offset,w:1.18,h:1.24,d:.82,
  })));
// Bulkhead walls behave like very tall seats for collision.
const PARTITION_BLOCKS = CABIN_PARTITIONS.flatMap(z => [-1,1].map(side => ({
  x:side*(PARTITION_GAP+W)/2, z, w:W-PARTITION_GAP, d:PARTITION_DEPTH, h:9,
})));
export const CABIN_LOOSE_SHAPES = {
  case:{w:.76,h:.48,d:.50}, cart:{w:.67,h:1.05,d:.85}, bin:{w:1.05,h:.62,d:.82},
};
// The last seconds of a ride: whole overhead lockers tear loose and ram people towards the doors.
export const RUSH_SECONDS = 10;
const neighbors = CABIN_PANELS.map(p => CABIN_PANELS.filter(q =>
  Math.abs(p.row-q.row)+Math.abs(p.col-q.col)===1).map(q=>q.id));
export const cabinNeighbors = id => neighbors[id] ?? [];
export function cabinPanelAt(x,z) {
  if (!(Math.abs(x)<W && Math.abs(z)<CABIN_LENGTH*.5)) return -1;
  return 2*Math.floor((z+CABIN_LENGTH*.5)/D) + Number(x>=0);
}
// In the last seconds the floor breaks up: tiles crack, then fall away into the slipstream
// (or onto the track). Each tile is 1.2 m across the cabin by 1.15 m along it.
export const FLOOR_COLS = 6, FLOOR_ROWS = 32, FLOOR_TILE_W = CABIN_WIDTH/FLOOR_COLS, FLOOR_TILE_D = CABIN_LENGTH/FLOOR_ROWS;
export const FLOOR_CRACK = 1.4, FLOOR_SHARE = .5;
export function floorTileAt(x,z) {
  if (!(Math.abs(x)<W && Math.abs(z)<CABIN_LENGTH*.5)) return -1;
  const col=Math.min(FLOOR_COLS-1,Math.floor((x+W)/FLOOR_TILE_W)), row=Math.min(FLOOR_ROWS-1,Math.floor((z+CABIN_LENGTH*.5)/FLOOR_TILE_D));
  return row*FLOOR_COLS+col;
}
export function floorTileCenter(i) {
  return {x:-W+(i%FLOOR_COLS+.5)*FLOOR_TILE_W, z:-CABIN_LENGTH*.5+(Math.floor(i/FLOOR_COLS)+.5)*FLOOR_TILE_D};
}
// A rail whose standing tile is cracking or gone can no longer be held from the floor.
export function railDoomed(cabin,id) {
  const r=cabinHandlePoint(id);
  if(!r || !cabin?.holes?.length) return false;
  const tile=floorTileAt(r.x-Math.sign(r.x)*.43,r.z);
  return cabin.holes.some(([i])=>i===tile);
}
export function cabinFloorAt(cabin,x,z) {
  const tile=floorTileAt(x,z);
  if (tile<0) return -Infinity;
  const holes=cabin?.holes;
  if (holes) for (const [i,at] of holes) if (i===tile && cabin.t>=at) return -Infinity;
  return CABIN_Y;
}
export function cabinCeilingAt(cabin,x,z) {
  return Number.isFinite(cabinFloorAt(cabin,x,z)) ? CABIN_CEILING : null;
}
export function cabinHandlePoint(id) {
  const p=CABIN_PANELS[id];
  return p && {x:p.col ? 3.53 : -3.53, y:CABIN_Y+1.35, z:p.z+(behindBulkhead(p.row) ? -1.35 : 1.48)};
}
// One hand per rail: a rail someone else already holds cannot be taken.
export function cabinHandleAt(cabin,p,players=[]) {
  if (!cabin || !p?.alive || p.spectating || p.space==="safe" ||
      p.y<CABIN_Y-.12 || p.y>CABIN_Y+.65) return null;
  const taken=new Set(players.filter(q=>q.id!==p.id && q.alive && q.space===p.space && q.holdPanel!=null).map(q=>q.holdPanel));
  let best=null, near=1.24;
  for (const panel of CABIN_PANELS) {
    if (taken.has(panel.id)) continue;
    const handle=cabinHandlePoint(panel.id), d=Math.hypot(p.x-handle.x,p.z-handle.z);
    if (d<=near) { near=d; best=panel.id; }
  }
  return best;
}
// A grip lasts this many seconds on the rail, then the hand slips and needs a rest before the next.
export const GRIP_SECONDS = 5, GRIP_REST_SECONDS = 3;
export const cabinDoorOpen = (cabin,id) => Boolean(cabin?.open?.some(e=>e.id===id && cabin.t>=e.at));
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const phase = (seed,n) => ((Math.imul(seed^n,2654435761)>>>0)/4294967296)*2*Math.PI;
export function cabinPose(seed,t,kind="plane") {
  if(kind==="subway") return subwayPose(seed,t);
  const p=phase(seed,23), q=phase(seed,109);
  // Progressive roll and pitch, plus a shorter vertical gust superimposed on a long swell.
  const envelope=.22+.78*clamp((t+.6)/3.2,0,1);
  const roll=envelope*(.238*Math.sin(1.15*t+p)+.091*Math.sin(2.54*t+q));
  const pitch=envelope*(.105*Math.sin(1.46*t+q)-.072*Math.sin(2.04*t+p));
  const a=Math.sin(3.5*t+p), b=Math.sin(6.1*t+q);
  const heave=envelope*(.38*a+.26*b);
  // Apparent gravity in the accelerating cabin. Positive ay transiently unloads the floor.
  const heaveAcceleration=-envelope*(.38*3.5**2*a+.26*6.1**2*b);
  const gravity=G+heaveAcceleration;
  return {roll,pitch,heave,
    ax:-gravity*Math.sin(roll)*Math.cos(pitch),
    az:gravity*Math.sin(pitch),
    ay:G-gravity*Math.cos(roll)*Math.cos(pitch)};
}
// A train in a tunnel: hard braking and acceleration surges along the car, sway on
// curves and short rail-joint jolts. Positive az pushes towards the rear.
function subwayPose(seed,t) {
  const p=phase(seed,23), q=phase(seed,109);
  const envelope=.25+.75*clamp((t+.6)/3,0,1);
  const cycle=6.1+((seed>>>5)%7)*.18, local=((t%cycle)+cycle)%cycle;
  const brake=4.4*Math.exp(-(((local-1.2)/.45)**2)) - 3.6*Math.exp(-(((local-4.1)/.6)**2));
  const surge=envelope*(brake+1.1*Math.sin(.9*t+p));
  const roll=envelope*(.085*Math.sin(1.25*t+q)+.035*Math.sin(3.1*t+p));
  const jolt=Math.sin(9.7*t+p)*Math.exp(-((((t*1.7)%2.3-.2)/.08)**2));
  const heave=envelope*(.05*Math.sin(5.2*t+q)+.12*jolt);
  return {roll,pitch:surge*.006,heave,ax:-G*Math.sin(roll),az:surge,ay:envelope*1.6*jolt};
}
// Air rushing out through the open doors, as an acceleration on a person (m/s²).
// Inside a door's own section it pulls straight at the doorway. Elsewhere it funnels
// down the aisle through each bulkhead opening on the way there, so the window bays in
// the lee of a bulkhead stay nearly calm.
export const SUCTION = 16;
export function cabinAirflow(c,x,y,z) {
  let ax=0,az=0;
  if(!c?.open?.length || y<CABIN_Y-.3 || y>CABIN_CEILING+.3) return {ax,az,strength:0};
  const here=cabinSection(z), gain=c.suction ?? 1;
  for (const e of c.open) {
    const age=c.t-e.at;
    if(age<0) continue;
    const door=CABIN_DOORS[e.id], burst=1+1.6*Math.exp(-1.2*age), there=cabinSection(door.z);
    let dx,dz,mag;
    if(here===there) {
      dx=door.x-x; dz=door.z-z;
      const d=Math.max(.5,Math.hypot(dx,dz));
      mag=SUCTION*gain*burst/(1+(d/5)**2);
      dx/=d; dz/=d;
      // At the threshold the stream carries you straight out.
      if(Math.abs(x)>W-1.2 && Math.sign(x)===door.side && Math.abs(z-door.z)<door.half+.25) {
        ax+=door.side*30*gain; continue;
      }
    } else {
      const gz=CABIN_PARTITIONS[there>here ? here : here-1], crossings=Math.abs(there-here);
      dx=-x; dz=gz-z;
      const d=Math.max(.5,Math.hypot(dx,dz));
      const lane=Math.max(Math.exp(-((x/1.4)**2)),Math.exp(-((d/2.2)**2)));
      mag=SUCTION*gain*burst*.45**crossings*lane/(1+(d/6)**2);
      dx/=d; dz/=d;
    }
    ax+=dx*mag; az+=dz*mag;
  }
  return {ax,az,strength:Math.hypot(ax,az)};
}
// Only the authority owns the plan. The network sees each door at its warning.
const schedules=new WeakMap(), hunts=new WeakMap();
// In the cycle the next door to blow is chosen when its warning starts: one in the section
// holding the most people, so nobody can camp in one spot all round.
function huntDoor(plan, players) {
  const taken=new Set(plan.filter(e=>e.id!=null).map(e=>e.id));
  const closed=CABIN_DOORS.filter(d=>!taken.has(d.id));
  if(!closed.length) return null;
  const crowd=[0,0,0,0];
  for(const p of players) {
    if(!p.alive || p.spectating || p.space==="safe" || Math.abs(p.x)>W) continue;
    crowd[cabinSection(p.z)]++;
  }
  const most=Math.max(...closed.map(d=>crowd[cabinSection(d.z)]));
  const pool=closed.filter(d=>crowd[cabinSection(d.z)]===most);
  return hunts.get(plan).choose(pool).id;
}
export function newCabin(duration, secret, hunting = false, kind = "plane") {
  let n=secret>>>0;
  const choose=items=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return items[Math.floor(n/4294967296*items.length)];
  };
  // The expedition opens three fixed doors; the cycle hunts five, warning less each time
// (4 s down to 3 s: enough to cross one bulkhead).
  const count=hunting ? 5 : 3, first=4.3, last=duration-8;
  const order=[...CABIN_DOORS.map(d=>d.id)];
  for(let i=order.length-1;i>0;i--){const j=choose([...Array(i+1).keys()]);[order[i],order[j]]=[order[j],order[i]];}
  const events=[];
  for(let i=0;i<count;i++) {
    const fall=first+(last-first)*i/(count-1);
    const warn=hunting ? 4-1*i/(count-1) : 4.5;
    events.push({id:hunting ? null : order[i],at:fall-warn,fall});
  }
  hunts.set(events, { choose });
  function item(id,kind,x,y,z,locked=false) {
    return {id,kind,x,y,z,vx:0,vy:0,vz:0,yaw:id*.79,rz:0,spin:0,locked};
  }
  const cabin={kind,t:-8,warnings:[],open:[],suction:1,...(hunting ? {hard:true,gain:1} : {}),loose:[
    item(0,"cart",0,CABIN_Y+.525,-6.8),
    item(1,"case",2.32,CABIN_Y+2.42,4.8,true),
    item(2,"case",-2.32,CABIN_Y+2.42,-4.8,true),
  ]};
  schedules.set(cabin,events);
  return cabin;
}
export function updateCabin(game,dt) {
  const c=game.cabin;
  if(game.phase==="warning") {c.t=-game.remaining;return;}
  if(game.phase!=="impact") return;
  c.t=machineTime(game,game.elapsed);
  const plan=schedules.get(c);
  for(const e of plan) if(e.id==null && e.at<=c.t) e.id=huntDoor(plan,game.players) ?? -1;
  for(const e of plan) {
    if(e.id==null || e.id<0) continue;
    if(c.t+1e-7>=e.fall && !c.open.some(b=>b.id===e.id)) c.open.push({id:e.id,at:e.fall});
  }
  c.warnings=plan.filter(e=>e.id>=0 && e.at<=c.t && c.t+1e-7<e.fall).map(({id,at,fall})=>({id,at,fall}));
  const pose=cabinPose(game.seed,c.t,c.kind);
  if(c.hard){
    // Rougher and a stronger draught with pressure, plus a steady rain of luggage.
    const pressure=Number.isFinite(game.pressure) ? game.pressure : 0;
    c.gain=Math.round((1+.5*pressure)*100)/100;
    c.suction=Math.round((1+.6*pressure)*100)/100;
    pose.ax*=c.gain; pose.az*=c.gain; pose.ay*=c.gain;
  }
  // Every ride spills luggage from the overhead bins, faster as the pressure builds.
  throwLuggage(c,game.elapsed,Number.isFinite(game.pressure) ? game.pressure : 0);
  rushBins(c,game);
  breakFloor(c,game);
  for(const body of c.loose) stepLoose(c,body,pose,dt);
  c.loose=c.loose.filter(b=>b.y>CABIN_Y-18);
  return pose;
}
export function cabinArrival(cabin,slot) {
  // Board in the section without a door, along the aisle.
  const x=(slot%2 ? 1 : -1)*.5, z=D*.5+.9+Math.floor(slot/2)*.7;
  return {x,y:CABIN_Y,z};
}
function wallConstraints(c,body,x,z,r) {
  // The skin blocks a sideways exit except through an open doorway, where air streams out.
  const hw=CABIN_WIDTH/2,hl=CABIN_LENGTH/2;
  if(Math.abs(z)<hl && Math.abs(body.x)<=hw+.02 && Math.abs(x)>hw-r) {
    const side=Math.sign(x);
    const door=CABIN_DOORS.find(d=>d.side===side && Math.abs(z-d.z)<d.half-r*.4 && cabinDoorOpen(c,d.id));
    if(!door) x=side*(hw-r);
  }
  if(Math.abs(x)<hw && Math.abs(body.z)<=hl+.02 && Math.abs(z)>hl-r) z=Math.sign(z)*(hl-r);
  return {x,z};
}
const BLOCKS=[...CABIN_SEATS,...PARTITION_BLOCKS];
function resolveSeats(c,body,x,z,r,feet) {
  for (const s of BLOCKS) {
    if(Math.abs(s.z-z)>s.d/2+r || Math.abs(s.x-x)>s.w/2+r ||
       feet>=CABIN_Y+s.h-.035) continue;
    const a=clamp(x,s.x-s.w/2,s.x+s.w/2), b=clamp(z,s.z-s.d/2,s.z+s.d/2);
    const dx=x-a,dz=z-b,len=Math.hypot(dx,dz);
    if(len>=r)continue;
    if(len>1e-6){x+=dx*(r-len)/len;z+=dz*(r-len)/len;}
    else if(Math.abs(body.x-s.x)/(s.w/2)>Math.abs(body.z-s.z)/(s.d/2))
      x=s.x+(Math.sign(body.x-s.x)||1)*(s.w/2+r);
    else z=s.z+(Math.sign(body.z-s.z)||1)*(s.d/2+r);
  }
  return {x,z};
}
export function cabinConstrain(c,p,x,z) {
  if(p.y<CABIN_Y-.19) return {x,z};
  const bounded=wallConstraints(c,p,x,z,.31);
  return resolveSeats(c,p,bounded.x,bounded.z,.31,p.y);
}
export function cabinWalkHeight(c,x,z,feet) {
  let floor=cabinFloorAt(c,x,z);
  if(!Number.isFinite(floor) || feet<CABIN_Y-.09) return -Infinity;
  for(const s of CABIN_SEATS) {
    if(Math.abs(x-s.x)<=s.w/2+.06 && Math.abs(z-s.z)<=s.d/2+.06 &&
       feet>=CABIN_Y+s.h-.04) floor=CABIN_Y+s.h;
  }
  return floor;
}
function stepLoose(c,b,pose,dt) {
  const shape=CABIN_LOOSE_SHAPES[b.kind], halfH=shape.h/2, r=(shape.w+shape.d)*.25;
  const before=b.y-halfH, support=cabinFloorAt(c,b.x,b.z);
  if(b.locked){
    if(c.t<1.25+b.id*1.08 && Number.isFinite(support))return;
    b.locked=false; b.vx=-Math.sign(b.x)*1.7; b.vz=b.id===1?1.1:-1.1; b.spin=b.id===1?2.5:-2.1;
  }
  const floorContact=Number.isFinite(support)&&before<=support+.04&&before>=support-.09;
  const drag=floorContact?(b.kind==="cart"?.16:.72):.09;
  // Luggage is lighter than a braced person for its area: the draught moves it more.
  const air=cabinAirflow(c,b.x,b.y,b.z);
  b.vx=(b.vx+(pose.ax+air.ax*1.25)*dt)*Math.exp(-drag*dt);
  b.vz=(b.vz+(pose.az+air.az*1.25)*dt)*Math.exp(-drag*dt);
  b.vy+=(-G+pose.ay)*dt;
  let x=b.x+b.vx*dt,z=b.z+b.vz*dt;
  if(before>=CABIN_Y-.16) {
    const wall=wallConstraints(c,b,x,z,r), next=resolveSeats(c,b,wall.x,wall.z,r,before);
    if(Math.abs(next.x-x)>.00001){b.vx*=-.38;b.spin+=b.vz*.18;}
    if(Math.abs(next.z-z)>.00001){b.vz*=-.38;b.spin-=b.vx*.18;}
    x=next.x;z=next.z;
  }
  b.x=x;b.z=z;b.y+=b.vy*dt;
  const floor=cabinFloorAt(c,x,z);
  if(Number.isFinite(floor) && before>=floor-.09 && b.y-halfH<=floor) {
    b.y=floor+halfH;
    b.vy=b.vy<-.95?-b.vy*.28:0;
  }
  b.yaw+=b.spin*dt;b.spin*=Math.exp(-dt*(floorContact?1.1:.17));
  b.rz=floorContact ? b.rz*Math.exp(-8*dt) : b.rz+b.spin*.42*dt;
}
// Overhead bins spill a case (sometimes a trolley) into the aisle on a shrinking interval.
const spills=new WeakMap();
function throwLuggage(c,elapsed,pressure){
  const state=spills.get(c) ?? {next:2.5,serial:100};
  spills.set(c,state);
  if(elapsed<state.next || c.loose.length>=12) return;
  state.next=elapsed+(4.2-2.8*pressure);
  const bay=CABIN_PANELS[(state.serial*7)%CABIN_PANELS.length], side=bay.col?1:-1, cart=state.serial%4===0;
  const shape=CABIN_LOOSE_SHAPES[cart ? "cart" : "case"];
  c.loose.push({id:++state.serial,kind:cart ? "cart" : "case",x:side*(cart ? .6 : 2.3),y:CABIN_Y+(cart ? shape.h/2+.02 : 2.42),z:bay.z,
    vx:-side*(cart ? 3.4 : 2.6),vy:cart ? 0 : .6,vz:(state.serial%2 ? 1 : -1)*(1.2+2*pressure),yaw:state.serial*.71,rz:0,spin:side*2.4,locked:false});
}
// Each locker is launched downwind of its target, so the hit carries the victim towards
// the open door; they come faster and in pairs as the clock runs out.
function rushBins(c,game){
  const left=game.remaining;
  if(!(left>0 && left<=RUSH_SECONDS)) return;
  const state=spills.get(c) ?? {next:2.5,serial:100};
  spills.set(c,state);
  state.rush ??= game.elapsed+.4;
  const k0=1-left/RUSH_SECONDS;
  // Cases and trolleys break free too and fly about the cabin in every direction.
  state.chaos ??= game.elapsed;
  while(game.elapsed>=state.chaos){
    state.chaos+=.75-.45*k0;
    const n=++state.serial, cart=n%3===0, a=phase(game.seed,n), speed=5+4*k0+(n%5)*.4;
    const x=clamp(Math.sin(a*1.7)*(W-.6),-W+.5,W-.5), z=clamp(Math.cos(a*.9)*(CABIN_LENGTH/2-1.5),-CABIN_LENGTH/2+1,CABIN_LENGTH/2-1);
    c.loose.push({id:n,kind:cart ? "cart" : "case",chaos:true,x,y:CABIN_Y+(cart ? 1.1 : 2.3),z,
      vx:Math.sin(a)*speed,vy:1.5+(n%4)*.7,vz:Math.cos(a)*speed,yaw:a,rz:0,spin:(n%2 ? 1 : -1)*(3+2*k0),locked:false});
  }
  if(game.elapsed<state.rush) return;
  const k=1-left/RUSH_SECONDS;
  state.rush=game.elapsed+1.6-1.0*k;
  const victims=game.players.filter(p=>p.alive && !p.spectating && p.space!=="safe" &&
    Math.abs(p.x)<W && Math.abs(p.z)<CABIN_LENGTH/2 && p.y>CABIN_Y-.3 && p.y<CABIN_Y+1);
  for(let n=0;n<Math.min(victims.length,k>.7 ? 2 : 1);n++){
    const p=victims[(state.serial+n)%victims.length];
    const air=cabinAirflow(c,p.x,p.y,p.z);
    let dx=air.strength>1e-3 ? air.ax/air.strength : -Math.sign(p.x)||1, dz=air.strength>1e-3 ? air.az/air.strength : 0;
    const len=Math.hypot(dx,dz)||1; dx/=len; dz/=len;
    const x=clamp(p.x-dx*1.1,-W+.25,W-.25), z=clamp(p.z-dz*1.1,-CABIN_LENGTH/2+.6,CABIN_LENGTH/2-.6);
    const speed=6.5+3.5*k;
    c.loose.push({id:++state.serial,kind:"bin",ram:true,x,y:CABIN_Y+1.72,z,
      vx:dx*speed,vy:-.4,vz:dz*speed,yaw:Math.atan2(dx,dz),rz:0,spin:(state.serial%2 ? 1 : -1)*1.6,locked:false});
  }
  while(c.loose.length>34){
    const old=c.loose.findIndex(b=>!b.locked);
    if(old<0) break;
    c.loose.splice(old,1);
  }
}
// The floor gives way tile by tile through the last ten seconds, up to half of it. The order
// is fixed by the ride's seed; each tile cracks for FLOOR_CRACK seconds before it drops.
const floorOrders=new WeakMap();
function breakFloor(c,game){
  const left=game.remaining;
  if(!(left>0 && left<=RUSH_SECONDS)) return;
  c.holes ??= [];
  let order=floorOrders.get(c);
  if(!order){
    let n=(game.seed ^ 0x9e3779b9)>>>0;
    order=[...Array(FLOOR_COLS*FLOOR_ROWS).keys()];
    for(let i=order.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=Math.floor(n/4294967296*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    floorOrders.set(c,order);
  }
  const k=1-left/RUSH_SECONDS;
  const want=Math.floor(order.length*FLOOR_SHARE*Math.min(1,k*1.15));
  while(c.holes.length<want) c.holes.push([order[c.holes.length],Math.round((c.t+FLOOR_CRACK)*1000)/1000]);
}
export function cabinBodyContact(c,p) {
  for(const b of c.loose) {
    if(b.locked) continue;
    const shape=CABIN_LOOSE_SHAPES[b.kind],r=.32+(shape.w+shape.d)*.25;
    if(p.y>b.y+shape.h*.5 || p.y+1.7<b.y-shape.h*.5) continue;
    const dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz);
    if(d>=r)continue;
    const nx=d>.01?dx/d:1,nz=d>.01?dz/d:0;
    const approach=(b.vx-p.vx)*nx+(b.vz-p.vz)*nz;
    const speed=Math.max(0,approach,-b.vy*.56);
    if(speed<.7)continue;
    const fraction=b.kind==="cart"?.76:b.kind==="bin"?.5:.40;
    return {key:"loose-"+b.id, body:b, vx:nx*(.28+speed*fraction),vz:nz*(.28+speed*fraction),
      vy:Math.min(1.7,speed*.19),
      // Flying cases and trolleys shove more than they hurt: the floor and the doors do the killing.
      damage:b.chaos ? Math.max(0,speed-4)*.6 : Math.max(0,speed-2.8)*(b.kind==="cart"?2.8:1.1),
      // A ramming locker tears a hand off the rail.
      ...(b.ram ? {release:true, stun:.35} : {})};
  }
  return null;
}
