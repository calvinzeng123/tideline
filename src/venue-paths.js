// Narrow strips follow the same height field as responders, including graded lots and the storm hill.
export function drawVenuePaths(T, root, map, M, fault) {
  const d = map.district;
  if (!d) return { dispose() {} };
  const batches = new Map(),
    surfaces = [];
  const ground = (x, z) => map.groundHeight(x, z);
  const withinSquare = (x, z) => {
    const q = map.localPoint(d, x, z);
    return (
      Math.abs(q.u) < d.w * 0.5 + 0.025 && Math.abs(q.v) < d.d * 0.5 + 0.025
    );
  };
  const paving = {
    shipyard: M.concrete, hillside: M.cobble,
    downtown: M.paving, oldtown: M.paving, tramway: M.paving,
    harbor: M.quay,
    farm: M.sand,
    quarry: M.gravel,
    freight: M.concrete,
    research: M.quay,
    gorge: M.quay,
    forest: M.gravel,
  }[map.id];
  const city = ["downtown","oldtown","tramway"].includes(map.id);
  const inTown = city || ["harbor", "research", "freight", "gorge"].includes(map.id);
  function strip(segment, m, lo, hi, raise, skip = 0.0) {
    if (!batches.has(m)) batches.set(m, { p: [], uv: [], index: [] });
    const out = batches.get(m),
      nx = segment.dz / segment.len,
      nz = -segment.dx / segment.len,
      steps = Math.ceil(segment.len / 0.84),
      width = hi - lo,
      slices = Math.max(1, Math.ceil(width / 1.3)),
      load = (t, side) => {
        const x = segment.a.x + t * segment.dx + nx * side,
          z = segment.a.z + t * segment.dz + nz * side;
        return { x, y: ground(x, z) + raise, z };
      };
    let prev = null,
      prevDistance = 0;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        center = load(t, (lo + hi) / 2),
        dst = t * segment.len;
      const slope =
        Math.hypot(
          ground(center.x + 0.7, center.z) - ground(center.x - 0.7, center.z),
          ground(center.x, center.z + 0.7) - ground(center.x, center.z - 0.7),
        ) / 1.4;
      const cover =
        withinSquare(center.x, center.z) ||
        map.buildingAt(center.x, center.z) ||
        center.y < 1.08 ||
        slope > 0.24;

      if (cover) {
        prev = null;
        continue;
      }
      const row = [];
      for (let i = 0; i <= slices; i++) {
        const side = lo + (width * i) / slices,
          pt = load(t, side);
        row.push(out.p.length / 3);
        out.p.push(pt.x, pt.y, pt.z);
        out.uv.push(pt.x * 0.26, pt.z * 0.26);
      }
      if (
        prev &&
        (!skip || Math.floor(((dst + prevDistance) * 0.5) / skip) % 2 === 0)
      ) {
        for (let i = 0; i < slices; i++)
          out.index.push(
            prev[i],
            row[i],
            prev[i + 1],
            prev[i + 1],
            row[i],
            row[i + 1],
          );
      }
      prev = row;
      prevDistance = dst;
    }
  }
  for (const r of map.roads) {
    if (!["walk", "civic"].includes(r.kind)) continue;
    const w = r.kind === "civic" ? r.width : r.width * 0.8;
    strip(r, city && r.kind === "civic" && map.id !== "oldtown" ? M.asphalt : paving, -w, w, 0.045);
    if (inTown && r.len > 5) {
      for (const side of [-1, 1]) {
        const v = side * (w - 0.12);
        strip(r, M.pale, v - 0.056, v + 0.056, 0.067);
      }
      if ((map.id === "freight" || (city && map.id !== "oldtown")) && r.kind === "civic")
        strip(r, M.yellow, -0.067, 0.067, 0.07, 2.0);
    }
  }
  for (const [material, o] of batches) {
    if (!o.index.length) continue;
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(o.p, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(o.uv, 2));
    geo.setIndex(o.index);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, fault?.coat(material) ?? material);
    mesh.name = "Public pedestrian routes";
    mesh.receiveShadow = true;
    root.add(mesh);
    surfaces.push(mesh);
  }
  return {
    dispose() {
      for (const mesh of surfaces) {
        root.remove(mesh);
        mesh.geometry.dispose();
      }
    },
  };
}
