import { MAX_LOCAL_EVENTS, boreProfile } from "./evolving-hazards.js";
import * as T from "three";
import { createFloodContacts } from "./inundation.js";

export function createSea(scene,map,theme,loader,sky,fault) {
  const extent=map.radius+10, grid=144, data=new Uint8Array(grid*grid);
  for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
    data[j*grid+i]=Math.round(255*T.MathUtils.clamp((map.groundHeight((2*i/(grid-1)-1)*extent,(2*j/(grid-1)-1)*extent)+16)/64,0,1));
  }
  const bottom=new T.DataTexture(data,grid,grid,T.RedFormat);
  bottom.minFilter=bottom.magFilter=T.LinearFilter;bottom.needsUpdate=true;
  const fields=loader.load("/fx/sea-fields.webp");fields.wrapS=fields.wrapT=T.RepeatWrapping;fields.anisotropy=4;
  const u={
    ...fault?.seabed.uniforms,
    boreCount:{value:0},boreSites:{value:Array.from({length:MAX_LOCAL_EVENTS},()=>new T.Vector4())},
    boreAxes:{value:Array.from({length:MAX_LOCAL_EVENTS},()=>new T.Vector4())},
    clock:{value:0},extent:{value:extent},bed:{value:bottom},skyMap:{value:sky.day},stormMap:{value:sky.storm},weather:{value:0},fields:{value:fields},
    direction:{value:new T.Vector2(0,1)},front:{value:0},flood:{value:0},rise:{value:0},crest:{value:0},width:{value:9},
    trailFront:{value:0},trailCrest:{value:0},returnFront:{value:0},returnCrest:{value:0},rotation:{value:sky.angle},
    air:{value:new T.Color(0x84989e)},sun:{value:new T.Vector3(...theme.sunPos).normalize()},
    seaTone:{value:new T.Vector3(...theme.surf)},strength:{value:0},immersed:{value:0}
  };
  const common=`
    uniform float clock,extent,front,flood,rise,crest,width,returnCrest,returnFront,trailCrest,trailFront;
    uniform vec2 direction;
    uniform int boreCount;
    uniform vec4 boreSites[${MAX_LOCAL_EVENTS}],boreAxes[${MAX_LOCAL_EVENTS}];
    float boreAt(vec2 xz){
      float height=0.;
      for(int i=0;i<${MAX_LOCAL_EVENTS};i++){
        if(i>=boreCount)break;
        vec2 d=xz-boreSites[i].xy,axis=boreAxes[i].xy;
        vec2 q=vec2(dot(d,axis)*boreAxes[i].z, dot(d,vec2(-axis.y,axis.x))*boreAxes[i].w);
        float wake=max(0.,-q.x);q.y/=1.+.15*wake;
        q.x=max(q.x,0.);
        height=max(height,boreSites[i].z*exp(-dot(q,q)-wake*wake*.002809));
      }
      return height;
    }
    varying vec3 wp;varying vec3 seaData;
    float gaussian(float q){return exp(-q*q);}
    vec3 profile(vec2 xz){
      float q=front-dot(xz,direction);
      float w=max(3.,width), pulse=exp(-q*q/(w*w));
      float back=dot(xz,direction)-returnFront;
      float second=exp(-back*back/(w*w*1.8225));
      float tail=(dot(xz,direction)-trailFront)/(.82*w);
      return vec3(max(rise,flood*clamp((q+1.)/18.,0.,1.)+crest*pulse+returnCrest*second+trailCrest*exp(-tail*tail)),pulse,q);
    }
    uniform sampler2D bed;
    float landElevation(vec2 v){
      return max(abs(v.x),abs(v.y))>extent-.3 ? -14. : texture2D(bed,clamp(v/(extent*2.)+.5,.003,.997)).r*64.-16.;
    }
    vec3 surfacePoint(vec2 x,vec3 wave){
      float openWater=1.-smoothstep(-.4,1.1,landElevation(x));
      float ridge=gaussian((wave.z-1.2)/2.6)*min(1.,crest*.20);
      float sw=.15*sin(x.x*.157+x.y*.13-clock*1.37)+.085*sin(x.x*.36-x.y*.224-clock*1.78);
      vec3 pos=vec3(x.x,wave.x+sw*mix(.08,1.,openWater),x.y);
      // The crest pitches its white lip downwind while the bulk follows the hydraulic profile.
      pos.xz+=direction*ridge*min(1.5,crest*.16)*openWater;pos.y+=openWater*ridge*(.21*sin(x.x*1.8+x.y*.54+clock*1.8));
      pos.y+=wave.y*min(1.,crest*.14)*openWater*(.34*sin(dot(x,vec2(-direction.y,direction.x))*.18+clock*.35)+.13*sin(dot(x,vec2(-direction.y,direction.x))*.43-clock*.39));
      return pos;
    }
  `;
  const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,forceSinglePass:true,vertexShader:common+`
    void main(){
      vec3 wave=profile(position.xz);
      float bore=max(0.,boreAt(position.xz)-wave.x);wave.x+=bore;wp=surfacePoint(position.xz,wave);
      seaData=vec3(wave.y,wave.z,bore);gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
    }`,fragmentShader:common+`
      ${fault?.seabed.shader ?? "float seabedDrop(vec2 p){return 0.;}"}
      uniform sampler2D fields,skyMap,stormMap;uniform float strength,rotation,weather,immersed;
      uniform vec3 air,sun,seaTone;
      const float PI=3.141592654;
      void main(){
        vec2 v=wp.xz;float q=seaData.y;
        float ground=landElevation(v);
        ground-=seabedDrop(v);
        // Water seen through a ghost slab is the exposed sea beneath the island.
        float depth=ground>wp.y+.35 ? 8. : max(.01,wp.y-ground);
        vec2 wander=.44*vec2(sin(v.y*.29+clock*.38)+.58*sin(v.x*.71-clock*.36),cos(v.x*.32+v.y*.13-clock*.41));
        vec3 f1=texture2D(fields,(v+wander)*.086+vec2(-clock*.0104,clock*.0042)).rgb;
        vec3 f2=texture2D(fields,vec2(v.y+v.x*.21,-v.x+v.y*.21)*.159+vec2(clock*.009,-clock*.015)).rgb;
        vec3 eye=normalize(cameraPosition-wp);
        float along=dot(v,direction),tail=(along-trailFront)/(.82*width),back=(along-returnFront)/(1.35*width);
        float coarseSl=crest*seaData.x*2.*q/(width*width)
          -2.*tail*trailCrest*exp(-tail*tail)/(.82*width)-2.*back*returnCrest*exp(-back*back)/(1.35*width);
        vec2 swell=.026*vec2(cos(v.x*.157+v.y*.13-clock*1.37),cos(v.x*.36-v.y*.224-clock*1.78));
        vec3 n=normalize(vec3(swell.x-direction.x*coarseSl+(.50-f1.r)*.47+(.50-f2.r)*.22,1.,
          swell.y-direction.y*coarseSl+(.50-f1.g)*.47+(.50-f2.g)*.22));
        vec3 bankNormal=normalize(cross(dFdx(wp),dFdy(wp)));
        if(bankNormal.y<0.) bankNormal=-bankNormal;
        float breaking=smoothstep(.12,.84,1.-bankNormal.y)*smoothstep(.2,3.,seaData.z);
        n=normalize(mix(n,bankNormal+vec3((f1.r-.5)*.36,0.,(f2.g-.5)*.36),smoothstep(.2,3.,seaData.z)*.86));
        vec3 refl=reflect(-eye,n);
        vec2 envUv=vec2(.5+atan(refl.z,refl.x)/(2.*PI)+rotation/(2.*PI),.5+asin(clamp(refl.y,-1.,1.))/PI);
        vec3 sky=mix(texture2D(skyMap,envUv).rgb,texture2D(stormMap,envUv+vec2(.19,0.)).rgb,weather);
        vec3 deep=seaTone*vec3(.45,.70,.79),shallow=mix(vec3(.035,.22,.18),seaTone,.35);
        float fres=.032+.86*pow(1.-clamp(dot(n,eye),0.,1.),4.3);
        vec3 body=mix(shallow,deep,1.-exp(-depth*.25));
        float inland=smoothstep(.05,.85,ground)*smoothstep(.08,.9,flood);
        vec2 flowUv=vec2(dot(v,direction),dot(v,vec2(-direction.y,direction.x)));
        float drift=texture2D(fields,flowUv*vec2(.078,.34)+vec2(-clock*.095,.04*sin(clock*.42))).r;
        // Inland currents entrain sediment and leave parallel streaks over the pavement.
        body=mix(body,mix(vec3(.042,.102,.088),vec3(.17,.154,.105),drift),inland*(.50+.24*drift));
        float faceTint=.6+.40*f2.g+.20*sin(dot(v,vec2(-direction.y,direction.x))*.43+f1.r*4.);
        body+=vec3(.006,.067,.080)*seaData.x*min(1.,crest*.18)*faceTint;
        body*=.84+.29*f2.r;
        vec3 water=mix(body,sky*.81+.045*air,fres);
        float flash=pow(max(0.,dot(refl,sun)),58.0)*.58+pow(max(0.,dot(refl,sun)),375.)*1.85;
        water+=vec3(1.,.88,.72)*flash;
        float bank=(1.-inland*.92)*(1.-smoothstep(.04,1.45,depth))*(.49+.51*sin(depth*5.1-clock*2.+f2.r*3.));
        // Run-up spreads across newly inundated streets with broken, retreating foam lines.
        float shallowEdge=1.-smoothstep(.1,3.1,depth);
        float pulse=sin(depth*5.8-clock*2.5+f1.b*4.2+.6*sin(dot(v,direction)*.44));
        float localFront=seaData.x*min(1.,crest*.22)+exp(-tail*tail)*min(1.,trailCrest*.22)+exp(-back*back)*min(1.,returnCrest*.22);
        float runup=shallowEdge*min(1.,localFront)*smoothstep(.02,.78,pulse)*(.42+.46*f2.b);
        float face=gaussian((q-1.4)/(2.8+1.6*f1.b))*min(1.,crest*.28);
        float wake=smoothstep(2.,10.,q)*(1.-smoothstep(10.,38.,q))*.37*min(1.,crest*.2);
        float returnOffset=(along-returnFront)/3.6,trailOffset=(along-trailFront+1.)/(2.6+1.1*f1.b);
        float secondary=min(1.,returnCrest*.23)*exp(-returnOffset*returnOffset)
          +min(1.,trailCrest*.26)*exp(-trailOffset*trailOffset);
        float lace=smoothstep(.13,.96,f1.b*1.05+f2.b*.62);
        float boreFoam=breaking*(.06+.42*lace);
        float foam=clamp((boreFoam+bank+runup*.62+face*.85+wake*.76+secondary)*(.13+.87*lace),0.,1.);
        float streamFoam=inland*smoothstep(.68,.91,drift)*smoothstep(.26,.82,f2.b)*(.11+.13*localFront);
        foam=min(1.,foam+streamFoam);
        water=mix(water,mix(vec3(.42,.61,.64),vec3(.88,.95,.91),f2.g),foam);
        float dist=length(wp-cameraPosition);
        if(!gl_FrontFacing){
          // Snell window above an immersed viewer; glancing angles reflect green water.
          float incidence=clamp(-dot(n,eye),0.,1.);
          float window=smoothstep(.63,.80,incidence);
          vec3 underside=mix(vec3(.024,.105,.108),vec3(.18,.38,.36)+sky*.18,window);
          float streak=.5+.5*sin(v.x*.43+v.y*.27+3.6*f1.g-clock*.9);
          underside+=vec3(.019,.055,.047)*streak+.09*foam*vec3(.65,.88,.77);
          float trans=exp(-dist*.028);
          water=mix(vec3(.033,.145,.145),underside,trans);
          water=mix(water,vec3(.075,.23,.21),immersed*.13);
        }
        water=mix(water,gl_FrontFacing?air:vec3(.038,.153,.15),1.-exp(-dist*(gl_FrontFacing?.00165:.018)));
        // Shallow floodwater transmits light from the actual rendered street or floor.
        float opacity=1.;
        if(gl_FrontFacing && inland>.001){
          float transmission=exp(-1.18*depth)*(.83-.38*fres)*(1.-.84*foam);
          opacity-=inland*transmission;
        }
        gl_FragColor=vec4(water,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const width=Math.max(660,map.radius*4.8),g=new T.PlaneGeometry(width,width,228,228);
  g.rotateX(-Math.PI/2);
  // Concentrate vertices on the island to follow the narrow hydraulic front at building scale.
  const pos=g.attributes.position, half=width/2, inner=Math.min(extent,half*.78);
  const stretch=value=>{
    const t=Math.abs(value/half);
    return Math.sign(value)*(t<.8 ? inner*t/.8 : inner+(half-inner)*(t-.8)/.2);
  };
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,stretch(pos.getX(i)),0,stretch(pos.getZ(i)));
  pos.needsUpdate=true;
  const water=new T.Mesh(g,mat);water.name="Tidal surface";water.frustumCulled=false;water.renderOrder=-2;scene.add(water);
  const contacts = map.mapKind === "field" ? createFloodContacts(scene,map,u,common) : null;
  // A thin travelling sheet curls over the crest. Its underside and torn fringe
  // give the wall a silhouette at eye level without changing its authoritative water depth.
  const lipGeometry=new T.PlaneGeometry(1,1,176,9);
  const lipSurface=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      uniform vec2 direction;uniform float front,flood,crest,clock,extent;varying vec2 sheetUv;varying float wetLight;
      void main(){sheetUv=uv;vec2 tangent=vec2(-direction.y,direction.x);
        float along=(uv.x-.5)*extent*2.9;
        float lump=.59*sin(along*.141+clock*.40)+.26*sin(along*.57-clock*.71);
        float broken=.62+.38*sin(along*.072+.9*sin(along*.215));
        float radius=(.58+.76*broken)*min(1.,crest*.19);
        float theta=mix(-1.54,1.25+broken*.69,uv.y);
        float crossPos=front+sin(along*.073+clock*.18)*.6+sin(along*.242-clock*.24)*.29;
        vec2 xz=direction*(crossPos+radius*(1.+sin(theta)))+tangent*along;
        float y=crest+flood*.056+lump*.58+radius*(cos(theta)-.35);
        wetLight=cos(theta);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,y,xz.y,1.);
      }`,fragmentShader:`
      uniform sampler2D fields;uniform float clock;varying vec2 sheetUv;varying float wetLight;
      void main(){vec2 uv=sheetUv;float n=texture2D(fields,vec2(uv.x*18.-clock*.022,uv.y*.32+clock*.044)).g;
        vec3 grain=texture2D(fields,vec2(uv.x*49.+.12*sin(uv.y*6.+n*4.),uv.y*.54-clock*.103)).rgb;
        float clumps=.52+.32*sin(uv.x*104.+.7*sin(uv.x*255.-clock*.75))+.26*n;
        float fringe=(clumps+.38*grain.b-uv.y)*3.;
        float a=smoothstep(0.,.12,uv.y)*smoothstep(-.25,.49,fringe)*(.68+.24*grain.b);
        if(a<.02)discard;
        vec3 foam=mix(vec3(.27,.48,.49),vec3(.91,.97,.91),clamp(.15+.41*wetLight+.86*grain.b+.24*n,0.,1.));
        gl_FragColor=vec4(foam,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const curl=new T.Mesh(lipGeometry,lipSurface);curl.name="Breaking wave lip";
  curl.frustumCulled=false;curl.renderOrder=2;scene.add(curl);
  return {update(t,h,air,sun,weather,immersed=0,destroyed,doors){
    const flooded=Boolean(h.water||h.seaRise);
    mat.transparent=flooded;
    contacts?.(flooded && immersed<.75,destroyed,doors);
    u.immersed.value=immersed;
    u.boreCount.value=0;
    for (const e of h.localEvents || []) {
      if (e.kind!=="tsunami") continue;
      const bore=boreProfile(e,h.localTime);
      if (!bore || u.boreCount.value===MAX_LOCAL_EVENTS) continue;
      const i=u.boreCount.value++;
      u.boreSites.value[i].set(bore.x,bore.z,bore.amplitude,0);
      u.boreAxes.value[i].set(e.dx,e.dz,1/(e.length*.72),1/e.radius);
    }
    u.weather.value=weather;curl.visible=(h.crest||0)>1.2&&immersed<.75;
    u.clock.value=t;u.direction.value.set(h.dirX??0,h.dirZ??1);u.width.value=h.width||9;
    u.front.value=h.front||0;u.flood.value=h.water||0;u.rise.value=h.seaRise||0;u.crest.value=h.crest||0;
    u.trailFront.value=h.trailFront||0;u.trailCrest.value=h.trailCrest||0;
    u.returnFront.value=h.returnFront||0;u.returnCrest.value=h.returnCrest||0;u.strength.value=h.intensity||0;
    u.air.value.copy(air);u.sun.value.copy(sun);
  }};
}
