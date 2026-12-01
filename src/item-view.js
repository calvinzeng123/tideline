import * as THREE from "three";
import { itemSound } from "./audio.js";

// Item visuals: traps on the ground, gear on characters, and one-off bursts.
export function createItemView(scene, map) {
  const group = new THREE.Group();
  group.name = "Items";
  scene.add(group);
  const mats = {
    banana: new THREE.MeshStandardMaterial({ color: 0xf2d33b, roughness: 0.6 }),
    glue: new THREE.MeshStandardMaterial({ color: 0x7be04f, roughness: 0.15, transparent: true, opacity: 0.72 }),
    smoke: new THREE.MeshLambertMaterial({ color: 0xd9dcde, transparent: true, opacity: 0.55, depthWrite: false }),
    shield: new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.22, depthWrite: false }),
    helmet: new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.4, metalness: 0.2 }),
    buoy: new THREE.MeshStandardMaterial({ color: 0xff5a2c, roughness: 0.5 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0x5ad1ff, side: THREE.DoubleSide, roughness: 0.7 }),
    ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
  const geo = {
    banana: new THREE.TorusGeometry(0.28, 0.07, 6, 12, Math.PI * 1.2),
    glue: new THREE.CircleGeometry(1, 28),
    puff: new THREE.SphereGeometry(1, 10, 8),
    shield: new THREE.SphereGeometry(1.15, 18, 14),
    helmet: new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    buoy: new THREE.TorusGeometry(0.38, 0.1, 8, 20),
    canopy: new THREE.CylinderGeometry(1.4, 1.4, 0.2, 18, 1, true, 0, Math.PI),
    ring: new THREE.RingGeometry(0.9, 1, 32),
  };
  const traps = new Map();
  const bursts = [];
  const seen = new Set();

  function trapMesh(t) {
    const holder = new THREE.Group();
    const ground = map.groundHeight?.(t.x, t.z) ?? t.y ?? 0;
    if (t.kind === "banana") {
      const m = new THREE.Mesh(geo.banana, mats.banana);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.06;
      holder.add(m);
    } else if (t.kind === "glue") {
      const m = new THREE.Mesh(geo.glue, mats.glue);
      m.rotation.x = -Math.PI / 2;
      m.scale.setScalar(t.r);
      m.position.y = 0.04;
      holder.add(m);
    } else {
      for (let i = 0; i < 9; i++) {
        const m = new THREE.Mesh(geo.puff, mats.smoke);
        const a = i * 2.39, d = (i % 3) * 1.6;
        m.position.set(Math.cos(a) * d, 1.2 + (i % 4) * 0.9, Math.sin(a) * d);
        m.scale.setScalar(1.6 + (i % 3) * 0.6);
        holder.add(m);
      }
    }
    holder.position.set(t.x, Math.max(ground, t.y ?? ground), t.z);
    group.add(holder);
    return holder;
  }

  function burst(e) {
    const holder = new THREE.Group();
    holder.position.set(e.x, e.y, e.z);
    const life = e.kind === "firework" ? 2.2 : 0.8;
    if (e.kind === "firework") {
      const count = 90, pos = new Float32Array(count * 3), dir = [];
      for (let i = 0; i < count; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        dir.push([Math.cos(a) * r, u, Math.sin(a) * r]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const color = new THREE.Color().setHSL(Math.random(), 0.9, 0.62);
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.35, transparent: true, depthWrite: false }));
      pts.position.y = 13;
      holder.add(pts);
      bursts.push({ holder, age: 0, life, update(age) {
        const reach = 7 * (1 - Math.exp(-age * 2.4));
        for (let i = 0; i < count; i++) pos.set([dir[i][0] * reach, dir[i][1] * reach - age * age * 1.2, dir[i][2] * reach], i * 3);
        g.attributes.position.needsUpdate = true;
        pts.material.opacity = Math.max(0, 1 - age / life);
      } });
    } else {
      const ring = new THREE.Mesh(geo.ring, mats.ring.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.3;
      ring.material.color.set(e.kind === "horn" ? 0xffe066 : e.kind === "boxing" ? 0xff7a5c : 0xbff7ff);
      holder.add(ring);
      bursts.push({ holder, age: 0, life, update(age) {
        ring.scale.setScalar(0.5 + age * (e.kind === "boxing" ? 6 : 9));
        ring.material.opacity = Math.max(0, 1 - age / life);
      } });
    }
    group.add(holder);
    if (["horn", "firework", "slip", "boxing", "grapple"].includes(e.kind)) itemSound(e.kind);
  }

  // Gear worn by a character, attached to its avatar root.
  function dress(avatar, p) {
    const gear = (avatar.gear ??= {});
    const want = {
      shield: p.shield,
      helmet: (p.effects?.helmet || 0) > 0,
      buoy: (p.effects?.lifebuoy || 0) > 0,
      canopy: (p.effects?.glider || 0) > 0 && p.grounded === false,
    };
    for (const [key, on] of Object.entries(want)) {
      if (on && !gear[key]) {
        const m = new THREE.Mesh(geo[key], mats[key]);
        if (key === "shield") m.position.y = 0.95;
        if (key === "helmet") m.position.y = 1.72;
        if (key === "buoy") { m.position.y = 1.0; m.rotation.x = Math.PI / 2; }
        if (key === "canopy") { m.position.y = 3.1; m.rotation.z = Math.PI / 2; m.rotation.y = Math.PI / 2; }
        avatar.root.add(m);
        gear[key] = m;
      } else if (!on && gear[key]) {
        avatar.root.remove(gear[key]);
        gear[key] = null;
      }
    }
    const scale = (p.effects?.giant || 0) > 0 ? 1.5 : (p.effects?.tiny || 0) > 0 ? 0.6 : 1;
    avatar.root.scale.setScalar(THREE.MathUtils.damp(avatar.root.scale.x, scale, 6, 1 / 60));
  }

  return {
    dress,
    update(state, dt) {
      const live = state.mapKind === "field" ? state.traps ?? [] : [];
      const ids = new Set(live.map((t) => t.id));
      for (const t of live) if (!traps.has(t.id)) traps.set(t.id, trapMesh(t));
      for (const [id, mesh] of traps) if (!ids.has(id)) { group.remove(mesh); traps.delete(id); }
      for (const e of state.itemEvents ?? []) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        if (seen.size > 200) seen.delete(seen.values().next().value);
        // Only fresh events: a late joiner should not replay old fireworks.
        if (e.phase === state.phase && Math.abs((state.elapsed ?? 0) - e.clock) < 1.5) burst(e);
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        b.update(b.age);
        if (b.age >= b.life) { group.remove(b.holder); bursts.splice(i, 1); }
      }
      for (const mesh of traps.values()) for (const c of mesh.children) if (c.geometry === geo.puff) c.rotation.y += dt * 0.2;
    },
    dispose() {
      scene.remove(group);
      for (const m of Object.values(mats)) m.dispose();
      for (const g of Object.values(geo)) g.dispose();
    },
  };
}
