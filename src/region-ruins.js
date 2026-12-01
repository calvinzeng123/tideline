// Settled rubble stays below step height. Authoritative debris handles moving fragments and hits.
export function createRuins(T, root, map, M) {
  const itemById = new Map(map.props.map((p) => [p.id, p])),
    buildingById = new Map(map.buildings.map((b) => [b.id, b])),
    partById = new Map(map.parts.map((p) => [p.id, p]));
  const box = new T.BoxGeometry(1, 1, 1),
    stone = new T.DodecahedronGeometry(1, 0),
    stump = new T.CylinderGeometry(0.85, 1, 1, 8);
  const capacity = map.props.length * 5,
    dummy = new T.Object3D(),
    types = {};
  for (const [type, geometry, material] of [
    ["board", box, M.timber],
    ["metal", box, M.steel],
    ["stone", stone, M.rock],
    ["stump", stump, M.wood],
    ["slab", box, M.concrete],
  ]) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.name = "Settled debris";
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    root.add(mesh);
    types[type] = mesh;
  }
  let old = [];
  function add(kind, x, y, z, w, h, d, rx, ry, rz) {
    const m = types[kind],
      i = m.count++;
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(rx, ry, rz, "YXZ");
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  }
  function update(destroyed) {
    const ids = Object.keys(destroyed || {}).filter((id) => destroyed[id]);
    if (ids.length === old.length && ids.every((id, i) => id === old[i]))
      return;
    old = ids;
    for (const m of Object.values(types)) m.count = 0;
    for (const id of ids) {
      const part = partById.get(id);
      if (part) {
        // Retain a low remnant at the attachment. The matching full-sized panel follows server physics.
        const timber = part.material === "timber",
          m = timber ? "board" : "metal",
          x = part.x,
          z = part.z,
          y = map.groundHeight(x, z),
          r = part.rot;
        if (part.role === "support")
          add(
            timber ? "stump" : "metal",
            x,
            y + 0.14,
            z,
            part.width * 0.82,
            0.28,
            part.depth * 0.82,
            0.055,
            r,
            0.08,
          );
        else if (part.role === "wall") {
          add(m, x, y + 0.075, z, part.width * 0.48, 0.15, 0.19, 0, r, 0.012);
          add(
            "stone",
            x + 0.32,
            y + 0.085,
            z - 0.23,
            0.39,
            0.15,
            0.3,
            0.11,
            r + 0.78,
            0.06,
          );
        } else if (part.role === "roof" || part.role === "floor")
          add(
            m,
            x + part.width * 0.22,
            y + 0.072,
            z - part.depth * 0.14,
            Math.max(0.7, part.width * 0.18),
            0.13,
            part.depth * 0.11,
            0.02,
            r + 0.13,
            0.02,
          );
        continue;
      }
      const p = itemById.get(id);
      if (!p) continue;
      const b = buildingById.get(id),
        angle = p.rot || b?.rot || 0,
        y = map.groundHeight(p.x, p.z);
      if (b) {
        add(
          "slab",
          p.x,
          b.floor - 0.076,
          p.z,
          b.w + 0.12,
          0.19,
          b.d + 0.12,
          0,
          b.rot,
          0,
        );
      } else if (p.type === "tree") {
        const r = Math.max(0.13, p.r * 0.8);
        add("stump", p.x, y + 0.12, p.z, r, 0.24, r, 0, angle, 0.025);
        add(
          "board",
          p.x + Math.cos(angle) * 0.54,
          y + 0.08,
          p.z - Math.sin(angle) * 0.54,
          p.r * 4.1,
          0.11,
          p.r * 0.43,
          0.015,
          angle,
          -0.025,
        );
      } else {
        const isWood = [
            "fence",
            "civicTimber",
            "pallet",
            "logs",
            "woodpile",
            "crates",
            "hay",
            "rope",
            "stump",
          ].includes(p.type),
          isRock = p.type === "boulder" || p.type === "barrier";
        for (let i = 0; i < 3; i++) {
          const t = angle + i * 2.39,
            r = p.r * (0.19 + i * 0.089),
            x = p.x + Math.cos(t) * r,
            z = p.z + Math.sin(t) * r;
          add(
            isWood ? "board" : isRock ? "stone" : "metal",
            x,
            map.groundHeight(x, z) + 0.07,
            z,
            p.r * (0.43 + i * 0.08),
            0.12 + i * 0.018,
            p.r * (0.19 + i * 0.035),
            0.043 * i,
            t,
            0.032 * i,
          );
        }
      }
    }
    for (const m of Object.values(types)) m.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    for (const m of Object.values(types)) {
      root.remove(m);
      m.dispose();
    }
    box.dispose();
    stone.dispose();
    stump.dispose();
  }
  return { update, dispose };
}
