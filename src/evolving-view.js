import * as T from "three";
import { billows } from "./coastal-weather.js";
import { eventPhase, flowCenter } from "./evolving-hazards.js";
import { waterHeightAt } from "./disasters.js";

const TAU=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const fract=x=>x-Math.floor(x);
const hash=i=>fract(Math.sin(i*127.1+36.4)*43758.5453);
const seeds=Array.from({length:48},(_,i)=>[hash(i),hash(i+51),hash(i+106),hash(i+173)]);
// Keep draw calls bounded even when every player occupies a different shelter.
export function createEvolvingView(scene,map) {
  let banks, puffs, strokes, pos, tint, vertices;
  const transform=new T.Object3D(), color=new T.Color();
  function bank(geometry,hex,roughness,metalness=0) {
    const mesh=new T.InstancedMesh(geometry,
      new T.MeshStandardMaterial({color:hex,roughness,metalness}),800);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0; mesh.frustumCulled=false; scene.add(mesh); return mesh;
  }
  function prepare() {
    puffs=billows(scene,new T.TextureLoader(),600);
    banks={
      stone:bank(new T.IcosahedronGeometry(1,0),0x9b795f,.96),
      ice:bank(new T.IcosahedronGeometry(1,0),0xc8edf6,.25,.14),
      sheet:bank(new T.BoxGeometry(1,1,1),0x807766,.57,.32),
    };
    pos=new T.BufferAttribute(new Float32Array(8000*3),3).setUsage(T.DynamicDrawUsage);
    tint=new T.BufferAttribute(new Float32Array(8000*3),3).setUsage(T.DynamicDrawUsage);
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",pos); geo.setAttribute("color",tint);
    strokes=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.91,depthWrite:false}));
    strokes.frustumCulled=false;scene.add(strokes);
  }
  function piece(mesh,x,y,z,w,h,d,roll,turn) {
    if (mesh.count>=mesh.instanceMatrix.count) return;
    transform.position.set(x,y,z);transform.rotation.set(roll,turn,turn*.37);
    transform.scale.set(w,h,d);transform.updateMatrix();
    mesh.setMatrixAt(mesh.count++,transform.matrix);
  }
  function line(x,y,z,x2,y2,z2,hex) {
    if (vertices+2>pos.count) return;
    color.setHex(hex);
    pos.setXYZ(vertices,x,y,z); tint.setXYZ(vertices++,color.r,color.g,color.b);
    pos.setXYZ(vertices,x2,y2,z2); tint.setXYZ(vertices++,color.r,color.g,color.b);
  }
  function field(e,h,t,low) {
    const f=eventPhase(e,t),active=f>=0;
    if (f>1 || t<e.start) return;
    const moving=flowCenter(e,t), local=t-e.start;
    const level=Math.max(0,e.y-map.groundHeight(e.x,e.z));
    const n=low ? 17 : 32;
    // Traces gather on the entire locked path during warning. Once released the
    // denser portion of each cloud travels with the authoritative storm cell.
    for(let i=0;i<n;i++) {
      const [a,b,c,d]=seeds[(i+3*e.id)%seeds.length];
      const walk=fract(a+local*(.19+.08*d)), flick=fract(d+local*.67);
      const along=(active?(walk-.5)*1.5:(a-.5)*2)*e.length;
      const across=(b-.5)*2*e.radius;
      const x=(active?moving.x:e.x)+along*e.dx-across*e.dz;
      const z=(active?moving.z:e.z)+along*e.dz+across*e.dx;
      const base=map.groundHeight(x,z)+level+.05;
      const y=e.ceiling==null?base:Math.max(base,e.y+.03);
      const spin=local*3+d*TAU;
      const visibility=active ? 1 : .40+.46*clamp(local/e.lead);
      switch(e.kind) {
        case "tsunami": {
          const water=waterHeightAt(h,x,z);
          const foot=active?Math.max(y,water):y+.08;
          const crest=active?1.05:.34;
          if (active || i%2===0)
            puffs.add(x,foot+.25+flick*crest,z,2.1+c*3.1,.65+1.9*flick,d,.40*visibility,0xc5ecf3);
          line(x,foot+.05,z,x+e.dx*(.45+c),foot+.04+flick*.3,z+e.dz*(.45+c),0xbdedf4);
          break;
        }
        case "wildfire": {
          const drift=(flick-.5)*2;
          puffs.add(x+drift*e.dx,y+.85+c*1.75,z+drift*e.dz,
            (4.1+4.5*flick)*visibility,(3.0+3.3*flick)*visibility,d,
            (active?.76:.53)*(.64+.36*(1-flick)),i%3?0x4a4947:0x817269);
          line(x,y+.35+c,z,x+.15*e.dx,y+.52+c,z+.15*e.dz,i%3?0xff9a32:0xffcf68);
          break;
        }
        case "tornado": {
          const height=y+.4+1.7*flick;
          const len=.45+1.5*c;
          line(x,height,z,x+e.dx*len,height+.12,z+e.dz*len,0xcbd4c4);
          if (i%3===0) piece(banks.sheet,x,height,z,(active?1:.45)*(.67+c),.085,.43+.45*d,spin*2,spin*.67);
          if (i%2===0) puffs.add(x,y+.35,z,1.6+2.2*c,1.1+c,b,.29*visibility,0xb99e7d);
          break;
        }
        case "hail": {
          const limit=e.ceiling!=null ? Math.max(.6,e.ceiling-y-.16) : 5.4;
          const drop=fract(local*(active?1.7:.84)+c);
          const height=y+limit*(1-drop*drop);
          const metal=e.ceiling!=null;
          const r=(active?.16:.07)*(.7+d);
          piece(metal?banks.sheet:banks.ice,x,height,z,r*(metal?2.4:1),r*(metal?.6:1),r,spin,spin*.6);
          if (!metal || !active) line(x,height,z,x+.035*e.dx,height+.20+c*.23,z+.035*e.dz,metal?0xc8bfb0:0xd8fcff);
          if (drop>.77) puffs.add(x,y+.1,z,.53+c,.36+d*.4,b,.36,metal?0xa9a29a:0xe2f6ff);
          break;
        }
        case "lightning": {
          const pulse=active && Math.abs(Math.sin(f*3*Math.PI))>.91;
          const peak=pulse?1.28:.30;
          const bend=(b-.5)*peak;
          const rise=y+.1+flick*peak;
          line(x,y+.08,z,x+e.dx*.68-e.dz*bend,rise,z+e.dz*.68+e.dx*bend,pulse?0xe2eaff:0x9584d2);
          line(x+e.dx*.68-e.dz*bend,rise,z+e.dz*.68+e.dx*bend,x+1.54*e.dx,y+.11,z+1.54*e.dz,pulse?0xb19dff:0xb0a6e4);
          break;
        }
        case "quake": {
          const lift=(active?.72:.14)*Math.abs(Math.sin(spin*4));
          line(x,y+.045,z,x+e.dx*(.45+c)-e.dz*.24,y+.05,z+e.dz*(.45+c)+e.dx*.24,0x775b49);
          piece(banks.stone,x,y+.08+lift,z,.15+.09*c,.10,.16,spin,spin*.5);
          if (i%2===0) puffs.add(x,y+.23+lift*.4,z,1+c*1.7,.7+lift,c,.37*visibility,0xb8a592);
          break;
        }
        case "landslide": {
          const r=(active?.50:.14)*(.5+c);
          const bounce=(.2+r)*Math.abs(Math.sin(spin*2));
          piece(banks.stone,x,y+r+bounce,z,r*1.4,r,r*1.12,spin*2.4,spin);
          if (i%2===0) puffs.add(x-.8*e.dx,y+.27,z-.8*e.dz,1.1+2.8*c,.7+1.3*d,c,.36*visibility,0xb49b81);
          break;
        }
      }
    }
  }
  return {update(state,low) {
    const primary=state.phase==="impact" && state.hazard?.localEvents;
    const secondary=state.phase==="impact" && state.secondaryHazard?.localEvents;
    if (!banks && !primary?.length && !secondary?.length) return;
    if (!banks) prepare();
    puffs.begin(); vertices=0;
    for(const mesh of Object.values(banks)) mesh.count=0;
    for(const e of primary || []) field(e,state.hazard,state.elapsed,low);
    for(const e of secondary || []) field(e,state.secondaryHazard,state.elapsed,low);
    strokes.geometry.setDrawRange(0,vertices);strokes.visible=vertices>0;
    pos.needsUpdate=tint.needsUpdate=true;
    for (const mesh of Object.values(banks)) {mesh.visible=mesh.count>0;if(mesh.count) mesh.instanceMatrix.needsUpdate=true;}
    puffs.finish();
  }};
}
