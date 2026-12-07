import * as THREE from "three";
import {cabinHandlePoint} from "./cabin.js";
import { createRagdoll, ragdollDriver } from "./ragdoll.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";

const vestColors = [null, 0x72c7ba, 0xeab13b, 0xcb5256];
// Ground distance covered by one full cycle of each clip (measured from the stance foot)
// and the run clip's offset so both clips plant the left foot at the same phase.
const WALK_STRIDE = 1.31,
  RUN_STRIDE = 2.77,
  RUN_PHASE_OFFSET = 0.045;
let rescuerAsset;

function stationaryMotion(walk) {
  // Average opposing support phases to get a relaxed stance on this specific rig.
  // Arm rotations and skin weights then remain continuous when the character starts walking.
  const tracks = walk.tracks.map((track) => {
    const times = [0, 1.4, 2.8];
    const sample = track.createInterpolant();
    const a = Array.from(sample.evaluate(walk.duration * 0.13));
    const b = Array.from(sample.evaluate(walk.duration * 0.63));
    if (track.name.endsWith(".quaternion")) {
      const rest = new THREE.Quaternion(...a).slerp(
        new THREE.Quaternion(...b),
        0.5,
      );
      const breath = rest.clone();
      const spine = track.name.startsWith("Spine.");
      const head = track.name.startsWith("Head.");
      if (spine || head) {
        breath.multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(spine ? -0.016 : 0.012, head ? 0.023 : 0, 0),
          ),
        );
      }
      return new THREE.QuaternionKeyframeTrack(track.name, times, [
        ...rest.toArray(),
        ...breath.toArray(),
        ...rest.toArray(),
      ]);
    }
    const rest = a.map((value, i) => (value + b[i]) * 0.5);
    const breath = rest.slice();
    // The GLB armature is in centimetres.
    if (track.name === "Hips.position") breath[1] += 0.37;
    return new THREE.VectorKeyframeTrack(track.name, times, [
      ...rest,
      ...breath,
      ...rest,
    ]);
  });
  return new THREE.AnimationClip("idle", 2.8, tracks);
}

function loadAsset() {
  if (!rescuerAsset) {
    rescuerAsset = new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync("/characters/rescuer.glb")
      .then((asset) => {
        for (const clip of asset.animations) {
          const hips = clip.tracks.find((t) => t.name === "Hips.position");
          if (!hips) continue;
          // Remove only net root travel. Preserve lateral hip sway and vertical lift.
          const v = hips.values,
            end = v.length - 3,
            duration = hips.times.at(-1);
          if (!duration) continue;
          const dx = v[end] - v[0],
            dz = v[end + 2] - v[2];
          for (let i = 0; i < hips.times.length; i++) {
            const t = hips.times[i] / duration;
            v[3 * i] -= t * dx;
            v[3 * i + 2] -= t * dz;
          }
        }
        // Mark the torso in bind space so orange skin, boots and belt details
        // retain their photographed albedo when a multiplayer vest is recolored.
        asset.scene.traverse((part) => {
          if (!part.isSkinnedMesh) return;
          const geo = part.geometry;
          geo.computeBoundingBox();
          const position = geo.attributes.position,
            box = geo.boundingBox;
          const h = box.max.y - box.min.y,
            middle = (box.min.x + box.max.x) / 2;
          const mask = new Uint8Array(position.count);
          for (let i = 0; i < position.count; i++) {
            const x = Math.abs(position.getX(i) - middle) / h;
            const y = (position.getY(i) - box.min.y) / h;
            const heightMask =
              THREE.MathUtils.smoothstep(y, 0.49, 0.53) *
              (1 - THREE.MathUtils.smoothstep(y, 0.805, 0.845));
            mask[i] = Math.round(
              255 *
                heightMask *
                (1 - THREE.MathUtils.smoothstep(x, 0.128, 0.151)),
            );
          }
          geo.setAttribute(
            "vestMask",
            new THREE.BufferAttribute(mask, 1, true),
          );
        });
        const walk = asset.animations.find((clip) => clip.name === "walk");
        asset.animations.push(stationaryMotion(walk));
        return asset;
      })
      .catch((error) => {
        rescuerAsset = undefined;
        throw error;
      });
  }
  return rescuerAsset;
}

export function contactShadow() {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.93, 0.71),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader:
        "varying vec2 coord; void main(){coord=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord; void main(){float a=1.-smoothstep(.04,.5,length(coord));gl_FragColor=vec4(.022,.032,.033,.36*a*a);}",
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

export function createRescuer(slot = 0) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shadow = contactShadow();
  let model,
    mixer,
    actions,
    removed = false,
    fall = 0,
    brace = 0,
    // Gait: smoothed ground speed, a shared step phase and blend weights.
    gait = 0,
    phase = (slot * 0.29) % 1,
    acceleration = 0,
    // Turning and posture.
    lastYaw = null,
    turnRate = 0,
    // Jump: airborne amount, takeoff kick and landing compression.
    air = 0,
    takeoff = 0,
    compress = 0,
    wasAirborne = false,
    lastVy = 0;
  const poseBones = [], hands = [];
  const target = new THREE.Vector3(), wrist = new THREE.Vector3(), localTarget = new THREE.Vector3();
  const aimRotation = new THREE.Quaternion(), identity = new THREE.Quaternion();
  function reachRail(handle,strength) {
    for(const {hand,joints,offset} of hands) {
      target.set(handle.x,handle.y,handle.z+offset);
      for(let pass=0;pass<2;pass++) {
        for(const {bone} of joints) {
          hand.getWorldPosition(wrist);
          bone.worldToLocal(wrist).normalize();
          bone.worldToLocal(localTarget.copy(target)).normalize();
          aimRotation.setFromUnitVectors(wrist,localTarget);
          bone.quaternion.multiply(aimRotation.slerp(identity,1-strength));
        }
      }
    }
  }
  const basis = new THREE.Vector3(1, 0, 0);
  const adjustment = new THREE.Quaternion();
  const materials = [],
    skeletons = new Set();
  const rigReady = loadAsset()
    .then((asset) => {
      if (removed) return;
      model = cloneSkeleton(asset.scene);
      body.add(model);
      model.traverse((part) => {
        if (!part.isSkinnedMesh) return;
        part.castShadow = true;
        part.frustumCulled = false;
        skeletons.add(part.skeleton);
        // Textures and vertex data are shared by every player; tint only the fabric albedo.
        part.material = part.material.clone();
        materials.push(part.material);
        const tint = vestColors[slot % vestColors.length];
        if (tint) {
          part.material.onBeforeCompile = (shader) => {
            shader.uniforms.vestColor = { value: new THREE.Color(tint) };
            shader.vertexShader =
              "attribute float vestMask; varying float vestRegion;\n" +
              shader.vertexShader.replace(
                "#include <begin_vertex>",
                "#include <begin_vertex>\nvestRegion = vestMask;",
              );
            shader.fragmentShader =
              "uniform vec3 vestColor; varying float vestRegion;\n" +
              shader.fragmentShader.replace(
                "#include <map_fragment>",
                `#include <map_fragment>
            vec3 clothBase = diffuseColor.rgb;
            float orange = smoothstep(.27,.55,clothBase.r) * (1.-smoothstep(.08,.20,clothBase.b / max(.03,clothBase.r))) * smoothstep(.05,.16,clothBase.g);
            diffuseColor.rgb = mix(clothBase, vestColor * (.20+.80*clothBase.r), orange * vestRegion * .88);`,
              );
          };
        }
      });
      for (const [name, downFlex, jumpFlex] of [
        // The jump tuck is the same on both sides: legs come up together, not split.
        ["LeftLeg", 0.35, 0.42],
        ["RightLeg", 0.13, 0.42],
        ["LeftUpLeg", -0.2, -0.22],
        ["RightUpLeg", -0.04, -0.22],
      ]) {
        const bone = model.getObjectByName(name);
        if (bone)
          poseBones.push({
            bone,
            downFlex,
            jumpFlex,
            original: bone.quaternion.clone(),
          });
      }
      for(const [side,offset] of [["Left",-.11],["Right",.11]]) {
        const hand=model.getObjectByName(side+"Hand");
        const bones=["ForeArm","Arm"].map(key=>model.getObjectByName(side+key));
        if(hand && bones.every(Boolean)) hands.push({hand,offset,joints:bones.map(bone=>({bone,original:bone.quaternion.clone()}))});
      }
      mixer = new THREE.AnimationMixer(model);
      actions = Object.fromEntries(
        asset.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
      );
      // All three clips run together; walk and run are posed from one step phase.
      for (const name of ["idle", "walk", "run"]) actions[name].play();
      actions.walk.timeScale = actions.run.timeScale = 0;
      actions.idle.time = slot * 0.39;
      actions.walk.setEffectiveWeight(0);
      actions.run.setEffectiveWeight(0);
      mixer.update(0);
      for (const { bone, original } of poseBones)
        original.copy(bone.quaternion);
      ragdoll = createRagdoll(model, "rescuer");
    })
    .catch((error) => console.error("无法读取救援队员模型", error));

  const driver = ragdollDriver(root);
  let ragdoll = null;
  function update(dt, player, speed, context = {}) {
    if (!mixer) return;
    const M = THREE.MathUtils;
    const down = player.alive === false;
    // A knockout hands the skeleton to the ragdoll until the responder is back on their feet.
    if (driver.update(ragdoll, dt, down, context.support,
      () => { body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); shadow.visible = false; },
      () => { shadow.visible = true; })) return;
    const airborne = player.grounded === false && !down;
    const vy = player.vy || 0;
    // Pace steps by the gait the player asks for: a gust or current alone never walks.
    const intent = Number.isFinite(player.intent) ? player.intent : speed;
    const wanted = down ? 0 : Math.min(speed, intent * 1.05);
    const before = gait;
    gait = M.damp(gait, wanted, wanted > gait ? 6.5 : 9, dt);
    acceleration = M.damp(acceleration, (gait - before) / Math.max(dt, 1e-4), 8, dt);
    air = M.damp(air, airborne ? 1 : 0, 11, dt);
    // In the air the stride is frozen, so fade it out: the legs gather under the body instead
    // of hanging split mid-step.
    const moving = M.smoothstep(gait, 0.15, 0.9) * (1 - 0.9 * air);
    const running = M.smoothstep(gait, 1.8, 3.2);
    const stride = M.lerp(WALK_STRIDE, RUN_STRIDE, running);
    if (!airborne) phase = (phase + (dt * gait) / stride) % 1;
    actions.idle.setEffectiveWeight(1 - moving);
    actions.walk.setEffectiveWeight(moving * (1 - running));
    actions.run.setEffectiveWeight(moving * running);
    actions.walk.time = phase * actions.walk.getClip().duration;
    actions.run.time = ((phase + RUN_PHASE_OFFSET) % 1) * actions.run.getClip().duration;

    // Restore the unmodified pose before the mixer advances. Constant animation tracks
    // may skip writes, so applying successive additive offsets would otherwise accumulate.
    for (const { bone, original } of poseBones) bone.quaternion.copy(original);
    for(const {joints} of hands) for(const {bone,original} of joints) bone.quaternion.copy(original);
    mixer.update(dt);
    for(const {joints} of hands) for(const entry of joints) entry.original.copy(entry.bone.quaternion);
    const handle=player.holdPanel!=null && !down ? cabinHandlePoint(player.holdPanel) : null;
    brace=M.damp(brace,handle?1:0,14,dt);
    fall = M.damp(fall, down ? 1 : 0, down ? 5.5 : 7, dt);

    // Jump phases: a straight-legged takeoff, a tuck that opens toward the ground, a landing squat.
    if (airborne && !wasAirborne && vy > 1.5) takeoff = 1;
    if (!airborne && wasAirborne) compress = Math.max(compress, M.clamp(-lastVy / 9, 0.25, 1));
    wasAirborne = airborne;
    lastVy = vy;
    takeoff = M.damp(takeoff, 0, 9, dt);
    compress = M.damp(compress, 0, 6.5, dt);
    const rising = M.clamp(vy / 5, 0, 1);
    const tuck = air * (0.45 + 0.55 * rising) * (1 - takeoff);

    // Lean into turns and with acceleration. The root yaw is eased by the caller.
    const yaw = root.rotation.y;
    if (lastYaw != null && dt > 0) {
      const delta = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      turnRate = M.damp(turnRate, delta / dt, 10, dt);
    }
    lastYaw = yaw;
    const roll = down ? 0 : M.clamp(-turnRate * gait * 0.032, -0.24, 0.24);
    const pitch = down ? 0 : M.clamp(acceleration * 0.03, -0.13, 0.13) + 0.07 * running * moving + 0.13 * compress;

    const tumble = airborne ? M.clamp(Math.hypot(player.driftX||0, player.driftZ||0)/22, 0, 1) : 0;
    body.rotation.set(-1.55 * fall + pitch - 0.42 * tumble * air, 0, 0.12 * fall + 0.22 * tumble + roll);
    body.position.y = 0.19 * fall - 0.13 * compress - .075*brace;
    // Leg flex: tuck in the air, squat on landing, straight at takeoff, braced on a rail.
    const legs = tuck * 1.25 + compress * 1.35 - takeoff * 0.35 + 0.62 * brace;
    for (const { bone, downFlex, jumpFlex, original } of poseBones) {
      original.copy(bone.quaternion);
      adjustment.setFromAxisAngle(basis, downFlex * fall + jumpFlex * legs);
      bone.quaternion.multiply(adjustment);
    }
    if(handle)reachRail(handle,brace);
    shadow.scale.set(1 + 0.4 * fall, 1 + 0.7 * fall, 1);
  }

  function dispose() {
    removed = true;
    if (!model) return;
    body.remove(model);
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    skeletons.forEach((skeleton) => skeleton.dispose());
    for (const material of materials) material.dispose();
  }

  return { root, shadow, update, dispose, rigReady };
}
