import * as T from "three";

export function createSubmergedView(scene){
  const geo=new T.PlaneGeometry(2,2),uniforms={clock:{value:0},immersion:{value:0},depth:{value:0},pitch:{value:0},aspect:{value:1}};
  const mat=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 p;uniform float clock,immersion,depth,pitch,aspect;
      float hash(vec2 q){return fract(sin(dot(q,vec2(93.14,41.71)))*42731.793);}
      void main(){
        vec2 loc=p*2.-1.;float edge=clamp(dot(loc,loc)*.34,0.,1.);
        float below=clamp(.55+.34*(-loc.y-pitch),0.,1.);
        vec3 pigment=mix(vec3(.044,.30,.30),vec3(.017,.134,.144),clamp(.27+below*.42+depth*.065,0.,.91));
        // Refracted shafts fade with depth; fine suspended matter rides the current.
        float shaft=.5+.5*sin(loc.x*17.+loc.y*2.5+sin(loc.x*12.+clock*.14)*1.15);
        pigment+=vec3(.012,.029,.022)*pow(shaft,7.)*(1.-below);
        vec2 flow=vec2(loc.x*aspect,loc.y)*vec2(21.,16.)+vec2(clock*.09,-clock*.61);
        vec2 cell=floor(flow),uv=fract(flow)-vec2(hash(cell),hash(cell+14.1));
        float grit=1.-smoothstep(.018,.065,length(uv));
        pigment=mix(pigment,vec3(.45,.70,.61),grit*.44*hash(cell+2.));
        gl_FragColor=vec4(pigment,immersion*(.29+.24*edge+.11*below));
      }`});
  const overlay=new T.Mesh(geo,mat);overlay.renderOrder=100;overlay.frustumCulled=false;overlay.visible=false;scene.add(overlay);
  const forward=new T.Vector3();
  return {update(t,dt,camera,depth){
    const target=T.MathUtils.smoothstep(depth,-.035,.36);
    uniforms.immersion.value=T.MathUtils.damp(uniforms.immersion.value,target,12,dt);
    const wet=uniforms.immersion.value;overlay.visible=wet>.008;
    uniforms.clock.value=t;uniforms.depth.value=Math.max(0,depth);
    uniforms.pitch.value=camera.getWorldDirection(forward).y;uniforms.aspect.value=camera.aspect;
    return wet;
  },dispose(){scene.remove(overlay);geo.dispose();mat.dispose();}};
}
