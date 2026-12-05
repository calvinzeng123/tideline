import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { contactShadow } from "./avatar.js";
import { createRagdoll, ragdollDriver } from "./ragdoll.js";
import { cabinHandlePoint } from "./cabin.js";

// Quaternius base characters on the Universal Animation Library rig (same bone names),
// dressed in a painted jumpsuit. One shared download per file; every player clones it.
const ROOT = "/characters/heroes/";
const cache = new Map();
const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function asset(file) {
  if (!cache.has(file)) cache.set(file, loader().loadAsync(ROOT + file).catch((e) => { cache.delete(file); throw e; }));
  return cache.get(file);
}
const textures = new Map();
function texture(file) {
  if (!textures.has(file)) {
    const t = new THREE.TextureLoader().load(ROOT + file);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    textures.set(file, t);
  }
  return textures.get(file);
}

// Ground covered by one full cycle of each locomotion clip, and each clip's phase offset
// so the left foot plants at the same moment when clips are blended.
const GAITS = [
  { clip: "Walk_Loop", stride: 1.28, offset: 0 },
  { clip: "Jog_Fwd_Loop", stride: 2.6, offset: 0.95 },
  { clip: "Sprint_Loop", stride: 3.2, offset: 0.85 },
];

// Paint a jumpsuit, trim bands and boots onto the bare body in bind space.
function dress(mesh, skin) {
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const box = geo.boundingBox,
    pos = geo.attributes.position;
  const h = box.max.y - box.min.y,
    mid = (box.min.x + box.max.x) / 2;
  const suit = new Float32Array(pos.count),
    trim = new Float32Array(pos.count),
    boot = new Float32Array(pos.count);
  const s = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const y = (pos.getY(i) - box.min.y) / h,
      x = Math.abs(pos.getX(i) - mid) / h;
    // Neckline, cuffs (hands stay bare) and boot tops.
    const body = (1 - s(y, 0.805, 0.83)) * (1 - s(x, 0.36, 0.385));
    const boots = 1 - s(y, 0.085, 0.105);
    suit[i] = Math.max(body, boots);
    boot[i] = boots;
    // A belt and chest band in the trim colour.
    trim[i] = body * (Math.max(1 - Math.abs(y - 0.555) / 0.016, 0) + Math.max(1 - Math.abs(y - 0.705) / 0.012, 0) > 0.5 ? 1 : 0);
  }
  geo.setAttribute("suitMask", new THREE.BufferAttribute(suit, 1));
  geo.setAttribute("trimMask", new THREE.BufferAttribute(trim, 1));
  geo.setAttribute("bootMask", new THREE.BufferAttribute(boot, 1));
  const material = mesh.material.clone();
  if (skin.tone === "light") material.map = texture("skin-" + skin.body + "-light.webp");
  material.onBeforeCompile = (shader) => {
    shader.uniforms.suitColor = { value: new THREE.Color(skin.suit) };
    shader.uniforms.trimColor = { value: new THREE.Color(skin.trim) };
    shader.uniforms.bootColor = { value: new THREE.Color(skin.boots) };
    shader.vertexShader =
      "attribute float suitMask; attribute float trimMask; attribute float bootMask; varying vec3 dressMask;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ndressMask = vec3(suitMask, trimMask, bootMask);");
    shader.fragmentShader =
      "uniform vec3 suitColor, trimColor, bootColor; varying vec3 dressMask;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // Keep a little of the sculpted shading from the albedo so folds still read.
        float shade = .55 + .45 * clamp(dot(diffuseColor.rgb, vec3(.6, .3, .1)) * 1.7, 0., 1.);
        vec3 cloth = mix(suitColor, trimColor, dressMask.y);
        cloth = mix(cloth, bootColor, dressMask.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, cloth * shade, clamp(dressMask.x, 0., 1.));`,
      );
  };
  material.customProgramCacheKey = () => "hero-dress";
  mesh.material = material;
  return material;
}

// Bind a hairstyle (rigged to the head bone) to this body's skeleton by bone name.
function attachHair(model, hairScene, materials) {
  const bones = new Map();
  model.traverse((o) => o.isBone && bones.set(o.name, o));
  const hair = cloneSkeleton(hairScene);
  const meshes = [];
  hair.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  for (const mesh of meshes) {
    const mapped = mesh.skeleton.bones.map((b) => bones.get(b.name) ?? b);
    mesh.bind(new THREE.Skeleton(mapped, mesh.skeleton.boneInverses), mesh.bindMatrix);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.material = mesh.material.clone();
    materials.push(mesh.material);
    model.add(mesh);
  }
}

export function createHero(skin, slot = 0) {
  const root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  const shadow = contactShadow();
  const materials = [];
  let model, mixer, loops, once, removed = false;
  let gait = 0, phase = (slot * 0.29) % 1, lastYaw = null, turnRate = 0, acceleration = 0;
  let air = 0, swim = 0, wasAirborne = false, dead = false, brace = 0;
  // Both arms reach for a cabin grab rail while the player holds it (same as the rescuer rig).
  const hands = [];
  const target = new THREE.Vector3(), wrist = new THREE.Vector3(), localTarget = new THREE.Vector3();
  const aimRotation = new THREE.Quaternion(), identity = new THREE.Quaternion();
  function reachRail(handle, strength) {
    for (const { hand, joints, offset } of hands) {
      target.set(handle.x, handle.y, handle.z + offset);
      for (let pass = 0; pass < 2; pass++) {
        for (const { bone } of joints) {
          hand.getWorldPosition(wrist);
          bone.worldToLocal(wrist).normalize();
          bone.worldToLocal(localTarget.copy(target)).normalize();
          aimRotation.setFromUnitVectors(wrist, localTarget);
          bone.quaternion.multiply(aimRotation.slerp(identity, 1 - strength));
        }
      }
    }
  }

  const files = ["hero-" + skin.body + ".glb", "motions.glb", "hair-" + skin.hair + ".glb", ...(skin.extra ? ["hair-" + skin.extra + ".glb"] : [])];
  const ready = Promise.all(files.map(asset))
    .then(([bodyAsset, motions, ...hairs]) => {
      if (removed) return;
      model = cloneSkeleton(bodyAsset.scene);
      model.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;
        if (/Superhero|Retopology/.test(o.name) || /Superhero/.test(o.material?.name)) materials.push(dress(o, skin));
        else {
          o.material = o.material.clone();
          materials.push(o.material);
        }
      });
      for (const hair of hairs) attachHair(model, hair.scene, materials);
      body.add(model);
      for (const [side, offset] of [["l", -0.11], ["r", 0.11]]) {
        const hand = model.getObjectByName("hand_" + side);
        const bones = ["lowerarm_", "upperarm_"].map((key) => model.getObjectByName(key + side));
        if (hand && bones.every(Boolean)) hands.push({ hand, offset, joints: bones.map((bone) => ({ bone, original: bone.quaternion.clone() })) });
      }
      mixer = new THREE.AnimationMixer(model);
      const clip = (name) => motions.animations.find((a) => a.name === name);
      const action = (name, loop = true) => {
        const a = mixer.clipAction(clip(name));
        if (!loop) {
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
        }
        return a;
      };
      loops = {
        idle: action("Idle_Loop"),
        gaits: GAITS.map((g) => action(g.clip)),
        air: action("Jump_Loop"),
        swim: action("Swim_Fwd_Loop"),
        tread: action("Swim_Idle_Loop"),
      };
      once = { death: action("Death01", false), land: action("Jump_Land", false) };
      for (const a of [loops.idle, ...loops.gaits, loops.air, loops.swim, loops.tread]) {
        a.play();
        a.setEffectiveWeight(0);
      }
      for (const a of loops.gaits) a.timeScale = 0;
      loops.idle.setEffectiveWeight(1);
      loops.idle.time = slot * 0.41;
      mixer.update(0);
      ragdoll = createRagdoll(model, "hero");
    })
    .catch((error) => console.error("无法读取人物模型", error));

  const driver = ragdollDriver(root);
  let ragdoll = null;
  function update(dt, player, speed, context = {}) {
    if (!mixer) return;
    const M = THREE.MathUtils;
    const down = player.alive === false;
    if (driver.update(ragdoll, dt, down, context.support,
      () => { body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); shadow.visible = false; mixer.stopAllAction(); },
      () => { shadow.visible = true; dead = false; for (const a of [loops.idle, ...loops.gaits, loops.air, loops.swim, loops.tread]) { a.play(); } })) return;
    const airborne = player.grounded === false && !down;
    const inWater = !down && context.waterDepth > 1.05;
    const intent = Number.isFinite(player.intent) ? player.intent : speed;
    const wanted = down ? 0 : Math.min(speed, intent * 1.05);
    const before = gait;
    gait = M.damp(gait, wanted, wanted > gait ? 6.5 : 9, dt);
    acceleration = M.damp(acceleration, (gait - before) / Math.max(dt, 1e-4), 8, dt);

    // Knockdown: play the fall once, hold it, and let everything else fade.
    if (down && !dead) {
      dead = true;
      once.death.reset().setEffectiveWeight(1).fadeIn(0.15).play();
    } else if (!down && dead) {
      dead = false;
      once.death.fadeOut(0.2);
    }
    if (!airborne && wasAirborne && !down) once.land.reset().setEffectiveTimeScale(1.4).setEffectiveWeight(0.7).fadeIn(0.05).fadeOut(0.35).play();
    wasAirborne = airborne;

    air = M.damp(air, airborne && !inWater ? 1 : 0, 10, dt);
    swim = M.damp(swim, inWater ? 1 : 0, 6, dt);
    const ground = (1 - air) * (1 - swim) * (dead ? 0 : 1);
    const moving = M.smoothstep(gait, 0.15, 0.9);
    // Weights across walk → jog → sprint.
    const jog = M.smoothstep(gait, 1.6, 2.8), sprint = M.smoothstep(gait, 5.0, 5.9);
    const w = [moving * (1 - jog), moving * jog * (1 - sprint), moving * sprint];
    const stride = GAITS.reduce((sum, g, i) => sum + g.stride * w[i], 0) / Math.max(1e-4, w[0] + w[1] + w[2]) || GAITS[0].stride;
    if (!airborne) phase = (phase + (dt * gait) / stride) % 1;
    loops.idle.setEffectiveWeight((1 - moving) * ground);
    loops.gaits.forEach((a, i) => {
      a.setEffectiveWeight(w[i] * ground);
      a.time = ((phase + GAITS[i].offset) % 1) * a.getClip().duration;
    });
    loops.air.setEffectiveWeight(air * (dead ? 0 : 1));
    loops.swim.setEffectiveWeight(swim * moving * (dead ? 0 : 1));
    loops.tread.setEffectiveWeight(swim * (1 - moving) * (dead ? 0 : 1));
    // Constant tracks may skip writes: restore the arms before the mixer so the reach never accumulates.
    for (const { joints } of hands) for (const { bone, original } of joints) bone.quaternion.copy(original);
    mixer.update(dt);
    for (const { joints } of hands) for (const entry of joints) entry.original.copy(entry.bone.quaternion);
    const handle = player.holdPanel != null && !down ? cabinHandlePoint(player.holdPanel) : null;
    brace = M.damp(brace, handle ? 1 : 0, 14, dt);
    if (handle) reachRail(handle, brace);

    const yaw = root.rotation.y;
    if (lastYaw != null && dt > 0) {
      const delta = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      turnRate = M.damp(turnRate, delta / dt, 10, dt);
    }
    lastYaw = yaw;
    const roll = down ? 0 : M.clamp(-turnRate * gait * 0.03, -0.22, 0.22);
    const pitch = down || inWater ? 0 : M.clamp(acceleration * 0.025, -0.1, 0.1);
    body.rotation.set(pitch, 0, roll);
    // Swimmers ride lower in the water; their torso is level with the surface.
    body.position.y = M.damp(body.position.y, inWater ? -1.05 : 0, 6, dt);
    shadow.visible = !inWater;
    shadow.scale.set(down ? 1.6 : 1, down ? 1.9 : 1, 1);
  }

  function dispose() {
    removed = true;
    if (!model) return;
    body.remove(model);
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    for (const m of materials) m.dispose();
  }
  return { root, shadow, update, dispose, rigReady: ready };
}
