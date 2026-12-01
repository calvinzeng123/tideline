import * as T from "three";

// The dark tunnel a subway car races through: ribbed walls, cable runs, rails and
// lamps streaming past. The car is static; the tunnel scrolls at line speed.
export function createTunnelBackdrop(scene, Y = 12) {
  const group = new T.Group();
  group.name = "Subway tunnel";
  scene.add(group);
  const LENGTH = 240, R = 6.2, SPEED = 26;
  const wall = new T.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.95, side: T.BackSide });
  const tube = new T.Mesh(new T.CylinderGeometry(R, R, LENGTH, 28, 1, true), wall);
  tube.rotation.x = Math.PI / 2;
  tube.position.y = Y + 1.6;
  group.add(tube);
  const bed = new T.Mesh(new T.BoxGeometry(5.4, 0.3, LENGTH), new T.MeshStandardMaterial({ color: 0x1c1b19, roughness: 1 }));
  bed.position.y = Y - 1.35;
  group.add(bed);
  const steel = new T.MeshStandardMaterial({ color: 0x8b9096, metalness: 0.8, roughness: 0.35 });
  for (const x of [-0.75, 0.75]) {
    const rail = new T.Mesh(new T.BoxGeometry(0.09, 0.14, LENGTH), steel);
    rail.position.set(x, Y - 1.13, 0);
    group.add(rail);
  }
  // Streaming pieces: lamps, wall ribs and cable brackets, wrapped around the tunnel length.
  const lampMat = new T.MeshBasicMaterial({ color: 0xffe3a8, toneMapped: false });
  const ribMat = new T.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.9 });
  const movers = [];
  const SPACING = 12;
  for (let i = 0; i < LENGTH / SPACING; i++) {
    const z = -LENGTH / 2 + i * SPACING;
    const rib = new T.Mesh(new T.TorusGeometry(R - 0.05, 0.12, 4, 24, Math.PI * 1.3), ribMat);
    rib.rotation.z = -Math.PI * 0.15;
    rib.position.set(0, Y + 1.6, z);
    const lamps = [-1, 1].map((side) => {
      const lamp = new T.Mesh(new T.BoxGeometry(0.16, 0.12, 0.9), lampMat);
      lamp.position.set(side * (R - 0.6), Y + 2.4, z + 3);
      return lamp;
    });
    group.add(rib, ...lamps);
    movers.push(rib, ...lamps);
  }
  const glow = new T.PointLight(0xffd9a0, 0, 14, 1.8);
  group.add(glow);
  const base = movers.map((m) => m.position.z);
  return {
    update(time, pitch = 0, roll = 0, heave = 0) {
      const shift = (time * SPEED) % LENGTH;
      movers.forEach((m, i) => {
        let z = base[i] + shift;
        if (z > LENGTH / 2) z -= LENGTH;
        m.position.z = z;
      });
      // The nearest lamp sweeps a pool of light across the windows.
      const near = ((shift % SPACING) + SPACING) % SPACING - SPACING / 2;
      glow.position.set(R - 1.2, Y + 2.2, near);
      glow.intensity = 6 + 4 * Math.cos((near / SPACING) * Math.PI * 2);
      group.rotation.set(-pitch, 0, -roll);
      group.position.y = -heave;
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => { o.geometry?.dispose(); });
      for (const m of [wall, steel, lampMat, ribMat, bed.material]) m.dispose();
    },
  };
}
