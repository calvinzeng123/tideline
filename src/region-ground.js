// The same height interpolation drives player contact, shoreline shading and the visual mesh.
import * as T from "three";
import { wildfireGround } from "./wildfire-ground.js";
import { fracturedLand } from "./fault-surface.js";
import { smooth } from "./terrain.js";

function landMaterial(textures, theme, burn) {
  const material = new T.MeshStandardMaterial({
    map: textures.moor, normalMap: textures.bedNormal || textures.normal,
    roughnessMap: textures.bedRough || textures.rough, vertexColors: true,
    roughness: .94, normalScale: new T.Vector2(.46, .46),
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, burn.uniforms, {
      rockScan: { value: textures.rock }, trackScan: { value: textures.shingle },
      soil: { value: new T.Vector3(...theme.soilTint) },
      trackTint: { value: new T.Vector3(...theme.pathTint) },
    });
    shader.vertexShader = "attribute vec2 landMix; varying vec2 vLand; varying vec3 vLandPos;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand=landMix;vLandPos=position;");
    shader.fragmentShader = `
      uniform sampler2D burnScar;uniform float fireExtent,hasBurn,burnClock;uniform vec2 burnWind;
      uniform sampler2D rockScan,trackScan;uniform vec3 soil,trackTint;varying vec2 vLand;varying vec3 vLandPos;
      float fuelHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float fuelNoise(vec2 p){
        vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(fuelHash(i),fuelHash(i+vec2(1,0)),u.x),mix(fuelHash(i+vec2(0,1)),fuelHash(i+1.),u.x),u.y);
      }
    ` +
      shader.fragmentShader.replace("#include <map_fragment>", `
        vec2 uv=vMapUv;
        vec3 grassy=texture2D(map,uv).rgb;
        vec2 rotated=vec2(.82*uv.x+.57*uv.y,-.57*uv.x+.82*uv.y);
        float soilBlend=.23+.19*sin(vLandPos.x*.093+sin(vLandPos.z*.067))*cos(vLandPos.z*.13);
        grassy=mix(grassy,texture2D(map,rotated*.61+vec2(2.1,-.8)).rgb,soilBlend);
        vec3 axis=abs(normalize(cross(dFdx(vLandPos),dFdy(vLandPos))));
        axis=pow(axis,vec3(3.));axis/=max(.001,axis.x+axis.y+axis.z);
        vec3 rock=texture2D(rockScan,vLandPos.zy*.18).rgb*axis.x+
          texture2D(rockScan,uv*.85).rgb*axis.y+texture2D(rockScan,vLandPos.xy*.18).rgb*axis.z;
        vec3 road=texture2D(trackScan,uv*1.65).rgb;
        vec3 bed=mix(grassy*soil,rock*vec3(.84,.9,.94),vLand.x);
        diffuseColor.rgb*=mix(bed,road*trackTint,vLand.y*.91);
        vec3 burningLight=vec3(0.);
        if(hasBurn>.5) {
          vec2 heat=texture2D(burnScar,vLandPos.xz/fireExtent+.5).rg;
          float grit=clamp(dot(grassy,vec3(.3,.57,.13))*2.2,.15,.95);
          float charred=smoothstep(.03,.78,heat.g);
          float ash=clamp(.5+.28*sin(vLandPos.x*2.3+grit*7.)+.19*sin(vLandPos.z*3.3-grit*5.),0.,1.);
          vec3 soot=mix(vec3(.009,.007,.006),vec3(.075,.068,.059),ash*grit);
          diffuseColor.rgb=mix(diffuseColor.rgb,soot,charred*.97);
          if(heat.r>.035){
            vec2 fuelUV=vec2(dot(vLandPos.xz,burnWind),dot(vLandPos.xz,vec2(-burnWind.y,burnWind.x)));
            float litter=fuelNoise(fuelUV*vec2(1.35,2.1)+grit*.53);
            float sparks=fuelNoise(fuelUV*vec2(3.4,5.1));
            float embers=smoothstep(.52,.80,litter+.26*(sparks-.5));
            float flicker=.79+.21*sin(fuelUV.x*3.6+fuelUV.y*1.36-burnClock*4.);
            float glow=smoothstep(.035,.70,heat.r)*flicker;
            burningLight=glow*(vec3(.15,.016,.001)+embers*vec3(1.08,.15,.005)*(.31+.86*sparks));
          }
        }
      `).replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\n totalEmissiveRadiance+=burningLight;");
  };
  return material;
}

function terrainPatch(map, cx, cz, span, samples) {
  const p=[], normal=[], uv=[], shade=[], blends=[], ids=[];
  function vertex(x,z,dropped=false) {
    const y=map.groundHeight(x,z), dx=map.groundHeight(x+.65,z)-map.groundHeight(x-.65,z),
      dz=map.groundHeight(x,z+.65)-map.groundHeight(x,z-.65);
    const steep=Math.hypot(dx,dz)/1.3, inv=1/Math.hypot(dx,1.3,dz);
    const road=1-smooth(1.1,2.8,map.pathDistance(x,z)+.25*Math.sin(z*.85+x*.31));
    const varied=.85+.065*Math.sin(x*.156+z*.033)+.043*Math.cos(z*.29-x*.11);
    const hue=.025*Math.sin(x*.25+Math.cos(z*.188));
    p.push(x,y-(dropped?2.4:0),z);normal.push(-dx*inv,1.3*inv,-dz*inv);
    uv.push(x*.222,z*.222);shade.push(varied+hue,varied+.018,varied-hue);
    blends.push(Math.max(smooth(.45,.97,steep),1-smooth(.3,2.3,y)),road);
    return p.length/3-1;
  }
  const beginX=cx-span/2, beginZ=cz-span/2, size=samples+1;
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const k=vertex(beginX+span*i/samples,beginZ+span*j/samples);
    if(i<samples&&j<samples)ids.push(k,k+size,k+1,k+1,k+size,k+size+1);
  }
  // Skirts hide T junctions when a distant neighbour uses the coarser grid.
  for(const side of [
    Array.from({length:size},(_,i)=>i), Array.from({length:size},(_,i)=>i*size+samples),
    Array.from({length:size},(_,i)=>size*size-i-1), Array.from({length:size},(_,i)=>(samples-i)*size),
  ]) {
    let prev;
    for(let i=0;i<side.length;i++){
      const top=side[i],k=vertex(p[top*3],p[top*3+2],true);
      if(i) ids.push(side[i-1],top,prev,top,k,prev);
      prev=k;
    }
  }
  const g=new T.BufferGeometry();
  for(const [key,a,n] of [["position",p,3],["normal",normal,3],["uv",uv,2],["color",shade,3],["landMix",blends,2]])
    g.setAttribute(key,new T.Float32BufferAttribute(a,n));
  g.setIndex(ids);g.computeBoundingSphere();return g;
}

function localFoliage(scene,map,textures,theme,fault,burn) {
  const bunch=new T.PlaneGeometry(1,1);bunch.translate(0,.5,0);
  const count=1200, marker=new T.Object3D();
  const patches=textures.grass.map((texture,i)=>{
    const mat=new T.MeshStandardMaterial({map:texture,alphaTest:.43,side:T.DoubleSide,
      color:i?0xb1b198:0xd1cdb2,roughness:1,metalness:0});
    burn.coatGrass(mat);
    const surface = fault?.coat(mat) ?? mat;
    if (fault) mat.dispose();
    const mesh = new T.InstancedMesh(bunch, surface, count);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;scene.add(mesh);return mesh;
  });
  let last="";
  return (point,low)=>{
    const spacing=11, tileX=Math.floor(point.x/spacing), tileZ=Math.floor(point.z/spacing);
    const sign=tileX+":"+tileZ+":"+low;if(sign===last)return;last=sign;
    for(const mesh of patches)mesh.count=0;
    const field=["forest","farm","safe","research"].includes(map.id);
    const attempts=field?(low?23:43):map.id==="oldtown"?(low?13:27):(low?4:10);
    for(let j=tileZ-3;j<=tileZ+3;j++)for(let i=tileX-3;i<=tileX+3;i++){
      let random=(Math.imul(i+1531,73856093)^Math.imul(j-423,19349663)^map.seed)>>>0;
      const next=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
      for(let k=0;k<attempts;k++){
        const x=(i+next())*spacing,z=(j+next())*spacing,y=map.groundHeight(x,z);
        const h=(.15+next()*.36)*(field?1:.71),w=h*(1+next()*.70);
        const rot=next()*Math.PI, mesh=patches[k%2];
        if(mesh.count>=count||y<1.55||map.pathDistance(x,z)<2.2||map.buildingAt(x,z))continue;
        const slope=Math.hypot(map.groundHeight(x+.6,z)-y,map.groundHeight(x,z+.6)-y);
        if(slope>.47)continue;
        marker.position.set(x,y-.032,z);marker.scale.set(w,h,1);marker.rotation.set(0,rot,0);
        marker.updateMatrix();mesh.setMatrixAt(mesh.count++,marker.matrix);
      }
    }
    for(const mesh of patches)mesh.instanceMatrix.needsUpdate=true;
  };
}

export function addRegionGround(scene,map,textures,theme,fault) {
  const burn=wildfireGround(map), material=landMaterial(textures,theme,burn), side=map.radius>100?6:4,span=2*(map.radius+10)/side,tiles=[];
  const field=fault && fracturedLand(scene,map,textures,fault,material);
  if(!field)for(let z=0;z<side;z++)for(let x=0;x<side;x++){
    const cx=(x+.5-side/2)*span,cz=(z+.5-side/2)*span;
    const near=terrainPatch(map,cx,cz,span,24),far=terrainPatch(map,cx,cz,span,8);
    const mesh=new T.Mesh(far,material);mesh.receiveShadow=true;scene.add(mesh);tiles.push({cx,cz,mesh,near,far});
  }
  const updateGrass = localFoliage(scene, map, textures, theme, fault, burn);
  return {
    update(camera,low,state){
      burn.update(state);
      for(const t of tiles) {
        const r=low?43:66;
        t.mesh.geometry=((t.cx-camera.position.x)**2+(t.cz-camera.position.z)**2<r*r)?t.near:t.far;
      }
      updateGrass(camera.position,low);
    },
    dispose(){burn.dispose();field?.dispose();for(const t of tiles){t.near.dispose();t.far.dispose();}}
  };
}
