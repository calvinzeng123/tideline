import * as T from "three";

// Sinkholes of a cycle round. While warned, a glowing crack ring traces the edge;
// once open, a dark mouth with a scorched lip sits on the ground it replaced.
const SEGMENTS = 44;

function jag(s, i) {
  const a = (i / SEGMENTS) * Math.PI * 2;
  return 1 + 0.08 * Math.sin(a * 5 + s.id) + 0.05 * Math.sin(a * 11 + s.id * 1.7);
}

// A ring between two radii that follows the terrain.
function ringGeometry(map, s, inner, outer, lift) {
  const positions = [],
    index = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2,
      k = jag(s, i);
    for (const r of [inner * k, outer * k]) {
      const x = s.x + Math.cos(a) * r,
        z = s.z + Math.sin(a) * r;
      positions.push(x, map.groundHeight(x, z) + lift, z);
    }
    if (i < SEGMENTS) {
      const j = i * 2;
      index.push(j, j + 2, j + 1, j + 1, j + 2, j + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
}

// A disc that follows the terrain (centre plus rings).
function discGeometry(map, s, radius, lift) {
  const positions = [s.x, map.groundHeight(s.x, s.z) + lift, s.z],
    index = [];
  const rings = 4;
  for (let ring = 1; ring <= rings; ring++)
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2,
        r = (radius * ring * jag(s, i)) / rings;
      const x = s.x + Math.cos(a) * r,
        z = s.z + Math.sin(a) * r;
      positions.push(x, map.groundHeight(x, z) + lift, z);
    }
  for (let i = 0; i < SEGMENTS; i++) index.push(0, 1 + ((i + 1) % SEGMENTS), 1 + i);
  for (let ring = 1; ring < rings; ring++)
    for (let i = 0; i < SEGMENTS; i++) {
      const a = 1 + (ring - 1) * SEGMENTS + i,
        b = 1 + (ring - 1) * SEGMENTS + ((i + 1) % SEGMENTS),
        c = a + SEGMENTS,
        d = b + SEGMENTS;
      index.push(a, b, c, b, d, c);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
}

export function createSinkholeView(scene, map) {
  const group = new T.Group();
  group.name = "Sinkholes";
  scene.add(group);
  const crack = new T.MeshBasicMaterial({ color: 0xffa23a, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: T.DoubleSide });
  const mouth = new T.MeshBasicMaterial({ color: 0x040506, polygonOffset: true, polygonOffsetFactor: -4, side: T.DoubleSide });
  const lip = new T.MeshStandardMaterial({ color: 0x2b211b, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, side: T.DoubleSide });
  const holes = new Map();

  function build(s) {
    const warn = new T.Mesh(ringGeometry(map, s, s.r * 0.86, s.r * 1.04, 0.05), crack);
    const pit = new T.Group();
    pit.add(new T.Mesh(discGeometry(map, s, s.r, 0.06), mouth));
    pit.add(new T.Mesh(ringGeometry(map, s, s.r * 0.97, s.r * 1.32, 0.045), lip));
    pit.visible = false;
    group.add(warn, pit);
    const entry = { warn, pit };
    holes.set(s.id, entry);
    return entry;
  }

  return {
    update(state, time) {
      const live = state.mapKind === "field" ? state.sinkholes ?? [] : [];
      const seen = new Set();
      for (const s of live) {
        seen.add(s.id);
        const entry = holes.get(s.id) ?? build(s);
        const open = state.elapsed >= s.at;
        entry.pit.visible = open;
        entry.warn.visible = !open;
        if (!open) crack.opacity = 0.45 + 0.4 * Math.abs(Math.sin(time * 7.5));
      }
      for (const [id, entry] of holes)
        if (!seen.has(id)) {
          group.remove(entry.warn, entry.pit);
          entry.warn.geometry.dispose();
          entry.pit.traverse((m) => m.geometry?.dispose());
          holes.delete(id);
        }
    },
    dispose() {
      for (const entry of holes.values()) {
        entry.warn.geometry.dispose();
        entry.pit.traverse((m) => m.geometry?.dispose());
      }
      holes.clear();
      scene.remove(group);
      crack.dispose();
      mouth.dispose();
      lip.dispose();
    },
  };
}
