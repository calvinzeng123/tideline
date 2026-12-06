import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CABIN_Y, CABIN_PANELS, CABIN_SEATS, CABIN_LOOSE_SHAPES, CABIN_ROWS, CABIN_LENGTH, CABIN_WIDTH,
  CABIN_DOORS, CABIN_PARTITIONS, PARTITION_GAP, PARTITION_DEPTH, DOOR_HALF, DOOR_HEIGHT,
  cabinHandlePoint, cabinPose, cabinAirflow,
  FLOOR_COLS, FLOOR_ROWS, FLOOR_TILE_W, FLOOR_TILE_D, floorTileCenter,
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
// The door (if any) cut into this bay's side wall, in bay-local z.
function bayDoor(panel) {
  const door=CABIN_DOORS.find(d=>d.row===panel.row && (d.side>0)===(panel.col===1));
  return door && {...door, z0:door.z-panel.z-door.half, z1:door.z-panel.z+door.half};
}
function shell(panel, solid, emissive, primitive) {
  const sign=Math.sign(panel.x), cx=panel.x, hw=panel.d/2,side=(y,offset=0)=>sign*(sideRadius(y)+offset)-cx;
  const door=bayDoor(panel);
  const zs=door ? [.62] : [-1.52,-.45,.62];
  // Upper/lower lobes and interior insulation share the same profile as the real window cutouts.
  function strip(y0,y1,z0,z1,color,offset=0) {
    const pts=[[side(y0,offset),y0,z0],[side(y1,offset),y1,z0],[side(y1,offset),y1,z1],[side(y0,offset),y0,z1]];
    const geo=quad(pts);
    solid.add(geo,color,[0,0,0]);geo.dispose();
  }
  for(const [y0,y1] of [[-.22,0],[0,.60],[.60,.97],[2.06,2.50],[2.50,2.90],[2.90,3.16],[3.16,3.33],[3.33,3.39]]){
    // Below the door head the wall is split around the doorway.
    const spans=door && y0>=0 && y1<=DOOR_HEIGHT+.02 ? [[-hw,door.z0],[door.z1,hw]] : [[-hw,hw]];
    for(const [a,b] of spans){
      strip(y0,y1,a,b,y0<.6?"#98a8a6":cream);
      strip(y0,y1,a,b,y0<.1?teal:y0<.97?"#acc2bd":"#d5e2db",.085);
    }
  }
  if(door){
    // The window band is solid forward of the doorway; the doorway itself is open.
    strip(.97,2.06,-hw,door.z0,cream); strip(.97,2.06,-hw,door.z0,"#d5e2db",.085);
    // A painted frame and a red-and-yellow sill mark the doorway from inside.
    for(const z of [door.z0,door.z1]) solid.box("#c99a3a",side(1.02,.05),1.02,z,.16,2.05,.09);
    solid.box("#c99a3a",side(2.06,.05),2.08,(door.z0+door.z1)/2,.16,.09,door.z1-door.z0+.1);
    for(let i=0;i<5;i++) solid.box(i%2?"#f2c230":"#c2372b",side(.02,-.18),.012,door.z0+(i+.5)*(door.z1-door.z0)/5,.42,.02,(door.z1-door.z0)/5);
  }
  // Each window is an actual aperture, with a reveal through to the surrounding air.
  for(const [idx,z] of zs.entries()) {
    const a=door ? door.z1 : idx===0?-hw:(z+zs[idx-1])/2,b=idx===zs.length-1?hw:(z+zs[idx+1])/2;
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
  if(panel.row!==0 && panel.row!==CABIN_ROWS-1)return;
  const back=panel.row===CABIN_ROWS-1, end=(back?1:-1)*panel.d/2, sign=Math.sign(panel.x), cx=panel.x;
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
  if(panel.row!==4)return;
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
  // A plug door: it swings out on its arm and slides forward along the fuselage when it blows.
  let hatch=null;
  const door=bayDoor(panel);
  if(door){
    const leaf=primitive.bag(), len=door.z1-door.z0, mid=(door.z0+door.z1)/2;
    leaf.pad("#dfe3dc",0,DOOR_HEIGHT/2,0,.12,DOOR_HEIGHT-.04,len-.04);
    leaf.pad("#b9c4c0",-sign*.07,DOOR_HEIGHT/2,0,.05,DOOR_HEIGHT-.22,len-.2);
    leaf.box("#41565c",-sign*.11,1.12,0,.06,.36,.12);
    leaf.box(copper,-sign*.12,1.12,len*.28,.05,.08,.32);
    leaf.box("#bfe9ef",-sign*.02,1.53,0,.02,.36,.3);
    hatch=new T.Group();hatch.position.set(side0(panel,DOOR_HEIGHT/2),0,mid);part.add(hatch);
    leaf.finish(hatch,m.solid);
    const lamp=primitive.bag();
    for(const z of [door.z0-.12,door.z1+.12]) lamp.box("#ff6a2a",side0(panel,1.4)-sign*.08,2.2,z,.05,.16,.08);
    lamp.box("#ffd54a",side0(panel,2.2)-sign*.08,2.22,mid,.05,.06,len);
    const lampMat=m.warn.clone(), lamps=lamp.finish(part,lampMat,false); lamps.visible=false;
    hatch.userData={door,lamps,lampMat,home:hatch.position.clone()};
  }
  return {part,warning:light,warningMaterial:wm,crack,sling,shears,hatch};
}
const side0=(panel,y)=>Math.sign(panel.x)*sideRadius(y)-panel.x;

function looseModel(kind,primitive,m) {
  const shape=CABIN_LOOSE_SHAPES[kind],box=new T.Group(),b=primitive.bag();
  const {w,h,d}=shape;
  const cart=kind==="cart";
  if(kind==="bin"){
    // A torn-off overhead locker: grey shell, cream door, hazard edge and a dangling latch.
    b.pad("#8e979b",0,0,0,w,h,d);
    b.box("#e9e2cf",0,-.02,d*.5,w*.94,h*.74,.03);
    b.box("#ffcc2e",0,h*.47,d*.5,w,.07,.035);
    b.box("#2c3438",0,-h*.3,d*.53,w*.22,.05,.03);
    for(const x of [-1,1]) b.box("#5d676b",x*w*.49,0,0,.04,h*.96,d*.98);
    b.finish(box,m.solid);
    return box;
  }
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

// Bulkheads across the cabin: two walls with the aisle open between them. A galley
// face with a grab rail sign; the window corners in their lee are the calm spots.
function partitions(primitive,m,subway) {
  const group=new T.Group(), b=primitive.bag(), lit=primitive.bag();
  const face=subway ? "#c9d4dc" : "#cfd4c8", trimmed=subway ? "#8fa3b3" : "#8a9a94";
  for(const z of CABIN_PARTITIONS) for(const side of [-1,1]) {
    const x0=side*PARTITION_GAP, x1=side*(CABIN_WIDTH/2-.05), w=Math.abs(x1-x0), cx=(x0+x1)/2;
    if(subway){
      // Glass draught screens on a steel frame.
      b.box(trimmed,cx,1.6,z,w,.06,PARTITION_DEPTH);
      b.box(trimmed,x0+side*.03,1.45,z,.06,2.9,PARTITION_DEPTH);
      b.box("#9fb8c6",cx,.6,z,w,1.2,PARTITION_DEPTH*.6);
      b.box("#bcd3df",cx,2.3,z,w,1.3,PARTITION_DEPTH*.35);
    } else {
      b.box(face,cx,1.45,z,w,2.9,PARTITION_DEPTH);
      b.box(trimmed,x0+side*.04,1.45,z,.08,2.92,PARTITION_DEPTH+.04);
      b.box("#6d7f80",cx,.06,z,w,.12,PARTITION_DEPTH+.02);
      for(const dz of [-1,1]) {
        b.box("#3f5a5e",cx+side*.2,1.55,z+dz*(PARTITION_DEPTH/2+.01),w*.55,.62,.02);
        lit.box("#8fe0a8",cx+side*.2,1.98,z+dz*(PARTITION_DEPTH/2+.012),w*.45,.07,.012);
      }
    }
  }
  b.finish(group,m.solid);lit.finish(group,m.emit,false);
  group.position.y=Y;
  return group;
}
// Nose, tail cone, fin and engines give the airliner its outline from the windows and doors.
function airframe(primitive,m) {
  const group=new T.Group();
  const skin=new T.MeshStandardMaterial({color:0xe4e8e2,roughness:.5,metalness:.25});
  const profile=(r0,len,tip)=>{const pts=[];for(let i=0;i<=12;i++){const t=i/12;pts.push(new T.Vector2(Math.max(tip,r0*Math.sqrt(1-t*t*.96)),t*len));}return pts;};
  const nose=new T.Mesh(new T.LatheGeometry(profile(3.62,6.5,.25),24),skin);
  nose.rotation.x=-Math.PI/2;nose.position.set(0,Y+1.55,-CABIN_LENGTH/2);group.add(nose);
  const tail=new T.Mesh(new T.LatheGeometry(profile(3.62,9,.5),24),skin);
  tail.rotation.x=Math.PI/2;tail.position.set(0,Y+1.55,CABIN_LENGTH/2);tail.scale.set(1,1,.8);group.add(tail);
  const fin=new T.Mesh(new T.BoxGeometry(.35,6.5,5.2),new T.MeshStandardMaterial({color:0x155567,roughness:.5}));
  fin.position.set(0,Y+6.8,CABIN_LENGTH/2+5.2);fin.rotation.x=-.42;group.add(fin);
  for(const side of [-1,1]){
    const stab=new T.Mesh(new T.BoxGeometry(6.5,.22,2.6),skin);stab.position.set(side*4.6,Y+3,CABIN_LENGTH/2+6.4);stab.rotation.y=side*.32;group.add(stab);
    const engine=new T.Mesh(new T.CylinderGeometry(1.15,1.0,4.2,18),new T.MeshStandardMaterial({color:0x8e9ea3,roughness:.45,metalness:.5}));
    engine.rotation.x=Math.PI/2;engine.position.set(side*7.2,Y-2.4,1.6);group.add(engine);
  }
  return {group,dispose(){group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}};
}
// Streaks carried by the draught. Each is a short line along the local airflow; in calm
// air they fade out, so the streams and the quiet corners can be read at a glance.
function airStreaks(root) {
  const N=420, pos=new Float32Array(N*6), col=new Float32Array(N*6), seeds=[];
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(pos,3));
  geo.setAttribute("color",new T.BufferAttribute(col,3));
  const mat=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthWrite:false});
  const lines=new T.LineSegments(geo,mat);lines.frustumCulled=false;root.add(lines);
  let rnd=1;const random=()=>((rnd=Math.imul(rnd,1664525)+1013904223>>>0)/4294967296);
  const spawn=s=>{s.x=(random()-.5)*(CABIN_WIDTH-.6);s.z=(random()-.5)*(CABIN_LENGTH-.6);s.y=Y+.2+random()*2.4;s.age=random()*1.2;};
  for(let i=0;i<N;i++){const s={};spawn(s);seeds.push(s);}
  function update(cabin,dt) {
    const any=cabin?.open?.length>0;
    lines.visible=any;
    if(!any) return;
    for(let i=0;i<N;i++){
      const s=seeds[i], a=cabinAirflow(cabin,s.x,s.y,s.z), v=a.strength;
      s.age+=dt;
      if(v<1.2 || s.age>1.6 || Math.abs(s.x)>CABIN_WIDTH/2+1.5 || Math.abs(s.z)>CABIN_LENGTH/2) { spawn(s); s.age=0; }
      const speed=Math.min(14,v*.75), ux=a.ax/(v||1), uz=a.az/(v||1);
      s.x+=ux*speed*dt; s.z+=uz*speed*dt;
      const len=Math.min(1.1,.12+v*.04);
      pos.set([s.x,s.y,s.z,s.x-ux*len,s.y,s.z-uz*len],i*6);
      const k=Math.min(1,v/14)*Math.min(1,s.age*4);
      col.set([.75*k,.9*k,1*k,0,0,0],i*6);
    }
    geo.attributes.position.needsUpdate=true;geo.attributes.color.needsUpdate=true;
  }
  return {update,dispose(){geo.dispose();mat.dispose();}};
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
  root.add(partitions(primitive,m,subway));
  const frame=subway ? null : airframe(primitive,m);
  if(frame) root.add(frame.group);
  const streaks=airStreaks(root);
  if(subway){
    // Grab poles down the aisle, one per bay.
    const poleMat=new T.MeshStandardMaterial({color:0xe9edf1,metalness:.9,roughness:.2});
    const poleGeo=new T.CylinderGeometry(.035,.035,3.3,8);
    m.pole=poleMat;
    for(const p of CABIN_PANELS){
      const pole=new T.Mesh(poleGeo,poleMat);
      pole.position.set(p.col ? -.55 : .55,1.65,0);
      bays[p.id].part.add(pole);
    }
  }
  // Cabin luminaires: one pool per section between bulkheads.
  const lights=[1,3,4,6].map((row,i)=>{
    const light=new T.PointLight(subway ? 0xe6f3ff : i===2?0xffe0b1:0xffefdc,19,11,1.65);
    light.position.set(0,Y+2.94,(row-(CABIN_ROWS-1)/2)*CABIN_PANELS[0].d);
    root.add(light);return light;
  });
  // The breaking floor: a tile glows red and shakes while it cracks, then is gone, open to
  // the sky below the plane (or the dark track bed under the train).
  const tileGeo=new T.BoxGeometry(FLOOR_TILE_W-.04,.03,FLOOR_TILE_D-.04);
  const holeMat=new T.MeshBasicMaterial({color:subway ? 0x07090b : 0xbcd6ea,toneMapped:false});
  const crackMat=new T.MeshBasicMaterial({color:0xff3b1f,transparent:true,opacity:.6,depthWrite:false,toneMapped:false});
  const holeTiles=new T.InstancedMesh(tileGeo,holeMat,FLOOR_COLS*FLOOR_ROWS), crackTiles=new T.InstancedMesh(tileGeo,crackMat,FLOOR_COLS*FLOOR_ROWS);
  holeTiles.frustumCulled=crackTiles.frustumCulled=false;
  holeTiles.count=crackTiles.count=0;
  root.add(holeTiles,crackTiles);
  const tileAt=new T.Object3D();
  function updateFloor(state,elapsed){
    let holes=0,cracks=0;
    for(const [i,at] of state?.holes||[]){
      const c=floorTileCenter(i);
      if(elapsed>=at){
        tileAt.position.set(c.x,Y+.008,c.z);tileAt.rotation.set(0,0,0);tileAt.updateMatrix();
        holeTiles.setMatrixAt(holes++,tileAt.matrix);
      }else{
        const shake=Math.sin(elapsed*37+i)*.02;
        tileAt.position.set(c.x+shake,Y+.012,c.z);tileAt.rotation.set(shake*.6,0,-shake*.6);tileAt.updateMatrix();
        crackTiles.setMatrixAt(cracks++,tileAt.matrix);
      }
    }
    holeTiles.count=holes;crackTiles.count=cracks;
    holeTiles.instanceMatrix.needsUpdate=crackTiles.instanceMatrix.needsUpdate=true;
    crackMat.opacity=.35+.4*(.5+.5*Math.sin(elapsed*16));
  }
  const loose=new Map();
  let lastClock=null;
  function update(state,elapsed=state?.t??0,clock=elapsed) {
    const pose=cabinPose(seed,elapsed,kind);
    backdrop.update(clock,pose.pitch,pose.roll,pose.heave);
    const dt=lastClock==null ? 0 : Math.min(.1,Math.max(0,clock-lastClock));lastClock=clock;
    const notices=state?.warnings||[], open=state?.open||[];
    const airborne=state ? {...state,t:elapsed} : null;
    streaks.update(airborne,dt);
    for(const p of CABIN_PANELS){
      const bay=bays[p.id];
      const hatch=bay.hatch, door=hatch?.userData.door;
      const warning=door && notices.find(e=>e.id===door.id), opened=door && open.find(e=>e.id===door.id && elapsed>=e.at);
      bay.warning.visible=Boolean(warning);
      bay.crack.visible=false;
      if(warning){
        const stress=clamp((elapsed-warning.at)/Math.max(.1,warning.fall-warning.at),0,1);
        bay.warningMaterial.opacity=.34+.63*(.5+.5*Math.sin(elapsed*(8+10*stress)));
      }
      if(hatch){
        const lamps=hatch.userData.lamps;
        lamps.visible=Boolean(warning||opened);
        hatch.userData.lampMat.opacity=warning ? .5+.5*Math.sin(elapsed*14) : .9;
        const age=opened ? elapsed-opened.at : -1, sign=Math.sign(p.x);
        // Out on its arm, then forward along the skin.
        const out=clamp(age/.35,0,1), slide=clamp((age-.25)/.6,0,1);
        hatch.position.set(hatch.userData.home.x+sign*.55*out,0,hatch.userData.home.z-1.35*slide);
        hatch.rotation.y=sign*.12*out;
        hatch.position.y=warning ? Math.sin(elapsed*31)*.01 : 0;
      }
      // Oxygen masks drop once any door is open; they swing in the draught.
      const extension=open.some(e=>elapsed>=e.at) ? 1 : notices.length ? Math.min(1,(elapsed-notices[0].at)*2.7) : .075;
      const air=airborne ? cabinAirflow(airborne,p.x,Y+2,p.z) : {ax:0,az:0};
      bay.sling.visible=!subway;
      bay.sling.scale.set(1,Math.max(.075,extension),1);
      bay.sling.rotation.z=clamp(-(pose.ax+air.ax*.4)*.052,-.7,.7)+Math.sin(clock*4+p.id)*.085*extension;
      bay.sling.rotation.x=clamp((pose.az+air.az*.4)*.05,-.6,.6)+Math.cos(clock*3.3+p.id)*.08*extension;
    }
    updateFloor(state,elapsed);
    for(const o of state?.loose||[]){
      if(!loose.has(o.id)){const mesh=looseModel(o.kind,primitive,m);root.add(mesh);loose.set(o.id,mesh);}
      const mesh=loose.get(o.id);mesh.visible=o.y>Y-35;
      mesh.position.set(o.x,o.y,o.z);mesh.rotation.set(0,o.yaw||0,o.rz||0);
    }
    for(const [id,mesh] of loose) if(!state?.loose?.some(o=>o.id===id))mesh.visible=false;
  }
  function dispose(){
    scene.remove(root);backdrop.dispose();streaks.dispose();frame?.dispose();
    root.traverse(o=>{if(o.geometry)o.geometry.dispose();});
    for(const bay of bays){bay.warningMaterial.dispose();bay.hatch?.userData.lampMat.dispose();}
    Object.values(m).forEach(material=>material.dispose());
    tileGeo.dispose();holeMat.dispose();crackMat.dispose();holeTiles.dispose();crackTiles.dispose();
    primitive.dispose();textures.dispose();
  }
  return {update,dispose};
}
