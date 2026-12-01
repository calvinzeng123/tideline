import * as T from "three";
import { billows } from "./coastal-weather.js";
import { CELL, failureAt, faultShift } from "./ground-collapse.js";
import { randomAt } from "./disasters.js";

export function groundEffects(scene, map, loader, maps) {
  const root = new T.Group();
  root.name = "Fracturing earth";
  scene.add(root);
  const dust = billows(root, loader, 140);
  const chips = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      map: maps.faultRock,
      color: 0x968368,
      roughness: 0.95,
    }),
    150,
  );
  chips.frustumCulled = false;
  chips.count = 0;
  root.add(chips);
  const pose = new T.Object3D();
  let last = -Infinity;
  return {
    update(state, plan, camera, low) {
      const collapse = state.collapse;
      root.visible = !!collapse && !!plan;
      if (!root.visible) return 0;
      if (collapse.t >= last && collapse.t - last < (low ? 0.072 : 0.04))
        return 0;
      last = collapse.t;
      chips.count = 0;
      dust.begin();
      const cellX = Math.floor(camera.x / CELL),
        cellZ = Math.floor(camera.z / CELL),
        reach = low ? 6 : 9;
      let shake = 0;
      for (let dz = -reach; dz <= reach; dz++)
        for (let dx = -reach; dx <= reach; dx++) {
          const i = cellX + dx,
            j = cellZ + dz,
            z = (j + 0.5) * CELL,
            x = (i + 0.5) * CELL + faultShift(z);
          const age = collapse.t - failureAt(plan, x, z);
          if (age < -0.5 || age > 2.3) continue;
          const y = map.groundHeight(x, z);
          if (y < 0.0) continue;
          const key = (j + plan.half) * plan.side + i + plan.half;
          const distance = Math.hypot(camera.x - x, camera.z - z, camera.y - y);
          if (age >= 0)
            shake = Math.max(shake, Math.exp(-distance / 11 - age * 4));
          const a = randomAt(map.seed, key * 13) * 6.283;
          const windX = (state.hazard?.windX || 0) * 0.035,
            windZ = (state.hazard?.windZ || 0) * 0.035;
          for (let n = 0; n < (low ? 2 : 4); n++) {
            const drift = Math.max(0, age + n * 0.073),
              theta = a + n * 2.39,
              b = randomAt(map.seed, key + n * 47);
            const lipX = x + Math.cos(theta) * 2.04,
              lipZ = z + Math.sin(theta) * 2.04,
              lipY = map.groundHeight(lipX, lipZ);
            const plume = (0.65 + drift * 2.1) * (1 + b * 0.67);
            dust.add(
              lipX + (windX + Math.cos(theta) * 0.56) * drift,
              lipY + 0.18 + drift * 0.67,
              lipZ + (windZ + Math.sin(theta) * 0.56) * drift,
              plume,
              plume * 0.83,
              b,
              age < 0
                ? 0.22 * (1 + age * 2)
                : 0.6 * Math.max(0, 1 - drift / 2.4),
              b > 0.58 ? 0xb2a18a : 0x857868,
            );
            if (age < 0 || age > 1.75 || chips.count >= 150) continue;
            const fall = age * (1 + b * 0.27);
            pose.position.set(
              lipX + Math.cos(theta) * fall,
              lipY + 0.17 + 1.9 * fall - 4.905 * fall * fall,
              lipZ + Math.sin(theta) * fall,
            );
            pose.rotation.set(a + fall * 2, theta + fall * 3, b * 2 - fall * 2);
            const s = 0.085 + 0.29 * b;
            pose.scale.set(s * 1.8, s * 0.72, s);
            pose.updateMatrix();
            chips.setMatrixAt(chips.count++, pose.matrix);
          }
        }
      dust.finish();
      chips.instanceMatrix.needsUpdate = true;
      return shake;
    },
    dispose() {
      dust.dispose();
      chips.geometry.dispose();
      chips.material.dispose();
      chips.dispose();
      scene.remove(root);
    },
  };
}
