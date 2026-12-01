import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FLIGHT_DECK_Y as Y, FLIGHT_SECTIONS } from "./flight.js";

const TAU=Math.PI*2, WORLD_SPAN=60;
const basis=(x,z)=>[(x/WORLD_SPAN+.5),(.5-z/WORLD_SPAN)];
function rng(seed) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function paintedSkin(){
  const n=1536, c=document.createElement("canvas");c.width=c.height=n;
  const g=c.getContext("2d"), u=n/WORLD_SPAN, rand=rng(7021);
  g.setTransform(u,0,0,u,n/2,n/2);
  g.fillStyle="#b0c2bc";g.beginPath();
  // Fill each polygon independently so mirrored outlines cannot cut holes at wing roots.
  for(const poly of FLIGHT_SECTIONS){
    g.beginPath();poly.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.closePath();g.fill();
  }
  g.globalCompositeOperation="source-atop";
  const wash=g.createLinearGradient(-26,-20,28,23);
  wash.addColorStop(0,"#c8d3c9");wash.addColorStop(.48,"#aec0ba");wash.addColorStop(1,"#8ea4a1");
  g.fillStyle=wash;g.fillRect(-30,-30,60,60);
  function line(points,color,width){
    g.lineWidth=width;g.strokeStyle=color;g.beginPath();
    points.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke();
  }
  function paintText(text,x,z,size,color,rot=0,weight=700){
    g.save();g.translate(x,z);g.rotate(rot);g.font=weight+" "+size+"px Arial, sans-serif";
    g.fillStyle=color;g.textAlign="center";g.textBaseline="middle";g.fillText(text,0,0);g.restore();
  }
  for(const sign of [-1,1]){
    // Broad racing stripes wrap over each wingtip and continue onto the hull.
    g.fillStyle="#e85c33";g.fillRect(sign>0?21.1:-28,-22,6.9,50);
    g.fillStyle="#183d48";g.fillRect(sign>0?19.8:-20.6,-20,.8,50);
    line([[sign*4,-4.9],[sign*12,-2.2],[sign*24,3.4]],"#f7ecd0",.14);
    line([[sign*4,5.5],[sign*14,5.95],[sign*25,6.6]],"#344c50",.16);
    for(let x=6;x<26;x+=3.1){
      line([[sign*x,-5],[sign*(x+.3),7.8]],"rgba(37,59,61,.6)",.044);
      line([[sign*(x+.08),-5],[sign*(x+.38),7.8]],"rgba(255,255,241,.55)",.035);
      for(let z=-4.5;z<7.7;z+=.54) {g.fillStyle="#647b7b";g.beginPath();g.arc(sign*(x+.16),z,.039,0,TAU);g.fill();}
    }
    for(let z=-16;z<15;z+=2.7){
      line([[sign*2.25,z],[sign*3.95,z+.12]],"rgba(34,55,59,.6)",.055);
      line([[sign*2.24,z+.09],[sign*3.9,z+.21]],"#cbd4c7",.04);
    }
    line([[sign*2.8,-18.8],[sign*2.8,8],[sign*1.1,19.6]],"#284750",.19);
    line([[sign*2.55,-18.8],[sign*2.55,8],[sign*.85,19.6]],"#f1aa59",.11);
    for(const z of [-14,-8,-2,4,10,16]){
      line([[sign*.65,z+.65],[0,z],[sign*-.65,z+.65]],"rgba(247,240,214,.83)",.15);
    }
  }
  g.fillStyle="#2b5260";g.fillRect(-30,17.5,60,.8);
  g.fillStyle="#e96639";g.fillRect(-30,18.58,60,.92);
  // Stencilled wing registrations, lifting points, tool access and foot traffic.
  paintText("TIDELINE",-12.6,1.5,2.38,"#204454");
  paintText("FLIGHT   RESEARCH",-12.4,3.13,.62,"#355765");
  paintText("07",14.8,2.95,4.16,"#204451",-.055,900);
  paintText("TL  ·  XG",9.2,2.55,.82,"#365563");
  paintText("STATIC   PORT",0,-16,.42,"#3f5658");
  for(const [x,z] of [[0,-11],[0,9],[-6.7,3],[6.7,3]]){
    g.fillStyle="#9eb1ad";g.strokeStyle="#52696b";g.lineWidth=.065;
    g.beginPath();g.roundRect(x-.7,z-.72,1.4,1.44,.12);g.fill();g.stroke();
    for(const dx of [-.55,.55])for(const dz of [-.55,.55]){
      g.fillStyle="#41575b";g.beginPath();g.arc(x+dx,z+dz,.055,0,TAU);g.fill();
    }
    line([[x-.23,z],[x+.23,z]],"#4c6465",.095);
  }
  for(let k=0;k<17000;k++){
    const x=rand()*58-29,z=rand()*48-24;
    g.fillStyle=k%3?"rgba(44,65,66,.12)":"rgba(255,249,228,.21)";
    g.fillRect(x,z,rand()*.055+.014,rand()*.11+.015);
  }
  for(let z=-18.5;z<19;z+=2.9){
    line([[-2.75,z],[-1.6,z+.07],[1.6,z+.07],[2.75,z]],"rgba(38,66,70,.50)",.034);
    line([[-2.65,z+.11],[2.65,z+.11]],"rgba(244,248,228,.60)",.034);
    for(const side of [-1,1])for(let x=.16;x<2.7;x+=.46){
      g.fillStyle="rgba(42,66,69,.66)";g.fillRect(side*x,z+.15,.037,.065);
    }
  }
  for(const side of [-1,1]) {
    line([[side*4.1,3.85],[side*17,4.98],[side*23.8,6]],"#667b7b",.075);
    for(const [x,z] of [[7,.9],[16.6,3.75],[4.2,16.5]]){
      line([[side*x,z],[side*(x+.46),z+.24],[side*(x+.92),z]],"#b65435",.11);
      paintText("NO STEP",side*(x+.45),z+.48,.26,"#606b68");
    }
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
function skinGeometry(poly) {
  const shape=new T.Shape();poly.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
  const geo=new T.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);geo.translate(0,Y,0);
  const p=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<p.count;i++)uv.setXY(i,...basis(p.getX(i),p.getZ(i)));
  return geo;
}
function material(color,metalness=.17,roughness=.48) {return new T.MeshStandardMaterial({color,metalness,roughness});}
function part(parent,geometry,mat,x=0,y=0,z=0) {
  const mesh=new T.Mesh(geometry,mat);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;parent.add(mesh);return mesh;
}
function box(parent,mat,x,y,z,w,h,d) {
  return part(parent,new T.BoxGeometry(w,h,d),mat,x,y,z);
}
function round(parent,mat,x,y,z,rx,ry,rz) {
  const ob=part(parent,new T.SphereGeometry(1,24,14),mat,x,y,z);ob.scale.set(rx,ry,rz);return ob;
}
function cylinder(parent,mat,x,y,z,r0,r1,height,segments=20){
  return part(parent,new T.CylinderGeometry(r0,r1,height,segments),mat,x,y,z);
}
function link(parent,mat,a,b,r){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
  const m=part(parent,new T.CylinderGeometry(r,r,dir.length(),10),mat);m.position.copy(start).add(end).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());return m;
}
function darkBand(parent,mat,x,y,z,r,width){
  const m=part(parent,new T.TorusGeometry(r,width,6,32),mat,x,y,z);return m;
}
function halfBody(parent,mat,stations){
  const pos=[],idx=[],n=18;
  for(const [z,w,depth] of stations) for(let j=0;j<=n;j++){
    const a=j/n*Math.PI;pos.push(w*Math.cos(a),Y-depth*Math.sin(a)-.04,z);
  }
  for(let i=0;i<stations.length-1;i++)for(let j=0;j<n;j++){
    const k=i*(n+1)+j;
    idx.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  mat.side=T.DoubleSide;part(parent,g,mat);
}
function fascia(parent,mat,poly,depth) {
  const pos=[],idx=[];
  poly.forEach(([x,z],j)=>{
    const [bx,bz]=poly[(j+1)%poly.length],k=pos.length/3;
    pos.push(x,Y-.008,z,bx,Y-.008,bz,bx*.99,Y-depth,bz,x*.99,Y-depth,z);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  });
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
  mat.side=T.DoubleSide;part(parent,geo,mat);
}
function foil(parent,mat,x,base,points,thick){
  const shape=new T.Shape();points.forEach(([z,y],i)=>i?shape.lineTo(z,y):shape.moveTo(z,y));shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false});geo.rotateY(-Math.PI/2);
  return part(parent,geo,mat,x,base,0);
}
// Merge static hardware by material. Geometry without a UV channel receives a
// harmless UV attribute so fascia, extrusions and primitives can share a draw.
function fuse(group){
  const bins=new Map();
  group.updateMatrixWorld(true);
  for(const m of [...group.children]){
    if(!m.isMesh) continue;
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
    if(!g.attributes.uv)g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    if(!bins.has(m.material))bins.set(m.material,[]);
    bins.get(m.material).push(g);m.geometry.dispose();group.remove(m);
  }
  for(const [mat,parts] of bins){const merged=mergeGeometries(parts);part(group,merged,mat);parts.forEach(g=>g.dispose());}
}
function aircraft(root,skin,mats) {
  const group=new T.Group();root.add(group);
  const top=material(0xffffff,.19,.52);top.map=skin;
  for(const poly of FLIGHT_SECTIONS)part(group,skinGeometry(poly),top);
  const {ink,steel,cream,orange,glass,black}=mats;
  halfBody(group,cream,[[-22,.05,.23],[-20,2.5,2],[-16,3.7,4.1],[-9,4,4.6],[8,4,4.5],[14,3.3,3.5],[21,1.55,1.7],[22,.05,.2]]);
  for(let i=1;i<FLIGHT_SECTIONS.length;i++)fascia(group,i<3?ink:steel,FLIGHT_SECTIONS[i],i%2?.52:.37);
  for(const s of [-1,1]){
    for(let j=0;j<8;j++){
      const z=-12+j*2.8;
      const m=box(group,glass,s*3.83,Y-1.05,z,.13,.68,1.18);m.rotation.z=s*.28;
    }
    const cheek=round(group,glass,s*2,Y-1,-19.5,1.45,1.05,1.15);cheek.rotation.z=-s*.21;
    // Outboard floats carry position lights and slim steel tip strips.
    round(group,s<0?mats.redLight:mats.greenLight,s*26.18,Y-.19,5.32,.30,.23,1.27);
  }
  foil(group,ink,.22,Y-1,[[19.9,0],[23.9,5.85],[25.3,5.85],[24.35,-.72]],.44);
  foil(group,orange,.24,Y-1,[[23.65,5.48],[23.93,5.88],[25.32,5.88],[25.23,5.43]],.48);
  const props=[];
  for(const x of [-15,-8.1,8.1,15]){
    const z=Math.abs(x)<10?-3.4:-.55;
    round(group,steel,x,Y-1.36,z,1.2,1.15,3.3);
    round(group,ink,x,Y-1.36,z-2.62,1.16,1.15,1.25);
    round(group,orange,x,Y-1.34,z-3.46,.64,.64,.8);
    darkBand(group,cream,x,Y-1.36,z-2.99,1.04,.105);
    const prop=new T.Group();prop.position.set(x,Y-1.34,z-3.88);
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2, leaf=round(prop,ink,Math.sin(a)*1.22,Math.cos(a)*1.22,0,.24,1.26,.10);leaf.rotation.z=-a;
      const tip=round(prop,orange,Math.sin(a)*2.22,Math.cos(a)*2.22,.01,.14,.25,.105);tip.rotation.z=-a;
    }
    round(prop,cream,0,0,-.11,.34,.34,.31);fuse(prop);root.add(prop);props.push(prop);
  }
  fuse(group);return props;
}

function cloudTexture(){
  const size=256, rand=rng(72914), grid=new Float32Array(size*size);
  for(let i=0;i<grid.length;i++)grid[i]=rand();
  const data=new Uint8Array(size*size*4);
  for(let z=0;z<size;z++)for(let x=0;x<size;x++) {
    let total=0;
    for(const [cells,amp] of [[4,.47],[8,.26],[16,.14],[32,.075],[64,.039],[128,.016]]){
      const gx=x*cells/size,gz=z*cells/size,ix=gx|0,iz=gz|0;
      const smooth=u=>u*u*(3-2*u),fx=smooth(gx-ix),fz=smooth(gz-iz);
      const at=(dx,dz)=>grid[((iz+dz)%cells)*size+(ix+dx)%cells];
      total+=amp*((at(0,0)*(1-fx)+at(1,0)*fx)*(1-fz)+(at(0,1)*(1-fx)+at(1,1)*fx)*fz);
    }
    const k=(z*size+x)*4;for(let i=0;i<3;i++)data[k+i]=total*255;data[k+3]=255;
  }
  const tex=new T.DataTexture(data,size,size);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
function sky(root) {
  const noise=cloudTexture(), ready={value:0};
  const daytime=new T.TextureLoader().load("/fx/day-cape.webp",()=>{ready.value=1;});
  daytime.colorSpace=T.SRGBColorSpace;daytime.wrapS=T.RepeatWrapping;
  const seaReady={value:0}, cloudSea=new T.TextureLoader().load("/fx/flight-cloudsea.webp",()=>{seaReady.value=1;});
  cloudSea.wrapS=cloudSea.wrapT=T.RepeatWrapping;cloudSea.colorSpace=T.SRGBColorSpace;cloudSea.anisotropy=4;
  const mat=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,uniforms:{cloud:{value:noise},day:{value:daytime},dayReady:ready,seaTexture:{value:cloudSea},seaReady,clock:{value:0}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D cloud,day,seaTexture;uniform float clock,dayReady,seaReady;varying vec3 ray;
    float density(vec2 p){return texture2D(cloud,p).r*.80+texture2D(cloud,p*4.19+.07).r*.20;}
    void main(){
      vec3 d=normalize(ray),sun=normalize(vec3(-.62,.29,-.48));
      float facing=max(dot(d,sun),0.);
      vec3 horizon=mix(vec3(.46,.63,.73),vec3(.89,.72,.52),pow(facing,8.));
      vec3 color=mix(horizon,vec3(.12,.35,.58),smoothstep(-.01,.83,d.y));
      if(d.y<.035){
        vec2 p=d.xz/max(.023,-d.y+.012)*.105+vec2(.31,clock*.0024);
        float a=density(p), back=density(p+vec2(.012,.009));
        vec3 cloudColor=mix(vec3(.27,.45,.57),vec3(.93,.91,.80),smoothstep(.31,.64,a+(a-back)*1.9));
        vec2 parcel=d.xz/max(.026,-d.y+.014)*.45+vec2(.32,clock*.0023);
        cloudColor=mix(cloudColor,texture2D(seaTexture,parcel).rgb,seaReady);
        cloudColor=mix(cloudColor,horizon,smoothstep(-.37,.02,d.y));
        color=mix(color,cloudColor,(1.-smoothstep(-.028,.035,d.y)));
      } else {
        vec2 p=d.xz/max(.10,d.y)*.065+vec2(.04,clock*.00036);
        float wisps=smoothstep(.51,.72,density(p));
        color=mix(color,vec3(.92,.88,.80),wisps*.42*smoothstep(.03,.21,d.y));
      }
      vec2 skyUv=vec2(.5+atan(d.z,d.x)/6.2831853,.52+asin(clamp(d.y,0.,1.))*.30);
      vec3 photo=texture2D(day,skyUv).rgb;
      color=mix(color,photo,dayReady*.77*smoothstep(.01,.17,d.y));
      color+=vec3(1.,.77,.46)*(pow(facing,80.)*.38+smoothstep(.99938,.99986,facing)*1.9);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`
  });
  const dome=part(root,new T.SphereGeometry(420,38,18),mat);
  dome.castShadow=dome.receiveShadow=false;dome.renderOrder=-999;dome.frustumCulled=false;
  return {mat,noise,daytime,cloudSea};
}
// Distant illuminated cloud banks give the aircraft a readable altitude, even
// with the camera level with the deck. Individual puffs share a single draw.
function cloudBanks(root) {
  const tex=new T.TextureLoader().load("/fx/vapor-atlas.webp");
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{atlas:{value:tex},clock:{value:0}},
    vertexShader:`attribute vec2 tile;varying vec2 atlasUv;varying float latitude;
      uniform float clock;void main(){atlasUv=(tile+uv)*.5;latitude=uv.y;
        vec3 p=position;p.z+=sin(clock*.047+p.x*.007)*2.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform sampler2D atlas;varying vec2 atlasUv;varying float latitude;
      void main(){vec4 cloud=texture2D(atlas,atlasUv);float a=smoothstep(.035,.91,cloud.a);
        float light=clamp(.26+cloud.r*.62+latitude*.24,0.,1.);
        vec3 col=mix(vec3(.34,.50,.59),vec3(.92,.90,.81),light);
        gl_FragColor=vec4(col,a*.81);
        #include <colorspace_fragment>
      }`
  });
  const pos=[],uv=[],tile=[],indices=[],rand=rng(82369);
  // Render far rows first for normal alpha blending.
  for(let i=0;i<60;i++){
    const a=i*2.39996, r=245-i*2.85+rand()*9;
    const x=Math.cos(a)*r,z=Math.sin(a)*r,cy=-16-rand()*24;
    const width=37+rand()*41,height=9+rand()*16;
    const tangentX=-Math.sin(a),tangentZ=Math.cos(a);
    const tx=i%2,ty=(i>>1)%2,k=pos.length/3;
    for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pos.push(x+sx*tangentX*width/2,cy+sy*height/2,z+sx*tangentZ*width/2);
      uv.push((sx+1)/2,(sy+1)/2);tile.push(tx,ty);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setAttribute("tile",new T.Float32BufferAttribute(tile,2));geo.setIndex(indices);
  const cloud=part(root,geo,mat);cloud.renderOrder=-950;cloud.castShadow=cloud.receiveShadow=false;
  return {mat,tex};
}
// The cabin camera and players use aircraft-local coordinates. Tilting this
// external horizon gives the windows the correct inertial reference.
export function createFlightBackdrop(scene) {
  const exterior=new T.Group();
  scene.add(exterior);
  const dome=sky(exterior), banks=cloudBanks(exterior);
  return {
    update(time,pitch=0,roll=0,heave=0) {
      exterior.rotation.set(pitch,0,roll);
      exterior.quaternion.invert();
      exterior.position.set(0,-heave,0);
      dome.mat.uniforms.clock.value=time;
      banks.mat.uniforms.clock.value=time;
    },
    dispose() {
      scene.remove(exterior);
      disposeGeometries(exterior);
      dome.mat.dispose(); dome.noise.dispose(); dome.daytime.dispose(); dome.cloudSea.dispose();
      banks.mat.dispose(); banks.tex.dispose();
    }
  };
}

function warningMat(skin,style){
  const tint=style==="mint"?new T.Color("#78f1c5"):new T.Color("#ff9e34");
  return new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    uniforms:{skin:{value:skin},tint:{value:tint},level:{value:1},size:{value:new T.Vector2(1,1)},clock:{value:0}},
    vertexShader:`varying vec2 tile;varying vec2 deck;void main(){
      vec4 world=modelMatrix*vec4(position,1.);deck=vec2(.5+world.x/60.,.5-world.z/60.);
      tile=uv;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`varying vec2 tile;varying vec2 deck;uniform sampler2D skin;uniform vec3 tint;uniform vec2 size;uniform float level,clock;
      void main(){if(texture2D(skin,deck).a<.64)discard;
      vec2 edge=min(tile,1.-tile)*size;float rim=1.-smoothstep(.065,.21,min(edge.x,edge.y));
      float hatch=smoothstep(.55,.70,fract((tile.x*size.x+tile.y*size.y)*.65));
      float flash=.74+.26*sin(clock*6.);gl_FragColor=vec4(tint,level*flash*(.12+rim*.70+hatch*.12));
      #include <colorspace_fragment>
    }`
  });
}
function hammerBridge(root,m) {
  const group=new T.Group();root.add(group);
  for(const z of [-.36,.36]){
    box(group,m.ink,0,.11,z,46,.18,.19);
    box(group,m.steel,0,1.08,z,46,.13,.14);
    for(let j=-22;j<22;j+=2)link(group,m.steel,[j,.18,z],[j+1,1.04,z],.07);
    for(let j=-21;j<22;j+=2)link(group,m.steel,[j,1.04,z],[j+1,.18,z],.07);
  }
  for(const x of [-22.3,-10.5,0,10.5,22.3]){
    const pivot=cylinder(group,m.brass,x,.02,0,.42,.42,.91);pivot.rotation.x=Math.PI/2;
  }
  fuse(group);group.visible=false;return group;
}
function buildBody(b,m) {
  const group=new T.Group(),{ink,steel,cream,orange,mint,black,brass}=m;
  if(b.model==="ball"){
    const r=b.r;
    part(group,new T.SphereGeometry(r,36,24),orange);
    for(const [theta,span,mat] of [[.33,.20,cream],[.55,.10,ink],[1.33,.48,ink],[1.49,.07,brass],[2.46,.17,cream]]){
      part(group,new T.SphereGeometry(r+.032,36,16,0,TAU,theta,span),mat);
    }
    for(let j=0;j<8;j++){
      const a=j*TAU/8;
      round(group,brass,Math.cos(a)*r,0,Math.sin(a)*r,.12,.16,.12);
    }
    for(const s of [-1,1])round(group,steel,0,s*r,0,.55,.12,.55);
  } else if(b.model==="hammer"){
    box(group,ink,0,0,0,b.w,b.h,b.d);
    for(const sign of [-1,1]){
      box(group,steel,sign*(b.w*.5-.18),0,0,.44,b.h+.015,b.d+.025);
      box(group,orange,sign*.68,0,0,.42,b.h+.025,b.d+.035);
      for(const z of [-1.67,1.67])round(group,brass,sign*b.w/2,.34,z,.07,.17,.17);
    }
    cylinder(group,ink,0,4.9,0,.21,.25,8.3,12);
    cylinder(group,steel,0,3.1,0,.34,.34,3,12);
    round(group,orange,0,9,0,.66,.66,.66);
  } else if(b.model==="sweeper"){
    const spindle=cylinder(group,steel,0,0,0,b.r,b.r,b.length,16);spindle.rotation.z=Math.PI/2;
    for(let x=-26;x<=26;x+=2.55){
      const sleeve=cylinder(group,orange,x,0,0,b.r+.02,b.r+.02,1.35,12);sleeve.rotation.z=Math.PI/2;
    }
    cylinder(group,ink,0,-.03,0,.75,.89,.85,20);
    cylinder(group,brass,0,.44,0,.45,.62,.16,20);
  } else if(b.model==="press"){
    box(group,ink,0,0,0,b.w,b.h,b.d);
    box(group,orange,0,-.38,0,b.w+.025,.39,b.d+.025);
    box(group,steel,0,-.89,0,b.w+.04,.22,b.d+.04);
    cylinder(group,steel,0,2.52,0,.35,.35,3.3);
    cylinder(group,orange,0,4.15,0,.53,.53,1.98);
    for(const s of [-1,1]){
      box(group,brass,s*b.w*.32,0,0,.17,b.h+.02,b.d+.02);
    }
  } else if(b.model==="piston"){
    box(group,ink,0,0,0,b.w,b.h,b.d);
    for(const s of [-1,1]){
      box(group,orange,s*b.w*.51,0,0,.08,b.h*.91,b.d*.94);
      for(let z=-3;z<=3;z+=2)box(group,steel,s*b.w*.59,0,z,.11,b.h*.77,.25);
    }
    group.userData.rod=box(group,steel,0,.93,0,1,.37,.54);
  } else if(b.model==="cargo"){
    box(group,m.wood,0,0,0,b.w,b.h,b.d);
    for(const x of [-b.w*.38,b.w*.38])box(group,ink,x,0,0,.18,b.h+.025,b.d+.045);
    for(const z of [-b.d*.41,b.d*.41])box(group,orange,0,0,z,b.w+.035,b.h+.055,.18);
    box(group,cream,0,.05,b.d/2+.013,.85,.65,.04);
    const chute=new T.Group();
    const canopy=part(chute,new T.SphereGeometry(2.9,24,12,0,TAU,0,1.23),cream,0,5.2,0);canopy.scale.y=.45;
    for(const s of [-1,1])for(const t of [-1,1]){
      link(chute,ink,[s*1.72,5.65,t*1.72],[s*1.35,1.62,t*2.26],.035);
    }
    group.add(chute);group.userData.chute=chute;
  } else if(b.model==="gate"){
    // The central gap and the lower steel panel match the solid hit boxes.
    box(group,steel,0,0,0,b.w,b.h,b.d*.56);
    for(const z of [-b.d*.31,b.d*.31]){
      box(group,ink,0,-b.h*.10,z,b.w,.30,.12);
      box(group,orange,0,b.h*.25,z,b.w,.7,.09);
      for(let x=-b.w/2+.5;x<b.w/2-.32;x+=2.7)
        box(group,ink,x,-.31,z,.18,b.h*.75,.1);
    }
    box(group,ink,0,b.h*.485,0,b.w+.03,.23,b.d);
    box(group,mint,b.gapSide*(b.w/2-.17),0,0,.34,b.h+.04,b.d+.12);
  } else if(b.model==="shock"){
    cylinder(group,ink,0,.13,0,1,1.26,.53,24);
    cylinder(group,orange,0,.55,0,.73,.79,.26,24);
    group.userData.beacon=cylinder(group,mint,0,.83,0,.39,.57,.32,24);
    // Deform the radius in place; scaling a torus would scale its thickness.
    const geo=new T.BufferGeometry(),steps=96;
    const pos=new T.BufferAttribute(new Float32Array(steps*3*3),3);
    const ix=[];
    for(let j=0;j<steps;j++)for(let k=0;k<2;k++){
      const a=j*3+k,bn=((j+1)%steps)*3+k;
      ix.push(a,bn,a+1,a+1,bn,bn+1);
    }
    geo.setAttribute("position",pos.setUsage(T.DynamicDrawUsage));geo.setIndex(ix);
    const ring=part(group,geo,m.pulse);
    ring.frustumCulled=false;ring.receiveShadow=ring.castShadow=false;group.userData.ring=ring;
  }
  const rod=group.userData.rod, ring=group.userData.ring, beacon=group.userData.beacon;
  const dynamic=[rod,ring,beacon].filter(Boolean);
  dynamic.forEach(ob=>group.remove(ob));fuse(group);dynamic.forEach(ob=>group.add(ob));
  if(group.userData.chute)fuse(group.userData.chute);
  return group;
}
function syncBody(group,b,t){
  group.position.set(b.x,b.y,b.z);
  if(b.model==="ball"){
    group.rotation.set(b.alongX?0:b.spin,.22,b.alongX?-b.spin:0,"YXZ");
  } else if(b.model==="hammer")group.rotation.z=b.tilt;
  else if(b.model==="sweeper")group.rotation.y=-b.angle;
  else if(b.model==="piston"){
    const rod=group.userData.rod;rod.scale.x=Math.max(.02,Math.abs(b.x-b.originX));
    rod.position.x=(b.originX-b.x)/2;
  } else if(b.model==="cargo")group.userData.chute.visible=b.chute;
  else if(b.model==="shock"){
    group.userData.beacon.scale.y=.6+.42*Math.sin(Math.min(1,b.charge)*Math.PI);
    const ring=group.userData.ring, pos=ring.geometry.attributes.position, steps=pos.count/3;
    ring.visible=b.active;
    for(let j=0;j<steps&&b.active;j++){
      const a=j*TAU/steps,dx=Math.cos(a),dz=Math.sin(a);
      for(let k=0;k<3;k++){const r=Math.max(.02,b.r+(k-1)*b.thickness/2);pos.setXYZ(j*3+k,dx*r,k===1?b.h/2:-b.h/2,dz*r);}
    }
    pos.needsUpdate=true;
  }
}
function windLines(root,m){
  const count=92,start=new Float32Array(count*4),rand=rng(5901);
  const pos=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  for(let j=0;j<count;j++){start[j*4]=rand()*64-32;start[j*4+1]=rand()*56-28;start[j*4+2]=.30+rand()*4.6;start[j*4+3]=rand();}
  const geo=new T.BufferGeometry();geo.setAttribute("position",pos);
  const mat=new T.LineBasicMaterial({color:0xe2f8f0,transparent:true,opacity:.6,depthWrite:false});
  const ob=new T.LineSegments(geo,mat);ob.frustumCulled=false;root.add(ob);
  // Wind vanes stand outside the playable wingtip and can be seen between gusts.
  const sockGroup=new T.Group();root.add(sockGroup);const socks=[];
  for(const x of [-25.7,25.7]){
    const z=6.2;cylinder(sockGroup,m.steel,x,Y+1.05,z,.055,.075,2.1,8);
    const vane=new T.Group();vane.position.set(x,Y+2.12,z);sockGroup.add(vane);
    for(let j=0;j<5;j++) {
      const r=.27-j*.043;
      const seg=cylinder(vane,j%2?m.cream:m.orange,.2+j*.39,0,0,r-.04,r,.40,12);seg.rotation.z=-Math.PI/2;
    }
    socks.push(vane);
  }
  return (wind,t)=>{
    const dx=wind?.dx??.20,dz=wind?.dz??.98,gain=wind?wind.acceleration/12.5:.1;
    for(const vane of socks){
      vane.rotation.order="YXZ";vane.rotation.y=-Math.atan2(dz,dx);
      vane.rotation.z=-.31+gain*.25+Math.sin(t*5+vane.position.x)*.10;
    }
    ob.visible=Boolean(wind);
    if(!wind)return;
    mat.opacity=.25+.60*gain;
    for(let j=0;j<count;j++){
      const offset=j*4,speed=13+start[offset+3]*5,travel=t*speed;
      const wrap=(v,len)=>((v%len)+len)%len-len/2;
      const x=wrap(start[offset]+travel*dx+32,64),z=wrap(start[offset+1]+travel*dz+28,56);
      const y=Y+start[offset+2],len=.5+gain*(1.65+start[offset+3]*1.5);
      pos.setXYZ(j*2,x,y,z);pos.setXYZ(j*2+1,x-dx*len,y-.06,z-dz*len);
    }
    pos.needsUpdate=true;
  };
}
function disposeGeometries(object){
  const geometries=new Set();object.traverse(o=>{if(o.geometry)geometries.add(o.geometry);});geometries.forEach(g=>g.dispose());
}
export function createFlightView(scene){
  const root=new T.Group();root.name="TIDELINE | XG-07 Flight Test";scene.add(root);
  const skin=paintedSkin(),m={
    ink:material(0x214555,.38,.42), steel:material(0x92aaac,.58,.38),
    cream:material(0xd7dfd0,.24,.45), orange:material(0xe66b37,.25,.36),
    glass:material(0x305666,.56,.19),black:material(0x172a31,.24,.62),brass:material(0xf0b857,.42,.39),
    wood:material(0xb28b59,.05,.83),
    mint:new T.MeshStandardMaterial({color:0x8cf5c3,emissive:0x59c793,emissiveIntensity:.65}),
    greenLight:new T.MeshBasicMaterial({color:0x95ffc1}),redLight:new T.MeshBasicMaterial({color:0xff655c}),
    pulse:new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{skin:{value:skin}},
      vertexShader:`varying vec2 surface;varying float crest;void main(){vec4 w=modelMatrix*vec4(position,1.);
        surface=vec2(.5+w.x/60.,.5-w.z/60.);crest=clamp(position.y*2.+.48,0.,1.);
        gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`varying vec2 surface;varying float crest;uniform sampler2D skin;
        void main(){if(texture2D(skin,surface).a<.55)discard;
        gl_FragColor=vec4(mix(vec3(.12,.59,.56),vec3(.95,1.,.89),crest),.58+.37*crest);
        #include <colorspace_fragment>
        }`}),
  };
  const props=aircraft(root,skin,m), clouds=sky(root), banks=cloudBanks(root), wind=windLines(root,m);
  const bridge=hammerBridge(root,m),bodyPool=[],warningPool=[];
  function update(frame,seconds) {
    const t=Number.isFinite(seconds)?seconds:(frame?.time??0);clouds.mat.uniforms.clock.value=t;banks.mat.uniforms.clock.value=t;
    props.forEach((p,j)=>{p.rotation.z=t*(j%2?1:-1)*30+j;});
    wind(frame?.wind,t);
    const bodies=frame?.bodies??[];
    const hammer=bodies[0]?.model==="hammer"&&bodies[0];
    bridge.visible=Boolean(hammer);
    if(hammer)bridge.position.set(0,hammer.pivot[1],hammer.z);
    for(let i=0;i<Math.max(bodyPool.length,bodies.length);i++){
      const b=bodies[i],old=bodyPool[i];
      if(!b){if(old)old.group.visible=false;continue;}
      const layout=[b.model,b.w,b.d,b.gapSide].join(":");
      if(!old||old.layout!==layout){
        if(old){root.remove(old.group);disposeGeometries(old.group);}
        const group=buildBody(b,m);bodyPool[i]={layout,group};root.add(group);
      }
      const group=bodyPool[i].group;group.visible=true;syncBody(group,b,t);
    }
    const warnings=frame?.warnings??[];
    for(let i=0;i<Math.max(warningPool.length,warnings.length);i++){
      const w=warnings[i];let piece=warningPool[i];
      if(!w){if(piece)piece.visible=false;continue;}
      if(!piece){
        const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
        piece=part(root,geo,warningMat(skin,w.style));warningPool[i]=piece;
        piece.receiveShadow=piece.castShadow=false;piece.renderOrder=4;
      }
      piece.visible=true;piece.position.set(w.x,Y+.035,w.z);piece.rotation.y=w.yaw;piece.scale.set(w.w,1,w.d);
      const u=piece.material.uniforms;u.level.value=w.level;u.clock.value=t;u.size.value.set(w.w,w.d);
      u.tint.value.set(w.style==="mint"?"#78f1c5":"#ff9e34");
    }
  }
  function dispose(){
    scene.remove(root);const materials=new Set(Object.values(m));
    root.traverse(o=>{if(o.material)materials.add(o.material);});disposeGeometries(root);
    materials.forEach(mat=>mat.dispose());skin.dispose();clouds.noise.dispose();clouds.daytime.dispose();clouds.cloudSea.dispose();banks.tex.dispose();
  }
  return {update,dispose};
}
