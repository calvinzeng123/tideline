// Metres, seconds and a common room seed. Bodies and their warnings are sampled
// from the same clock by the authoritative simulation, radar and Three.js view.
export const FLIGHT_DECK_Y = 12;
export const FLIGHT_SPAWN = Object.freeze({ x: 0, z: 0 });
const Y = FLIGHT_DECK_Y, TAU = Math.PI * 2;
const entries = [
  ["ball", "巨球过翼", "RUNAWAY SPHERES", "横穿滚动轨道", "六米直径的配重球沿甲板滚过，下一趟会换轨。", "看轨道两侧的警示灯，从球路侧面撤出。"],
  ["gust", "高空侧风", "CROSSWIND", "迎风压住重心，提前换边", "侧风在机翼上逐渐增强，再突然转向。飘带和流线指明来风。", "风起前往上风侧走，留出漂移空间。猛烈阵风中跳起会更难控制。"],
  ["hammer", "巡轨摆锤", "PENDULUM BAY", "从锤头摆过的身后穿行", "成排的重锤沿机身导轨巡航，摆锤经过最低点时速度最快。", "看清吊臂的摆向，趁锤头抬高穿过，远离下一条摆线。"],
  ["sweeper", "旋臂扫翼", "ROTOR SWEEP", "踏准时机跳过低杆", "一对低位扫杆绕着活动轴扫过机翼。往外走，杆端会更快。", "杆身靠近时再跳，落地后迅速换位，留意下一次扫击。"],
  ["press", "冲压矩阵", "STAMPING PRESS", "从亮起的格子撤入间隙", "上方压块按序落下，警示灯依次接通下一排压力机。", "离开闪烁的压头投影。最靠近压头中心时，落下的冲击会将人向外弹开。"],
  ["piston", "对冲活塞", "PISTON RUN", "离开橙色推进通道", "气缸从机身两侧错时伸出，活塞头把沿途的队员向外推飞。", "看活塞臂伸出的方向，快速横穿发亮的通道，等机头收回再换道。"],
  ["shock", "脉冲踏浪", "PULSE DECK", "迎着冲击波跳过去", "振动器撞击甲板，一道低矮的压缩波从冲击点向四周传开。", "观察振源和移动波峰，迎面起跳。换个距离，给下一次落地留出时间。"],
  ["cargo", "失控空投", "LOOSE CARGO", "避开货箱落点和滑行轨迹", "空投货箱从高处斜降，触地后继续滑行，可能把人带出机翼。", "留意降落伞和着地点，从侧面越过箱体的滑行路线。"],
  ["gate", "移动闸门", "SLALOM GATES", "穿过移动隔板上的缺口", "整幅隔板沿试验轨向前移动，下一扇门的通道会换边。", "先找带绿灯的通道，再沿机背穿过去。门框会把来不及让路的人一路推走。"],
];
const icons = ["crosshair","tornado","quake","radio","grid","landslide","wave","hail","enter"];
export const FLIGHT_CHALLENGES = entries.map(([key,title,english,action,line,tip], i) => Object.freeze({
  id: "flight-" + key, title, english, action, line, tip, icon: icons[i],
}));
const ids = new Set(FLIGHT_CHALLENGES.map(s => s.id));
export const CABIN_CHALLENGE = Object.freeze({
  id: "flight-cabin", title: "舱门失压", english: "CABIN DECOMPRESSION", icon: "cabin",
  action: "躲开敞开舱门的气流，抓紧黄色扶手",
  line: "高空中舱门接连被吹开，巨大的气流把人和行李往门外吸。",
  tip: "舱门灯闪红就要开了，赶紧离开那一段。隔板背后、远离舱门的靠窗位风最小；靠近黄色扶手按 E 抓稳，一个扶手只能一个人抓，每次最多抓 5 秒，滑手后 3 秒才能再抓。最后 10 秒地板会一块块裂开掉空（闪红的那块马上要掉），行李箱和餐车满舱乱飞，行李柜整个砸下来撞人，被撞到会脱手。",
});
export const SUBWAY_CHALLENGE = Object.freeze({
  id: "subway-car", title: "地铁脱轨", english: "SUBWAY DERAIL", icon: "cabin",
  action: "躲开被吹开的车门，抓紧扶手撑过气流",
  line: "列车在隧道里高速冲撞，车门接连被气浪冲开，人群被往门外吸。",
  tip: "车门灯闪红就要开了，先躲到隔断背后没有门的一段。急刹往车头冲、急加速往车尾滑，靠近扶手按 E 抓稳，一个扶手只能一个人抓，每次最多抓 5 秒，滑手后 3 秒才能再抓。最后 10 秒地板会一块块裂开掉空（闪红的那块马上要掉），行李箱和餐车满舱乱飞，行李柜整个砸下来撞人，被撞到会脱手。",
});
export const isFlightChallenge = id => ids.has(id) || id === CABIN_CHALLENGE.id || id === SUBWAY_CHALLENGE.id;

// One top skin follows these stations exactly. Overlapping wing roots join
// the spine at the same elevation, so a capsule never catches a hidden step.
export const FLIGHT_SECTIONS = [
  [[0,-22], [2.5,-20], [3.7,-16], [4,-9], [4,8], [3.3,14], [1.55,21], [0,22],
    [-1.55,21],[-3.3,14],[-4,8],[-4,-9],[-3.7,-16],[-2.5,-20]],
];
for (const sign of [1,-1]) {
  FLIGHT_SECTIONS.push([[2.9,-6.3],[10,-4],[20,0.2],[26,3.6],[26.4,6.8],[23,7.8],[12,7],[3,6.4]].map(([x,z])=>[x*sign,z]));
  FLIGHT_SECTIONS.push([[1.6,13.7],[4.6,14.8],[10.8,17.4],[11.5,19.8],[8.6,20.4],[1.3,19.7]].map(([x,z])=>[x*sign,z]));
}
function inPolygon(x,z,poly) {
  let inside = false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[i],b=poly[j];
    if((a[1]>z)!==(b[1]>z) && x < (b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside;
}
export function flightDeckHeight(x,z) {
  if(Math.abs(x)>26.5 || Math.abs(z)>22.1) return -Infinity;
  return FLIGHT_SECTIONS.some(poly=>inPolygon(x,z,poly)) ? Y : -Infinity;
}
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
function cycle(f,period,offset=0) {
  const t=Math.max(0,f.time+offset);
  return [Math.floor(t/period), t%period];
}
function stripe(f,key,x,z,w,d,yaw=0,level=1,style="amber") {
  f.warnings.push({key,x,z,w,d,yaw,level,style});
}
function body(f,key,model,shape,x,y,z,dimensions,vx,vy,vz,opts={}) {
  f.bodies.push({key,model,shape,x,y,z,...dimensions,vx,vy,vz,
    damage:24,lift:5.9,power:1,active:true,...opts});
}
function balls(f) {
  const [i,t]=cycle(f,4.8), speed=17, pattern=(i+(f.seed%4))%4;
  const lateral=pattern!==0;
  const lanes=lateral ? [[-2.4,4.4],[1.3,7.8],[14.5,19.7]][pattern-1] : [-2.8,2.8];
  lanes.forEach((lane,j)=>{
    const sign=((i+j)%2?1:-1), start=lateral?33:29;
    const dist=sign*(-start+Math.max(0,t-0.8-(j*.26))*speed);
    const key=i+"-ball-"+j, r=3.15;
    stripe(f,key,lateral?0:lane,lateral?lane:0,lateral?56:r*2,lateral?r*2:48,0,t<1?1:.38);
    body(f,key,"ball","sphere",lateral?dist:lane,Y+r,lateral?lane:dist,{r},
      lateral?sign*speed:0,0,lateral?0:sign*speed,{power:1.12,spin:dist/r,alongX:lateral,damage:32});
  });
}
function gust(f) {
  const [i,t]=cycle(f,6.2);
  const dirs=[[1,0],[-.15,1],[-1,0],[.15,-1]];
  const [dx,dz]=dirs[(i+f.seed%4)%4];
  const gain=t<1.3?0:t<2.35?(t-1.3)/1.05:t<4.9?1:Math.max(0,(6.2-t)/1.3);
  f.wind={dx,dz,acceleration:gain*12.5,warning:1-gain, key:i+"-wind"};
}
function hammers(f) {
  const t=Math.max(0,f.time);
  const scroll= Math.sin(t*.17+((f.seed%2)?0:Math.PI)), z=scroll*21;
  const vz=21*.17*Math.cos(t*.17+((f.seed%2)?0:Math.PI));
  for(let j=-2;j<=2;j++){
    const phase=t*1.89+(j+2)*1.42+f.seed%5*.32;
    const a=1.03*Math.sin(phase), da=1.9467*Math.cos(phase), length=9;
    const px=j*(Math.abs(j)===2?11.15:10.5), py=Y+10.7;
    const x=px+length*Math.sin(a), y=py-length*Math.cos(a), key="hammer"+j;
    stripe(f,key,px,z,15.8,7.05,0,.55);
    body(f,key,"hammer","box",x,y,z,{w:3.6,h:3.2,d:7.05},length*Math.cos(a)*da,-length*Math.sin(-a)*da,vz,
      {pivot:[px,py,z],tilt:a,hitTilt:a,lift:8,power:1.35,damage:36});
  }
}
function sweeper(f) {
  const t=Math.max(0,f.time), phase=(f.seed%24)*TAU/24;
  const z=7*Math.sin(t*.25+phase), vz=1.75*Math.cos(t*.25+phase);
  const a=phase+t*.77+.30*Math.sin(t*.67), omega=.77+.201*Math.cos(t*.67);
  body(f,"sweeper","sweeper","bar",0,Y+.53,z,{length:56,r:.26},0,0,vz,
    {angle:a,omega,damage:27,lift:5.5,power:1.12});
}
const pressCells=[];
for(let ix=-4;ix<=4;ix++)for(let iz=-3;iz<=3;iz++){
  const x=ix*6.2,z=iz*6.2;
  if([0,2.9,-2.9].some(dx=>[0,2.9,-2.9].some(dz=>Number.isFinite(flightDeckHeight(x+dx,z+dz)))))
    pressCells.push({ix,iz,x,z});
}
function presses(f) {
  const [i,t]=cycle(f,3.05), sequence=(i+(f.seed%3))%3;
  for(const c of pressCells) {
    if(((c.ix+2*c.iz+30)%3)!==sequence) continue;
    const key=i+"-press-"+c.ix+"-"+c.iz;
    const y=t<1.3?7:t<1.88?7*(1-((t-1.3)/.58)**2):t<2.16?0:7*clamp((t-2.16)/.88,0,1);
    stripe(f,key,c.x,c.z,6.12,6.12,0,t<1.88?1:.35);
    body(f,key,"press","box",c.x,Y+1+y,c.z,{w:6.12,h:2,d:6.12},0,t<1.88?-12:0,0,
      {active:t>=1.3&&t<2.16,radial:true,fallbackX:(c.ix+c.iz)%2?1:-1,lift:6.7,damage:42});
  }
}
function pistons(f) {
  const [i,t]=cycle(f,6.15);
  const side=((i+f.seed)%2)?1:-1;
  const rows=[-17.8,-8.35,1.1,10.55,20], parity=(i+(f.seed%2))%2;
  rows.forEach((z,j)=>{
    if(j%2!==parity) return;
    const s=(j%3===0)?-side:side, key=i+"-ram-"+j;
    const returning=t>3.85;
    const run=returning ? 1-clamp((t-3.85)/2.28,0,1) : clamp((t-1.0)/2.55,0,1);
    const x=s*(-31+62*run);
    stripe(f,key,0,z,54,9.1,0,t<1?1:.37);
    body(f,key,"piston","box",x,Y+1.5,z,{w:1.5,h:3,d:9.1},s*(returning?-62/2.28:62/2.55),0,0,
      {originX:-33*s,active:(t>=1&&t<3.55)||(t>=3.85&&t<6.13),returning,sign:s,lift:4.6,power:.99,damage:34});
  });
}
function shock(f) {
  const [i,t]=cycle(f,5.1);
  const anchors=[[0,-15],[14,3],[0,14],[-14,3],[0,-3]], [x,z]=anchors[(i+f.seed%5)%5];
  const key=i+"-pulse", r=Math.max(0,t-1.15)*11.4;
  stripe(f,key,x,z,3.6,3.6,0,1);
  body(f,key,"shock","ring",x,Y+.28,z,{r,thickness:.74,h:.56},0,0,0,
    {active:t>=1.15,radial:true,damage:30,lift:6.8,charge:clamp(t/1.15,0,1)});
}
function cargo(f) {
  const [i,t]=cycle(f,5.9);
  // Target pallets land in cross-deck files and skid across the whole broadside.
  const sites=[-19.35,-13.4,-7.5,-1.6,4.3,10.2,16.1,20.1], group=(i+f.seed%2)%2;
  sites.forEach((z,j)=>{
    if(j%2!==group) return;
    const s=(Math.floor(i/2)+j+(f.seed>>>3))%2?1:-1, speed=20.4, deceleration=2.2, land=1.75;
    // Alight on the local leading edge, not an invisible extension into the sky.
    const end=[2.4,3.7,4,12,25,3.5,6,9.4][j];
    const h=Math.max(0,14-4.57*t*t);
    const u=t-land, start=-s*end;
    const x=start+s*(speed*u-(u>0?.5*deceleration*u*u:0));
    const velocity=s*(speed-deceleration*Math.max(0,u));
    const key=i+"-cargo-"+j;
    stripe(f,key,0,z,55,5.85,0,t<land?1:.42);
    body(f,key,"cargo","box",x,Y+1.6+h,z,{w:3.6,h:3.2,d:5.85},velocity,h>0?-9.14*t:0,0,
      {chute:h>0,sign:s,power:.95,lift:4.8,damage:27});
  });
}
function gates(f) {
  const [i,t]=cycle(f,6.4);
  const s=(i%2?1:-1), gapSequence=[-2.5,2.6,-1.2,2.8], gap=gapSequence[(i+f.seed%4)%4];
  const half=1.65, z=s*(-26+Math.max(0,t-1)*10.2);
  for(const [j,lo,hi] of [[0,-29,gap-half],[1,gap+half,29]]) {
    const x=(lo+hi)/2, key=i+"-gate-"+j;
    body(f,key,"gate","box",x,Y+2.7,z,{w:hi-lo,h:5.4,d:.75},0,0,s*10.2,
      {gapSide:j===0?1:-1,lift:3.1,power:1.5,damage:33});
  }
  stripe(f,"doorway",gap,z+s*1.15,half*2,.84,0,1,"mint");
}
// Where a wind blowing along (dx, dz) carries you, in the deck's own words.
export const windSide=(dx,dz)=>Math.abs(dx)>.5?(dx>0?"右翼":"左翼"):(dz>0?"机尾":"机头");
const functions = {ball:balls,gust,hammer:hammers,sweeper,press:presses,piston:pistons,shock,cargo,gate:gates};
export function flightFrame(id,seed,seconds) {
  const f={id,seed:seed>>>0,time:Number.isFinite(seconds)?seconds:0,bodies:[],warnings:[],wind:null};
  const fn=isFlightChallenge(id)?functions[id.slice(7)]:null;
  if(fn) fn(f);
  if(id==="flight-gust"){
    const dir=windSide(f.wind.dx,f.wind.dz);
    f.cue=(f.wind.acceleration<3?"风向将转往":"阵风正在推向")+dir+"，迎风换位";
  } else if(id==="flight-ball"){
    f.cue=f.bodies[0].alongX?"巨球横过双翼，沿机身让开球路":"巨球纵穿机背，侧移至机翼";
  } else if(id==="flight-hammer"){
    f.cue="摆锤沿导轨移向"+(f.bodies[0].vz>0?"机尾":"机头")+"，看准空档穿行";
  } else if(id==="flight-sweeper") f.cue="双臂连续回扫，跳过低杆";
  else if(id==="flight-press") f.cue=f.bodies[0].active?"压头落下，留在格间":"压头正在蓄力，离开亮格";
  else if(id==="flight-piston") f.cue=f.bodies[0].active?(f.bodies[0].returning?"活塞正在回程，留在两条通道之间":"活塞正在伸出，沿机身错道"):"推进通道亮起，横向离开";
  else if(id==="flight-shock") f.cue=f.bodies[0].active?"脉冲正在扩散，迎着波峰跳":"振动器正在蓄能，留出起跳距离";
  else if(id==="flight-cargo") f.cue=f.bodies[0].chute?"货箱即将落地，观察降落伞":"货箱触地滑行，横穿货道";
  else if(id==="flight-gate") f.cue="通道偏"+(f.bodies[0].x+f.bodies[0].w/2+1.65>0?"右":"左")+"，从绿灯之间穿过";
  return f;
}

// Capsule-vs-analytic shapes. Sample capsule height, not the avatar origin,
// and transfer only the closing component of relative surface velocity.
export function flightContact(frame,p) {
  if(!frame || frame.time<0) return null;
  const radius=.36, height=1.74, feet=p.y, top=feet+height;
  for(const b of frame.bodies){
    if(!b.active) continue;
    let dx=p.x-b.x,dz=p.z-b.z, vx=b.vx,vz=b.vz;
    if(b.shape==="sphere"){
      const dy=b.y-clamp(b.y,feet+radius,top-radius);
      if(dx*dx+dy*dy+dz*dz>(b.r+radius)**2) continue;
    } else if(b.shape==="box"){
      const halfW=b.w/2,halfH=b.h/2;
      if(Math.abs(dz)>b.d/2+radius)continue;
      if(b.hitTilt){
        // Project the vertical capsule segment into the hammer's local axes.
        const c=Math.cos(b.hitTilt),s=Math.sin(b.hitTilt),mid=(feet+top)/2-b.y;
        const localX=c*dx+s*mid,localY=-s*dx+c*mid,span=height/2-radius;
        if(Math.abs(localX)>halfW+radius+Math.abs(s)*span || Math.abs(localY)>halfH+radius+Math.abs(c)*span ||
           Math.abs(dx)>halfW*Math.abs(c)+halfH*Math.abs(s)+radius || Math.abs(mid)>halfW*Math.abs(s)+halfH*Math.abs(c)+height/2)continue;
      } else if(Math.abs(dx)>halfW+radius||top<b.y-halfH||feet>b.y+halfH)continue;
    } else if(b.shape==="bar"){
      const sn=Math.sin(b.angle),cs=Math.cos(b.angle);
      const along=clamp(dx*cs+dz*sn,-b.length/2,b.length/2);
      const dy=b.y-clamp(b.y,feet+radius,top-radius);
      if((dx-along*cs)**2+(dz-along*sn)**2+dy*dy>(b.r+radius)**2)continue;
      vx-=sn*along*b.omega;vz+=cs*along*b.omega;
    } else if(b.shape==="ring"){
      if(Math.abs(Math.hypot(dx,dz)-b.r)>b.thickness/2+radius || feet>b.y+b.h/2||top<b.y-b.h/2)continue;
    }
    if(b.radial) {
      const len=Math.hypot(dx,dz);
      vx=len>.01?dx/len*12:12*(b.fallbackX||1);vz=len>.01?dz/len*12:0;
    }
    const speed=Math.hypot(vx,vz);
    if(speed<.1) {vx=dx>0?1:-1;vz=0;}
    const len=Math.hypot(vx,vz);
    const projection=((p.vx||0)*vx+(p.vz||0)*vz)/len;
    const impulse=clamp(speed*b.power-projection,4,24);
    return {key:b.key,vx:vx/len*impulse,vy:b.lift+Math.max(0,b.vy)*.18,vz:vz/len*impulse,damage:b.damage,continuous:false};
  }
  if(frame.wind && frame.wind.acceleration>.001){
    const w=frame.wind, gain=w.acceleration*(p.grounded===false?1.32:1);
    return {key:w.key,vx:w.dx*gain,vy:0,vz:w.dz*gain,damage:0,continuous:true};
  }
  return null;
}
