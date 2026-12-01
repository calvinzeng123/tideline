import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CABIN_Y, CABIN_PANELS, CABIN_SEATS, CABIN_LOOSE_SHAPES,
  cabinHandlePoint, cabinPose, cabinFragmentPose
} from "./cabin.js";
import { createFlightBackdrop } from "./flight-view.js";
import { createTunnelBackdrop } from "./tunnel-view.js";

const cream="#d6d9d2", trim="#8c9fa0", teal="#155567", charcoal="#24343c";
const copper="#d48944", metal="#768990", amber="#ffb729";
const Y=CABIN_Y, TAU=Math.PI*2;
const pale="#e7e9de";
const clamp=T.MathUtils.clamp;

function createTextures() {
  const canvas=document.createElement("canvas");
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext("2d");
  const image=ctx.createImageData(512,256);
  // Woven flame-resistant cabin carpet. A lighter track marks the aisle.
  for(let y=0;y<256;y++) for(let x=0;x<512;x++){
    const i=(y*512+x)*4;
    const weave=((x%4+y%3)%4)*2+Math.sin(x*7.7+y*3.43)*3.5;
    const runner=x<205;
    const dash=runner && Math.abs(x-174)<2;
    const shadow=x>240?-5*(1-Math.cos(y/256*TAU*2)) : 0;
    const base=runner?[59,73,78]:[51,60,66];
    for(let channel=0;channel<3;channel++) image.data[i+channel]=dash ? [145,143,111][channel] : base[channel]+weave+shadow;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  const carpet=new T.CanvasTexture(canvas);
  carpet.colorSpace=T.SRGBColorSpace; carpet.anisotropy=4;

  const decal=document.createElement("canvas");decal.width=768;decal.height=512;
  const g=decal.getContext("2d");
  const labels={
    flight:[0,0,768,164],exit:[0,168,510,86],hold:[0,268,360,76],seat:[0,363,768,120],
  };
  function words(key,bg,draw) {
    const [x,y,w,h]=labels[key];
    g.save();g.translate(x,y);g.fillStyle=bg;g.fillRect(0,0,w,h);draw(w,h);g.restore();
  }
  words("flight","#143e4c",(w,h)=>{
    g.fillStyle="#e9b56c";g.fillRect(0,0,9,h);
    g.font="bold 86px Arial";g.fillStyle="#edf2ea";g.fillText("TIDELINE",43,91);
    g.fillStyle="#9cc6c7";g.font="500 29px Arial";g.fillText("AIR SERVICE   /   T-17",48,138);
    g.fillStyle="#e5ad61";for(let j=0;j<3;j++){g.beginPath();g.moveTo(w-131+j*23,41);g.lineTo(w-113+j*23,41);g.lineTo(w-139+j*23,118);g.lineTo(w-156+j*23,118);g.fill();}
  });
  words("exit","#205047",()=>{
    g.fillStyle="#d9ffdf";g.font="bold 47px Arial";g.fillText("EXIT",27,60);g.font="bold 36px Arial";g.fillText("出口",154,59);
    g.fillRect(330,34,76,13);g.beginPath();g.moveTo(399,17);g.lineTo(430,40);g.lineTo(399,64);g.fill();
  });
  words("hold","#393c39",()=>{
    g.fillStyle="#ffc34f";g.fillRect(0,0,8,76);g.font="bold 38px Arial";g.fillText("GRIP",25,52);
    g.fillStyle="#fff3d0";g.font="bold 31px Arial";g.fillText("扶手",150,50);
    g.lineWidth=6;g.strokeStyle="#ffc34f";g.beginPath();g.moveTo(277,20);g.lineTo(277,53);g.moveTo(262,40);g.lineTo(277,54);g.lineTo(292,40);g.stroke();
  });
  words("seat","#283c46",()=>{
    g.fillStyle="#eac27b";g.fillRect(0,0,10,120);g.font="bold 42px Arial";g.fillText("T–17",35,57);
    g.fillStyle="#b2c6c8";g.font="25px Arial";g.fillText("RESCUE TRANSPORT",36,99);
    g.strokeStyle="#a6bec1";g.lineWidth=6;
    g.beginPath();g.moveTo(535,40);g.lineTo(578,64);g.lineTo(655,63);g.lineTo(701,36);g.moveTo(565,76);g.lineTo(672,76);g.stroke();
  });
  const signs=new T.CanvasTexture(decal);signs.anisotropy=4;signs.colorSpace=T.SRGBColorSpace;
  return {carpet,signs,labels,dispose(){carpet.dispose();signs.dispose();}};
}

// Mesh collections are baked into one indexed draw per material per detachable
// bay. Seat stitch, ribs, glass gaskets and loose luggage stay cheap on phones.
function shapes() {
  const unit=new T.BoxGeometry(1,1,1);
  const soft=new RoundedBoxGeometry(1,1,1,1,.11);
  const cyl=new T.CylinderGeometry(1,1,1,8);
  const ball=new T.SphereGeometry(1,10,7);
  const vec=new T.Vector3(),rotation=new T.Quaternion(),matrix=new T.Matrix4(),dummyEuler=new T.Euler();
  function meshBag() {
    const pieces=[];
    function add(geometry,color,position,scale=[1,1,1],rot=[0,0,0]) {
      const source=geometry.index?geometry.toNonIndexed():geometry.clone();
      for (const k of Object.keys(source.attributes)) if(!["position","normal","uv"].includes(k))source.deleteAttribute(k);
      const q=rot.isQuaternion ? rot : rotation.setFromEuler(dummyEuler.set(...rot));
      matrix.compose(vec.set(...position),q,new T.Vector3(...scale));source.applyMatrix4(matrix);
      const c=new T.Color(color),rgb=new Float32Array(source.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
      source.setAttribute("color",new T.BufferAttribute(rgb,3));pieces.push(source);
    }
    function box(color,x,y,z,w,h,d,rz=0,rx=0,ry=0){add(unit,color,[x,y,z],[w,h,d],[rx,ry,rz]);}
    function pad(color,x,y,z,w,h,d,rx=0,rz=0){add(soft,color,[x,y,z],[w,h,d],[rx,0,rz]);}
    function rod(color,a,b,r) {
      const direction=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a));
      const len=direction.length();if(len<.001)return;
      const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
      add(cyl,color,a.map((v,i)=>(v+b[i])/2),[r,len,r],q);
    }
    function finish(parent,material,shadows=true) {
      if(!pieces.length)return;
      const geom=mergeGeometries(pieces,false);
      pieces.forEach(piece=>piece.dispose());pieces.length=0;
      geom.computeBoundingSphere();
      const part=new T.Mesh(geom,material);part.receiveShadow=shadows;part.castShadow=shadows;parent.add(part);
      return part;
    }
    return {add,box,pad,rod,finish};
  }
  return {bag:meshBag,ball,cylinder:cyl,dispose(){unit.dispose();soft.dispose();cyl.dispose();ball.dispose();}};
}

function sideRadius(y) {
  const pts=[[-.23,3.52],[0,3.60],[.60,3.68],[1.22,3.66],[1.95,3.55],[2.50,3.31],[2.90,2.86],[3.16,2.18],[3.33,1.17],[3.39,0]];
  if(y<=pts[0][0])return pts[0][1];
  for(let i=1;i<pts.length;i++)if(y<=pts[i][0]){
    const [a,x]=pts[i-1],[b,u]=pts[i];return x+(u-x)*(y-a)/(b-a);
  }
  return 0;
}

function curvePoints(z,y,w,h,r) {
  const points=[];
  for (const [cx,cy,angle] of [[w/2-r,-h/2+r,-Math.PI/2],[w/2-r,h/2-r,0],[-w/2+r,h/2-r,Math.PI/2],[-w/2+r,-h/2+r,Math.PI]]){
    for(let i=0;i<=5;i++){const a=angle+i*Math.PI/10;points.push([z+cx+r*Math.cos(a),y+cy+r*Math.sin(a)]);}
  }
  return points;
}
function shell(panel, solid, emissive, primitive) {
  const sign=Math.sign(panel.x), cx=panel.x, hw=panel.d/2,side=(y,offset=0)=>sign*(sideRadius(y)+offset)-cx;
  const zs=[-1.52,-.45,.62];
  // Upper/lower lobes and interior insulation share the same profile as the real window cutouts.
  function strip(y0,y1,z0,z1,color,offset=0) {
    const pts=[[side(y0,offset),y0,z0],[side(y1,offset),y1,z0],[side(y1,offset),y1,z1],[side(y0,offset),y0,z1]];
    const geo=quad(pts);
    solid.add(geo,color,[0,0,0]);geo.dispose();
  }
  for(const [y0,y1] of [[-.22,0],[0,.60],[.60,.97],[2.06,2.50],[2.50,2.90],[2.90,3.16],[3.16,3.33],[3.33,3.39]]){
    strip(y0,y1,-hw,hw,y0<.6?"#98a8a6":cream);
    strip(y0,y1,-hw,hw,y0<.1?teal:y0<.97?"#acc2bd":"#d5e2db",.085);
  }
  // Each window is an actual aperture, with a reveal through to the surrounding air.
  for(const [idx,z] of zs.entries()) {
    const a=idx===0?-hw:(z+zs[idx-1])/2,b=idx===2?hw:(z+zs[idx+1])/2;
    const shape=new T.Shape([new T.Vector2(a,.97),new T.Vector2(b,.97),new T.Vector2(b,2.06),new T.Vector2(a,2.06)]);
    const cut=curvePoints(z,1.53,.79,.91,.255);
    const hole=new T.Path(cut.map(([s,y])=>new T.Vector2(s,y)));hole.closePath();shape.holes=[hole];shape.closePath();
    for(const [distance,color] of [[0,cream],[.085,"#c2d2d0"]]){
      const geo=new T.ShapeGeometry(shape),pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){const z=pos.getX(i),y=pos.getY(i);pos.setXYZ(i,side(y,distance),y,z);}
      geo.computeVertexNormals();solid.add(geo,color,[0,0,0]);geo.dispose();
    }
    const rim=curvePoints(z,1.53,.87,.995,.30),inside=curvePoints(z,1.53,.72,.845,.23);
    for(let i=0;i<cut.length;i++){
      const j=(i+1)%cut.length;
      function pt(pair,offset){return [side(pair[1],offset),pair[1],pair[0]];}
      for(const [points,ink] of [
        [[pt(rim[i],-.026),pt(rim[j],-.026),pt(cut[j],-.05),pt(cut[i],-.05)],"#b0b7af"],
        [[pt(cut[i],-.05),pt(cut[j],-.05),pt(inside[j],.082),pt(inside[i],.082)],"#536871"],
        [[pt(inside[i],.082),pt(inside[j],.082),pt(cut[j],.11),pt(cut[i],.11)],"#8fa0a3"]
      ]){const geo=quad(points);solid.add(geo,ink,[0,0,0]);geo.dispose();}
    }
  }
  for(const z of [-hw+.045,hw-.045]) {
    // Recessed alloy ring frames become visible along the fracture face.
    for(const [a,b] of [[-.24,.62],[.62,1.1],[1.1,1.93],[1.93,2.5],[2.5,2.9],[2.9,3.16],[3.16,3.33],[3.33,3.39]]) {
      solid.rod("#849594",[side(a,-.014),a,z],[side(b,-.014),b,z],.045);
      solid.rod("#3b515a",[side(a,.07),a,z],[side(b,.07),b,z],.038);
    }
  }
  for(const z of [-1.24,.98]){
    const binX=sign*2.42-cx;
    solid.pad("#bec6bd",binX,2.61,z,1.04,.50,2.11,0,-sign*.14);
    solid.pad("#cbd1c8",binX-sign*.10,2.51,z,.96,.41,2.06,0,-sign*.23);
    solid.pad("#647473",sign*1.895-cx,2.56,z,.06,.065,.32,0,-sign*.21);
    solid.box("#3d5058",binX-sign*.33,2.34,z,.20,.037,2.0);
    for(const q of [-.49,.49]) {
      solid.add(primitive.cylinder,"#87938c",[binX-sign*.24,2.303,z+q],[.092,.021,.092]);
      solid.add(primitive.cylinder,"#f2e0a4",[binX-sign*.24,2.292,z+q],[.043,.024,.043]);
    }
    emissive.box("#ffeecc",sign*2.00-cx,2.843,z,.075,.038,2.09);
  }
  solid.box("#abbbb7",sign*1.38-cx,3.22,0,.12,.10,panel.d);
  emissive.box("#e5fbff",sign*1.39-cx,3.165,0,.061,.018,panel.d-.08);
}
function quad(pts,uv=[0,0,1,0,1,1,0,1]) {
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(pts.flat(),3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();return geo;
}

function seat(s,geo,emissive,id) {
  const {x,z,w}=s, frame="#738583";
  const skin=id%2?"#185263":"#1b5664", back="#196579";
  for(const dz of [-.25,.22]){
    geo.rod(frame,[x-.36,.045,z+dz],[x-.30,.43,z+dz],.048);
    geo.rod(frame,[x+.36,.045,z+dz],[x+.30,.43,z+dz],.048);
    geo.box(charcoal,x,.043,z+dz,.87,.065,.10);
  }
  geo.pad(charcoal,x,.42,z,.99,.14,.76);
  geo.pad(skin,x,.525,z-.035,w-.12,.19,.75);
  geo.pad("#2b7080",x,.925,z+.28,w-.15,.72,.165,-.105);
  geo.pad(back,x,1.205,z+.316,w-.29,.26,.215,-.12);
  geo.pad("#b98760",x,1.255,z+.197,.49,.19,.052,-.12);
  // Rear shell, tray, latch and seat pocket read from a walking character's eye height.
  geo.pad("#aab9b1",x,.91,z+.40,w-.19,.63,.073,-.11);
  geo.pad("#899c97",x,.90,z+.448,w-.36,.35,.031,-.11);
  geo.box("#566667",x,1.04,z+.454,.14,.04,.045);
  geo.pad(skin,x,.63,z+.425,.72,.15,.067,-.06);
  for(const side of [-1,1]){
    geo.rod(frame,[x+side*.49,.55,z+.21],[x+side*.49,.78,z+.12],.032);
    geo.pad("#294550",x+side*.49,.79,z-.02,.102,.083,.54);
    geo.rod("#81a5a9",[x+side*.38,.63,z+.16],[x+side*.38,1.15,z+.215],.009);
  }
  geo.box(charcoal,x-.18,.628,z+.004,.37,.026,.077,0,0,-.27);
  geo.box(charcoal,x+.20,.628,z+.018,.40,.026,.077,0,0,.23);
  geo.box("#b2b7af",x,.646,z-.018,.105,.03,.10);
  emissive.box("#c6ded2",x,.36,z+.40,.17,.025,.012);
}

function makeLabel(bag, textures, label, pos, width, height, facing) {
  const [x,y,w,h]=textures.labels[label], u0=x/768,u1=(x+w)/768,v0=1-(y+h)/512,v1=1-y/512;
  const hw=width/2,hh=height/2;
  const surface=quad([[-hw,-hh,0],[hw,-hh,0],[hw,hh,0],[-hw,hh,0]],[u0,v0,u1,v0,u1,v1,u0,v1]);
  bag.add(surface,"white",pos,[1,1,1],[0,facing,0]);surface.dispose();
}
function bulkhead(panel,b,lit,labels,textures) {
  if(panel.row!==0 && panel.row!==4)return;
  const back=panel.row===4, end=(back?1:-1)*panel.d/2, sign=Math.sign(panel.x), cx=panel.x;
  const toward=back?-1:1;
  // This end bulkhead tears with its own half-bay, including the half door.
  for(const [y0,y1] of [[0,.6],[.6,1.22],[1.22,1.95],[1.95,2.5],[2.5,2.9],[2.9,3.16],[3.16,3.33],[3.33,3.39]]) {
    const face=quad([[-cx,y0,end],[sign*sideRadius(y0)-cx,y0,end],[sign*sideRadius(y1)-cx,y1,end],[-cx,y1,end]]);
    b.add(face,y0<.6?"#7c9292":pale,[0,0,0]);
    b.add(face,teal,[0,0,-toward*.08]);face.dispose();
  }
  const inner=end+toward*.045;
  b.box(trim,sign*.45-cx,1.15,inner,.88,2.30,.065);
  b.box("#708783",sign*.40-cx,1.11,inner+toward*.055,.78,2.17,.05);
  b.pad("#395459",sign*.36-cx,1.60,inner+toward*.09,.44,.42,.04);
  b.box(metal,sign*.28-cx,1.0,inner+toward*.11,.26,.048,.047);
  b.box("#477078",sign*2.16-cx,1.61,inner+toward*.021,1.96,.60,.03);
  makeLabel(labels,textures,"flight",[sign*2.16-cx,1.61,inner+toward*.049],1.92,.425,back?Math.PI:0);
  makeLabel(labels,textures,"exit",[sign*1.57-cx,2.32,inner+toward*.045],.83,.15,back?Math.PI:0);
  lit.box("#d9f8c9",sign*.45-cx,2.34,inner+toward*.04,.63,.036,.025);
}

function wing(panel,b,primitive){
  if(panel.row!==2)return;
  const sign=Math.sign(panel.x), cx=panel.x;
  // The wing slopes down from below the cabin floor, beyond its pressure shell.
  const chords=[[3.5,-.70,-1.8,2.75],[6.4,-1.09,-1.2,2.85],[12.7,-2.11,1.6,3.65],[13.2,-2.20,2.1,3.45]];
  const point=(s,edge,under)=>[sign*s[0]-cx,s[1]-(under?.21:0),s[edge]];
  for(let i=1;i<chords.length;i++) {
    const a=chords[i-1],c=chords[i];
    for(const [pts,color] of [
      [[point(a,2),point(c,2),point(c,3),point(a,3)],i===3?copper:"#bdcbc6"],
      [[point(a,2,true),point(c,2,true),point(c,3,true),point(a,3,true)],"#546870"],
      [[point(a,2),point(c,2),point(c,2,true),point(a,2,true)],"#6d8992"],
      [[point(a,3),point(c,3),point(c,3,true),point(a,3,true)],teal],
    ]) {const geo=quad(pts);b.add(geo,color,[0,0,0]);geo.dispose();}
    b.rod(trim,point(a,3),point(c,3),.048);
  }
  const xx=sign*6.5-cx;
  b.add(primitive.ball,"#698691",[xx,-1.96,-.54],[.68,.65,1.79]);
  b.add(primitive.ball,"#274350",[xx,-1.95,-1.80],[.57,.51,.32]);
}

function makeCracks(panel) {
  const p=new Float32Array(5*14*2*3), sign=Math.sign(panel.x);
  let n=0;
  for(let branch=0;branch<5;branch++){
    let x=-sign*(1.78-branch*.07),z=(branch-2)*.81;
    for(let i=0;i<14;i++) {
      const nx=x+sign*(.10+.045*Math.sin((i+1)*5.3+branch)),nz=z+.13*Math.sin(i*3.72+branch);
      p.set([x,.026,z,nx,.027,nz],n); n+=6;x=nx;z=nz;
    }
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(p,3));return g;
}

function cabinBay(panel,primitive,m,textures,subway=false) {
  const part=new T.Group();part.position.set(panel.x,Y,panel.z);part.name="Cabin frame "+panel.id;
  const b=primitive.bag(),lit=primitive.bag(),printed=primitive.bag(),decal=primitive.bag(),alert=primitive.bag();
  const sign=Math.sign(panel.x), inX=x=>sign*x-panel.x,w=panel.w,d=panel.d,hh=d/2;
  shell(panel,b,lit,primitive);
  bulkhead(panel,b,lit,decal,textures);if(!subway)wing(panel,b,primitive);
  // Aluminium spars, underfloor cable race and acoustic honeycomb are visible through a break.
  b.box("#697c7e",0,-.095,0,w-.014,.155,d-.012);
  for(const z of [-hh+.065,-.65,.62,hh-.065]){
    b.box("#6f8583",0,-.255,z,w-.05,.19,.067);
    b.box("#b5b9a5",0,-.36,z,w-.065,.030,.17);
    b.box("#aeb5a8",0,-.158,z,w-.065,.031,.16);
  }
  for(const x of [-w*.37,w*.40])b.box("#42545c",x,-.225,0,.115,.18,d-.04);
  b.rod("#876246",[inX(1.02),-.29,-hh],[inX(1.02),-.29,hh],.033);
  b.rod("#596769",[inX(.91),-.29,-hh],[inX(.91),-.29,hh],.027);
  // Repeat the carpet from the centre line outwards on either half of the aisle.
  const g=quad([[inX(.004),.001,-hh+.012],[inX(3.594),.001,-hh+.012],[inX(3.594),.001,hh-.012],[inX(.004),.001,hh-.012]]);
  printed.add(g,"white",[0,0,0]);g.dispose();
  // Flush seat-track sections and a strip of floor-level emergency lighting.
  for (const off of [1.94,2.81]) {
    b.box("#9aa7a2",inX(off),.012,0,.057,.021,d-.06);
    for(let i=0;i<12;i++)b.box("#43565c",inX(off),.028,-hh+.20+i*.37,.031,.009,.07);
  }
  b.box("#414e51",inX(1.38),.012,0,.083,.018,d-.08);
  for(let j=0;j<7;j++)lit.box("#d5c993",inX(1.38),.026,(j-3)*.60,.046,.018,.26);
  // Carpeted seat assemblies follow the authoritative obstruction bounds.
  for(const s of CABIN_SEATS.filter(s=>s.panel===panel.id)){
    seat({...s,x:s.x-panel.x,z:s.z-panel.z},b,lit,panel.id);
    makeLabel(decal,textures,"seat",[s.x-panel.x,.69,s.z-panel.z+.474],.48,.086,0);
  }
  const anchor=cabinHandlePoint(panel.id), hx=anchor.x-panel.x,hy=anchor.y-Y,hz=anchor.z-panel.z;
  b.pad("#4c6467",hx+sign*.033,hy,hz,.095,.31,1.02);
  for (const zz of [-.40,.40]){
    b.rod("#dca640",[hx+sign*.012,hy,hz+zz],[hx-sign*.115,hy,hz+zz],.038);
    b.pad("#d3a454",hx+sign*.017,hy,hz+zz,.088,.23,.15);
  }
  b.rod(amber,[hx-sign*.117,hy,hz-.40],[hx-sign*.117,hy,hz+.40],.058);
  for(let j=0;j<5;j++){
    const zz=hz-.235+j*.116;
    b.rod("#97763e",[hx-sign*.117,hy,zz-.008],[hx-sign*.117,hy,zz+.008],.061);
  }
  makeLabel(decal,textures,"hold",[hx-sign*.065,hy+.29,hz],.94,.205,-sign*Math.PI/2);
  lit.box("#ffcd61",hx-sign*.068,hy+.422,hz,.02,.026,.44);
  for(const zz of [-hh+.045,hh-.045])alert.box("#ffb942",0,.036,zz,w-.09,.014,.050);
  for(const xx of [-w/2+.035,w/2-.035])alert.box("#ff9a30",xx,.037,0,.045,.014,d-.075);
  for(let j=0;j<6;j++) {
    const zz=(j-2.5)*.64;
    alert.box("#fd9d24",inX(.74),.029,zz,.58,.010,.055,0,0,sign*.56);
  }
  for(const zz of [-hh+.16,hh-.16]){
    alert.box("#ff5433",inX(2.02),2.68,zz,.058,.23,.23);
    alert.box("#ff8e39",inX(1.38),3.14,zz,.20,.024,.24);
  }
  b.finish(part,m.solid);
  printed.finish(part,m.carpet);decal.finish(part,m.signs,false);lit.finish(part,m.emit,false);
  const wm=m.warn.clone(),light=alert.finish(part,wm,false);light.visible=false;
  const crack=new T.LineSegments(makeCracks(panel),m.crack);
  crack.visible=false;part.add(crack);
  const sling=new T.Group();part.add(sling);sling.position.set(inX(2.03),2.40,.91);
  const cord=primitive.bag();
  cord.rod("#67665a",[0,0,0],[.015,-.45,.02],.013);
  cord.rod("#998d64",[.015,-.45,.02],[.03,-.57,.01],.018);
  cord.add(primitive.ball,"#e4b340",[.03,-.65,.01],[.119,.103,.097]);
  const strap=cord.finish(sling,m.solid);strap.castShadow=false;
  const shears=[];
  const innerNeighbor=panel.id+(panel.col?-1:1);
  for(const [dir,neighbor] of [["inner",innerNeighbor],["front",panel.id-2],["aft",panel.id+2]]) {
    if(neighbor<0 || neighbor>=CABIN_PANELS.length) continue;
    const tear=primitive.bag(), alongZ=dir==="inner", direction=dir==="front"?-1:1;
    const width=alongZ?d:w;
    function point(u,out,height) {
      return alongZ ? [inX(0)-sign*out,height,u] : [u,height,direction*(hh+out)];
    }
    for(let k=0;k<8;k++){
      const u=((k+.5)/8-.5)*width, bend=.14+.16*Math.sin(k*6.4+panel.id*2.13)**2;
      const upper=[point(u-.13,-.04,-.045),point(u+.13,-.04,-.05),point(u+.06,bend,-.13-bend*.62),point(u+.04,bend,-.14-bend*.62)];
      const face=quad(upper);
      tear.add(face,k%2?"#a4aaa1":"#917d58",[0,0,0]);face.dispose();
    }
    for (let j=0;j<3;j++){
      const u=(j-1)*width*.24+.15,sag=.15+j*.062,ink=j===1?"#c18a56":"#5c6564";
      const pts=[point(u,-.11,-.19),point(u+.03,.16,-.18),point(u+.08,.34,-.23-sag),point(u+.09,.40,-.45-sag*2)];
      for(let k=0;k<pts.length-1;k++)tear.rod(ink,pts[k],pts[k+1],j===1?.017:.022);
      if(!alongZ){
        const y=j===1?2.72:3.22;
        const x=j===1?sign*2.12-panel.x:sign*(.62+j*.37)-panel.x;
        tear.rod("#504c45",[x,y,direction*(hh-.22)],[x+.12,y-.14,direction*(hh+.22)],.022);
        tear.rod("#a87648",[x+.12,y-.14,direction*(hh+.22)],[x+.23,y-.48,direction*(hh+.29)],.017);
      }
    }
    const mesh=tear.finish(part,m.solid,false);mesh.visible=false;shears.push({neighbor,mesh});
  }
  return {part,warning:light,warningMaterial:wm,crack,sling,shears};
}

function looseModel(kind,primitive,m) {
  const shape=CABIN_LOOSE_SHAPES[kind],box=new T.Group(),b=primitive.bag();
  const {w,h,d}=shape;
  const cart=kind==="cart";
  b.pad(cart?"#b0b9b3":"#d58a3a",0,.012,0,w*.98,h*.88,d*.96);
  if(cart){
    b.box("#4d7378",0,.015,d*.48,w*.84,h*.80,.025);
    for(let i=-2;i<=2;i++){
      b.box("#b8c2ba",0,i*h*.14,d*.50,w*.78,h*.115,.025);
      b.box("#54676b",0,i*h*.14+.015,d*.525,w*.24,.024,.02);
    }
    b.box("#4f686a",0,h*.46,0,w,.035,d);
    b.box(copper,0,h*.435,0,w*.98,.045,d);
    for(const x of [-.38,.38])for(const z of [-.32,.32]){
      b.add(primitive.ball,charcoal,[w*x,-h*.43,d*z],[.073,.084,.056]);
    }
  } else {
    for(let i=-2;i<=2;i++)b.pad("#a96932",i*w*.137,0,d*.475,.034,h*.66,.028);
    for(const x of [-1,1]){
      b.box("#324b50",x*w*.31,0,0,w*.063,h*.91,d*.98);
      b.pad("#d5b580",x*w*.31,.005,d*.51,.056,.105,.018);
    }
    b.box("#544e43",0,h*.455,0,w*.27,.030,.068);
  }
  b.finish(box,m.solid);
  return box;
}

export function createCabinView(scene,seed,kind="plane") {
  const subway=kind==="subway";
  const root=new T.Group(),primitive=shapes(),textures=createTextures();
  scene.add(root);
  const backdrop=subway ? createTunnelBackdrop(scene,Y) : createFlightBackdrop(scene);
  const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.17,side:T.DoubleSide});
  const m={
    solid,carpet:new T.MeshStandardMaterial({map:textures.carpet,vertexColors:true,side:T.DoubleSide,roughness:.98,metalness:.02}),
    emit:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}),
    signs:new T.MeshBasicMaterial({map:textures.signs,vertexColors:true,side:T.DoubleSide}),
    warn:new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}),
    crack:new T.LineBasicMaterial({color:0x261d14,depthWrite:false}),
  };
  if(subway){
    // Brushed steel shell, grey floor and blue bench seats under cold strip lights.
    m.solid.color.set(0xc9d2dc);m.solid.metalness=.45;m.solid.roughness=.42;
    m.carpet.color.set(0x5d646b);
  }
  const bays=CABIN_PANELS.map(p=>cabinBay(p,primitive,m,textures,subway));
  for(const bay of bays)root.add(bay.part);
  if(subway){
    // Grab poles down the aisle; each belongs to its bay so it falls with the floor.
    const poleMat=new T.MeshStandardMaterial({color:0xe9edf1,metalness:.9,roughness:.2});
    const poleGeo=new T.CylinderGeometry(.035,.035,3.3,8);
    m.pole=poleMat;
    for(const p of CABIN_PANELS){
      const pole=new T.Mesh(poleGeo,poleMat);
      pole.position.set(p.col ? -.55 : .55,1.65,0);
      bays[p.id].part.add(pole);
    }
  }
  // Cabin luminaires keep the enclosed aisle lit after the overhead skin casts
  // its shadow. Three pools follow surviving fixtures, fading as the bus fails.
  const lights=[0,2,4].map((row,i)=>{
    const light=new T.PointLight(subway ? 0xe6f3ff : i===1?0xffe0b1:0xffefdc,0,9,1.65);
    root.add(light);return {row,light};
  });
  const loose=new Map();
  // Tiny insulation flecks peeling out of a broken frame are rendered as one batch.
  const chips=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({vertexColors:false,color:0xb8ab8c,roughness:.65,side:T.DoubleSide}),CABIN_PANELS.length*6);
  chips.count=0;chips.frustumCulled=false;root.add(chips);
  const dummy=new T.Object3D();
  function update(state,elapsed=state?.t??0,clock=elapsed) {
    const pose=cabinPose(seed,elapsed,kind);
    backdrop.update(clock,pose.pitch,pose.roll,pose.heave);
    const notices=state?.warnings||[], broken=state?.breaks||[];
    chips.count=0;
    const gone=new Set(broken.map(e=>e.id));
    for(const {row,light} of lights){
      const active=CABIN_PANELS.filter(p=>p.row===row&&!gone.has(p.id));
      light.intensity=active.length?19:0;
      if(active.length)light.position.set(active.reduce((sum,p)=>sum+p.x,0)/active.length,Y+2.94,active[0].z);
    }
    for(const p of CABIN_PANELS){
      const bay=bays[p.id],wall=bay.part,drop=broken.find(e=>e.id===p.id),warning=notices.find(e=>e.id===p.id);
      const age=drop ? Math.max(0,elapsed-drop.at) : 0;
      wall.visible=!drop || age<3.35;
      if(!wall.visible)continue;
      wall.position.set(p.x,Y,p.z);
      wall.rotation.set(0,0,0);
      for(const {neighbor,mesh} of bay.shears)mesh.visible=Boolean(drop)||gone.has(neighbor);
      bay.warning.visible=Boolean(warning && !drop);
      bay.crack.visible=bay.warning.visible;
      const stress=warning?clamp((elapsed-warning.at)/Math.max(.1,warning.fall-warning.at),0,1):0;
      if(bay.warning.visible){
        const pulse=.5+.5*Math.sin(elapsed*(8+10*stress));
        bay.warningMaterial.opacity=.34+.63*pulse;
        bay.crack.geometry.setDrawRange(0,2*Math.ceil((.2+stress*.8)*bay.crack.geometry.attributes.position.count/2));
        wall.rotation.z=Math.sign(p.x)*.012*stress*Math.sin(elapsed*23+p.id);
        wall.position.y-=.065*stress*stress;
      }
      // The overhead oxygen mask uncoils as the panel is stressed. The hose
      // swings relative to its anchor during acceleration and on separation.
      const extension=drop ? 1 : warning ? Math.min(1,(elapsed-warning.at)*2.7) : .075;
      bay.sling.scale.set(1,Math.max(.075,extension),1);
      bay.sling.rotation.z=clamp(-pose.ax*.052,-.37,.37)+Math.sin(clock*4+p.id)*.085*extension;
      bay.sling.rotation.x=clamp(pose.az*.05,-.28,.28)+Math.cos(clock*3.3+p.id)*.08*extension;
      if(drop){
        const f=cabinFragmentPose(seed,p.id,age);
        wall.position.x+=f.x;wall.position.y+=f.y;wall.position.z+=f.z;
        wall.rotation.set(f.rx,f.ry,f.rz);
        for(let j=0;j<6;j++){
          const sgn=Math.sign(p.x),jv=(j*1.618+p.id*.37)%1;
          dummy.position.set(p.x+sgn*(jv*2.4+.4+age*(1.2+j*.2)),
            Y+(j%3)*.72+age*(.75+jv*2.4)-.5*9.81*age*age,p.z+(jv-.45)*4+age*(jv-.5)*3.1);
          dummy.rotation.set(age*(1.3+j),age*(.6+j*.3),age*(j*.8-1));
          dummy.scale.set(.07+.04*j,.038,.17+.035*j);dummy.updateMatrix();
          chips.setMatrixAt(chips.count++,dummy.matrix);
        }
      }
    }
    chips.visible=chips.count>0;if(chips.count)chips.instanceMatrix.needsUpdate=true;
    for(const o of state?.loose||[]){
      if(!loose.has(o.id)){const mesh=looseModel(o.kind,primitive,m);root.add(mesh);loose.set(o.id,mesh);}
      const mesh=loose.get(o.id);mesh.visible=o.y>Y-35;
      mesh.position.set(o.x,o.y,o.z);mesh.rotation.set(0,o.yaw||0,o.rz||0);
    }
    for(const [id,mesh] of loose) if(!state?.loose?.some(o=>o.id===id))mesh.visible=false;
  }
  function dispose(){
    scene.remove(root);backdrop.dispose();
    root.traverse(o=>{if(o.geometry)o.geometry.dispose();});
    for(const bay of bays)bay.warningMaterial.dispose();
    Object.values(m).forEach(material=>material.dispose());
    chips.material.dispose();primitive.dispose();textures.dispose();chips.dispose();
  }
  return {update,dispose};
}
