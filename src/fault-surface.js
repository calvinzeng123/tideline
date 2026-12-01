import * as T from "three";
import {
  CELL,
  CRACK_LEAD,
  STANDING,
  visibleGround,
  faultShift,
} from "./ground-collapse.js";
import { smooth } from "./terrain.js";

// One texel per physical slab. Static pavement and grass use the same lookup as the soil mesh.
export function faultSurface(map) {
  if (map.mapKind !== "field") return null;
  const half = Math.ceil((map.radius + 10) / CELL),
    side = 2 * half;
  const texture = new T.DataTexture(
    new Float32Array(side * side).fill(STANDING),
    side,
    side,
    T.RedFormat,
    T.FloatType,
  );
  texture.minFilter = texture.magFilter = T.NearestFilter;
  texture.needsUpdate = true;
  const uniforms = {
    faultTable: { value: texture },
    faultTime: { value: -16 },
  };
  const coordinates = `float rowOffset(float i){return 1.28*sin(i*2.31)+.34*sin(i*.63);}
    float groundShift(float z){float row=floor(z/5.);return mix(rowOffset(row),rowOffset(row+1.),fract(z/5.));}`;
  const lookup = `
    uniform sampler2D faultTable; uniform float faultTime;
    ${coordinates}
    float failAt(vec2 p){p.x-=groundShift(p.y);return texture2D(faultTable,(floor(p/${CELL.toFixed(1)})+vec2(${(half + 0.5).toFixed(1)}))/${side.toFixed(1)}).r;}
  `;
  // A shared coverage mask lets the sea show through soil, pavement and indoor
  // floors at the same pixels. All of them keep normal depth and draw ordering.
  const warningFunction = `
    float groundWarning(float left) {
      return step(left, ${CRACK_LEAD.toFixed(1)}) *
        (.28 + .52 * (1. - smoothstep(0., ${CRACK_LEAD.toFixed(1)}, left))) *
        smoothstep(-1.2, -.05, left);
    }`;
  const ghostFragment = `
    float gridDither(vec2 p) {
      vec2 b = mod(floor(p), 2.);
      return 2.*b.x + 3.*b.y - 4.*b.x*b.y;
    }
    void ghostGround(float amount) {
      if (amount <= 0.) return;
      float rank = gridDither(gl_FragCoord.xy)*4. + gridDither(gl_FragCoord.xy*.5);
      if ((rank+.5)/16. < amount) discard;
    }`;
  let plan = null,
    revision = -1;
  const coated = new Map();
  function apply(material, suffix, hook) {
    const earlier = material.onBeforeCompile.bind(material),
      prior = material.customProgramCacheKey();
    material.onBeforeCompile = (shader) => {
      earlier(shader);
      Object.assign(shader.uniforms, uniforms);
      hook(shader);
    };
    material.customProgramCacheKey = () => prior + suffix + side;
  }
  function coat(material) {
    if (coated.has(material)) return coated.get(material);
    const copy = material.clone();
    copy.onBeforeCompile = material.onBeforeCompile;
    copy.customProgramCacheKey = material.customProgramCacheKey.bind(material);
    copy.userData.noShadow = true;
    copy.userData.faultOverlay = true;
    apply(copy, "fault-overlay", (shader) => {
      shader.vertexShader =
        "varying vec2 faultUV;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
      #ifdef USE_INSTANCING
        faultUV=(instanceMatrix*vec4(position,1.)).xz;
      #else
        faultUV=position.xz;
      #endif`,
        );
      shader.fragmentShader =
        lookup +
        warningFunction +
        ghostFragment +
        "\nvarying vec2 faultUV;\n" +
        shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          float leftOnTile=failAt(faultUV)-faultTime;
          if(leftOnTile<=0.)discard;
          ghostGround(groundWarning(leftOnTile));`,
        );
    });
    coated.set(material, copy);
    return copy;
  }
  const shells = new Map();
  function shell(material) {
    if (material.userData.faultOverlay) return material;
    if (shells.has(material)) return shells.get(material);
    const copy = material.clone();
    copy.onBeforeCompile = material.onBeforeCompile;
    copy.customProgramCacheKey = material.customProgramCacheKey.bind(material);
    apply(copy, "fault-shell", (shader) => {
      shader.vertexShader =
        "attribute vec4 footingX,footingZ;attribute float releaseTime;varying vec2 footing;varying float cutoff;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        footing=vec2(dot(footingX,vec4(position,1.)),dot(footingZ,vec4(position,1.)));cutoff=releaseTime;`,
        );
      shader.fragmentShader =
        lookup +
        warningFunction +
        ghostFragment +
        "\nvarying vec2 footing;varying float cutoff;\n" +
        shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
        float tileRelease=failAt(footing);
        if(min(faultTime,cutoff-.015)>=tileRelease)discard;
        if(faultTime<cutoff)ghostGround(groundWarning(tileRelease-faultTime));`,
        );
    });
    shells.set(material, copy);
    return copy;
  }
  function slabMaterial(material, wall) {
    apply(material, wall ? "fault-strata" : "fault-top", (shader) => {
      shader.vertexShader =
        lookup +
        warningFunction +
        `
      attribute vec2 slabCenter;attribute vec2 neighbour;
      varying vec3 faultPosition; varying float warningAmount; varying float ghostCoverage;
      ` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        float at=failAt(slabCenter),age=max(0.,faultTime-at);
        float salt=fract(sin(dot(slabCenter,vec2(.1793,2.319)))*184.1);
        warningAmount=smoothstep(-${CRACK_LEAD.toFixed(1)},0.,faultTime-at);
        ghostCoverage=groundWarning(at-faultTime);
        faultPosition=position;
        vec2 delta=position.xz-slabCenter;
        transformed.xz-=delta*(.014*warningAmount+.018*min(age,1.));
        transformed.y+=warningAmount*.024*sin(faultTime*22.+salt*9.);
        transformed.y-=4.905*age*age;
        transformed.y+=age*(delta.x*(salt-.5)*.9+delta.y*(.42-salt)*.63);
        transformed.xz+=min(age,3.)*vec2(salt-.5,cos(salt*12.))*.50;
        if(age>3.8 ${wall ? "|| (faultTime<failAt(neighbour) && age<=0.)" : ""})transformed.y=-1800.;
      `,
        );
      shader.fragmentShader =
        coordinates +
        ghostFragment +
        "\nvarying vec3 faultPosition; varying float warningAmount; varying float ghostCoverage;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          wall
            ? `#include <color_fragment>
         ghostGround(ghostCoverage);
         float bedding=.86+.14*sin(faultPosition.y*3.2+.43*sin(faultPosition.x*1.3+faultPosition.z));
         diffuseColor.rgb*=vec3(.92,.77,.59)*bedding;`
            : `#include <color_fragment>
        ghostGround(ghostCoverage);
        vec2 u=fract(vec2(faultPosition.x-groundShift(faultPosition.z),faultPosition.z)/${CELL.toFixed(1)});
        vec2 edge=min(u,1.-u);
        float serr=.012*sin(faultPosition.z*8.+faultPosition.x*3.)+.011*cos(faultPosition.x*5.-faultPosition.z*2.);
        float joint=1.-smoothstep(.009,.040,min(edge.x,edge.y)+serr);
        float seam=abs(u.x-.53-.30*sin(u.y*4.+floor(faultPosition.x/${CELL.toFixed(1)}))-.04*sin(u.y*29.));
        float fissure=(1.-smoothstep(.002,.021,seam))*smoothstep(0.,.65,warningAmount);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.047,.031,.021),max(joint,fissure)*warningAmount*.94);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.47,.16),joint*ghostCoverage*.76);`,
        );
    });
  }
  return {
    side,
    half,
    coat,
    shell,
    slabMaterial,
    seabed: {
      uniforms,
      shader: lookup + `
        float seabedDrop(vec2 p) {
          float age=clamp(faultTime-failAt(p), 0., 3.);
          return 4.905*age*age;
        }`,
    },
    get plan() {
      return plan;
    },
    update(state) {
      const next = visibleGround(map, state);
      if (next && (next !== plan || next.revision !== revision)) {
        texture.image.data = next.fails;
        texture.needsUpdate = true;
        revision = next.revision;
      }
      plan = next;
      uniforms.faultTime.value = state.collapse?.t ?? -16;
    },
    dispose() {
      for (const m of coated.values()) m.dispose();
      for (const m of shells.values()) m.dispose();
      texture.dispose();
    },
  };
}

function arrays() {
  return {
    p: [],
    n: [],
    uv: [],
    color: [],
    mix: [],
    cell: [],
    neighbour: [],
    indices: [],
  };
}
function geometry(a) {
  const g = new T.BufferGeometry();
  for (const [name, arr, dim] of [
    ["position", a.p, 3],
    ["normal", a.n, 3],
    ["uv", a.uv, 2],
    ["color", a.color, 3],
    ["landMix", a.mix, 2],
    ["slabCenter", a.cell, 2],
    ["neighbour", a.neighbour, 2],
  ])
    if (arr.length)
      g.setAttribute(name, new T.Float32BufferAttribute(arr, dim));
  g.setIndex(a.indices);
  g.computeBoundingSphere();
  g.boundingSphere.radius += 6;
  return g;
}
export function fracturedLand(scene, map, maps, fault, topMaterial) {
  const rock = new T.MeshStandardMaterial({
    map: maps.faultRock,
    normalMap: maps.faultNormal,
    roughnessMap: maps.faultRough,
    normalScale: new T.Vector2(0.83, 0.83),
    vertexColors: true,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  fault.slabMaterial(topMaterial, false);
  fault.slabMaterial(rock, true);
  const groups = [],
    sub = 3,
    stride = sub + 1,
    interval = CELL / sub,
    span = fault.side * sub + 1,
    samples = new Array(span * span);
  function sample(i, j) {
    const id = j * span + i;
    if (samples[id]) return samples[id];
    const z = j * interval - fault.half * CELL,
      x = i * interval - fault.half * CELL + faultShift(z),
      y = map.groundHeight(x, z);
    const dx = map.groundHeight(x + 0.65, z) - map.groundHeight(x - 0.65, z),
      dz = map.groundHeight(x, z + 0.65) - map.groundHeight(x, z - 0.65);
    const inv = 1 / Math.hypot(dx, 1.3, dz),
      tint =
        0.85 +
        0.07 * Math.sin(x * 0.156 + z * 0.033) +
        0.042 * Math.cos(z * 0.29 - x * 0.11);
    return (samples[id] = {
      x,
      y,
      z,
      n: [-dx * inv, 1.3 * inv, -dz * inv],
      tint,
      mix: [
        Math.max(
          smooth(0.45, 0.97, Math.hypot(dx, dz) / 1.3),
          1 - smooth(0.3, 2.3, y),
        ),
        1 -
          smooth(
            1.1,
            2.8,
            map.pathDistance(x, z) + 0.25 * Math.sin(z * 0.85 + x * 0.31),
          ),
      ],
    });
  }
  const sides = [
    [0, 0, 1, 0, 0, -1],
    [sub, 0, 0, 1, 1, 0],
    [sub, sub, -1, 0, 0, 1],
    [0, sub, 0, -1, -1, 0],
  ];
  for (let row = 0; row < fault.side; row += 10)
    for (let col = 0; col < fault.side; col += 10) {
      const tops = arrays(),
        walls = arrays();
      for (let j = row; j < Math.min(row + 10, fault.side); j++)
        for (let i = col; i < Math.min(col + 10, fault.side); i++) {
          const cz = (j - fault.half + 0.5) * CELL,
            cx = (i - fault.half + 0.5) * CELL + faultShift(cz);
          if (map.groundHeight(cx, cz) < -5) continue;
          const start = tops.p.length / 3;
          for (let v = 0; v <= sub; v++)
            for (let u = 0; u <= sub; u++) {
              const s = sample(i * sub + u, j * sub + v);
              tops.p.push(s.x, s.y, s.z);
              tops.n.push(...s.n);
              tops.uv.push(s.x * 0.222, s.z * 0.222);
              tops.color.push(s.tint, s.tint + 0.018, s.tint - 0.006);
              tops.mix.push(...s.mix);
              tops.cell.push(cx, cz);
              tops.neighbour.push(cx, cz);
              if (u < sub && v < sub) {
                const k = start + v * stride + u;
                tops.indices.push(
                  k,
                  k + stride,
                  k + 1,
                  k + 1,
                  k + stride,
                  k + stride + 1,
                );
              }
            }
          for (const [u, v, du, dv, nx, nz] of sides) {
            const base = walls.p.length / 3;
            for (let q = 0; q <= sub; q++) {
              const s = sample(i * sub + u + du * q, j * sub + v + dv * q);
              for (const depth of [0, 1]) {
                const y = depth ? Math.min(s.y - 4.2, -2.3) : s.y;
                const x = s.x - depth * 0.17 * nx,
                  z = s.z - depth * 0.17 * nz;
                walls.p.push(x, y, z);
                walls.n.push(nx, 0.045, nz);
                walls.uv.push((nx ? z : x) * 0.34, y * 0.34);
                const tint = depth ? 0.59 : 0.99;
                walls.color.push(tint, tint, tint);
                walls.cell.push(cx, cz);
                walls.neighbour.push(
                  cx + nx * CELL + faultShift(cz + nz * CELL) - faultShift(cz),
                  cz + nz * CELL,
                );
              }
              if (q < sub) {
                const k = base + q * 2;
                walls.indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
              }
            }
          }
        }
      for (const [data, m] of [
        [tops, topMaterial],
        [walls, rock],
      ])
        if (data.indices.length) {
          const mesh = new T.Mesh(geometry(data), m);
          mesh.receiveShadow = true;
          scene.add(mesh);
          groups.push(mesh);
        }
    }
  return {
    dispose() {
      for (const m of groups) {
        scene.remove(m);
        m.geometry.dispose();
      }
      rock.dispose();
      topMaterial.dispose();
    },
  };
}
