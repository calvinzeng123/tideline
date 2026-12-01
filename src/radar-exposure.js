import { fireHeatAt, smokeDensityAt, hailCoverageAt, waterHeightAt } from "./disasters.js";
import { hazardFor } from "./hazard-view.js";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Pixel centres correspond to the same metre coordinates as the base map and player markers.
export function createRadarExposure(map, resolution) {
  const side = resolution, span = 2 * (map.radius + 4), samples = new Float32Array(side);
  const ground = new Float32Array(side * side), cover = new Uint8Array(ground.length);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d"), image = ctx.createImageData(side, side);
  let coverRevision = null, lastSignature = "";
  for (let i=0; i<side; i++) samples[i] = span * ((i+.5)/side - .5);
  for (let j=0, i=0; j<side; j++)
    for (let k=0; k<side; k++, i++) ground[i] = map.groundHeight(samples[k], samples[j]);

  function covered(destroyed, revision) {
    if (coverRevision === revision) return;
    coverRevision = revision;
    for (let j=0, i=0; j<side; j++) {
      for (let k=0; k<side; k++, i++) {
        cover[i] = ground[i] > 0 && map.ceilingHeight(samples[k], samples[j], ground[i], destroyed) !== null;
      }
    }
  }
  function paint(state) {
    const wave = hazardFor(state,"tsunami"), fire = hazardFor(state,"wildfire")?.fire,
      hail = hazardFor(state,"hail");
    if (!wave && !fire && !hail) return null;
    const revision = Object.keys(state.destroyed || {}).filter(id=>state.destroyed[id]).sort().join("|");
    const key = [state.round,state.stage,state.disaster,state.secondaryDisaster,state.phase,Math.floor((state.elapsed || 0)*5),revision].join("/");
    if (key === lastSignature) return canvas;
    lastSignature = key;
    if (hail) covered(state.destroyed,revision);
    const data = image.data;
    for (let j=0, i=0; j<side; j++) {
      const z = samples[j];
      for (let k=0; k<side; k++, i++) {
        const x=samples[k], elevation=ground[i], o=i*4;
        let r=0, g=0, b=0, alpha=0;
        if (hail && elevation>0 && !cover[i]) {
          const fraction = hailCoverageAt(hail,x,z) * Math.min(1,(hail.hailFlux||0)*2.2);
          r=174; g=212; b=243; alpha=Math.round(fraction*123);
        }
        if (wave && Number.isFinite(wave.front)) {
          const height = waterHeightAt(wave, x, z), depth = height - elevation;
          if (depth > .06) {
            const along=x*wave.dirX+z*wave.dirZ;
            let ridge=Math.max(0,1-Math.abs(along-wave.front)/3.6)*Math.min(1,wave.crest/1.8);
            if (wave.returnCrest>.35) ridge=Math.max(ridge,Math.max(0,1-Math.abs(along-wave.returnFront)/4.0)*Math.min(1,wave.returnCrest/1.8));
            if (wave.trailCrest>.35) ridge=Math.max(ridge,Math.max(0,1-Math.abs(along-wave.trailFront)/3.2)*Math.min(1,wave.trailCrest/1.8));
            if (elevation>0 && height>.08) {
              const shore=Math.max(0,1-depth/1.45);
              r=38+Math.round(112*shore); g=142+Math.round(65*shore); b=190+Math.round(30*shore);
              alpha=130+Math.round(67*clamp(depth/5,0,1));
            }
            if (ridge>.04) {r=183;g=248;b=255;alpha=Math.max(alpha,230*ridge);}
          }
        }
        if (fire && elevation>.4) {
          const smoke = smokeDensityAt(fire,x,z);
          if (smoke > .08 && !map.protectedAt("wildfire",x,z,state.destroyed)) {
            r=148;g=137;b=128;alpha=Math.min(190,Math.round(smoke*240));
          }
          const heat = fireHeatAt(map,fire,x,z,state.destroyed);
          if (heat>.018) {
            const edge=1-clamp((heat-.06)/.5,0,1);
            r=254;g=75+Math.round(135*edge);b=24+Math.round(38*edge);
            alpha=Math.min(218,Math.round(heat*510));
          }
        }
        data[o]=r;data[o+1]=g;data[o+2]=b;data[o+3]=alpha;
      }
    }
    ctx.putImageData(image,0,0);
    return canvas;
  }
  return {paint};
}
