import {drawSatellite,drawAftershockDust} from "./storm-variant-fx.js";
import {visibleGround} from "./ground-collapse.js";
import {releasingChute,VOLLEY_SECONDS} from "./storm-variants.js";
import * as T from "three";
import {hailCoverageAt,waterHeightAt} from "./disasters.js";
import {hazardFor} from "./hazard-view.js";

const wetTypes=["tsunami","tornado","hail","lightning"];
const TAU=Math.PI*2;
const color=new T.Color();
function hash(n){const t=Math.sin(n*127.1+43.3)*43758.5453;return t-Math.floor(t);}
export function billows(scene,loader,capacity){
  const plane=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry().copy(plane);plane.dispose();
  const centers=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  const styles=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const tints=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  g.setAttribute("at",centers);g.setAttribute("puff",styles);g.setAttribute("tint",tints);
  g.instanceCount=0;
  const atlas=loader.load("/fx/vapor-atlas.webp");
  const m=new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas}},transparent:true,depthWrite:false,
    vertexShader:`
    attribute vec3 at,tint;attribute vec4 puff;varying vec2 tex;varying vec3 col;varying float a;
    void main(){float id=floor(fract(puff.z)*4.);vec2 tile=vec2(mod(id,2.),floor(id*.5));
      tex=(tile+.004+.992*uv)*.5;
      float theta=puff.z*19.23;vec2 v=position.xy*puff.xy;
      vec4 mv=modelViewMatrix*vec4(at,1.);mv.xy+=length(modelMatrix[0].xyz)*mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*v;
      gl_Position=projectionMatrix*mv;col=tint;a=puff.w;
    }`,
    fragmentShader:`uniform sampler2D atlas;varying vec2 tex;varying vec3 col;varying float a;
    void main(){vec4 look=texture2D(atlas,tex);float alpha=look.a*a;if(alpha<.009)discard;
    gl_FragColor=vec4(col*(.41+look.r*1.06),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh);
  return {begin(){g.instanceCount=0;},add(x,y,z,w,h,id,alpha,hex){
    if(g.instanceCount>=capacity||alpha<.008)return;const i=g.instanceCount++;
    centers.setXYZ(i,x,y,z);styles.setXYZW(i,w,h,id,alpha);color.setHex(hex);tints.setXYZ(i,color.r,color.g,color.b);
  },finish(){mesh.visible=!!g.instanceCount;centers.needsUpdate=styles.needsUpdate=tints.needsUpdate=true;},
  dispose(){scene.remove(mesh);g.dispose();m.dispose();atlas.dispose();}};
}

function rainSystem(scene){
  const capacity=380,a=new T.BufferAttribute(new Float32Array(capacity*6),3).setUsage(T.DynamicDrawUsage);
  const g=new T.BufferGeometry();g.setAttribute("position",a);
  const m=new T.LineBasicMaterial({color:0xa9cdd6,transparent:true,opacity:.2,depthWrite:false});
  const line=new T.LineSegments(g,m);line.frustumCulled=false;scene.add(line);
  const seeds=Array.from({length:capacity},(_,i)=>[hash(i)*40,hash(i+83)*17,hash(i+736)*40,hash(i+133)*.45+.82]);
  return {update(t,amount,camera,map,low,state){
    // Pressured storms exceed full strength; the particle pool caps what is drawn.
    const n=Math.min(capacity,Math.round(capacity*amount*(low?.44:1)));line.visible=n>1;if(!line.visible)return;let drawn=0;
    for(let i=0;i<n;i++){
      const [sx,sy,sz,scale]=seeds[i],x=camera.position.x+((sx+t*3.4)%40)-20,
        z=camera.position.z+sz-20,y=camera.position.y+T.MathUtils.euclideanModulo(sy-t*16*scale,17)-8.5;
      if(map.ceilingHeight(x,z,y-.49,state.destroyed)!=null || y<map.groundHeight(x,z))continue;
      a.setXYZ(drawn++,x,y,z);a.setXYZ(drawn++,x+.11,y-.56,z+.03);
    }
    m.opacity=.13+.11*amount;g.setDrawRange(0,drawn);a.needsUpdate=true;
  },dispose(){scene.remove(line);m.dispose();g.dispose();}};
}

function cycloneScraps(scene,maps){
  const geo=new T.BoxGeometry(), count=46;
  const mat=new T.MeshStandardMaterial({color:0xa4987b,map:maps.timber,roughness:.78,metalness:.08});
  const mesh=new T.InstancedMesh(geo,mat,count);mesh.frustumCulled=false;scene.add(mesh);
  const temp=new T.Object3D();let n=0;
  return {begin(){n=0;},add(x,y,z,id,t){if(n===count)return;
    temp.position.set(x,y,z);temp.rotation.set(t*(1+id),id*31+t*.6,id*19-t*1.7);
    const sheet=id>.73;
    temp.scale.set(sheet?1.05+id: .18+id*.77,sheet?.065:.10,sheet?.49+id*.50:.16+.12*id);
    temp.updateMatrix();mesh.setMatrixAt(n++,temp.matrix);
  },finish(){mesh.visible=!!n;mesh.count=n;if(n)mesh.instanceMatrix.needsUpdate=true;},
    dispose(){scene.remove(mesh);mesh.dispose();geo.dispose();mat.dispose();}};
}

export function createCoastalWeather(scene,loader,map,maps){
  const clouds=billows(scene,loader,540),chips=cycloneScraps(scene,maps),rain=rainSystem(scene);
  const seeds=Array.from({length:540},(_,i)=>[hash(i*3+11),hash(i*7+30),hash(i*5+97),hash(i*13+134)]);
  let last=-1;
  return {update(t,state,camera,low){
    const wave=hazardFor(state,"tsunami"), cyclone=hazardFor(state,"tornado"), hail=hazardFor(state,"hail");
    const weather=wetTypes.map(type=>hazardFor(state,type)).filter(Boolean);
    const active=[state.hazard,state.secondaryHazard].filter(h=>h&&state.mapKind!=="safe"&&(state.phase==="warning"||state.phase==="impact"));
    const strength=weather.reduce((peak,h)=>Math.max(peak,h.intensity||0),0),wet=weather.length>0;
    const belowSurface=wave&&camera.position.y<waterHeightAt(wave,camera.position.x,camera.position.z)-.08;
    const localRain=hail&&weather.length===1 ? hailCoverageAt(hail,camera.position.x,camera.position.z) : 1;
    rain.update(t,wet&&!belowSurface?(.14+.86*strength)*localRain:0,camera,map,low,state);
    // World-space particles update independently of the player's frame rate.
    if(t-last<(low?.065:.034)&&t>=last)return;
    last=t;clouds.begin();chips.begin();
    if(cyclone&&Number.isFinite(cyclone.x)){
      const h=cyclone;
      const bx=h.x,bz=h.z,R=h.radius||16,level=Math.max(.05,map.groundHeight(bx,bz));
      const count=low?116:224;
      for(let i=0;i<count;i++){
        const [a,b,c,k]=seeds[i];
        const v=(i+.5)/count,angle=TAU*a+t*(2.4-.91*v)+8*v;
        const radius=R*(.095+.40*v+.69*v*v)*(.55+.45*b);
        const bendX=Math.sin(3.3*v+.46*t)*v*R*.42, bendZ=Math.cos(4.7*v-.31*t)*v*R*.49;
        const x=bx+bendX+radius*Math.cos(angle),z=bz+bendZ+radius*Math.sin(angle);
        const size=R*(.31+v*.66)*(.75+.46*k),y=level+v*(48+R*.85);
        clouds.add(x,y,z,size,size*(.86+.26*c),a+t*.013*k,.45+.16*b,c>.48?0x596167:0x778388);
      }
      if(h.satellite) drawSatellite(clouds,map,h.satellite,t,low);
      // A rotating condensation shelf connects the tapered column to its parent cloud.
      for(let i=0;i<(low?10:23);i++){
        const [a,b,c,k]=seeds[i+380],angle=TAU*a+t*.12,reach=R*(.70+b*1.38);
        clouds.add(bx+Math.cos(angle)*reach,level+47+R*.82+c*3,bz+Math.sin(angle)*reach,17+b*14,8+c*10,k,.49,0x707e85);
      }
      const feet=low?40:74;
      for(let i=0;i<feet;i++){
        const [a,b,c,k]=seeds[i+230],phi=TAU*a+t*(.8+b),r=R*(.20+b*.81);
        const x=bx+Math.cos(phi)*r,z=bz+Math.sin(phi)*r,y=Math.max(0,map.groundHeight(x,z))+c*2.6;
        clouds.add(x,y,z,3.8+5*c,2.1+b*4,k+t*.012,.22+.27*k,c>.48?0x9a8a77:0x72695b);
        if(i<(low?19:40)){
          const flight=(t*(.13+.06*k)+b)%1,orb=TAU*a+t*(2.4-flight*.84),reach=R*(.27+.42*flight+.23*k);
          chips.add(bx+Math.cos(orb)*reach+Math.sin(3*flight+t*.46)*flight*R*.34,level+1.3+flight*(21+12*b),bz+Math.sin(orb)*reach,k,t);
        }
      }
    }
    if(hail?.squall && hail.intensity>.1){
      const {dx,dz,front,width}=hail.squall, extent=map.radius;
      const n=low?17:33;
      for(let i=0;i<n;i++){
        const [a,b,c,k]=seeds[330+i],along=front+(c-.5)*width*.84;
        const lateral=extent*(2*(i+a)/n-1),x=dx*along-dz*lateral,z=dz*along+dx*lateral;
        const coverage=hailCoverageAt(hail,x,z),y=map.groundHeight(x,z);
        const distance=Math.hypot(camera.position.x-x,camera.position.z-z);
        if(y<0 || distance<21)continue;
        clouds.add(x,Math.max(y,0)+18+b*3,z,7+b*7,32+k*7,c,(.11+.1*a)*coverage*hail.intensity,0x9babb4);
        if(i%2===0)clouds.add(x,y+37+k*4,z,22+b*9,9+a*7,k,.35*hail.intensity,0x72818b);
      }
    }
    if(wave){
      const h=wave,nx=h.dirX,nz=h.dirZ,span=map.radius*2.5;
      const waveHeads=[[h.front,h.crest,1],[h.trailFront,h.trailCrest,1],[h.returnFront,h.returnCrest,-1]];
      for(let index=0;index<waveHeads.length;index++){
        const [front,crest,travel]=waveHeads[index];
        if(!(crest>.45)||!Number.isFinite(front))continue;
        const n=index===0?(low?76:148):(low?37:66);
        for(let i=0;i<n;i++){
          const [a,b,c,k]=seeds[i+index*156],v=span*((i+a)/n-.5),life=(t*(.6+.2*a)+b)%1;
          const along=front-travel*(k-.30)*2.8+Math.sin(v*.093+t*.25)*.72;
          const x=nx*along-nz*v,z=nz*along+nx*v,top=waterHeightAt(h,x,z);
          if(map.groundHeight(x,z)>top-.01)continue;
          const size=(2.3+2.9*c)*Math.min(1,crest*.15);
          clouds.add(x+nx*travel*life*2.35,top-.48+life*(2.2+.78*b),z+nz*travel*life*2.35,
            size*(1+life*.75),size*(.8+life*.45),a+t*.014,(1-life)*(.36+.27*b),c>.40?0xc4d8d8:0xe4ece5);
        }
      }
      // Breaking spray climbs the incoming face of facades as the crest strikes.
      for(const b of map.buildings){
        if(state.destroyed?.[b.propId])continue;
        const along=b.x*h.dirX+b.z*h.dirZ,reach=Math.hypot(b.w,b.d)*.46;
        const head=waveHeads.find(([front,crest])=>crest>1.1&&Math.abs(front-along)<=reach+h.width*1.12);
        if(!head)continue;
        const px=b.x-h.dirX*reach*head[2],pz=b.z-h.dirZ*reach*head[2],water=waterHeightAt(h,px,pz);
        if(water<b.floor+.18)continue;
        const n=low?4:8;
        for(let i=0;i<n;i++){
          const [a,c,j,k]=seeds[i+211],life=(t*(.78+.24*c)+a)%1,side=(k-.5)*Math.min(b.w,b.d)*1.13;
          clouds.add(px-h.dirZ*side+h.dirX*life*.8,water-.18+Math.sin(life*Math.PI)*Math.min(4.9,1.2+.49*(water-b.floor)),pz+h.dirX*side+h.dirZ*life*.8,
            1.4+life*(1.6+j),1.65+life*(2.+j*1.4),k+t*.012,(1-life)*.62,0xcfe3df);
        }
      }
    }
    const quake = hazardFor(state,"quake");
    if(quake?.quake?.aftershock)
      drawAftershockDust(clouds,map,quake,state,visibleGround(map,state),low);
    const slide=hazardFor(state,"landslide")?.slide;
    if(slide){
      if(slide.branch&&state.phase==="impact"){
        const lane=releasingChute(slide,Math.floor(state.elapsed/VOLLEY_SECONDS));
        for(let i=0;i<(low?7:13);i++){
          const life=(state.elapsed*.91+i*.618)%1,side=Math.sin(i*17.3)*lane.width*.48;
          const x=lane.x+lane.dx*life*7-lane.dz*side,z=lane.z+lane.dz*life*7+lane.dx*side;
          clouds.add(x,map.groundHeight(x,z)+.4+life*1.4,z,1.7+life*2.3,1.2+life*1.7,i*.13,.52*(1-life),0xb59973);
        }
      }
      for(const b of state.debris||[]){
        if(b.kind!=="slide"||Math.hypot(b.vx,b.vz)<1.8)continue;
        const n=low?2:4;
        for(let i=0;i<n;i++){
          const ix=Math.abs(((b.id||0)*13+i*3)%500),[a,c,j,k]=seeds[ix];
          const age=(i+(t*1.55+k)%1)/n,dx=b.x-b.vx*age*.46,dz=b.z-b.vz*age*.46;
          const y=map.groundHeight(dx,dz),r=b.radius*(1.3+age*2.7);
          clouds.add(dx+(a-.5)*r,y+r*.34,dz+(j-.5)*r,r*1.75,r*(.64+.36*c),k,.50*(1-.62*age),0xb39a7f);
        }
      }
    }
    for(const e of state.fractures||[]){
      const age=state.elapsed-e.at;
      if(age<0||age>2.25||Math.hypot(e.x-camera.position.x,e.z-camera.position.z)>(low?55:88))continue;
      const breaking=e.stage==="drop"||e.stage==="break",size=breaking?1.9:.71;
      const n=breaking?(low?9:18):(low?3:6),seed=typeof e.id==="number"?Math.abs(e.id)%225:0;
      for(let i=0;i<n;i++){
        const [a,b,c,k]=seeds[(i*9+seed)%500],theta=TAU*a,r=(.27+age*(1.2+b*1.5))*size;
        const x=e.x+Math.cos(theta)*r+(e.vx||0)*age*.11,z=e.z+Math.sin(theta)*r+(e.vz||0)*age*.11;
        let y=Math.max(map.groundHeight(x,z)+.24,e.y+(c-.54)*size+age*(.38+1.5*k)-age*age*.76);
        const flood=wave?waterHeightAt(wave,x,z):0,submerged=wave&&flood>e.y-.6;
        if(submerged)y=flood+.17+Math.sin(Math.min(1,age/1.5)*Math.PI)*(1+k)*1.85;
        const fade=Math.min(1,(age+.06)*7)*Math.max(0,1-age/2.25);
        clouds.add(x,y,z,size*(1.1+c*1.3+age*1.3),size*(.95+b+age*.72),k+t*.01,fade*(breaking?.58:.31),submerged?(b>.5?0xcce2da:0x97bcb7):(b>.5?0xa39885:0x827e72));
      }
    }
    for(const h of active)for(const ev of h.events||[]){
      if(ev.time>=0||ev.time< -3.25)continue;
      const progress=1+Math.max(-1,ev.time/3.25),n=low?6:15;
      // Dust cracks and grit mark the actual incoming trajectory before impact.
      for(let i=0;i<n;i++){
        const [a,b,c,k]=seeds[i+201],u=Math.min(1,progress*(.65+.35*a)),dx=ev.x-ev.sourceX,dz=ev.z-ev.sourceZ;
        const x=ev.sourceX+dx*u+(b-.5)*1.45,z=ev.sourceZ+dz*u+(c-.5)*1.45,y=map.groundHeight(x,z);
        clouds.add(x,y+.08,z,.44+1.3*progress,.41+.85*b,k,.23*progress,0xb69e85);
      }
    }
    for(const h of active)for(const hit of h.impacts||[]){
      const age=state.elapsed-hit.at;if(age<0||age>.85)continue;
      const n=low?9:23, spread=(hit.radius||3)*(.22+age*1.5);
      for(let i=0;i<n;i++){
        const [a,b,c,k]=seeds[i+160],x=hit.x+Math.cos(TAU*a)*spread*b,z=hit.z+Math.sin(TAU*a)*spread*b;
        const sz=(1.3+2.4*c)*(1+.65*age),ground=map.groundHeight(x,z);
        const surface=wave?waterHeightAt(wave,x,z):0,wetHit=wave&&surface>ground+.12;
        clouds.add(x,(wetHit?surface:ground)+.42+age*(.78+2*c),z,sz,sz*.76,k+t*.01,(1-age/.9)*.64,wetHit?0xc6dcd7:hit.type==="lightning"?0x74757a:0xa48e78);
      }
    }
    // Low sea mist remains offshore. These layers give coastal rock stacks depth
    // without obscuring the detailed daytime terrain or entering enclosed rooms.
    for(let i=0;i<(low?6:14);i++){
      const [a,b,c,k]=seeds[i+384],r=map.radius*(1.15+.5*b),theta=TAU*a+map.seed*.000006;
      clouds.add(Math.sin(theta)*r+Math.sin(t*.039+k)*3,1.25+c*2,Math.cos(theta)*r,
        17+b*15,2.8+3.4*k,c,.086+(wet?.075:0),0xb6c5c3);
    }
    clouds.finish();chips.finish();
  },dispose(){clouds.dispose();rain.dispose();chips.dispose();}};
}
