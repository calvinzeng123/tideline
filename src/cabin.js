import { machineTime } from "./pressure.js";
// Cabin-local axes: right, up, aft. Metres and seconds throughout.
export const CABIN_ID = "flight-cabin";
// The subway car shares the cabin's bays, rails and breakup physics with its own ride.
export const SUBWAY_ID = "subway-car";
export const isCabinRide = (id) => id === CABIN_ID || id === SUBWAY_ID;
export const CABIN_Y = 12, CABIN_WIDTH = 7.2, CABIN_LENGTH = 23;
export const CABIN_CEILING = CABIN_Y + 3.35;
const W = CABIN_WIDTH / 2, D = CABIN_LENGTH / 5, G = 9.81;
export const CABIN_PANELS = Array.from({length:10}, (_,id) => ({
  id, row:Math.floor(id/2), col:id%2, w:W, d:D,
  x:(id%2-.5)*W, z:(Math.floor(id/2)-2)*D,
}));
export const CABIN_SEATS = CABIN_PANELS.flatMap(p => [0,-1.65].map((offset,i)=>({
  id:p.id*2+i,panel:p.id,x:p.col ? 2.39 : -2.39,z:p.z+offset,w:1.18,h:1.24,d:.82,
})));
export const CABIN_LOOSE_SHAPES = {
  case:{w:.76,h:.48,d:.50}, cart:{w:.67,h:1.05,d:.85},
};
const neighbors = CABIN_PANELS.map(p => CABIN_PANELS.filter(q =>
  Math.abs(p.row-q.row)+Math.abs(p.col-q.col)===1).map(q=>q.id));
export const cabinNeighbors = id => neighbors[id] ?? [];
export function cabinPanelAt(x,z) {
  if (!(Math.abs(x)<W && Math.abs(z)<CABIN_LENGTH*.5)) return -1;
  return 2*Math.floor((z+CABIN_LENGTH*.5)/D) + Number(x>=0);
}
const intact = (cabin,id) => id>=0 && !cabin?.breaks.some(e=>e.id===id);
export function cabinFloorAt(cabin,x,z) {
  return intact(cabin,cabinPanelAt(x,z)) ? CABIN_Y : -Infinity;
}
export function cabinCeilingAt(cabin,x,z) {
  return Number.isFinite(cabinFloorAt(cabin,x,z)) ? CABIN_CEILING : null;
}
export function cabinHandlePoint(id) {
  const p=CABIN_PANELS[id];
  return p && {x:p.col ? 3.53 : -3.53, y:CABIN_Y+1.35, z:p.z+1.48};
}
export function cabinHandleAt(cabin,p) {
  if (!cabin || !p?.alive || p.spectating || p.space==="safe" ||
      p.y<CABIN_Y-.12 || p.y>CABIN_Y+.65) return null;
  const id=cabinPanelAt(p.x,p.z);
  if (!intact(cabin,id)) return null;
  const handle=cabinHandlePoint(id);
  return Math.hypot(p.x-handle.x,p.z-handle.z)<=1.24 ? id : null;
}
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
export function cabinBreachLoad(c,x,y,z) {
  let ax=0,az=0;
  if(y<CABIN_Y-.3 || y>CABIN_CEILING+.3) return {ax,az};
  const reach=c.hard ? 8 : 6, lasting=c.hard ? 2.6 : 1.1;
  for (const e of c.breaks) {
    const t=c.t-e.at;
    if(t<0 || t>lasting) continue;
    const q=CABIN_PANELS[e.id],dx=q.x-x,dz=q.z-z,d=Math.hypot(dx,dz);
    if(d>reach)continue;
    // Air initially escapes through the torn skin, then the pressure difference drops.
    // A cycle ride keeps pulling longer and harder towards every fresh hole.
    const pressure=(e.at===c.breaks[0].at ? 8.8 : 4.2)*(c.hard ? 1.6 : 1)*Math.exp(-(c.hard ? 1.25 : 3.2)*t)*(1-d/reach);
    ax+=pressure*(dx/Math.max(.7,d)*.75+(q.col?1:-1)*.25);
    az+=pressure*dz/Math.max(.7,d)*.75;
  }
  return {ax,az};
}
export function cabinFragmentPose(seed,id,age) {
  const p=CABIN_PANELS[id], side=p.col?1:-1, t=Math.max(0,age);
  const a=phase(seed,id+43);
  return {x:side*(.74+.74*Math.abs(Math.sin(a)))*t,
    y:.24*t-.5*G*t*t, z:t*(1.45+1.6*Math.cos(a)),
    rx:t*(.28+.42*Math.sin(a)), ry:t*.17*Math.cos(a),
    rz:-side*t*(.97+.49*Math.abs(Math.sin(a)))};
}
function reachable(ids) {
  const queue=[ids.values().next().value], seen=new Set(queue);
  for(let i=0;i<queue.length;i++) for(const n of neighbors[queue[i]]) {
    if(ids.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
  }
  return seen.size===ids.size;
}
// Only the authority owns the shuffled plan. The network sees each wave at its warning.
const schedules=new WeakMap(), hunts=new WeakMap();
function huntBay(c, plan, players) {
  const keep=new Set(CABIN_PANELS.map(p=>p.id));
  for(const e of plan) if(e.id!=null) keep.delete(e.id);
  const removable=[...keep].filter(id=>{const left=new Set(keep);left.delete(id);return left.size>0 && reachable(left);});
  const crowd=new Map();
  for(const p of players) {
    if(!p.alive || p.spectating || p.space==="safe") continue;
    const id=cabinPanelAt(p.x,p.z);
    if(id>=0) crowd.set(id,(crowd.get(id)||0)+1);
  }
  const most=Math.max(0,...removable.map(id=>crowd.get(id)||0));
  const pool=removable.filter(id=>(crowd.get(id)||0)===most);
  return hunts.get(plan).choose(pool.length ? pool : removable);
}
// `hunting`: in the cycle the next bay to go is chosen when its warning starts, picking
// the most crowded bay that can drop without cutting the cabin in two. Nobody can camp.
export function newCabin(duration, secret, hunting = false, kind = "plane") {
  let n=secret>>>0;
  const choose=items=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return items[Math.floor(n/4294967296*items.length)];
  };
  const keep=new Set(CABIN_PANELS.map(p=>p.id)), final=choose([...keep]);
  const order=[];
  while(keep.size>1) {
    const removable=[...keep].filter(id=> {
      if(id===final) return false;
      const left=new Set(keep);left.delete(id);
      return reachable(left);
    });
    const id=choose(removable); keep.delete(id); order.push(id);
  }
  // Even in the shorter expedition all 6 waves provide a full 3.4 s warning.
  const groups=hunting ? [1,1,1,1,1,1,1,1,1] : [2,2,2,1,1,1], lead=3.4, first=4.3, last=duration-3.1;
  const events=[]; let cursor=0;
  groups.forEach((count,i)=>{
    const fall=first+(last-first)*i/(groups.length-1);
    // Cycle rides: the warning shrinks from 2.6 s on the first wave to 1.5 s on the last.
    const warn=hunting ? 2.6-1.1*i/(groups.length-1) : lead;
    for(let j=0;j<count;j++) events.push({id:hunting ? null : order[cursor++],at:fall-warn,fall});
  });
  hunts.set(events, { choose });
  function item(id,kind,x,y,z,locked=false) {
    return {id,kind,x,y,z,vx:0,vy:0,vz:0,yaw:id*.79,rz:0,spin:0,locked};
  }
  const cabin={kind,t:-8,warnings:[],breaks:[],...(hunting ? {hard:true,gain:1} : {}),loose:[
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
  for(const e of plan) if(e.id==null && e.at<=c.t) e.id=huntBay(c,plan,game.players);
  for(const e of plan) {
    if(e.id==null) continue;
    if(c.t+1e-7>=e.fall) {
      if(!c.breaks.some(b=>b.id===e.id)) c.breaks.push({id:e.id,at:e.fall});
    }
  }
  c.warnings=plan.filter(e=>e.at<=c.t && c.t+1e-7<e.fall);
  const pose=cabinPose(game.seed,c.t,c.kind);
  if(c.hard){
    // Rougher with pressure: up to twice the turbulence or braking, and a steady rain of luggage.
    const pressure=Number.isFinite(game.pressure) ? game.pressure : 0;
    c.gain=Math.round((1+1.05*pressure)*100)/100;
    pose.ax*=c.gain; pose.az*=c.gain; pose.ay*=c.gain;
    throwLuggage(c,game.elapsed,pressure);
  }
  for(const body of c.loose) stepLoose(c,body,pose,dt);
  c.loose=c.loose.filter(b=>b.y>CABIN_Y-18);
  return pose;
}
export function cabinArrival(cabin,slot) {
  const usable=CABIN_PANELS.filter(p=>intact(cabin,p.id) &&
    !cabin.warnings.some(w=>w.id===p.id));
  const p=usable.reduce((best,q)=>Math.abs(q.z)<Math.abs(best.z)?q:best,usable[0]);
  const x=(p.col?1:-1)*(.55+(slot%2)*.72),z=p.z+.63+Math.floor(slot/2)*.54;
  return {x,y:CABIN_Y,z};
}
function wallConstraints(c,body,x,z,r) {
  // Only surviving exterior skin blocks a sideways exit. Torn edges face open air.
  const hw=CABIN_WIDTH/2,hl=CABIN_LENGTH/2;
  if(Math.abs(z)<hl && Math.abs(body.x)<=hw+.02) {
    const edge=cabinPanelAt(Math.sign(x)*(hw-.02),z);
    if(Math.abs(x)>hw-r && intact(c,edge)) x=Math.sign(x)*(hw-r);
  }
  if(Math.abs(x)<hw && Math.abs(body.z)<=hl+.02) {
    const edge=cabinPanelAt(x,Math.sign(z)*(hl-.02));
    if(Math.abs(z)>hl-r && intact(c,edge)) z=Math.sign(z)*(hl-r);
  }
  return {x,z};
}
function resolveSeats(c,body,x,z,r,feet) {
  for (const s of CABIN_SEATS) {
    if(Math.abs(s.z-z)>s.d/2+r || Math.abs(s.x-x)>s.w/2+r ||
       feet>=CABIN_Y+s.h-.035 || !intact(c,s.panel)) continue;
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
       feet>=CABIN_Y+s.h-.04 && intact(c,s.panel)) floor=CABIN_Y+s.h;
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
  const breach=cabinBreachLoad(c,b.x,b.y,b.z);
  b.vx=(b.vx+(pose.ax+breach.ax)*dt)*Math.exp(-drag*dt);
  b.vz=(b.vz+(pose.az+breach.az)*dt)*Math.exp(-drag*dt);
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
  const intactBays=CABIN_PANELS.filter(p=>intact(c,p.id));
  if(!intactBays.length) return;
  const bay=intactBays[(state.serial*7)%intactBays.length], side=bay.col?1:-1, cart=state.serial%4===0;
  const shape=CABIN_LOOSE_SHAPES[cart ? "cart" : "case"];
  c.loose.push({id:++state.serial,kind:cart ? "cart" : "case",x:side*(cart ? .6 : 2.3),y:CABIN_Y+(cart ? shape.h/2+.02 : 2.42),z:bay.z,
    vx:-side*(cart ? 3.4 : 2.6),vy:cart ? 0 : .6,vz:(state.serial%2 ? 1 : -1)*(1.2+2*pressure),yaw:state.serial*.71,rz:0,spin:side*2.4,locked:false});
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
    const fraction=b.kind==="cart"?.76:.40;
    return {key:"loose-"+b.id, body:b, vx:nx*(.28+speed*fraction),vz:nz*(.28+speed*fraction),
      vy:Math.min(1.7,speed*.19),damage:Math.max(0,speed-2.8)*(b.kind==="cart"?2.8:1.1)};
  }
  return null;
}
