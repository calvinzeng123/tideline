import { failureAt } from "./ground-collapse.js";
import { cargoRenderer } from "./cargo-renderer.js";
import { getMap } from "./terrain.js";
import { hazardFor } from "./hazard-view.js";
import { fireHeatAt, fireSources, smokeDensityAt, hailCoverageAt, randomAt } from "./disasters.js";

const TAU = Math.PI * 2;
const noiseSource = `
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise2(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash2(i),hash2(i+vec2(1,0)),u.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1)),u.x),u.y);}
float turbulence(vec2 p){return .54*noise2(p)+.28*noise2(p*2.12+8.3)+.13*noise2(p*4.38+4.)+.05*noise2(p*8.47);}
`;

// Each instance is a camera-facing quad. Smoke and flame have separate depth and colour treatment.
function makePlumes(THREE, scene, capacity, fire = false) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry().copy(plane);
  plane.dispose();
  const coords = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  const sizes = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("centerPos", coords);
  geometry.setAttribute("plume", sizes);
  geometry.instanceCount = 0;
  const uniforms = {
    clock: { value: 0 },
    wind: { value: new THREE.Vector2() },
    smokeTint: { value: new THREE.Color(0x74685c) },
  };
  const atlas = fire
    ? new THREE.TextureLoader().load("/fx/brushfire.webp")
    : null;
  if (fire) uniforms.atlas = { value: atlas };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 centerPos; attribute vec4 plume;
      uniform vec2 wind; varying vec2 vUv; varying float id; varying float mass;
      void main(){
        vUv=uv; id=plume.z; mass=plume.w;
        vec3 base=centerPos+vec3(wind.x,0.,wind.y)*uv.y*plume.y*.065;
        vec4 mv=viewMatrix*vec4(base,1.);
        mv.x+=position.x*plume.x;mv.y+=uv.y*plume.y;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `uniform sampler2D atlas; uniform float clock; uniform vec3 smokeTint; varying vec2 vUv;varying float id; varying float mass;
      ${noiseSource}
      void main(){
        vec2 uv=vUv;float f=turbulence(vec2(uv.x*4.3+id*31.,uv.y*3.-clock*${fire ? "2.8" : "0.34"}+id*7.));
        ${
          fire
            ? `
          float variant=floor(fract(id*17.73)*4.);
          vec2 tile=vec2(mod(variant,2.),floor(variant*.5));
          vec2 p=uv;
          p.x+=(f-.48)*.12*(.25+uv.y);
          p.y+=.035*sin(clock*4.3+id*6.3+uv.x*5.)*uv.y;
          vec3 flame=texture2D(atlas,(tile+clamp(p,.001,.999))*.5).rgb;
          float val=max(flame.r,max(flame.g,flame.b));
          float a=smoothstep(.06,.87,val)*mass*smoothstep(0.,.04,uv.y);
          a*=smoothstep(0.,.045,uv.x)*smoothstep(0.,.045,1.-uv.x);
          if(a<.02)discard;
          vec3 col=pow(flame,vec3(1.28,1.65,2.1))*vec3(2.3,1.20,.80);
          gl_FragColor=vec4(col,a);
        `
            : `
          vec2 q=(uv-.5)*2.;
          float edge=1.-length(q*vec2(1.,.95))+(f-.54)*.7;
          float a=smoothstep(-.1,.58,edge)*(.22+f*.45)*mass;
          if(a<.012)discard;
          gl_FragColor=vec4(smokeTint*(.8+f*.65),a);
        `
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = fire ? 4 : 5;
  scene.add(mesh);
  return {
    uniforms,
    clear() {
      geometry.instanceCount = 0;
      mesh.visible = false;
    },
    add(x, y, z, w, h, phase, opacity) {
      const i = geometry.instanceCount;
      if (i >= capacity) return;
      coords.setXYZ(i, x, y, z);
      sizes.setXYZW(i, w, h, phase, opacity);
      geometry.instanceCount++;
    },
    commit(t, wx, wz) {
      mesh.visible = geometry.instanceCount > 0;
      coords.needsUpdate = true;
      sizes.needsUpdate = true;
      uniforms.clock.value = t;
      uniforms.wind.value.set(wx, wz);
    },
    dispose() {
      scene.remove(mesh);
      material.dispose();
      geometry.dispose();
      atlas?.dispose();
    },
  };
}

function hailCloud(THREE, scene) {
  const max = 740;
  const ice = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({
      color: 0xd2ecef,
      roughness: 0.21,
      metalness: 0.1,
      emissive: 0x97b5c9,
      emissiveIntensity: 0.18,
    }),
    max,
  );
  ice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ice.frustumCulled = false;
  ice.visible = false;
  scene.add(ice);
  const temp = new THREE.Object3D();
  const grid = Array.from({ length: max }, (_, i) => [
    randomAt(2148, i * 4),
    randomAt(2148, i * 4 + 1),
    randomAt(2148, i * 4 + 2),
    randomAt(2148, i * 4 + 3),
  ]);
  const mod = (a, n) => ((a % n) + n) % n;
  return {
    update(state, map, t, camera, low) {
      ice.visible =
        state.mapKind !== "safe" && state.disaster === "hail" &&
        ["impact", "warning"].includes(state.phase);
      if (!ice.visible) return;
      const h = state.hazard,
        r = h.hailRadius || 0.026,
        speed = h.hailSpeed || 25;
      const n = Math.min(
        max,
        Math.ceil((low ? 335 : 700) * Math.min(1, (h.hailFlux || 0) * 1.8)),
      );
      const view = new THREE.Vector3();
      camera.getWorldDirection(view);
      const cx = camera.position.x + view.x * 6,
        cz = camera.position.z + view.z * 6,
        span = 27;
      const sx = Math.floor(cx / span) * span,
        sz = Math.floor(cz / span) * span;
      let drawn = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c, k] = grid[i],
          travel = mod(t * speed + c * 19, 19);
        const x =
          cx +
          mod(sx + a * span + t * (h.windX || 0) - cx + span * 0.5, span) -
          span * 0.5;
        const z =
          cz +
          mod(sz + b * span + t * (h.windZ || 0) - cz + span * 0.5, span) -
          span * 0.5;
        if (k > hailCoverageAt(h,x,z)) continue;
        const ground = map.groundHeight(x, z);
        const roof = map.roofHeight(x,z,state.destroyed);
        const floor = roof ?? (map.buildingAt(x,z,state.destroyed) ? map.walkHeight(x,z,Number.MAX_SAFE_INTEGER,state.destroyed) : Math.max(ground,0));
        // Final segment represents one partially elastic impact with the ground or canopy.
        const y =
          travel < 16 ? 16 - travel : 0.85 * (1 - ((travel - 17.5) / 1.5) ** 2);
        temp.position.set(x, floor + 0.04 + y, z);
        const rad = r * (0.78 + k * 0.55);
        temp.scale.set(rad, rad * (travel < 16 ? 2.2 : 0.9), rad);
        temp.rotation.set(k * 4, 0.4 + c + t * 0.15, -(h.windX || 0) / speed);
        temp.updateMatrix();
        ice.setMatrixAt(drawn++, temp.matrix);
      }
      ice.count = drawn;
      ice.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(ice);
      ice.geometry.dispose();
      ice.material.dispose();
    },
  };
}

function lightningArc(THREE, scene) {
  const pillar = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  const core = new THREE.InstancedMesh(
    pillar,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.7, 3.1, 3.3) }),
    64,
  );
  const glow = new THREE.InstancedMesh(
    pillar,
    new THREE.MeshBasicMaterial({
      color: 0x9cafff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    64,
  );
  const flash = new THREE.PointLight(0xb8ccff, 0, 70, 1.3);
  const leaders = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xdccaff, transparent: true, depthWrite: false }),
  );
  const leaderPoints = new THREE.Float32BufferAttribute(new Float32Array(5 * 4 * 2 * 3), 3);
  leaders.geometry.setAttribute("position", leaderPoints);
  leaders.frustumCulled = false;
  scene.add(core, glow, flash, leaders);
  core.frustumCulled = glow.frustumCulled = false;
  let signature = "";
  const obj = new THREE.Object3D(),
    dir = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  return {
    update(state, map) {
      const s = state.hazard?.strike;
      const active =
        state.mapKind !== "safe" && state.disaster === "lightning" && state.phase === "impact" && s;
      core.visible = glow.visible = Boolean(
        active && s.time >= 0 && s.time < 0.35,
      );
      flash.intensity = 0;
      leaders.visible = Boolean(active && s.time < 0);
      if (!active) return;
      const y = map.roofHeight(s.x, s.z, state.destroyed) ?? map.groundHeight(s.x, s.z),
        key = state.seed + ":" + state.stage + ":" + s.id;
      if (key !== signature) {
        signature = key;
        let index = 0;
        function add(a, b, r) {
          dir.subVectors(b, a);
          const len = dir.length();
          obj.position.copy(a).lerp(b, 0.5);
          obj.quaternion.setFromUnitVectors(up, dir.normalize());
          obj.scale.set(r, len + 0.04, r);
          obj.updateMatrix();
          core.setMatrixAt(index, obj.matrix);
          obj.scale.set(r * 4.5, len + 0.06, r * 4.5);
          obj.updateMatrix();
          glow.setMatrixAt(index, obj.matrix);
          index++;
        }
        const seed = state.seed ^ Math.imul(s.id + 1, 99);
        // Short upward streamers identify the fixed strike point before the main channel connects.
        let point = 0;
        for (let branch = 0; branch < 5; branch++) {
          const angle = randomAt(seed, 300 + branch) * Math.PI * 2;
          const reach = .7 + randomAt(seed, 310 + branch) * 2.3;
          let x = s.x + Math.cos(angle) * reach, z = s.z + Math.sin(angle) * reach;
          let height = map.roofHeight(x, z, state.destroyed) ?? map.groundHeight(x, z);
          for (let segment = 1; segment <= 4; segment++) {
            leaderPoints.setXYZ(point++, x, height + .05, z);
            x -= Math.cos(angle) * reach * .13;
            z += (randomAt(seed, 330 + 5 * branch + segment) - .5) * .48 - Math.sin(angle) * reach * .13;
            height += .27 + randomAt(seed, 360 + 5 * branch + segment) * .45;
            leaderPoints.setXYZ(point++, x, height + .05, z);
          }
        }
        leaderPoints.needsUpdate = true;
        let last = new THREE.Vector3(s.x, y, s.z);
        for (let i = 1; i <= 16; i++) {
          const f = i / 16,
            spread = 0.5 + Math.sqrt(f) * 4;
          const v = new THREE.Vector3(
            s.x + f * 5 + (randomAt(seed, i) - 0.5) * spread,
            y + f * 48,
            s.z - f * 3 + (randomAt(seed, i + 47) - 0.5) * spread,
          );
          add(last, v, 0.1 + 0.035 * (1 - f));
          if (i % 4 === 1 && i > 2) {
            let arm = v;
            for (let j = 1; j <= 4; j++) {
              const w = new THREE.Vector3(
                arm.x + (randomAt(seed, i * 20 + j) - 0.38) * 4,
                arm.y - 1.4,
                arm.z + (randomAt(seed, i * 15 + j) - 0.3) * 4,
              );
              add(arm, w, 0.078 / j);
              arm = w;
            }
          }
          last = v;
        }
        core.count = glow.count = index;
        core.instanceMatrix.needsUpdate =
          glow.instanceMatrix.needsUpdate = true;
        flash.position.set(s.x, y + 4, s.z);
      }
      if (s.time < 0) {
        const charge = Math.max(0, 1 + s.time / 1.9);
        leaders.material.opacity = .4 + charge * .6;
        flash.intensity = 5 + 15 * charge;
      }
      if (core.visible)
        flash.intensity = matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 8
          : 90 * Math.exp(-s.time * 15);
    },
    dispose() {
      scene.remove(core, glow, flash, leaders);
      leaders.geometry.dispose();
      leaders.material.dispose();
      pillar.dispose();
      core.material.dispose();
      glow.material.dispose();
      flash.dispose();
    },
  };
}

export function createDisasterFX(scene, THREE, map) {
  const cargo = cargoRenderer(scene, THREE),
    hail = hailCloud(THREE, scene),
    lightning = lightningArc(THREE, scene);
  const fire = makePlumes(THREE, scene, 325, true),
    smoke = makePlumes(THREE, scene, 190);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let seed,
    lastUpdate = -1;
  let lastFuelSample="", fuelSites=[];
  const flammableProps=new Set(["tree","hay","woodpile","pallet","crates","fence","civicTimber"]);
  const propFuel=map.props.filter(p=>flammableProps.has(p.type));
  const timberWalls=(map.parts||[]).filter(p=>p.material==="timber"&&p.role==="wall");
  const houses=new Map(map.buildings.map(b=>[b.id,b]));
  function wildfire(state, h, t, low, ground) {
    const fireState=h.fire;
    if (!fireState) return;
    const signature=[state.seed,state.stage,state.phase,Math.floor(state.elapsed*4),Object.keys(state.destroyed||{}).length,low].join("/");
    if (signature!==lastFuelSample) {
      lastFuelSample=signature;
      const sites=[], seen=new Set(), spacing=low?2.65:1.85;
      for (const f of fireSources(fireState)) {
        const a=(f.length*.62+1)*1.13,b=f.spread*1.13;
        const cx=f.x+f.length*.43*f.dx,cz=f.z+f.length*.43*f.dz;
        const ex=Math.abs(f.dx*a)+Math.abs(f.dz*b),ez=Math.abs(f.dz*a)+Math.abs(f.dx*b);
        for(let j=Math.floor((cz-ez)/spacing);j<=Math.ceil((cz+ez)/spacing);j++)
          for(let i=Math.floor((cx-ex)/spacing);i<=Math.ceil((cx+ex)/spacing);i++) {
            const id=Math.imul(i,73856093)^Math.imul(j,19349663);
            if (seen.has(id)) continue;
            seen.add(id);
            const k=randomAt(seed,id), x=(i+.16+.68*k)*spacing, z=(j+.16+.68*randomAt(seed,id+3))*spacing;
            if(state.collapse && ground && failureAt(ground,x,z)<=state.collapse.t)continue;
            const heat=fireHeatAt(map,fireState,x,z,state.destroyed);
            if(heat<.08)continue;
            // Keep a dense moving flame front. Behind it, irregular pockets of fuel still burn.
            const edge=1-Math.min(1,Math.abs(heat-.43)/.43);
            const rank=.94*edge+randomAt(seed,id+5)*.92;
            sites.push({x,z,y:map.groundHeight(x,z)-.04,heat,k,rank,canopy:false});
          }
      }
      sites.sort((a,b)=>b.rank-a.rank);
      sites.length=Math.min(sites.length,low?119:266);
      const cap=low?15:37;
      let added=0;
      for(const prop of propFuel){
        if (state.destroyed?.[prop.id]) continue;
        const heat=fireHeatAt(map,fireState,prop.x,prop.z,state.destroyed,true);
        if(heat<.29) continue;
        sites.push({x:prop.x,z:prop.z,y:map.groundHeight(prop.x,prop.z)+Math.min(3.5,(prop.height||2)*.32),
          k:randomAt(seed,added+249),heat,canopy:true});
        if(++added>=cap)break;
      }
      let walls=0;
      for(const part of timberWalls){
        const strain=state.strain?.[part.id],house=houses.get(part.buildingId);
        if(!house||state.destroyed?.[part.buildingId]||state.destroyed?.[part.id])continue;
        const heat=fireHeatAt(map,fireState,part.x,part.z,state.destroyed,true);
        if(heat<.22 || (!strain && (part.level>0 || state.phase!=="impact")))continue;
        const dx=part.x-house.x,dz=part.z-house.z,dist=Math.max(.01,Math.hypot(dx,dz));
        // Warn at the foot of a heated timber facade; as it weakens flames climb the cladding.
        const lift=strain===2?.38:strain===1?.20:.04;
        sites.push({x:part.x+.31*dx/dist,z:part.z+.31*dz/dist,y:part.y-part.height*(.5-lift),
          heat:heat*(strain?1:.64),k:randomAt(seed,walls+512),canopy:strain===2});
        if(++walls>=(low?7:18))break;
      }
      fuelSites=sites;
    }
    smoke.uniforms.smokeTint.value.setHex(0x514941);
    const phase=state.phase==="impact"?1:.58;
    // The same downwind field that exposes players carries a visible, low band of smoke over paved streets.
    if (fireState.smokeReach) {
      const count = low ? 20 : 38;
      for (let i=0; i<count; i++) {
        const key = randomAt(seed, 681+i);
        const along = 85 * ((i/count + t*(h.windX*fireState.dx+h.windZ*fireState.dz)/85) % 1);
        if (along > fireState.smokeReach) continue;
        const spread = 3.2+.19*along;
        const cross = spread * (key-.5) * 1.6;
        const x = fireState.x + along*fireState.dx - cross*fireState.dz;
        const z = fireState.z + along*fireState.dz + cross*fireState.dx;
        const density = smokeDensityAt(fireState,x,z);
        if (density < .045 || map.protectedAt("wildfire",x,z,state.destroyed)) continue;
        const y = Math.max(0,map.groundHeight(x,z))+.3+.45*key;
        smoke.add(x,y,z,spread*1.9,3.8+spread*.46,key,Math.min(.88,density*1.22));
      }
    }
    for(let i=0;i<fuelSites.length;i++){
      const {x,z,y,k,heat,canopy}=fuelSites[i];
      const size=(canopy?3.6+k*2.8:1.85+k*1.85)*Math.sqrt(heat)*phase;
      fire.add(x,y,z,size*(.82+.13*k),size*(1.03+.23*Math.sin(t*2.4+k*13)),k,Math.min(.96,heat*1.8));
      if (canopy || i%3===0){
        const life=(t*.175+k)%1, lift=canopy?9:5.3;
        smoke.add(x+life*(h.windX||0),y+.66*size+life*lift,z+life*(h.windZ||0),
          size*(1.4+life*1.62),size*(1.36+life*1.5),k,.53*(1-.62*life));
      }
    }
  }
  function dust(state, t, low, plan) {
    smoke.uniforms.smokeTint.value.setHex(
      state.disaster === "landslide" ? 0xa88a6c : 0x9c9688,
    );
    const stones = state.debris || [];
    for (let i = 0; i < Math.min(stones.length, low ? 44 : 100); i++) {
      const b = stones[i],
        v = Math.hypot(b.vx, b.vy, b.vz);
      if(state.collapse && plan && failureAt(plan,b.x,b.z)<=state.collapse.t)continue;
      const ground = map.groundHeight(b.x, b.z);
      if (b.y - ground > b.radius + 1.9 || v < 1.3) continue;
      const drift = (t * 0.36 + (b.id % 31) / 31) % 1;
      const radius = b.radius * (2.6 + drift * 1.8);
      smoke.add(
        b.x - b.vx * 0.15 * drift,
        ground + 0.1 + drift * 0.42,
        b.z - b.vz * 0.15 * drift,
        radius * 1.8,
        radius * 1.2,
        b.id * 0.052,
        0.48,
      );
    }
  }
  return {
    update(state, dt, t, camera, low, ground) {
      if (!state || !Number.isFinite(state.seed)) return;
      if (seed !== state.seed || !map) {
        seed = state.seed;
        map ||= getMap(seed,state.mapKind);
        lastUpdate = -1;
      }
      cargo.update(state, dt);
      const compound = state.secondaryDisaster ? {...state,disaster:state.secondaryDisaster,hazard:state.secondaryHazard||{}} : null;
      hail.update(compound?.disaster==="hail"?compound:state, map,t,camera,low);
      lightning.update(compound?.disaster==="lightning"?compound:state,map);
      fire.uniforms.clock.value = smoke.uniforms.clock.value = reduced
        ? t * 0.5
        : t;
      if (t - lastUpdate < 0.045 && t >= lastUpdate) return;
      lastUpdate = t;
      fire.clear();
      smoke.clear();
      if (state.phase === "impact" || state.phase === "warning") {
        const brush=hazardFor(state,"wildfire");
        if (brush) wildfire(state,brush,t,low,ground);
        else lastFuelSample="";
        if (!brush && (hazardFor(state,"landslide") || hazardFor(state,"quake"))) dust(state, t, low, ground);
      }
      const h = hazardFor(state,"wildfire") || state.hazard || {};
      fire.commit(reduced ? t * 0.5 : t, h.windX || 0, h.windZ || 0);
      smoke.commit(t, h.windX || 0, h.windZ || 0);
    },
    dispose() {
      cargo.dispose();
      hail.dispose();
      lightning.dispose();
      fire.dispose();
      smoke.dispose();
    },
  };
}
