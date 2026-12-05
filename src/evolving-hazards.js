import { pulseClock } from "./pressure.js";
// A storm cell commits to a strip of the island before it arrives. The room publishes
// those strips once chosen, so a roof, doorway or hillside can offer temporary cover.
export const localWeather = Object.freeze({
  tsunami: {label:"折射涌浪", advice:"浪头正沿这条通道爬高，向两侧高处撤离", color:"#8ce2f1", symbol:"≋", radius:5.4, length:12, duration:4.8},
  wildfire: {label:"横风热烟", advice:"阵风把火星和浓烟吹过来了，横穿烟带到上风侧", color:"#ffab61", symbol:"≈", radius:4.1, length:10, duration:4.5},
  tornado: {label:"风压碎片带", advice:"风压卷起面板和碎片，离开碎片飞行的通道", color:"#e5be90", symbol:"»", radius:3.8, length:11, duration:3.5},
  hail: {label:"冰雹冲击带", advice:"冰粒在这里密集落下，移到旁边的遮蔽物下", color:"#bde9ff", symbol:"⋮", radius:3.5, length:5.8, duration:3.5},
  lightning: {label:"侧闪放电", advice:"电弧将沿标记方向扫过，横向离开这条导电路径", color:"#cbbaff", symbol:"ϟ", radius:3.4, length:8, duration:2.8},
  quake: {label:"剪切震带", advice:"细砾正从裂纹中跳起，横跨震带撤到平稳地面", color:"#e9b77f", symbol:"⌁", radius:3.4, length:9, duration:3.8},
  landslide: {label:"次生碎石流", advice:"上坡出现新的碎石流，横穿落石路径离开", color:"#d59c70", symbol:"◈", radius:3.75, length:12, duration:4},
});
export const MAX_LOCAL_EVENTS = 12;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi,x));
const schedules = new WeakMap();
const empty = [];
const period = 9;
const lead = 3.9;
const firstWarning = 3;
// Cycle rounds spare a sheltered player until pressure reaches this point; then a cell
// may come for the roof over their head.
export const SPARE_SHELTER_UNTIL = 0.85;
// Standing under an intact roof or upper floor of a building (same test as the room's shelter relief).
function underIntactRoof(game, map, p) {
  if (!map.buildingAt?.(p.x, p.z, game.destroyed)) return false;
  const roof = map.ceilingHeight
    ? map.ceilingHeight(p.x, p.z, p.y, game.destroyed)
    : map.roofHeight?.(p.x, p.z, game.destroyed);
  return roof != null && p.y < roof - 0.18;
}
function makeEvent(game, map, player, index, cycle, start = firstWarning + cycle * period, warn = lead) {
  const kind = game.disaster, h = game.hazard, def = localWeather[kind];
  const x = player.x, z = player.z;
  const ground = map.groundHeight(x,z);
  // Lock the affected floor, including upper storeys. Jumping during the survey
  // must not produce an elevated collision volume that travels with the person.
  const y = map.walkHeight?.(x,z,player.y+.38,game.destroyed) ?? ground;
  const ceiling = map.ceilingHeight?.(x,z,Math.max(y,player.y),game.destroyed);
  const roof = ceiling != null && ceiling > y + .36;
  const hash = Math.imul((game.seed ^ (cycle * 1171) ^ (index * 479)) >>> 0, 2654435761) >>> 0;
  const turn = hash / 4294967296;
  let angle = turn * 2*Math.PI;
  if (kind === "tsunami") angle = Math.atan2(h.dirZ,h.dirX) + (cycle%2 ? Math.PI : 0) + (turn-.5)*.48;
  if (kind === "wildfire") angle = Math.atan2(h.windZ,h.windX)+(turn-.5)*1.6;
  if (kind === "tornado") angle = Math.atan2(x-(h.twisterX ?? x), (h.twisterZ ?? z)-z) + (turn-.5)*.42;
  if (kind === "landslide") {
    const sx = map.groundHeight(x-2,z)-map.groundHeight(x+2,z);
    const sz = map.groundHeight(x,z-2)-map.groundHeight(x,z+2);
    angle = Math.hypot(sx,sz)>.15 ? Math.atan2(sz,sx) : Math.atan2(h.slide?.dz ?? 1,h.slide?.dx ?? 0);
  }
  const house=map.buildingAt?.(x,z,game.destroyed);
  let targetPart=null, best=Infinity;
  // In the cycle a cell only goes for the roof over your head near the end: shelter buys time.
  const spareShelter = Number.isFinite(game.pressure) && game.pressure < SPARE_SHELTER_UNTIL;
  if (house?.parts && !spareShelter && ["hail","tornado","landslide","quake"].includes(kind)) {
    for (const part of (house.structuralParts ?? map.parts ?? [])) {
      if (part.buildingId!==house.id || game.destroyed[part.id]) continue;
      if (kind==="hail" ? part.role!=="roof" : kind==="quake" ? part.role!=="support" : part.role!=="wall") continue;
      const d=Math.hypot(part.x-x,part.z-z,(part.y-y)*.4);
      if (d<best) {targetPart=part.id;best=d;}
    }
  }
  return {kind, id: cycle*MAX_LOCAL_EVENTS+index, targetPart, x,y,z, dx:Math.cos(angle),dz:Math.sin(angle),
    radius:roof && kind!=="tsunami" ? Math.min(2.45,def.radius) : def.radius,
    length:roof && kind!=="tsunami" ? Math.min(6,def.length) : def.length,
    start, lead:warn, duration:def.duration,
    ceiling:roof ? ceiling : null, ...(kind==="tsunami" ? {peak: Math.min(24,Math.max(19.5,(h.amplitude ?? 9)*2.24))} : {})};
}
export function updateLocalWeather(game,map) {
  const h=game.hazard, kind=game.disaster;
  if (game.phase!=="impact" || game.collapse || !localWeather[kind]) return;
  const age=game.elapsed-firstWarning;
  if (age<0) return;
  const pressure = Number.isFinite(game.pressure) ? game.pressure : null;
  if (pressure != null) return pressuredCells(game, map, h, kind, age, pressure);
  const cycle=Math.floor(age/period);
  if (cycle!==schedules.get(h)) {
    schedules.set(h,cycle);
    const events=[];
    for (const player of game.players ?? empty) {
      if (!player.alive || player.spectating || player.space==="safe" || events.length>=MAX_LOCAL_EVENTS) continue;
      // Nearby teammates see a single storm cell. Elevation separates overlapping floors.
      if (events.some(e=>Math.hypot(e.x-player.x,e.z-player.z)<3 && Math.abs(e.y-player.y)<2)) continue;
      events.push(makeEvent(game,map,player,events.length,cycle));
    }
    h.localEvents=events;
  }
  if (!h.localEvents?.length) return;
  if (age-cycle*period>lead+localWeather[kind].duration) h.localEvents=[];
  else h.localTime=game.elapsed;
}
// Cycle rounds: cells arrive every 9 s at first and every 4 s at the end, with a shorter
// warning. Unfinished cells stay alive alongside the new ones.
function pressuredCells(game, map, h, kind, age, pressure) {
  const clock = pulseClock(age, Math.max(1, game.duration - firstWarning), game.stage, period, 6);
  const warn = lead - 1.3 * pressure;
  const t = game.elapsed;
  const live = (h.localEvents ?? []).filter(e => t < e.start + e.lead + e.duration);
  if (clock.index !== schedules.get(h)) {
    schedules.set(h, clock.index);
    const events = [...live];
    let index = 0;
    for (const player of game.players ?? empty) {
      if (!player.alive || player.spectating || player.space==="safe" || events.length>=MAX_LOCAL_EVENTS) continue;
      // Shelter buys time: before the final stretch no cell is aimed at someone indoors.
      // Water still finds its way in, so a surge channel can follow a player inside.
      if (kind!=="tsunami" && pressure<SPARE_SHELTER_UNTIL && underIntactRoof(game,map,player)) continue;
      if (events.some(e=>e.start===firstWarning+clock.last && Math.hypot(e.x-player.x,e.z-player.z)<3 && Math.abs(e.y-player.y)<2)) continue;
      events.push(makeEvent(game,map,player,index++,clock.index,firstWarning+clock.last,warn));
    }
    h.localEvents = events;
  } else h.localEvents = live;
  if (h.localEvents.length) h.localTime = t;
}
export function eventPhase(e,t) {
  return (t-e.start-e.lead)/e.duration;
}
export function flowCenter(e,t) {
  const f=eventPhase(e,t);
  const s=(clamp(f)*2-1)*e.length*.58;
  return {x:e.x+e.dx*s,z:e.z+e.dz*s, f};
}
export function boreProfile(e,t) {
  const c=flowCenter(e,t);
  if (c.f<0 || c.f>1) return null;
  const amplitude=(e.peak ?? 21)*Math.min(1,c.f*5,(1-c.f)*5);
  return {...c,amplitude};
}
const boreFields=new WeakMap();
export function boreLevelAt(h,x,z,direction) {
  if (!h.localEvents?.length || h.localEvents[0].kind!=="tsunami") return 0;
  let sample=boreFields.get(h);
  if (!sample || sample.t!==h.localTime || sample.events!==h.localEvents) {
    const waves=[];
    for (const e of h.localEvents) {
      const profile=boreProfile(e,h.localTime);
      if (profile) waves.push({...profile,dx:e.dx,dz:e.dz,invLength:1/(e.length*.72),invWidth:1/e.radius});
    }
    sample={t:h.localTime,events:h.localEvents,waves};
    boreFields.set(h,sample);
  }
  let rise=0;
  for (const w of sample.waves) {
    const dx=x-w.x,dz=z-w.z;
    // The front is steep, while the channel behind it stays hydraulically
    // connected to incoming water. Its wet footprint widens toward the sea.
    const along=(dx*w.dx+dz*w.dz)*w.invLength;
    const wake=Math.max(0,-along);
    const cross=(dz*w.dx-dx*w.dz)*w.invWidth/(1+.15*wake);
    const head=Math.max(along,0), tail=wake*.053;
    if (Math.abs(cross)>=3 || head>3 || tail>3) continue;
    const height=w.amplitude*Math.exp(-cross*cross-head*head-tail*tail);
    if (height<=rise) continue;
    rise=height;
    if(direction){direction.x=w.dx;direction.z=w.dz;}
  }
  return rise;
}
function eventReading(e,t,p) {
  const f=eventPhase(e,t);
  if (!Number.isFinite(f) || f>1 || t<e.start) return null;
  if (e.kind!=="tsunami" && Math.abs((p.y ?? e.y)-e.y)>3.1) return null;
  const px=p.x-e.x,pz=p.z-e.z;
  const along=px*e.dx+pz*e.dz,cross=pz*e.dx-px*e.dz;
  if (Math.abs(along)>e.length*1.2+1 || Math.abs(cross)>e.radius+1) return null;
  const center=(clamp(f)*2-1)*e.length*.58;
  const footprint=clamp((1.08-Math.abs(cross)/e.radius)*3)*
    clamp((1.05-Math.abs(along-center)/(e.length*.72))*3);
  const sign=cross>=0?1:-1;
  const reading={event:e,distance:Math.hypot(px,pz),timeToImpact:Math.max(0,-f*e.duration),
    escapeX:-e.dz*sign,escapeZ:e.dx*sign,intensity:0};
  if (f<0 || footprint<=0) return reading;
  const envelope=Math.min(1,f*12,(1-f)*10);
  reading.intensity=footprint*envelope;
  return reading;
}
export function localThreatAt(game,p,onlyHazard) {
  if (!p || game.phase!=="impact" || p.space==="safe") return null;
  let first=null;
  for (const h of onlyHazard ? [onlyHazard] : [game.hazard,game.secondaryHazard]) {
    for (const e of h?.localEvents ?? empty) {
      const reading=eventReading(e,game.elapsed,p);
      if (!reading) continue;
      if (!first || reading.intensity>first.intensity ||
        (reading.intensity===first.intensity && reading.distance<first.distance)) first=reading;
    }
  }
  return first;
}
export function eventAdvice(e) {
  if (e.kind==="hail" && e.ceiling!=null) return "屋顶受雹击，碎片正从顶板掉下，移到另一跨楼板下";
  if (e.kind==="landslide" && e.ceiling!=null) return "碎石流撞击外墙，横向离开飞溅碎石的房间";
  return localWeather[e.kind].advice;
}
// The wave is handled by the ordinary water depth / drag code. Other cells exert
// their own loads, varying with the event footprint and the player's exposure.
export function localWeatherForces(game,map,p,dt) {
  if (p.grace>0 || !game.hazard.localEvents?.length) return 0;
  const hit=localThreatAt(game,p,game.hazard);
  if (!hit?.intensity) return 0;
  const e=hit.event,k=hit.intensity, f=eventPhase(e,game.elapsed);
  if (e.kind==="hail" && e.ceiling==null && map.ceilingHeight?.(p.x,p.z,p.y,game.destroyed)!=null) return 0;
  let damage=0, push=0,lift=0;
  switch(e.kind) {
    case "tsunami": return 0;
    case "wildfire":
      // Airborne smoke and firebrands can cross paved firebreaks. Walls filter part of the dose.
      damage=(e.ceiling==null?54:43)*k;
      break;
    case "tornado":
      damage=49*k; push=28*k; lift=7*k;
      break;
    case "hail":
      damage=(e.ceiling==null?65:55)*k;
      break;
    case "lightning":
      // Three separately visible side flashes run along the same locked conductor.
      damage=260*k*(Math.abs(Math.sin(f*3*Math.PI))>.91 ? 1:0);
      break;
    case "quake":
      if (!p.grounded) return 0;
      damage=51*k;push=36*k*Math.sin(f*9*Math.PI);
      break;
    case "landslide":
      damage=58*k; push=36*k;
      break;
  }
  p.vx+=push*e.dx*dt;
  p.vz+=push*e.dz*dt;
  p.hp-=damage*dt;
  return lift;
}
