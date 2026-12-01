import * as T from "three";
import { randomAt } from "./disasters.js";

export function createFractureVisuals(scene,map) {
  const lookup=new Map(map.parts.map(p=>[p.id,p]));
  const cube=new T.BoxGeometry(),stone=new T.IcosahedronGeometry(1,0),obj=new T.Object3D(),
    start=new T.Vector3(),end=new T.Vector3(),normal=new T.Vector3(),up=new T.Vector3(0,1,0),color=new T.Color();
  function pool(geom,count,title){
    const m=new T.MeshLambertMaterial({color:0xffffff});
    const mesh=new T.InstancedMesh(geom,m,count);mesh.count=0;mesh.name=title;mesh.frustumCulled=false;mesh.visible=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh;
  }
  const cracks=pool(cube,510,"Load cracks and torn joints"),chips=pool(stone,256,"Spall from structural connections");
  function point(target,p,u,v,face){
    const h=p.role==="floor"||p.role==="roof";
    const x=u, z=h?v:face*(p.depth*.5+.15),y=h?p.height*.5+.105:v;
    return target.set(p.x+x*Math.cos(p.rot)+z*Math.sin(p.rot),p.y+y,p.z-x*Math.sin(p.rot)+z*Math.cos(p.rot));
  }
  function stroke(p,x1,y1,x2,y2,width,face,hex){
    if(cracks.count>=510)return;
    point(start,p,x1,y1,face);point(end,p,x2,y2,face);normal.subVectors(end,start);
    const len=normal.length();if(len<.001)return;
    obj.position.copy(start).lerp(end,.5);obj.quaternion.setFromUnitVectors(up,normal.multiplyScalar(1/len));
    obj.scale.set(width,len+.022,width*.84);obj.updateMatrix();
    const i=cracks.count++;cracks.setMatrixAt(i,obj.matrix);cracks.setColorAt(i,color.setHex(hex));
  }
  let last="";
  return {update(state,camera,low,ground){
    const strain=Object.entries(state.strain||{}).filter(([id])=>{
      const p=lookup.get(id);
      return p && !state.destroyed?.[id] && !state.destroyed?.[p.buildingId] &&
        (!ground || (ground.anchors.get(id)?.at ?? Infinity) > state.collapse.t);
    });
    const k=strain.map(([id,n])=>id+n).join("|")+":"+Math.floor(camera.position.x/10)+":"+Math.floor(camera.position.z/10);
    if(last!==k){
      last=k;cracks.count=0;
      for(const [id,level] of strain){
        const p=lookup.get(id);if(!p||state.destroyed?.[id]||Math.hypot(camera.position.x-p.x,camera.position.z-p.z)>(low?42:66))continue;
        const horizontal=p.role==="floor"||p.role==="roof",w=Math.min(p.width*.41,2.17),h=Math.min((horizontal?p.depth:p.height)*.42,2.56);
        const count=level>=2?7:4,hex=/metal|steel/.test(p.material)?0x5e402a:0x332f28;
        for(const face of horizontal?[1]:[-1,1]){
          let x=-w*.55,y=-h*.76;
          for(let i=1;i<=count;i++){
            const f=i/count,nx=(f-.5)*w*1.4+Math.sin(i*4.2+id.length)*w*.22,ny=(f-.5)*h*1.68;
            stroke(p,x,y,nx,ny,level===2?.073:.045,face,hex);
            if(i===2||i===5)stroke(p,nx,ny,nx-w*.51,ny+h*.19,.046,face,hex);
            x=nx;y=ny;
          }
        }
      }
      cracks.visible=cracks.count>0;cracks.instanceMatrix.needsUpdate=true;if(cracks.instanceColor)cracks.instanceColor.needsUpdate=true;
    }
    chips.count=0;for(const e of state.fractures||[]){
      const age=state.elapsed-e.at,p=lookup.get(e.partId);
      if(!p||age<0||age>1.45||Math.hypot(camera.position.x-e.x,camera.position.z-e.z)>(low?47:75))continue;
      const breaking=e.stage==="break"||e.stage==="drop",count=breaking?(low?15:29):(low?5:9);
      const seed=typeof e.id==="number"?e.id:e.partId.length+Math.round(e.at*77);
      for(let i=0;i<count&&chips.count<256;i++){
        const a=randomAt(seed,i*4)*Math.PI*2,k=randomAt(seed,i*4+1),j=randomAt(seed,i*4+2),l=randomAt(seed,i*4+3);
        const rad=(.044+.14*k)*(breaking?1.6:.8),speed=breaking?2.0+4.2*j:1.0+1.6*j;
        const x=e.x+Math.cos(a)*((.25+k)+age*speed)+(e.vx||0)*age*.20;
        const z=e.z+Math.sin(a)*((.25+k)+age*speed)+(e.vz||0)*age*.20;
        const y=e.y+(.5-l)*.9+age*(1.1+3.9*k+(e.vy||0)*.13)-4.905*age*age;
        if(y<map.groundHeight(x,z)+rad*.3)continue;
        obj.position.set(x,y,z);obj.rotation.set(a+age*4,age*(3+k*4),l*12+age*6);
        obj.scale.set(rad*(.85+j),rad*(.30+k*.8),rad);obj.updateMatrix();
        const at=chips.count++;chips.setMatrixAt(at,obj.matrix);chips.setColorAt(at,color.setHex(p.material==="timber"?(i%2?0xb18d64:0x73523d):i%2?0xa59a85:0x746b5b));
      }
    }
    chips.visible=chips.count>0;chips.instanceMatrix.needsUpdate=true;if(chips.instanceColor)chips.instanceColor.needsUpdate=true;
  },dispose(){for(const mesh of [chips,cracks]){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}}};
}
