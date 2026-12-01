import * as T from "three";

export function createHorizon(scene,map,loader,mood=null){
  const ready={day:{value:0},storm:{value:0}};
  const day=loader.load("/fx/day-cape.webp",()=>{ready.day.value=1;});
  const storm=loader.load("/fx/storm-ridge.webp",()=>{ready.storm.value=1;});
  for(const t of [day,storm]){t.colorSpace=T.SRGBColorSpace;t.mapping=T.EquirectangularReflectionMapping;t.wrapS=T.RepeatWrapping;}
  const angle=((map.seed >>> 8)%360)*Math.PI/180;
  const tint=new T.Vector3(...(mood?.tint||[1,1,1]));
  const uni={day:{value:day},storm:{value:storm},angle:{value:angle},storminess:{value:0},dayReady:ready.day,stormReady:ready.storm,tint:{value:tint}};
  const g=new T.SphereGeometry(990,48,28),mat=new T.ShaderMaterial({
    uniforms:uni,side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 course;void main(){course=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D day,storm;uniform float angle,storminess,dayReady,stormReady;uniform vec3 tint;varying vec3 course;
      void main(){vec3 r=normalize(course);vec2 uv=vec2(.5+(atan(r.z,r.x)+angle)/6.2831853,.5+asin(clamp(r.y,-1.,1.))/3.14159265);
      vec3 clearSky=texture2D(day,uv).rgb;vec3 squall=texture2D(storm,uv+vec2(.19,0.)).rgb;
      vec3 coastal=mix(vec3(.71,.77,.77),vec3(.38,.58,.73),smoothstep(-.09,.69,r.y));
      vec3 overcast=mix(vec3(.58,.63,.65),vec3(.38,.43,.49),smoothstep(-.08,.67,r.y));
      vec3 result=mix(mix(coastal,clearSky,dayReady),mix(overcast,squall,stormReady),storminess);
      // The visit's time of day warms or cools the photographed sky, strongest near the horizon.
      result*=mix(tint,vec3(1.),.35*smoothstep(.05,.7,r.y));
      gl_FragColor=vec4(result,1.);
      #include <colorspace_fragment>
    }`});
  const dome=new T.Mesh(g,mat);dome.name="Photographic coastal horizon";dome.renderOrder=-1000;dome.frustumCulled=false;scene.add(dome);
  scene.environment=day;scene.environmentRotation.y=angle;scene.environmentIntensity=.41;
  return {day,storm,angle,update(camera,weather){dome.position.copy(camera.position);uni.storminess.value=weather;},
    dispose(){scene.remove(dome);g.dispose();mat.dispose();day.dispose();storm.dispose();}};
}
