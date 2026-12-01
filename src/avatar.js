import * as THREE from "three";
import {cabinHandlePoint} from "./cabin.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";

const vestColors = [null, 0x72c7ba, 0xeab13b, 0xcb5256];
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

function contactShadow() {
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
    state,
    removed = false,
    fall = 0,
    landing = 0,
    brace = 0;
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
        ["LeftLeg", 0.35, 0.36],
        ["RightLeg", 0.13, 0.58],
        ["LeftUpLeg", -0.2, -0.16],
        ["RightUpLeg", -0.04, -0.32],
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
      state = "idle";
      actions.idle.play();
      actions.idle.time = slot * 0.39;
      mixer.update(0);
      for (const { bone, original } of poseBones)
        original.copy(bone.quaternion);
    })
    .catch((error) => console.error("无法读取救援队员模型", error));

  function update(dt, player, speed) {
    if (!mixer) return;
    const down = player.alive === false;
    const airborne = player.grounded === false;
    const next =
      down || speed < 0.25 ? "idle" : speed > 5.0 ? "run" : "walk";
    if (state !== next) {
      actions[state].fadeOut(0.18);
      actions[next].reset().fadeIn(0.18).play();
      state = next;
    }
    if (state === "walk")
      actions.walk.timeScale = THREE.MathUtils.clamp(speed / 3.3, 0.72, 1.43);
    if (state === "run")
      actions.run.timeScale = THREE.MathUtils.clamp(speed / 5.5, 0.85, 1.22);
    // Restore the unmodified pose before the mixer advances. Constant animation tracks
    // may skip writes, so applying successive additive offsets would otherwise accumulate.
    for (const { bone, original } of poseBones) bone.quaternion.copy(original);
    for(const {joints} of hands) for(const {bone,original} of joints) bone.quaternion.copy(original);
    mixer.update(dt * (airborne ? .67 : 1));
    for(const {joints} of hands) for(const entry of joints) entry.original.copy(entry.bone.quaternion);
    const handle=player.holdPanel!=null && !down ? cabinHandlePoint(player.holdPanel) : null;
    brace=THREE.MathUtils.damp(brace,handle?1:0,14,dt);
    // Lower the body onto its back without rotating the collision capsule or the nameplate.
    fall = THREE.MathUtils.damp(fall, down ? 1 : 0, down ? 5.5 : 7, dt);
    landing = THREE.MathUtils.damp(landing, airborne && !down ? 1 : 0, 12, dt);
    const ascent = THREE.MathUtils.clamp((player.vy || 0) / 5.5, -1, 1);
    const tumble = airborne ? THREE.MathUtils.clamp(Math.hypot(player.driftX||0, player.driftZ||0)/22, 0, 1) : 0;
    body.rotation.set(-1.55 * fall + landing * (.09 + .12 * ascent - .42 * tumble), 0, .12 * fall + .22 * tumble);
    body.position.y = 0.19 * fall - 0.025 * landing - .075*brace;
    for (const { bone, downFlex, jumpFlex, original } of poseBones) {
      original.copy(bone.quaternion);
      adjustment.setFromAxisAngle(basis, downFlex * fall + jumpFlex * (landing * (.70 + .40 * ascent) + .62*brace));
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
