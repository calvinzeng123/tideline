// Replay a responder reading the published warning strip and choosing a clear
// short run near the initial refuge. Commands go through normal player movement.
import {obstaclePresent} from "../src/structures.js";
export function evacuationInput(game,p,memory,inputs) {
  const events=game.hazard.localEvents;
  if (!events?.length || game.phase!=="impact") { inputs.delete(p.id); return; }
  const e=events.reduce((a,b)=>Math.hypot(p.x-a.x,p.z-a.z)<Math.hypot(p.x-b.x,p.z-b.z)?a:b);
  if (Math.hypot(p.x-e.x,p.z-e.z)>20) {inputs.delete(p.id);return;}
  const map=game.map;
  if (memory.cell!==e.id) {
    memory.cell=e.id;memory.dest=null;memory.home??={x:p.x,z:p.z};
    const cross=(x,z)=>Math.abs((z-e.z)*e.dx-(x-e.x)*e.dz);
    const along=(x,z)=>Math.abs((x-e.x)*e.dx+(z-e.z)*e.dz);
    let best=-Infinity;
    for (let i=0;i<32;i++) {
      const a=i*Math.PI/16, ux=Math.cos(a), uz=Math.sin(a);
      for (let d=.65;d<=15;d+=.65) {
        const x=p.x+ux*d,z=p.z+uz*d,y=map.walkHeight(x,z,p.y+.3,game.destroyed);
        if (map.nearbyObstacles(x,z).some(o=>{
          if (!obstaclePresent(game,o) || Math.hypot(o.x-x,o.z-z)>o.r+.38) return false;
          const ground=map.groundHeight(o.x,o.z);
          return y<ground+(o.height??3.1)-.02 && (!o.bands || o.bands.some(([lo,hi])=>y+1.65>ground+lo && y<ground+hi-.02));
        })) break;
        let quality=Math.max(cross(x,z)/e.radius,along(x,z)/(e.length*1.30));
        if (e.kind==="tsunami") quality=cross(x,z)/(e.radius*1.58);
        let score=Math.min(1.35,quality)*16- Math.hypot(x-memory.home.x,z-memory.home.z)*.35 -d*.10;
        if (e.kind==="tsunami") score+=Math.min(16,y)*1.7;
        if (e.kind==="wildfire") score+=map.protectedAt(e.kind,x,z,game.destroyed)?3:0;
        if (["hail","lightning","tornado"].includes(e.kind)) {
          if (map.ceilingHeight(x,z,y,game.destroyed)!=null) score+=8;
          if (map.protectedAt(e.kind,x,z,game.destroyed)) score+=3;
        }
        if (score>best) {best=score;memory.dest={x,z};}
      }
    }
  }
  const dst=memory.dest;
  const dist=dst?Math.hypot(dst.x-p.x,dst.z-p.z):0;
  if (dist<.30) inputs.delete(p.id);
  else inputs.set(p.id,{x:(dst.x-p.x)/dist,z:(dst.z-p.z)/dist,sprint:true});
}
