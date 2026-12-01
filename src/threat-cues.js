import {localThreatAt,localWeather} from "./evolving-hazards.js";
import {nearestVortex} from "./storm-variants.js";
// A bearing uses the current camera yaw, so an on-screen direction stays useful while circling an obstacle.
export function relativeBearing(me, target, yaw) {
  const a = Math.atan2(target.x - me.x, me.z - target.z) + yaw;
  return [
    "正前方",
    "右前方",
    "右侧",
    "右后方",
    "身后",
    "左后方",
    "左侧",
    "左前方",
  ][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
export function nearbyThreat(game, me) {
  if (!["impact", "warning"].includes(game.phase)) return null;
  const h = game.hazard;
  let danger = null;
  for (const b of game.debris || []) {
    const rx = b.x-me.x, rz = b.z-me.z;
    if (Math.abs(rx)>30 || Math.abs(rz)>30) continue;
    const vx=b.vx-(me.vx||0), vz=b.vz-(me.vz||0);
    const speed2=vx*vx+vz*vz;
    const size = Math.min(3.5,Math.max(.45,b.radius || 0, (b.width || 0)*.3));
    let time = speed2>4 ? -(rx*vx+rz*vz)/speed2 : Infinity;
    if (time<.08 || !Number.isFinite(time)) {
      const height=b.y-me.y-1;
      if (height<1 || b.vy>0 || Math.hypot(rx,rz)>size+2) continue;
      time = (b.vy+Math.sqrt(b.vy*b.vy+19.62*height))/9.81;
    }
    if (time<.08 || time>2.1 || Math.hypot(rx+vx*time,rz+vz*time)>size+1.3) continue;
    if (b.y + b.vy*time - 4.905*time*time > me.y+2.6+size) continue;
    if (!danger || time<danger.time) danger = {x:b.x,z:b.z,time,
      label:b.kind==="panel" ? "构件砸向这里" : b.kind==="fragment" ? "飞散碎片" : "滚石逼近"};
  }
  if (danger && danger.time < .8) return danger;
  const local=localThreatAt(game,me,game.hazard);
  if (local) return {x:local.event.x,z:local.event.z,label:localWeather[local.event.kind].label,time:local.timeToImpact};
  if (danger) return danger;
  const cracking = (game.fractures || []).filter(e => e.stage === "crack" && !game.destroyed?.[e.partId] &&
    game.elapsed-e.at >= 0 && game.elapsed-e.at < 2.5 && Math.hypot(e.x-me.x,e.z-me.z)<10)
    .sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z))[0];
  if (cracking) return {x:cracking.x,z:cracking.z,label:"近处结构开裂",distance:Math.round(Math.hypot(cracking.x-me.x,cracking.z-me.z))};
  if (game.disaster === "tsunami" && Number.isFinite(h.front)) {
    const along=me.x*h.dirX + me.z*h.dirZ;
    const waves = [{ front: h.front, sign: -1, label: "浪头" }];
    if (h.trailCrest > 0.2) waves.push({ front: h.trailFront, sign: -1, label: "后续浪头" });
    if (h.returnCrest > 0.2) waves.push({ front: h.returnFront, sign: 1, label: "回涌浪头" });
    let next = null;
    for (const wave of waves) {
      const offset = wave.front - along,
        ahead = offset * wave.sign;
      if (!Number.isFinite(ahead) || ahead < -h.width * 1.6) continue;
      if (next && Math.abs(offset) >= next.distance) continue;
      next = {
        x: me.x + h.dirX * offset,
        z: me.z + h.dirZ * offset,
        label: wave.label,
        distance: Math.abs(offset),
      };
    }
    return next && { ...next, distance: Math.round(next.distance) };
  }
  if (game.disaster === "tornado" && Number.isFinite(h.twisterX)){
    const core=nearestVortex(h,me.x,me.z);
    return {x:core.x,z:core.z,label:h.satellite?core.label:"风柱",distance:Math.round(Math.hypot(me.x-core.x,me.z-core.z))};
  }
  if(game.disaster==="quake" && h.quake?.aftershock && game.phase==="impact"){
    const a=h.quake.aftershock;
    if(game.elapsed>=a.onset && game.elapsed<a.onset+2.6)
      return {x:a.x,z:a.z,label:"余震源",distance:Math.round(Math.hypot(me.x-a.x,me.z-a.z))};
  }
  if(game.disaster==="landslide" && h.slide?.branch) {
    const c=h.slide.activeLane?h.slide.branch:h.slide;
    return {x:c.x,z:c.z,label:"滚石沟口",distance:Math.round(Math.hypot(me.x-c.x,me.z-c.z))};
  }
  if (
    game.disaster === "lightning" &&
    h.strike?.time < 0 &&
    Math.hypot(h.strike.x - me.x, h.strike.z - me.z) < h.strike.radius + 8
  )
    return { x: h.strike.x, z: h.strike.z, label: "放电区" };
  if (game.disaster !== "quake" && game.disaster !== "landslide") return null;
  const event = h.events?.find(
    (e) =>
      e.at > game.elapsed - 0.25 &&
      Math.hypot(e.x - me.x, e.z - me.z) < e.radius + 5,
  );
  if (event)
    return {
      x: event.sourceX,
      z: event.sourceZ,
      label: event.type === "collapse" ? "结构松脱" : "落石预警",
    };
  return null;
}
