import * as T from "three";
import { fireSources, sampleBurnGround } from "./disasters.js";
import { hazardFor } from "./hazard-view.js";

// Char stays where vegetation experienced heat. The other channel tracks the current burn front.
export function wildfireGround(map) {
  const size=144, width=2*(map.radius+10), bytes=new Uint8Array(size*size*2);
  const texture=new T.DataTexture(bytes,size,size,T.RGFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const uniforms={burnScar:{value:texture},fireExtent:{value:width},hasBurn:{value:0},burnClock:{value:0},burnWind:{value:new T.Vector2(1,0)}};
  const sample={heat:0,scar:0};
  let lastKey="", burning=false, settling=false;
  function update(state) {
    const f=hazardFor(state,"wildfire")?.fire;
    if (burning && ["recovery","result"].includes(state.phase) && state.mapKind!=="safe") {
      if (!settling) {
        for(let i=0;i<bytes.length;i+=2) bytes[i]=0;
        texture.needsUpdate=true;
        settling=true;
      }
      return;
    }
    if (!f || state.phase!=="impact") {
      if (!burning) return;
      burning=false;settling=false;lastKey="";bytes.fill(0);texture.needsUpdate=true;uniforms.hasBurn.value=0;
      return;
    }
    uniforms.burnClock.value=state.elapsed;
    uniforms.burnWind.value.set(f.dx,f.dz);
    const key=[state.round,state.stage,Math.floor(state.elapsed*4),Object.keys(state.destroyed||{}).length].join("/");
    if (key===lastKey) return;
    lastKey=key;burning=true;settling=false;uniforms.hasBurn.value=1;
    // Restrict the costly map queries to the burn's bounding box. Each source can also move laterally.
    for (let i=0;i<bytes.length;i+=2) bytes[i]=0;
    const idx=(world)=>Math.min(size-1,Math.max(0,Math.floor(size*(world/width+.5))));
    const coord=(p)=>((p+.5)/size-.5)*width;
    for (const source of fireSources(f)) {
      const cx=source.x+source.dx*source.length*.43,cz=source.z+source.dz*source.length*.43;
      const a=(source.length*.62+1)*1.14,b=source.spread*1.14;
      const ex=Math.abs(a*source.dx)+Math.abs(b*source.dz), ez=Math.abs(a*source.dz)+Math.abs(b*source.dx);
      for(let z=idx(cz-ez);z<=idx(cz+ez);z++) for(let x=idx(cx-ex);x<=idx(cx+ex);x++){
        const o=2*(z*size+x);
        sampleBurnGround(map,f,coord(x),coord(z),state.destroyed,sample);
        bytes[o]=Math.round(255*sample.heat);
        bytes[o+1]=Math.max(bytes[o+1],Math.round(255*sample.scar));
      }
    }
    texture.needsUpdate=true;
  }
  function coatGrass(material) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader="uniform sampler2D burnScar;uniform float hasBurn,fireExtent;varying float grassScar;\n"+shader.vertexShader
        .replace("#include <begin_vertex>",`#include <begin_vertex>
          grassScar=0.;
          if(hasBurn>.5) grassScar=texture2D(burnScar,instanceMatrix[3].xz/fireExtent+.5).g;
          transformed.y*=1.-.78*grassScar;`);
      shader.fragmentShader="varying float grassScar;\n"+shader.fragmentShader
        .replace("#include <color_fragment>",`#include <color_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.11,.065,.044),grassScar);`);
    };
  }
  return {uniforms,update,coatGrass,dispose:()=>texture.dispose()};
}
