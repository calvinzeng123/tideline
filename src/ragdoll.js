import * as THREE from "three";
import { createRagdollBody, JOINTS, STICKS, JOINT_INDEX as J } from "./ragdoll-body.js";

// Bone names of each character rig for the ragdoll joints.
export const RIGS = {
  rescuer: {
    pelvis: "Hips", chest: "Spine02", head: "Head",
    shoulderL: "LeftArm", elbowL: "LeftForeArm", handL: "LeftHand",
    shoulderR: "RightArm", elbowR: "RightForeArm", handR: "RightHand",
    hipL: "LeftUpLeg", kneeL: "LeftLeg", footL: "LeftFoot",
    hipR: "RightUpLeg", kneeR: "RightLeg", footR: "RightFoot",
  },
  hero: {
    pelvis: "pelvis", chest: "spine_03", head: "Head",
    shoulderL: "upperarm_l", elbowL: "lowerarm_l", handL: "hand_l",
    shoulderR: "upperarm_r", elbowR: "lowerarm_r", handR: "hand_r",
    hipL: "thigh_l", kneeL: "calf_l", footL: "foot_l",
    hipR: "thigh_r", kneeR: "calf_r", footR: "foot_r",
  },
};

// Bones the ragdoll steers, parents first. A basis bone follows a frame (up + side);
// a limb bone points from one joint to the next.
const DRIVE = [
  { bone: "pelvis", basis: ["pelvis", "chest", "hipL", "hipR"] },
  { bone: "chest", basis: ["chest", "head", "shoulderL", "shoulderR"] },
  { bone: "shoulderL", dir: ["shoulderL", "elbowL"] },
  { bone: "elbowL", dir: ["elbowL", "handL"] },
  { bone: "shoulderR", dir: ["shoulderR", "elbowR"] },
  { bone: "elbowR", dir: ["elbowR", "handR"] },
  { bone: "hipL", dir: ["hipL", "kneeL"] },
  { bone: "kneeL", dir: ["kneeL", "footL"] },
  { bone: "hipR", dir: ["hipR", "kneeR"] },
  { bone: "kneeR", dir: ["kneeR", "footR"] },
];

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const point = { x: 0, y: 0, z: 0 };

function frame(at, [a, b, c, d], out) {
  const up = v1.set(at[J[b]].x - at[J[a]].x, at[J[b]].y - at[J[a]].y, at[J[b]].z - at[J[a]].z).normalize();
  const side = v2.set(at[J[d]].x - at[J[c]].x, at[J[d]].y - at[J[c]].y, at[J[d]].z - at[J[c]].z);
  side.addScaledVector(up, -side.dot(up)).normalize();
  const fwd = v3.crossVectors(side, up).normalize();
  return out.makeBasis(side, up, fwd);
}

export function createRagdoll(model, rigName) {
  const rig = RIGS[rigName];
  const bones = JOINTS.map((name) => model.getObjectByName(rig[name]));
  if (bones.some((b) => !b)) return null;
  const allBones = [];
  model.traverse((o) => o.isBone && allBones.push(o));
  let body = null, saved = null, plan = null;
  const joints = JOINTS.map(() => ({ x: 0, y: 0, z: 0 }));

  function readJoints() {
    for (let i = 0; i < JOINTS.length; i++) body.point(i, joints[i]);
    return joints;
  }

  return {
    get active() {
      return Boolean(body);
    },
    // velocity: the body's motion at the fall; shove: an extra push to the upper body.
    start(velocity, shove) {
      model.updateMatrixWorld(true);
      saved = allBones.map((b) => [b, b.position.clone(), b.quaternion.clone()]);
      const start = bones.map((b) => {
        b.getWorldPosition(v1);
        return { x: v1.x, y: v1.y, z: v1.z };
      });
      const points = start.map((p, i) => {
        const upper = i === J.chest || i === J.head || i === J.shoulderL || i === J.shoulderR;
        const k = upper ? 1 : i === J.pelvis || i === J.hipL || i === J.hipR ? 0.4 : 0.15;
        return { ...p, vx: velocity.x + shove.x * k, vy: velocity.y + shove.y * k, vz: velocity.z + shove.z * k };
      });
      plan = DRIVE.map((d) => {
        const bone = bones[J[d.bone]];
        const q0 = bone.getWorldQuaternion(new THREE.Quaternion());
        if (d.basis) return { d, bone, q0, m0: frame(start, d.basis, new THREE.Matrix4()) };
        const [a, b] = d.dir;
        const dir0 = new THREE.Vector3(start[J[b]].x - start[J[a]].x, start[J[b]].y - start[J[a]].y, start[J[b]].z - start[J[a]].z).normalize();
        return { d, bone, q0, dir0 };
      });
      body = createRagdollBody(points, STICKS, { damping: 0.993, friction: 0.6 });
    },
    stop() {
      if (saved) for (const [b, p, q] of saved) { b.position.copy(p); b.quaternion.copy(q); }
      body = saved = plan = null;
    },
    update(dt, support) {
      if (!body) return;
      body.step(dt, support);
      const at = readJoints();
      for (const { d, bone, q0, m0, dir0 } of plan) {
        let target;
        if (d.basis) {
          const now = frame(at, d.basis, m1);
          q1.setFromRotationMatrix(now);
          q2.setFromRotationMatrix(m0);
          target = q1.multiply(q2.invert()).multiply(q0);
        } else {
          const [a, b] = d.dir;
          v1.set(at[J[b]].x - at[J[a]].x, at[J[b]].y - at[J[a]].y, at[J[b]].z - at[J[a]].z).normalize();
          target = q1.setFromUnitVectors(dir0, v1).multiply(q0);
        }
        const parent = bone.parent;
        parent.updateWorldMatrix(true, false);
        parent.getWorldQuaternion(q2);
        bone.quaternion.copy(q2.invert().multiply(target));
        if (d.bone === "pelvis") {
          body.point(J.pelvis, point);
          bone.position.copy(parent.worldToLocal(v2.set(point.x, point.y, point.z)));
        }
        bone.updateMatrixWorld(true);
      }
    },
    // Where the body lies now (for the camera and the shadow).
    centre(out) {
      if (!body) return null;
      body.point(J.pelvis, point);
      return out.set(point.x, point.y, point.z);
    },
  };
}

// Per-avatar glue: tracks how the body was moving and starts the ragdoll on a knockout.
export function ragdollDriver(root) {
  const last = new THREE.Vector3(), velocity = new THREE.Vector3(), here = new THREE.Vector3();
  let primed = false;
  return {
    // Returns true while the ragdoll owns the skeleton this frame.
    update(ragdoll, dt, down, support, onStart, onStop) {
      root.getWorldPosition(here);
      if (primed && dt > 0) velocity.lerp(v1.subVectors(here, last).divideScalar(dt), Math.min(1, dt * 12));
      last.copy(here);
      primed = true;
      if (!ragdoll || !support) return false;
      if (down && !ragdoll.active) {
        const yaw = root.rotation.y;
        // Most knockouts throw the body back off its feet, with a little sideways twist.
        const side = Math.sin(yaw * 7.3 + here.x) * 0.9;
        const shove = { x: -Math.sin(yaw) * 2.6 + Math.cos(yaw) * side, y: 1.1, z: -Math.cos(yaw) * 2.6 - Math.sin(yaw) * side };
        const v = velocity.clone().clampLength(0, 12);
        ragdoll.start(v, shove);
        onStart?.();
      }
      if (ragdoll.active && !down) {
        ragdoll.stop();
        onStop?.();
        return false;
      }
      if (ragdoll.active) ragdoll.update(dt, support);
      return ragdoll.active;
    },
  };
}
