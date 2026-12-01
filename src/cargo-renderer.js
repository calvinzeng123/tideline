// A single instanced mesh per surface shares geometry and textures across the five bodies.
export function cargoRenderer(scene, THREE) {
  const loader = new THREE.TextureLoader(),
    textures = [];
  const load = (name, srgb = false) => {
    const t = loader.load("/materials/cargo/" + name + ".webp");
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const timber = new THREE.MeshStandardMaterial({
    map: load("planks", true),
    normalMap: load("planks-normal"),
    roughnessMap: load("planks-rough"),
    roughness: 0.94,
    color: 0xceab80,
  });
  const strap = new THREE.MeshStandardMaterial({
    color: 0x474e4c,
    metalness: 0.68,
    roughness: 0.58,
  });
  const enamel = new THREE.MeshStandardMaterial({
    color: 0xa44b28,
    metalness: 0.48,
    roughness: 0.52,
  });
  const rim = new THREE.MeshStandardMaterial({
    color: 0x888f85,
    metalness: 0.72,
    roughness: 0.4,
  });
  const group = new THREE.Group();
  scene.add(group);
  const geometries = [];
  function batch(geometry, material, n) {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    geometries.push(geometry);
    return mesh;
  }
  const crate = batch(new THREE.BoxGeometry(1.16, 0.92, 1), timber, 5);
  const straps = batch(new THREE.BoxGeometry(0.059, 0.928, 1.011), strap, 10);
  const drum = batch(
    new THREE.CylinderGeometry(0.375, 0.375, 1.06, 18, 1),
    enamel,
    5,
  );
  const rings = batch(
    new THREE.CylinderGeometry(0.382, 0.382, 0.038, 18, 1),
    rim,
    20,
  );
  const parent = new THREE.Object3D(),
    offset = new THREE.Object3D(),
    matrix = new THREE.Matrix4();
  const positions = new Map(),
    position = new THREE.Vector3(),
    rotation = new THREE.Quaternion(),
    euler = new THREE.Euler();
  function write(mesh, x, y, z) {
    offset.position.set(x, y, z);
    offset.updateMatrix();
    matrix.multiplyMatrices(parent.matrix, offset.matrix);
    mesh.setMatrixAt(mesh.count++, matrix);
  }
  return {
    update(state, dt) {
      crate.count = straps.count = drum.count = rings.count = 0;
      const amount = 1 - Math.exp(-23 * Math.min(0.1, dt));
      for (const c of state.cargo || []) {
        position.set(c.x, c.y, c.z);
        rotation.setFromEuler(euler.set(c.rx || 0, c.ry || 0, c.rz || 0));
        let p = positions.get(c.id);
        if (!p) {
          p = { xyz: position.clone(), rot: rotation.clone() };
          positions.set(c.id, p);
        }
        if (p.xyz.distanceToSquared(position) > 7) p.xyz.copy(position);
        else p.xyz.lerp(position, amount);
        p.rot.slerp(rotation, amount);
        parent.position.copy(p.xyz);
        parent.quaternion.copy(p.rot);
        parent.updateMatrix();
        if (c.kind === "crate") {
          write(crate, 0, 0, 0);
          write(straps, -0.39, 0, 0);
          write(straps, 0.39, 0, 0);
        } else {
          write(drum, 0, 0, 0);
          for (const h of [-0.515, -0.22, 0.19, 0.515]) write(rings, 0, h, 0);
        }
      }
      for (const mesh of group.children) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(group);
      group.children.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
      [timber, strap, enamel, rim].forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      positions.clear();
    },
  };
}
