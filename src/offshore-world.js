import {drawSatellite,drawAftershockDust} from "./storm-variant-fx.js";
import {releasingChute,VOLLEY_SECONDS} from "./storm-variants.js";
import { failureAt } from "./ground-collapse.js";
import { faultSurface } from "./fault-surface.js";
import * as T from "three";
import { islandThemes } from "./island-themes.js";
import { fireHeatAt, fireSources, hailCoverageAt, waterHeightAt } from "./disasters.js";
import { hazardFor } from "./hazard-view.js";
import { getMap } from "./terrain.js";
import { createRegionBatch } from "./region-batch.js";
import { drawVenue } from "./venue-buildings.js";
import { drawHero } from "./region-hero.js";
import { drawIndustrialLandmark } from "./region-landmarks.js";
import { billows } from "./coastal-weather.js";
import { FLIGHT_SECTIONS, FLIGHT_DECK_Y } from "./flight.js";
import { courseLayout, isCourse } from "./course.js";
import { CABIN_LENGTH, CABIN_WIDTH, SUBWAY_ID, isCabinRide } from "./cabin.js";

const TAU=Math.PI*2;
const SAND=new T.Color(0xbaa687);
const palette={safe:0x717c48,harbor:0x888477,farm:0xa8854f,quarry:0x84715a,freight:0x8d887d,research:0x72845c,gorge:0xbd8357,forest:0x655b41,downtown:0x92938f,oldtown:0x987e68,shipyard:0x7b8c8b,hillside:0x758062,tramway:0x797d7a};
const bearings=new WeakMap();
function seaward(map){
  if(bearings.has(map))return bearings.get(map);
  const tower=map.landmark,origin=map.lookout||tower,base=origin.yaw??Math.atan2(-tower.x,-tower.z);
  const eye=tower.floor+tower.h+2.1;
  let best=base,top=-Infinity;
  for(const delta of [0,.29,-.29,.60,-.60,.91,-.91,1.19,-1.19,1.52,-1.52]){
    const angle=base+delta,dx=-Math.sin(angle),dz=-Math.cos(angle);
    let score=7-Math.abs(delta)*2.0;
    for(const side of [-4,0,4])for(let d=7;d<map.radius;d+=3.8){
      const x=origin.x+d*dx-dz*side,z=origin.z+d*dz+dx*side;
      const ground=map.groundHeight(x,z),b=map.buildingAt(x,z);
      const highest=b&&b!==tower?b.floor+b.h+(b.roofRise||0):ground;
      score-=Math.max(0,highest-(eye-d*.10))*1.4;
      if(b&&b!==tower&&d<46)score-=1.2;
    }
    if(score>top){top=score;best=angle;}
  }
  bearings.set(map,best);return best;
}
function otherCenter(map){
  const scale=map.id==="safe"?.76:.82;
  const range=map.radius+(map.id==="safe"?132:66)*scale+24;
  const yaw=seaward(map);
  return {x:-Math.sin(yaw)*range,z:-Math.cos(yaw)*range,scale};
}
export function lookToOtherIsland(seed,mapKind,x,z,y){
  const map=getMap(seed,mapKind),target=otherCenter(map);
  const dx=x-target.x,dz=z-target.z;
  return {yaw:Math.atan2(dx,dz),pitch:Math.atan2((mapKind==="safe"?13:19)-(y??map.groundHeight(x,z))-1.61,Math.hypot(dx,dz))};
}

function terrainGeometry(map){
  const g=new T.PlaneGeometry(map.radius*2.13,map.radius*2.13,51,51);
  g.rotateX(-Math.PI/2);
  const pos=g.attributes.position,c=new T.Color(),ground=new T.Color(palette[map.id]),colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=map.groundHeight(x,z);
    pos.setY(i,y);
    const path=1-T.MathUtils.smoothstep(map.pathDistance(x,z),1.1,4.5);
    c.copy(ground).lerp(SAND,Math.max(1-T.MathUtils.smoothstep(y,.4,2.6),.61*path))
      .multiplyScalar(.91+.13*Math.sin(x*.23+Math.cos(z*.1))+.07*Math.cos(z*.23+x*.07));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
const enamels={plaster:0xd4cbb7,brick:0xa8755f,concrete:0x99978c,timber:0x9c805e,siding:0xad8260,roof:0x47595a,sidingMetal:0xb9b8a5,ink:0x35454b,accent:0xd27c44,pale:0xddd7bf,steel:0x8e9b9a,dark:0x394147,wood:0x705840,grain:0xb29360,rock:0x967f6a,glass:0x647e82,red:0xae4d38,rust:0xad664a,blue:0x3d727b,yellow:0xe0ad56,light:0xffdfa6,wire:0x899490,pv:0x304954,foliage:0x344837};
function coastBuildings(root,map){
  const M={},fallback=new T.MeshLambertMaterial({color:0x7d837b});
  for(const [key,hex] of Object.entries(enamels))M[key]=new T.MeshLambertMaterial({color:hex});
  M.sign=()=>null;
  const materials=new Proxy(M,{get:(o,k)=>k in o?o[k]:fallback});
  const source=new T.Group(),batch=createRegionBatch(T,source);
  drawHero(batch,map.landmark,materials,map);
  for(const b of map.buildings){
    if(b.hero)continue;
    if(b.use){drawVenue(batch,b,materials,map);continue;}
    const f = batch.frame(b.x, b.z, b.floor, b.rot, 1, b.id);
    f.box(0,b.h*.49,0,b.w,b.h*.98,b.d,materials[b.style==="timber"?"timber":b.style==="brick"?"brick":"plaster"]);
    f.box(0,b.h,0,b.w+.37,.29,b.d+.37,M.roof);
    if(b.roofRise>.1)f.shape("gable",0,b.h,0,b.w+.63,b.roofRise,b.d+.67,M.roof);
    for(const side of [-1,1])f.box(0,b.h*.55,side*(b.d/2+.022),b.w*.65,b.h*.32,.06,M.glass);
  }
  for(const s of map.scenery)if(s.kind!=="lighthouse")drawIndustrialLandmark(batch,s,materials,map);
  const vegetation=batch.frame(0,0,0,0);
  for(const p of map.props){
    if(p.type!=="tree")continue;
    const y=map.groundHeight(p.x,p.z),h=p.height||6;
    vegetation.cyl(p.x,y+h*.28,p.z,.16,.13,h*.57,M.wood,6);
    for(const [ratio,height,width] of [[.46,.49,.28],[.64,.43,.23],[.80,.40,.15]])vegetation.cyl(p.x,y+h*ratio,p.z+Math.sin(p.x)*.14,h*width,.018,h*height,materials.foliage,8);
  }
  batch.commit();
  // Merge differently painted instances of the same primitive into one draw call.
  // Only the exterior silhouette subtends visible pixels at this separation.
  const grouped=new Map(),temp=new T.Matrix4(),scale=new T.Vector3();
  const material=new T.MeshLambertMaterial({color:0xffffff});
  for(const src of source.children){
    const key=src.geometry.uuid;
    if(!grouped.has(key))grouped.set(key,{items:[],cap:0});
    const b=grouped.get(key);b.items.push(src);b.cap+=src.count;
  }
  for(const b of grouped.values()){
    b.mesh=new T.InstancedMesh(b.items[0].geometry,material,b.cap);
    b.mesh.frustumCulled=false;b.mesh.name="Offshore architecture";root.add(b.mesh);
  }
  let last="";
  function update(destroyed,state,plan){
    const k=(state?.collapse?Math.floor(state.collapse.t*3):"-")+"/"+Object.keys(destroyed||{}).filter(id=>destroyed[id]).sort().join("|");
    if(k===last)return;
    last=k;
    batch.update(
      0,
      { destroyed, collapse: state?.collapse, groundPlan: plan },
      { x: map.landmark.x + 25, z: map.landmark.z + 30 },
      true,
    );
    for(const b of grouped.values()){
      const mesh=b.mesh;let count=0;
      for(const src of b.items)for(let i=0;i<src.count;i++){
        src.getMatrixAt(i,temp);scale.setFromMatrixScale(temp);
        if(Math.max(scale.x,scale.y,scale.z)<1.05)continue;
        mesh.setMatrixAt(count,temp);mesh.setColorAt(count++,src.material.color);
      }
      mesh.visible=count>0;mesh.count=count;
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  last=null;update({});
  return {update,dispose(){
    for(const b of grouped.values()){root.remove(b.mesh);b.mesh.dispose();}
    batch.dispose();material.dispose();fallback.dispose();for(const m of Object.values(M))m.dispose?.();
  }};
}

const shirts=[0xf48b45,0x77c7c2,0xf4cc64,0x9ca5ea,0xf2a1bd,0x9ad8a5];
function figures(root){
  const object=new T.Object3D(),color=new T.Color(),geo=new T.BoxGeometry();
  const mat=new T.MeshLambertMaterial({color:0xffffff}),mesh=new T.InstancedMesh(geo,mat,6*16);
  mesh.frustumCulled=false;mesh.name="Opposite island players";root.add(mesh);
  const pins=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xffc66e,fog:false}),16);
  pins.frustumCulled=false;pins.name="Remote player locators";root.add(pins);
  return {update(players,t){
    let n=0,i=0;
    for(const p of players){
      if(!Number.isFinite(p.x)||i===16)continue;
      const stagger=(p.vx||p.vz)?Math.sin(t*8+i)*.17:0;
      for(const [dx,dy,dz,w,h,d,hex] of [[0,1.12,0,.64,.69,.40,shirts[(p.slot||0)%shirts.length]],[0,1.68,0,.39,.4,.36,0xe5bc92],[-.17,.46,stagger,.22,.74,.27,0x424b55],[.17,.46,-stagger,.22,.74,.27,0x424b55]]){
        object.position.set(p.x+dx,p.y+dy,p.z+dz);object.scale.set(w,h,d);object.rotation.y=p.yaw||0;
        object.updateMatrix();mesh.setMatrixAt(n,object.matrix);mesh.setColorAt(n++,color.setHex(hex));
      }
      // Large bobbing markers so each player reads from the outpost tower across the water.
      object.position.set(p.x,p.y+5.2+.3*Math.sin(t*2+i),p.z);
      object.scale.set(1.9,2.6,1.9);object.updateMatrix();pins.setMatrixAt(i++,object.matrix);
    }
    mesh.count=n;mesh.visible=n>0;pins.count=i;pins.visible=i>0;mesh.instanceMatrix.needsUpdate=pins.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  },dispose(){for(const m of [mesh,pins]){root.remove(m);m.geometry.dispose();m.material.dispose();m.dispose();}}};
}

function offshoreWeather(root,map,loader){
  const puffs=billows(root,loader,110),object=new T.Object3D();
  const geo=new T.PlaneGeometry(map.radius*2.25,map.radius*2.25,65,65);geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position,traces=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2),bed=[];
  geo.setAttribute("shoreTrace",traces);
  for(let i=0;i<pos.count;i++)bed.push(map.groundHeight(pos.getX(i),pos.getZ(i)));
  const tide=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{clock:{value:0},bounds:{value:map.radius}},
    vertexShader:`attribute vec2 shoreTrace;varying vec3 wp;varying vec2 waveTrace;
      void main(){wp=position;waveTrace=shoreTrace;gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);}`,
    fragmentShader:`uniform float clock,bounds;varying vec3 wp;varying vec2 waveTrace;
      void main(){float edge=1.-smoothstep(.68,1.095,length(wp.xz)/bounds);if(wp.y<.13||edge<.004)discard;
        float chop=.5+.5*sin(wp.x*.71+sin(wp.z*.91+clock)*1.3+clock*.37)*cos(wp.z*.57-clock*.64);
        float lace=smoothstep(.43,.93,chop);float coastal=1.-smoothstep(.25,1.6,waveTrace.y);
        float foam=clamp(waveTrace.x*(.66+.49*lace)+coastal*lace*.72,0.,1.);
        vec3 water=mix(vec3(.11,.22,.24),vec3(.19,.35,.34),chop);
        gl_FragColor=vec4(mix(water,vec3(.88,.95,.88),foam),edge*(.55+foam*.45));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const wave=new T.Mesh(geo,tide);wave.frustumCulled=false;root.add(wave);
  const bolts=new T.Line(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(new Float32Array(10*3),3)),new T.LineBasicMaterial({color:0xe3edff,fog:false}));
  bolts.frustumCulled=false;root.add(bolts);
  const rubble=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({color:0x988575}),65);
  rubble.frustumCulled=false;root.add(rubble);
  return {update(s,t,low,plan){
    const cyclone=hazardFor(s,"tornado"), wildfire=hazardFor(s,"wildfire"), hail=hazardFor(s,"hail"),
      lightning=hazardFor(s,"lightning"), tsunami=hazardFor(s,"tsunami"), slideHazard=hazardFor(s,"landslide"), quake=hazardFor(s,"quake");
    puffs.begin();
    if(cyclone&&Number.isFinite(cyclone.x)){
      const h=cyclone;
      if(h.satellite) drawSatellite(puffs,map,h.satellite,t,low,true);
      const R=h.radius||17,g=map.groundHeight(h.x,h.z);
      for(let i=0;i<(low?48:72);i++){
        const v=i/(low?48:72),a=i*2.4+t*(2.2-v),r=R*(.09+.72*v*v);
        puffs.add(h.x+Math.cos(a)*r+Math.sin(3*v+t*.4)*v*R*.5,g+v*60,h.z+Math.sin(a)*r,R*(.43+.74*v),R*(.5+.7*v),(i*.317)%1,.73,0x606c72);
      }
    }
    if(wildfire?.fire){
      for(const f of fireSources(wildfire.fire))for(let i=0;i<39;i++){
        const u=(i*.399+.05)%1,v=(i*.678+.11)%1,life=(t*.21+v)%1;
        const x=f.x+u*f.length*f.dx-(v-.5)*f.spread*1.9*f.dz;
        const z=f.z+u*f.length*f.dz+(v-.5)*f.spread*1.9*f.dx;
        if(s.collapse&&plan&&failureAt(plan,x,z)<=s.collapse.t)continue;
        const heat=fireHeatAt(map,wildfire.fire,x,z,s.destroyed);
        if(heat<.12)continue;
        const y=map.groundHeight(x,z);
        puffs.add(x,y+heat*1.8,z,2.5+heat*1.4,3.3+heat*2.1,u,.97,0xff7021);
        if(i%2===0)puffs.add(x+life*(wildfire.windX||0),y+2+life*14,z+life*(wildfire.windZ||0),5+life*8,6+life*7,v,.65,0x5e5248);
      }
    }
    if(hail||lightning||tsunami||cyclone){
      for(let i=0;i<(low?13:24);i++){
        const a=i*2.4,r=map.radius*(.13+.6*((i*.678)%1));
        const x=map.SPAWN.x+Math.cos(a)*r,z=map.SPAWN.z+Math.sin(a)*r;
        const cover=hail?hailCoverageAt(hail,x,z):1;
        if(cover<.06&&!lightning&&!tsunami&&!cyclone)continue;
        puffs.add(x,49+3*Math.sin(a+t*.13),z,49,18,i*.349,.46,0x667780);
        if(hail||lightning)puffs.add(x,24,z,12,41,i*.349,.27*(lightning?1:cover),0x899da5);
      }
    }
    if(slideHazard||quake){
      if(quake?.quake?.aftershock) drawAftershockDust(puffs,map,quake,s,plan,true);
      const slide=slideHazard?.slide ? releasingChute(slideHazard.slide,Math.floor(s.elapsed/VOLLEY_SECONDS)) : quake?.quake;
      if(slide)for(let i=0;i<18;i++){
        const k=(t*.28+i*.618)%1,side=Math.sin(i*12.9),x=slide.x+(slide.dx||.5)*i*1.35+side*2,z=slide.z+(slide.dz||.65)*i*1.35-side*2;
        if(s.collapse && plan && failureAt(plan,x,z)<=s.collapse.t)continue;
        puffs.add(x,map.groundHeight(x,z)+1.8+k*4,z,3.4+k*3,3.1+k*3,(i*.31)%1,.40,0xae9980);
      }
    }
    for(const e of s.fractures||[]){
      const age=s.elapsed-e.at;
      if(age<0||age>2.3)continue;
      const big=e.stage==="break"||e.stage==="drop";
      for(let i=0;i<(big?6:3);i++){
        const angle=i*2.4+e.at,r=(.65+age*2)*(big?1.6:1),wet=tsunami&&waterHeightAt(tsunami,e.x,e.z)>e.y-.6;
        puffs.add(e.x+Math.cos(angle)*r,e.y+1.1+age*(.9+.4*i),e.z+Math.sin(angle)*r,2+age*4,2.2+age*3.4,
          (i*.31+e.at)%1,.56*(1-age/2.3),wet?0xb5d0c9:0xa2927e);
      }
    }
    wave.visible=!!tsunami && Math.max(tsunami.crest||0,tsunami.trailCrest||0,tsunami.returnCrest||0,tsunami.water||0)>.1;
    if(wave.visible){
      const h=tsunami;
      tide.uniforms.clock.value=t;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i),d=h.front-(x*h.dirX+z*h.dirZ);
        const dot=x*h.dirX+z*h.dirZ,y=waterHeightAt(h,x,z);
        const foam=Math.max(Math.min(1,h.crest*.25)*Math.exp(-((d-1.5)**2)/(3.3**2)),
          h.trailCrest?Math.min(1,h.trailCrest*.25)*Math.exp(-(((dot-h.trailFront)/3.1)**2)):0,
          h.returnCrest?Math.min(1,h.returnCrest*.25)*Math.exp(-(((dot-h.returnFront)/3.7)**2)):0);
        const edge=1.-T.MathUtils.smoothstep(Math.hypot(x,z)/map.radius,.73,1.095);
        pos.setY(i,edge*(y+foam*.34*Math.sin(x*.41+z*.18+t)));traces.setXY(i,foam,Math.max(0,y-bed[i]));
      }
      pos.needsUpdate=traces.needsUpdate=true;
      for(let i=0;i<(low?28:55);i++){
        const along=((i+.5)/(low?28:55)-.5)*map.radius*2.12,k=(i*.613)%1,life=(t*.68+k)%1;
        const x=h.dirX*h.front-h.dirZ*along,z=h.dirZ*h.front+h.dirX*along,top=waterHeightAt(h,x,z);
        if(top<map.groundHeight(x,z)-.8)continue;
        puffs.add(x,top+.75+life*1.6,z,3.+1.2*k,2+2.2*life,k,.65*(1-life*.72),0xdde9df);
      }
    }
    const strike=lightning?.strike;
    bolts.visible=!!strike&&strike.time>=0&&strike.time<.32;
    if(bolts.visible){const a=bolts.geometry.attributes.position,y=map.groundHeight(strike.x,strike.z);for(let i=0;i<10;i++)a.setXYZ(i,strike.x+Math.sin(i*7.1)*i*.38,y+i*5.0,strike.z+Math.cos(i*3.7)*i*.3);a.needsUpdate=true;}
    let count=0;
    for(const b of [...(s.debris||[]),...(s.rubble||[])]){if(count>=65)break;const r=b.radius||.55;
      object.position.set(b.x,b.y,b.z);object.rotation.set(b.rx||0,b.ry??t,b.rz||0);
      object.scale.set(b.width||r,b.height||r,b.depth||r);object.updateMatrix();rubble.setMatrixAt(count++,object.matrix);
    }
    rubble.count=count;rubble.visible=count>0;if(count)rubble.instanceMatrix.needsUpdate=true;
    puffs.finish();
  },dispose(){puffs.dispose();for(const m of [wave,bolts,rubble]){root.remove(m);m.geometry.dispose();m.material.dispose();}rubble.dispose();}};
}

// Plane and train rounds have no island: from the outpost you see the aircraft circling
// offshore, or the subway train racing along a sea viaduct, with every player on it.
function airArena(root,state){
  const group=new T.Group();root.add(group);
  const mats=[];
  const mat=(color,extra={})=>{const m=new T.MeshLambertMaterial({color,...extra});mats.push(m);return m;};
  const subway=state.flight===SUBWAY_ID, cabin=isCabinRide(state.flight), course=courseLayout(state.flight);
  if(course){
    // The obstacle course floats offshore as its own blocks, centred on the visitor's view.
    const castle=state.flight==="course-castle";
    for(const b of course.blocks){
      const h=b.top+1.5,color=b.kind==="wall"||b.kind==="tower"?(castle?0x9a7f66:0xc9d3d8):b.kind==="bridge"?0xa77c4f:b.kind==="pad"?0xe8935a:castle?0xbab3a5:0xe4ecef;
      const m=new T.Mesh(b.r?new T.CylinderGeometry(b.r,b.r,h,40):new T.BoxGeometry(b.x1-b.x0,h,b.z1-b.z0),mat(b.r?0xff9a5a:color));
      m.position.set((b.x0+b.x1)/2,h/2-1.5,(b.z0+b.z1)/2+120);group.add(m);
    }
  }else if(subway){
    const deck=new T.Mesh(new T.BoxGeometry(9,1.2,320),mat(0x8b9196));deck.position.y=10.2;group.add(deck);
    for(let z=-150;z<=150;z+=25){const pier=new T.Mesh(new T.BoxGeometry(2.2,10,2.2),mat(0x7a8086));pier.position.set(0,5,z);group.add(pier);}
    const car=new T.Mesh(new T.BoxGeometry(CABIN_WIDTH+.4,3.6,CABIN_LENGTH+1),mat(0xd9dee3,{transparent:true,opacity:.55}));car.position.y=12+1.7;group.add(car);
    const stripe=new T.Mesh(new T.BoxGeometry(CABIN_WIDTH+.5,.5,CABIN_LENGTH+1.1),mat(0x2f6fd6));stripe.position.y=12+.9;group.add(stripe);
    for(const z of [-CABIN_LENGTH-1.5,CABIN_LENGTH+1.5]){const c=new T.Mesh(new T.BoxGeometry(CABIN_WIDTH+.4,3.6,CABIN_LENGTH),mat(0xc7ced4));c.position.set(0,13.7,z);group.add(c);}
  }else{
    // The deck silhouette is exactly the flight deck the players stand on.
    for(const poly of FLIGHT_SECTIONS){
      const shape=new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));
      const geo=new T.ExtrudeGeometry(shape,{depth:1.1,bevelEnabled:false});
      const wing=new T.Mesh(geo,mat(0xeef1f3,cabin?{transparent:true,opacity:.6}:{}));
      wing.rotation.x=-Math.PI/2;wing.position.y=FLIGHT_DECK_Y-1.1;group.add(wing);
    }
    const body=new T.Mesh(new T.CylinderGeometry(4.1,3.4,44,18),mat(0xdfe5e9,cabin?{transparent:true,opacity:.45}:{}));
    body.rotation.x=Math.PI/2;body.position.y=FLIGHT_DECK_Y-2.6;group.add(body);
    const fin=new T.Mesh(new T.BoxGeometry(.6,8,6),mat(0xe0662e));fin.position.set(0,FLIGHT_DECK_Y+3,19);group.add(fin);
  }
  const figs=figures(group);
  return {group,subway,update(s,t){
    // Circle slowly offshore (the train holds its viaduct and sways).
    if(course){group.position.set(0,0,0);}
    else if(subway){group.position.set(0,0,0);group.rotation.set(0,0,Math.sin(t*1.7)*.01);}
    else{group.position.set(0,30+Math.sin(t*.4)*2,0);group.rotation.set(Math.sin(t*.3)*.03,0,Math.sin(t*.25)*.06);}
    figs.update((s.players||[]).filter(p=>p.alive!==false||p.downAt!=null).map(p=>course?{...p,z:p.z+120}:p),t);
  },dispose(){figs.dispose();root.remove(group);group.traverse(o=>o.geometry?.dispose());mats.forEach(m=>m.dispose());}};
}

export function createOffshoreWorld(scene,localMap,loader){
  const root=new T.Group();root.name="Connected offshore island";scene.add(root);
  let key = "",
    coast,
    land,
    actors,
    weather,
    remote,
    fault,
    lastUpdate = -1,
    lastDamage = -1;
  let arena=null;
  function clear(){
    arena?.dispose();arena=null;
    coast?.dispose();
    actors?.dispose();
    weather?.dispose();
    fault?.dispose();
    fault = null;
    if(land){root.remove(land);land.geometry.dispose();land.material.map?.dispose();land.material.dispose();land=null;}
    coast=actors=weather=null;
  }
  return {update(s,t,low){
    root.visible=!!s;if(!s)return;
    const id=s.mapKind+"/"+s.seed+"/"+(s.flight||"");
    if(s.flight){
      if(id!==key){clear();key=id;const center=otherCenter(localMap);root.position.set(center.x,0,center.z);root.scale.setScalar(center.scale);root.rotation.y=seaward(localMap);arena=airArena(root,s);}
      arena.update(s,t);
      return;
    }
    if(id!==key){
      clear();
      key = id;
      remote = getMap(s.seed, s.mapKind);
      const center = otherCenter(localMap);
      root.position.set(center.x,0,center.z);root.scale.setScalar(center.scale);
      root.rotation.y=Math.PI+seaward(localMap)-seaward(remote);
      const scan=loader.load("/materials/"+islandThemes[remote.region ?? remote.id].bed+".webp");
      scan.colorSpace=T.SRGBColorSpace;scan.wrapS=scan.wrapT=T.RepeatWrapping;scan.repeat.set(remote.radius*.23,remote.radius*.23);
      const surface=new T.MeshLambertMaterial({map:scan,vertexColors:true});
      surface.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>","vec3 sampleSoil=texture2D(map,vMapUv).rgb; diffuseColor.rgb*=.58+sampleSoil*1.58;");};
      fault = faultSurface(remote);
      const rendered = fault ? fault.coat(surface) : surface;
      if (fault) surface.dispose();
      land = new T.Mesh(terrainGeometry(remote), rendered);
      root.add(land);coast=coastBuildings(root,remote);actors=figures(root);weather=offshoreWeather(root,remote,loader);
      lastUpdate=lastDamage=-1;
    }
    if(lastUpdate>=0&&t-lastUpdate<(low?.11:.07))return;
    lastUpdate=t;
    fault?.update(s);
    if (lastDamage < 0 || t - lastDamage > (s.collapse ? 0.32 : 0.74)) {
      coast.update(s.destroyed, s, fault?.plan);
      lastDamage = t;
    }
    actors.update(s.players||[],t);weather.update(s,t,low,fault?.plan);
  },dispose(){clear();scene.remove(root);}};
}
