import { DataTexture, LinearFilter, RedFormat, Vector2 } from "three";
import { calmHazard, updateHazard, waterHeightAt } from "./disasters.js";
import { hazardFor } from "./hazard-view.js";

// The hydraulic model is one-dimensional along the direction of propagation.
// A shore-parallel strip stores peak level, with a slow drying rate after recession.
const SAMPLES = 192;
const HZ = 5;
const RANGE = 24;
export function floodMarks(map) {
  const extent = map.radius * 1.55;
  const waterline = new Float32Array(SAMPLES);
  const packed = new Uint8Array(SAMPLES);
  const texture = new DataTexture(packed, SAMPLES, 1, RedFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  const uniforms = {
    dampFloodLine: { value: texture },
    dampWaveDir: { value: new Vector2() },
    dampEnabled: { value: 0 },
  };
  let key = "",
    lastTick = -1;
  function update(state) {
    const wave = state && hazardFor(state, "tsunami");
    if (!wave || state.phase !== "impact") {
      uniforms.dampEnabled.value = 0;
      key = "";
      lastTick = -1;
      return;
    }
    const tick = Math.floor(state.elapsed * HZ);
    const seed =
      state.disaster === "tsunami"
        ? state.seed
        : (state.seed ^ 0x55c34a27) >>> 0;
    const round = [seed, state.round, state.stage, wave.variant].join("/");
    if (key !== round || tick < lastTick) {
      key = round;
      lastTick = -1;
      waterline.fill(0);
    }
    if (tick === lastTick) return;
    const probe = {
      seed,
      stage: state.stage,
      mode: state.mode,
      phase: "impact",
      disaster: "tsunami",
      duration: state.duration,
      hazard: { ...calmHazard(), variant: wave.variant },
    };
    // Replay missed samples for a late join, a tab that was asleep or a fast-moving crest.
    for (let t = lastTick + 1; t <= tick; t++) {
      probe.elapsed = t / HZ;
      probe.remaining = probe.duration - probe.elapsed;
      updateHazard(probe, map);
      const h = probe.hazard;
      for (let i = 0; i < SAMPLES; i++) {
        const distance = extent * ((2 * i) / (SAMPLES - 1) - 1);
        const level = waterHeightAt(h, distance * h.dirX, distance * h.dirZ);
        waterline[i] = Math.max(level, waterline[i] - 0.026 / HZ);
      }
    }
    lastTick = tick;
    for (let i = 0; i < SAMPLES; i++)
      packed[i] = Math.round(255 * Math.min(1, waterline[i] / RANGE));
    uniforms.dampWaveDir.value.set(wave.dirX, wave.dirZ);
    uniforms.dampEnabled.value = 1;
    texture.needsUpdate = true;
  }
  function coat(material) {
    const compile = material.onBeforeCompile.bind(material);
    // Three's default key reads the current callback; capture it before replacing that callback.
    const previousKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => previousKey + "-flood-line-v1";
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        "varying vec3 dampWorld;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
        vec4 dampVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        dampVertex=instanceMatrix*dampVertex;
        #endif
        dampWorld=(modelMatrix*dampVertex).xyz;`,
        );
      shader.fragmentShader =
        "uniform float dampEnabled; uniform vec2 dampWaveDir; uniform sampler2D dampFloodLine; varying vec3 dampWorld;\n" +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
          float dampness=0.;
          if(dampEnabled>.5){
            float along=dot(dampWaveDir,dampWorld.xz);
            float t=clamp(.5+along/${(2 * extent).toFixed(3)},0.,1.);
            float level=texture2D(dampFloodLine,vec2((t*${(SAMPLES - 1).toFixed(1)}+.5)/${SAMPLES.toFixed(1)},.5)).r*${RANGE.toFixed(1)};
            dampness=(1.-smoothstep(level-.11,level+.02,dampWorld.y))*smoothstep(.15,.35,level);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.66,.69),dampness);
          }`,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,max(.13,roughnessFactor*.41),dampness);",
          );
    };
  }
  return { update, coat, uniforms, dispose: () => texture.dispose() };
}
