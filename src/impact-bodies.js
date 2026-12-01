import * as T from "three";

export function impactBodies(scene,maps,theme) {
  const materials=[
    new T.MeshStandardMaterial({map:maps.rock,normalMap:maps.normal,roughnessMap:maps.rough,color:theme.stone,roughness:.86}),
    new T.MeshStandardMaterial({map:maps.timber,normalMap:maps.timberNormal,color:0xcfb391,roughness:.89}),
    new T.MeshStandardMaterial({map:maps.wall,normalMap:maps.wallNormal,color:0xc2beb0,roughness:.9}),
    new T.MeshStandardMaterial({map:maps.roof,normalMap:maps.roofNormal,roughnessMap:maps.roofRough,color:0x7c8990,metalness:.38,roughness:.68}),
    new T.MeshStandardMaterial({map:maps.brick||maps.wall,normalMap:maps.brickNormal||maps.wallNormal,roughnessMap:maps.brickRough,color:0xe2c3a2,roughness:.9})
  ];
  // Match the metric UV scale of attached cladding when the sheet turns over.
  for(const m of materials.slice(1)){
    m.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
        #ifdef USE_INSTANCING
          vec3 ext=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vec3 side=abs(normal);vec2 metres=(side.y>.7?ext.xz:side.x>.7?ext.zy:ext.xy)*.39;
          #ifdef USE_MAP
          vMapUv=uv*metres;
          #endif
          #ifdef USE_NORMALMAP
          vNormalMapUv=uv*metres;
          #endif
          #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv=uv*metres;
          #endif
        #endif`);
    };
    m.customProgramCacheKey=()=>"fallen-metric-panels";
  }
  const box=new T.BoxGeometry(),boulder=new T.IcosahedronGeometry(1,1),object=new T.Object3D();
  function createPools(capacity,label){
    return materials.map((m,i)=>{
      const mesh=new T.InstancedMesh(i?box:boulder,m,capacity);mesh.count=0;mesh.visible=false;mesh.name=label;
      mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh;
    });
  }
  const live=createPools(128,"Moving structural panels"),fixed=createPools(512,"Resting structural panels");
  const pose=new Map(),seen=new Set(),tint=new T.Color();let fixedKey="";
  function draw(b,pools,dt,t,asleep){
    const panel=b.kind==="panel",fragment=b.kind==="fragment",surface=String(b.material||b.role||"");
    let i=0;
    if(panel||fragment)i=/steel|iron|metal|corrugat|beam/.test(surface)?3:/wood|timber|plank|board/.test(surface)?1:/brick/.test(surface)?4:2;
    const mesh=pools[i];if(mesh.count>=mesh.instanceMatrix.count)return;
    object.position.set(b.x,b.y,b.z);
    if(!asleep){
      seen.add(b.id);
      let xyz=pose.get(b.id);
      if(!xyz){xyz=object.position.clone();pose.set(b.id,xyz);}
      if(xyz.distanceToSquared(object.position)>100)xyz.copy(object.position);
      else xyz.lerp(object.position,1-Math.exp(-Math.max(0,Math.min(.12,dt))*23));
      object.position.copy(xyz);
    }
    if(panel){
      object.rotation.set(b.rx||0,b.ry||0,b.rz||0);
      object.scale.set(b.width||.6,b.height||.32,b.depth||.45);
    }else{
      const r=Math.max(.08,b.radius||.32),rot=typeof b.id==="number"?b.id:0;
      object.rotation.set(b.rx??(t*.73+rot*.38),b.ry??(rot*.76+t*.35),b.rz??(rot*.27));
      object.scale.set(r*(fragment?1.25:1.10),r*(fragment?.50:.87),r);
    }
    object.updateMatrix();mesh.setMatrixAt(mesh.count,object.matrix);
    tint.setScalar(.80+.20*Math.abs(Math.sin(Number(b.id||0)*7.13)));mesh.setColorAt(mesh.count++,tint);
  }
  function upload(pools){for(const m of pools){m.visible=m.count>0;if(m.visible){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;}}}
  return {update(state,dt,t){
    seen.clear();for(const m of live)m.count=0;
    const debris=state.debris||[];for(const b of debris)draw(b,live,dt,t,false);
    for(const id of pose.keys())if(!seen.has(id))pose.delete(id);upload(live);
    const rest=state.rubble||[],key=rest.map(b=>b.id).join(",");
    if(key!==fixedKey){
      fixedKey=key;for(const m of fixed)m.count=0;
      for(const b of rest)if(!seen.has(b.id))draw(b,fixed,dt,t,true);upload(fixed);
    }
  },dispose(){
    for(const m of [...live,...fixed]){scene.remove(m);m.dispose();}
    materials.forEach(m=>m.dispose());box.dispose();boulder.dispose();pose.clear();
  }};
}
