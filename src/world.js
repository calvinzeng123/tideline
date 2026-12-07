import { deckCrosswind, flightTime } from "./pressure.js";
import { createEvolvingView } from "./evolving-view.js";
import { CABIN_ID,SUBWAY_ID,isCabinRide,CABIN_LENGTH,CABIN_WIDTH,CABIN_Y,CABIN_PARTITIONS,PARTITION_GAP,PARTITION_DEPTH,cabinFloorAt,cabinPose,cabinWalkHeight } from "./cabin.js";
import {createCabinView} from "./cabin-view.js";
import { createFlightView } from "./flight-view.js";
import { flightFrame } from "./flight.js";
import { courseFrame, isCourse, courseLayout } from "./course.js";
import { createCourseView } from "./course-view.js";
import {quakeMotionAt} from "./storm-variants.js";
import { faultSurface } from "./fault-surface.js";
import { groundEffects } from "./ground-effects.js";
import { failureAt } from "./ground-collapse.js";
import * as THREE from "three";
import { createHorizon } from "./horizon.js";
import { moodFor } from "./moods.js";
import { createSinkholeView } from "./sinkhole-view.js";
import { createItemView } from "./item-view.js";
import { hazardFor } from "./hazard-view.js";
import { waterHeightAt, smokeDensityAt, wildfireExposureAt } from "./disasters.js";
import { createSubmergedView } from "./submerged.js";
import { createSea } from "./sea.js";
import { createCoastalWeather } from "./coastal-weather.js";
import { createDetailTextures } from "./detail-textures.js";
import { createRescuer } from "./avatar.js";
import { drawHero } from "./region-hero.js";
import { createRegionBatch } from "./region-batch.js";
import { lookoutPad } from "./lookout.js";
import { createHero } from "./heroes.js";
import { skinById, validSkin } from "./skins.js";
import { getMap, smooth } from "./terrain.js";
import { islandThemes } from "./island-themes.js";
import { createRegionArchitecture } from "./region-architecture.js";
import { impactBodies } from "./impact-bodies.js";
import { addRegionGround } from "./region-ground.js";
import { createOffshoreWorld } from "./offshore-world.js";
export { lookToOtherIsland } from "./offshore-world.js";
import { createFractureVisuals } from "./fracture-visuals.js";
import { createHarborRecords } from "./harbor-records.js";
import { createDisasterFX } from "./disaster-fx.js";

const TAU = Math.PI * 2;
const towerEnamels = {plaster:0xd4cbb7,brick:0xa8755f,concrete:0x99978c,timber:0x9c805e,siding:0xad8260,roof:0x47595a,sidingMetal:0xb9b8a5,ink:0x35454b,accent:0xd27c44,pale:0xddd7bf,steel:0x8e9b9a,dark:0x394147,wood:0x705840,grain:0xb29360,rock:0x967f6a,glass:0x647e82,red:0xae4d38,rust:0xad664a,blue:0x3d727b,yellow:0xe0ad56,light:0xffdfa6,wire:0x899490,pv:0x304954,foliage:0x344837,paving:0x9a958a,deckPlate:0x7f8784,cobble:0x8f8678,terrazzo:0xc7c0b2,asphalt:0x4d5052,quay:0x8b877d};

const matDir = "/materials/";
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function paintedCanvas(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function labelForPlayer(name) {
  const font = "600 32px sans-serif";
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = font;
  const glyphs = Array.from(name);
  let caption = name;
  while (glyphs.length && measure.measureText(caption).width > 224) {
    glyphs.pop();
    caption = glyphs.join("") + "…";
  }
  const width = Math.ceil(measure.measureText(caption).width) + 28;
  const height = 50;
  const map = paintedCanvas(width, height, (ctx, w, h) => {
    ctx.fillStyle = "rgba(15,28,32,.78)";
    ctx.beginPath();
    ctx.roundRect(1, 1, w - 2, h - 2, 9);
    ctx.fill();
    ctx.font = font;
    ctx.fillStyle = "#fff3db";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, w / 2, h / 2 + 1);
  });
  const material = new THREE.SpriteMaterial({
    map,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.userData.aspect = width / height;
  sprite.position.y = 2.2;
  return sprite;
}
function disposeTree(root) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    for (const mat of [o.material].flat()) {
      if (!mat) continue;
      materials.add(mat);
      for (const v of Object.values(mat)) if (v?.isTexture) textures.add(v);
      for (const u of Object.values(mat.uniforms || {}))
        if (u.value?.isTexture) textures.add(u.value);
    }
    if (o.isInstancedMesh) o.dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
function createActors(scene, camera, map, canvas) {
  const avatars = new Map();
  const desired = new THREE.Vector3(), camFocus = new THREE.Vector3(), look = new THREE.Vector3();
  const {SPAWN,groundHeight} = map;
  // Where a knocked-out player watches from: a fixed point far off the field, as if from
  // another island, framing the whole map 45 degrees down. Dragging circles it round the map.
  let field = null;
  function fieldFrame() {
    if (field) return field;
    if (map.course) {
      const L = courseLayout(map.id);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const b of L?.blocks ?? []) {
        if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1)) continue;
        x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1);
      }
      if (Number.isFinite(x0)) return (field = { x: (x0 + x1) / 2, y: L.floorY ?? 0, z: (z0 + z1) / 2, r: Math.max(12, Math.hypot(x1 - x0, z1 - z0) / 2) });
    }
    return (field = { x: 0, y: 0, z: 0, r: Math.max(12, map.radius || 40) });
  }
  const insideCabin = map.id === "cabin";
  const cameraProbe = new THREE.Vector3();
  const cabinCameraX=CABIN_WIDTH*.5-.48, cabinCameraZ=CABIN_LENGTH*.5-.43;
  function cabinCameraCeiling(x) {
    // In the aisle the boom can rise. Under the baggage bins it stays at eye level.
    return CABIN_Y+2.90-.95*THREE.MathUtils.smoothstep(Math.abs(x),1.15,1.72);
  }
  function attachedSkin(cabin,x,z) {
    const px=THREE.MathUtils.clamp(x,-CABIN_WIDTH*.5+.01,CABIN_WIDTH*.5-.01);
    const pz=THREE.MathUtils.clamp(z,-CABIN_LENGTH*.5+.01,CABIN_LENGTH*.5-.01);
    return Number.isFinite(cabinFloorAt(cabin,px,pz));
  }
  function sweepCabinCamera(cabin, end) {
    const samples=Math.max(1,Math.ceil(camFocus.distanceTo(end)/.12));
    for(let i=1;i<=samples;i++) {
      cameraProbe.lerpVectors(camFocus,end,i/samples);
      const {x,y,z}=cameraProbe;
      // Bulkheads block the boom too, except through their open aisle.
      const bulkhead=Math.abs(x)>PARTITION_GAP-.22 && CABIN_PARTITIONS.some(w=>Math.abs(z-w)<PARTITION_DEPTH/2+.3);
      if(attachedSkin(cabin,x,z) && (Math.abs(x)>cabinCameraX || Math.abs(z)>cabinCameraZ || bulkhead ||
        y>cabinCameraCeiling(x) || y<CABIN_Y+1.41)){
        end.lerp(camFocus,1-(i-1)/samples);
        break;
      }
    }
  }
  // The lookout tower: the safe island's landmark, its floors and rooms, on its own platform
  // off the field's edge. Knocked-out players walk it for real (they are on the safe island)
  // and are drawn here through the tower's frame, so the round plays out beyond its windows.
  let tower = null;
  // Field players are tiny from out here: a bright pin over each one keeps them readable.
  const pinMap = paintedCanvas(32, 44, (ctx, w) => {
    ctx.fillStyle = "#ffd23f";
    ctx.strokeStyle = "rgba(20,24,28,.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, 14, 11, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(w / 2, 41);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  const pinMaterial = new THREE.SpriteMaterial({ map: pinMap, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false });
  const towerPoint = new THREE.Vector3();
  function towerFor(seed) {
    if (tower?.seed === seed) return tower;
    if (tower) { scene.remove(tower.group); disposeTree(tower.group); tower = null; }
    const safe = getMap(seed, "safe"), pad = lookoutPad(safe);
    if (!pad || !safe.lookout) return null;
    const group = new THREE.Group(), inner = new THREE.Group();
    group.name = "Lookout tower";
    group.add(inner);
    const M = {}, fallback = new THREE.MeshLambertMaterial({ color: 0x8a8f86 });
    for (const [key, hex] of Object.entries(towerEnamels)) M[key] = new THREE.MeshLambertMaterial({ color: hex });
    M.sign = () => null;
    const materials = new Proxy(M, { get: (o, k) => (k in o ? o[k] : fallback) });
    const batch = createRegionBatch(THREE, inner);
    drawHero(batch, safe.landmark, materials, safe);
    batch.commit();
    // The lantern house standing on the roof: the one solid thing out on the gallery.
    const roofY = safe.landmark.floor + safe.landmark.h, box = new THREE.Box3(), piece = new THREE.Box3(), at = new THREE.Matrix4();
    for (const mesh of inner.children) {
      if (!mesh.isInstancedMesh) continue;
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, at);
        piece.copy(mesh.geometry.boundingBox).applyMatrix4(at);
        if (piece.min.y > roofY - 0.3 && piece.max.x - piece.min.x > 1.2 && piece.max.z - piece.min.z > 1.2) box.union(piece);
      }
    }
    // The platform: the ground round the tower as it really lies, with a cliff skirt under it.
    const rim = pad.r + 1;
    const top = new THREE.RingGeometry(0.01, rim, 40, 10);
    top.rotateX(-Math.PI / 2);
    const pos = top.attributes.position;
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + pad.x, z = pos.getZ(i) + pad.z, y = safe.groundHeight(x, z);
      pos.setXYZ(i, x, y, z);
      if (Math.hypot(x - pad.x, z - pad.z) > rim - 0.2) low = Math.min(low, y);
    }
    top.computeVertexNormals();
    const turf = new THREE.Mesh(top, new THREE.MeshLambertMaterial({ color: 0x6f8048 }));
    turf.receiveShadow = true;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(rim, rim * 0.45, 46, 40, 1, true),
      new THREE.MeshLambertMaterial({ color: 0x6b6152, flatShading: true }),
    );
    skirt.position.set(pad.x, low - 23 + 0.05, pad.z);
    inner.add(turf, skirt);
    inner.position.set(-pad.x, -pad.floor, -pad.z);
    // Set it off the field, gallery about as high as the far view was, facing the middle.
    const f = fieldFrame(), bearing = map.course ? 0.35 : 0.8;
    const out = f.r * 1.2 + 14 + pad.r;
    const x = f.x + Math.sin(bearing) * out, z = f.z + Math.cos(bearing) * out;
    const gallery = safe.lookout.y - pad.floor;
    const theta = Math.atan2(f.x - x, f.z - z) - (safe.lookout.yaw + Math.PI);
    group.position.set(x, f.y + out * 0.42 - gallery, z);
    group.rotation.y = theta;
    group.updateMatrixWorld(true);
    scene.add(group);
    return (tower = { seed, safe, group, inner, theta, batch, box });
  }
  let previousId = "";
  function update(step, state, view, players, gone, time, decorate) {
    const canvasW = canvas.clientWidth, canvasH = Math.max(1, canvas.clientHeight);
    // In the far view the knocked-out players walk the lookout tower; the field players stay put.
    const watchers = new Map();
    const lookout = view.overview && Number.isFinite(state.safeSeed) ? towerFor(state.safeSeed) : null;
    if (tower) tower.group.visible = !!lookout;
    if (lookout) lookout.batch.update(step, { doors: state.safeWorld?.doors || {} }, camera);
    if (lookout) {
      const onField = new Set(players.map((p) => p.id));
      const everyone = Array.isArray(state.players) ? state.players : Object.values(state.players || {});
      for (const p of everyone) {
        if (onField.has(p.id) || !(p.spectating || p.space === "safe")) continue;
        towerPoint.set(p.x, p.y, p.z).applyMatrix4(lookout.inner.matrixWorld);
        watchers.set(p.id, { ...p, x: towerPoint.x, y: towerPoint.y, z: towerPoint.z, yaw: (p.yaw ?? Math.PI) + lookout.theta, vy: 0, alive: true, holdPanel: null, intent: null, local: p });
      }
      players = [...players, ...watchers.values()];
    }
    const selfId = view.selfId || view.id || players[0]?.id;
    const self = players.find((p) => p.id === selfId) || players[0];
    const ids = new Set(players.map((p) => p.id));
    for (const [id, a] of avatars)
      if (!ids.has(id)) {
        scene.remove(a.root, a.shadow);
        a.dispose();
        disposeTree(a.root);
        disposeTree(a.shadow);
        avatars.delete(id);
      }
    // The water a swimmer is in: the tsunami, or a cycle round's rising sea.
    const water = hazardFor(state, "tsunami") || (state.phase === "impact" && state.hazard?.seaRise > 0 ? state.hazard : null);
    for (const p of players) {
      let a = avatars.get(p.id);
      const skinId = validSkin(p.skin);
      if (a && a.skinId !== skinId) {
        scene.remove(a.root, a.shadow);
        a.dispose();
        disposeTree(a.root);
        disposeTree(a.shadow);
        avatars.delete(p.id);
        a = null;
      }
      if (!a) {
        const skin = skinById[skinId];
        a = skin.kind === "hero" ? createHero(skin, p.slot || 0) : createRescuer(p.slot || 0);
        a.skinId = skinId;
        a.label = labelForPlayer(p.name || "队员");
        a.root.add(a.label);
        a.root.position.set(p.x, p.y, p.z);
        scene.add(a.root, a.shadow);
        avatars.set(p.id, a);
      }
      if (!a.pin) {
        a.pin = new THREE.Sprite(pinMaterial);
        a.pin.position.y = 3.1;
        a.pin.center.set(0.5, 0);
        a.pin.scale.set(0.024, 0.033, 1);
        a.pin.renderOrder = 5;
        a.root.add(a.pin);
      }
      a.pin.visible = !!view.overview && !watchers.has(p.id) && p.alive !== false;
      desired.set(p.x, p.y, p.z);
      // A predicted self is already smooth and current: follow it exactly.
      const alpha = p.predicted ? 1 : 1 - Math.exp(-step * (p.id === selfId ? 25 : 15));
      if (a.root.position.distanceToSquared(desired) > 9)
        a.root.position.copy(desired);
      else a.root.position.lerp(desired, alpha);
      const speed = Math.hypot(p.vx || 0, p.vz || 0),
        yaw = p.yaw ?? Math.PI;
      // Ease toward the heading with a capped turning speed so reversals swing round.
      const turn = Math.atan2(
        Math.sin(yaw - a.root.rotation.y),
        Math.cos(yaw - a.root.rotation.y),
      );
      const limit = 10.5 * step;
      a.root.rotation.y += Math.max(-limit, Math.min(limit, turn * Math.min(1, step * 11)));
      a.update(step, p, speed, {
        waterDepth: water && !watchers.has(p.id) ? waterHeightAt(water, p.x, p.z) - p.y : 0,
        // The floor under a ragdoll joint: none over a hole, a missing bay or open air.
        support: watchers.has(p.id) ? () => p.y : (x, z, y) => gone(x, z) ? -Infinity : insideCabin ? cabinWalkHeight(state.cabin, x, z, y) : map.walkHeight(x, z, y, state.destroyed),
      });
      decorate?.(a, p);
      a.label.visible = (view.overview ? p.id !== (view.viewerId ?? view.selfId) : p.id !== selfId) && !(view?.hideBotLabels && (p.isBot || p.name?.startsWith("BOT"))) && !(import.meta.env.MODE === "shots" && window.__hideLabels);
      if (a.label.visible) {
        const compact = canvasW <= 600 || canvasH <= 500;
        const aspect = a.label.userData.aspect;
        const pixels = Math.min(
          compact ? 18 : 23,
          (compact ? 85 : 115) / aspect,
        );
        const height =
          (2 * pixels) / (canvasH * camera.projectionMatrix.elements[5]);
        a.label.scale.set(height * aspect, height, 1);
      }
      a.root.visible = !(p.id === selfId && view.firstPerson);
      const {x,z}=a.root.position;
      if (watchers.has(p.id)) {
        a.shadow.visible = true;
        a.shadow.position.set(x, a.root.position.y + 0.025, z);
        continue;
      }
      const support = insideCabin ? cabinWalkHeight(state.cabin,x,z,p.y+.15) : map.walkHeight(x,z,p.y+.15,state.destroyed);
      a.shadow.visible = Number.isFinite(support) && !gone(a.root.position.x, a.root.position.z);
      a.shadow.position.set(
        a.root.position.x,
        (Number.isFinite(support) ? support : 0) + 0.025,
        a.root.position.z,
      );
    }
    const viewer = lookout && avatars.get(view.viewerId ?? view.selfId);
    if (lookout && viewer && watchers.has(view.viewerId ?? view.selfId)) {
      // Third person on the tower, turned through its frame; indoors the boom pulls in.
      const local = watchers.get(view.viewerId ?? view.selfId).local;
      const yaw = view.yaw || 0, pitch = Math.max(-1.0, Math.min(0.92, view.pitch || 0));
      const roof = lookout.safe.ceilingHeight(local.x, local.z, local.y, {});
      const indoors = roof !== null && roof !== undefined && local.y + 1.45 < roof;
      // Work the boom out in the island's own frame, where the tower's shape is known.
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const dist = indoors ? 1.6 : 7.5 * (view.watchZoom || 1), lift = indoors ? 0.25 : 1.6;
      const fy = local.y + 1.48;
      // Out on the roof the boom must not pass into the lantern house: swing it round to a
      // clear side and look over the shoulder, or failing that pull it in and lift it a little.
      const box = lookout.box, grown = 0.45;
      const blockedAt = (ex, ey, ez) => {
        if (indoors || box.isEmpty()) return 0;
        for (let i = 1; i <= 16; i++) {
          const k = i / 16, x = local.x + (ex - local.x) * k, y = fy + (ey - fy) * k, z = local.z + (ez - local.z) * k;
          if (x > box.min.x - grown && x < box.max.x + grown && z > box.min.z - grown && z < box.max.z + grown && y < box.max.y + grown) return k;
        }
        return 0;
      };
      let drop = 0;
      for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, null]) {
        const t = yaw + (turn ?? 0), bx = -Math.sin(t), bz = -Math.cos(t);
        desired.set(local.x - bx * dist * Math.cos(pitch), fy + lift - Math.sin(pitch) * dist, local.z - bz * dist * Math.cos(pitch));
        const hit = blockedAt(desired.x, desired.y, desired.z);
        if (!hit) break;
        if (turn === null) {
          const keep = Math.max(0.3, hit - 1 / 16);
          desired.set(local.x + (desired.x - local.x) * keep, fy + (desired.y - fy) * keep + 1.1, local.z + (desired.z - local.z) * keep);
          drop = 1.1;
        }
      }
      look.set(local.x + fx * 8.3, fy + (indoors ? 0.45 : -0.5) - drop + Math.sin(pitch) * 8.3, local.z + fz * 8.3);
      desired.applyMatrix4(lookout.inner.matrixWorld);
      look.applyMatrix4(lookout.inner.matrixWorld);
      camFocus.copy(viewer.root.position);
      camera.position.lerp(desired, previousId === "lookout" ? 1 - Math.exp(-step * 20) : 1);
      previousId = "lookout";
    } else if (view.overview) {
      overviewCamera(view);
      look.copy(camFocus);
      camera.position.lerp(desired, previousId === "overview" ? 1 - Math.exp(-step * 5) : 1);
      previousId = "overview";
    } else if (self) {
      const avatar = avatars.get(self.id),
        base = avatar.root.position,
        yaw = view.yaw || 0,
        pitch = Math.max(-1.0, Math.min(0.92, view.pitch || 0));
      const forwardX = -Math.sin(yaw),
        forwardZ = -Math.cos(yaw);
      camFocus.set(base.x, base.y + 1.48, base.z);
      if (view.firstPerson) {
        desired.copy(camFocus);
        desired.y += 0.13;
        look.set(
          desired.x + forwardX * Math.cos(pitch),
          desired.y + Math.sin(pitch),
          desired.z + forwardZ * Math.cos(pitch),
        );
      } else {
        const roof = gone(base.x, base.z)
          ? null
          : map.ceilingHeight(base.x, base.z, base.y, state.destroyed);
        const withinShelter = roof !== null && base.y + 1.45 < roof;
        const dist = insideCabin ? 2.55 : map.course ? 6.6 : map.id === "flight" ? 8.0 : withinShelter ? 1.35 : 5.75,
          offset = insideCabin ? .38 : withinShelter ? 0.26 : 0.63;
        desired.set(
          camFocus.x -
            forwardX * dist * Math.cos(pitch) +
            Math.cos(yaw) * offset,
          camFocus.y + (insideCabin ? .64 : map.id === "flight" ? 2.7 : withinShelter ? 0.23 : 1.07) - Math.sin(pitch) * dist,
          camFocus.z -
            forwardZ * dist * Math.cos(pitch) -
            Math.sin(yaw) * offset,
        );
        desired.y = Math.max(
          desired.y,
          gone(desired.x, desired.z) || gone(base.x, base.z)
            ? -Infinity
            : groundHeight(desired.x, desired.z) + 0.68,
        );
        // Shorten the boom against masonry along its complete swept segment.
        let safeFraction = 1;
        for (let i = 1; i <= 9; i++) {
          const f = i / 9,
            xx = camFocus.x + (desired.x - camFocus.x) * f,
            zz = camFocus.z + (desired.z - camFocus.z) * f;
          if (
            !gone(xx, zz) && map.nearbyObstacles(xx, zz, 1.3).some(o => {
              if (state.destroyed?.[o.propId] || state.destroyed?.[o.partId] || state.doors?.[o.doorId]) return false;
              if (Math.hypot(xx - o.x, zz - o.z) >= o.r + .14) return false;
              const aboveGround = camFocus.y + (desired.y - camFocus.y) * f - groundHeight(o.x, o.z);
              return o.bands
                ? o.bands.some(([lo, hi]) => aboveGround >= lo - .12 && aboveGround <= hi + .12)
                : aboveGround <= (o.height ?? 3.1) + .12;
            })
          ) {
            safeFraction = Math.max(0.03, (i - 1) / 9);
            break;
          }
        }
        desired.lerp(camFocus, 1 - safeFraction);
        look.set(
          camFocus.x + forwardX * 8.3,
          camFocus.y + (insideCabin ? -.38 : map.id === "flight" ? 0.05 : withinShelter ? .45 : 2.25) + Math.sin(pitch) * 8.3,
          camFocus.z + forwardZ * 8.3,
        );
      }
      if (insideCabin && base.y>=CABIN_Y-.22) {
        if(attachedSkin(state.cabin,camFocus.x,camFocus.z)) {
          camFocus.x=THREE.MathUtils.clamp(camFocus.x,-cabinCameraX,cabinCameraX);
          camFocus.z=THREE.MathUtils.clamp(camFocus.z,-cabinCameraZ,cabinCameraZ);
          camFocus.y=THREE.MathUtils.clamp(camFocus.y,CABIN_Y+1.41,cabinCameraCeiling(camFocus.x));
        }
        // Fit the endpoint first so the camera slides along the bin or wall at its full
        // usable distance. Sweep the whole boom as it can cross a surviving bay at a tear.
        if(view.firstPerson) look.sub(desired);
        if(attachedSkin(state.cabin,desired.x,desired.z)) {
          desired.x=THREE.MathUtils.clamp(desired.x,-cabinCameraX,cabinCameraX);
          desired.z=THREE.MathUtils.clamp(desired.z,-cabinCameraZ,cabinCameraZ);
          desired.y=THREE.MathUtils.clamp(desired.y,CABIN_Y+1.42,cabinCameraCeiling(desired.x)-.01);
        }
        sweepCabinCamera(state.cabin,desired);
        if(view.firstPerson) look.add(desired);
      }
      if (previousId !== self.id) camera.position.copy(desired);
      else
        camera.position.lerp(
          desired,
          1 - Math.exp(-step * (view.firstPerson ? 45 : 20)),
        );
      if (insideCabin) {
        // Camera smoothing on a turn can otherwise cut a corner that the target boom cleared.
        if(base.y>=CABIN_Y-.22) sweepCabinCamera(state.cabin,camera.position);
        if(camera.position.distanceToSquared(camFocus)<.70*.70) avatar.root.visible=false;
      }
      previousId = self.id;
    } else {
      const angle = 0.58 + 0.13 * Math.sin(time * 0.055);
      camera.position.set(
        40 * Math.sin(angle),
        20 + Math.sin(time * 0.12) * 0.6,
        49 * Math.cos(angle),
      );
      look.set(SPAWN.x,groundHeight(SPAWN.x,SPAWN.z)+1.4,SPAWN.z);
    }
    return self;
  }
  function dispose() {
    for (const avatar of avatars.values()) avatar.dispose();
    avatars.clear();
  }
  return {update,dispose,look};
}

export function createWorld(canvas, { quality = "auto", seed = 0, mapKind = "field", fractured = false, flight = null } = {}) {
  if (isCourse(flight)) return createCourseWorld(canvas, seed, quality, flight);
  if (flight) return createAirWorld(canvas, seed, quality, flight);
  const map = getMap(seed,mapKind),
    theme = islandThemes[map.region ?? map.id];
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const mood = moodFor(map.seed, map.mapKind);
  renderer.toneMappingExposure = theme.exposure * mood.exposure;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(63, 1, 0.105, 1200);
  scene.fog = new THREE.FogExp2(theme.fog, theme.density);
  scene.background = new THREE.Color(0x94a9b0);
  const loading = new THREE.LoadingManager();
  const baseReady = new Promise((resolve) => {
    loading.onLoad = resolve;
  });
  const loader = new THREE.TextureLoader(loading),
    loaded = new Set();
  const tex = (name, linear = false) => {
    const t = loader.load(matDir + name + ".webp");
    if (!linear) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    loaded.add(t);
    return t;
  };
  const maps = {
    rock: tex(theme.rock),
    moor: tex(theme.bed),
    shingle: tex("shingle"),
    normal: tex(theme.rockNormal, true),
    rough: tex(theme.rough, true),
    bedNormal: theme.bedNormal ? tex(theme.bedNormal, true) : null,
    bedRough: theme.bedRough ? tex(theme.bedRough, true) : null,
    pines: [0, 1, 2].map((i) => tex("shorepine" + i)),
    grass: [0, 1].map((i) => tex("tussock" + i)),
  };
  const channels = [
    ["moor", theme.bed],
    ["rock", theme.rock],
    ["normal", theme.rockNormal],
    ["shingle", "shingle"],
  ];
  if (theme.bedNormal)
    channels.push(
      ["bedNormal", theme.bedNormal],
      ["rough", theme.rough],
      ["bedRough", theme.bedRough],
    );
  function masonryScan(key) {
    const base = "regions/" + key;
    for (const [suffix, fileSuffix, bedKey] of [["", "", "moor"], ["Normal", "-normal", "bedNormal"], ["Rough", "-rough", "bedRough"]]) {
      const channel = key + suffix, file = base + fileSuffix;
      if (theme.bed === base) maps[channel] = maps[bedKey];
      else {
        maps[channel] = tex(file, Boolean(suffix));
        channels.push([channel, file]);
      }
    }
  }
  if (map.id === "quarry" || map.buildings.some(b => b.style === "brick")) masonryScan("brick");
  if (map.id !== "safe") masonryScan("concrete");
  const urban = ["downtown","oldtown","tramway"].includes(map.id);
  if (urban || map.id === "harbor" || map.id === "freight") masonryScan("quay");
  if (urban) masonryScan("paving");
  if (map.id === "downtown") masonryScan("terrazzo");
  if (map.id === "shipyard") {
    masonryScan("deckPlate");
    maps.deckPlateMetal = tex("regions/deckPlate-metal", true);
    channels.push(["deckPlateMetal", "regions/deckPlate-metal"]);
  }
  if (map.id === "hillside") masonryScan("cobble");
  Object.assign(maps,{
    wall:tex("lighthouse-plaster"),wallNormal:tex("lighthouse-plaster-normal",true),
    roof:tex("station-roof"),roofNormal:tex("station-roof-normal",true),roofRough:tex("station-roof-rough",true),
    timber:tex("cargo/planks"),timberNormal:tex("cargo/planks-normal",true)
  });
  const fault = fractured ? faultSurface(map) : null;
  if (fault) {
    for (const [key, file, linear] of [
      ["faultRock", "fault-rock", false],
      ["faultNormal", "fault-rock-normal", true],
      ["faultRough", "fault-rock-rough", true],
    ]) {
      maps[key] = tex("regions/" + file, linear);
      channels.push([key, "regions/" + file]);
    }
  }
  const detail = createDetailTextures(maps, baseReady, channels);
  let disposed = false;
  const horizon=createHorizon(scene,map,loader,mood);
  const hemi = new THREE.HemisphereLight(theme.hemi, theme.soil, 1.65);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sun, 2.06);
  sun.position.set(...theme.sunPos);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -46,
    right: 46,
    top: 49,
    bottom: -49,
    near: 0.1,
    far: 160,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.075;
  sun.shadow.bias = -0.0003;
  scene.add(sun, sun.target);
  const terrain = addRegionGround(scene, map, maps, theme, fault);
  const architecture = createRegionArchitecture(scene, THREE, map, maps, fault);
  const sinkholes = createSinkholeView(scene, map);
  const groundFX = fault && groundEffects(scene, map, loader, maps);
  const renderPartById=new Map(map.parts.map(p=>[p.id,p]));
  const water = createSea(scene,map,theme,loader,horizon,fault);
  const submerged=createSubmergedView(scene);
  const weather = createCoastalWeather(scene,loader,map,maps);
  const fx = createDisasterFX(scene,THREE,map);
  const fractures=createFractureVisuals(scene,map);
  const offshore=createOffshoreWorld(scene,map,loader);
  const records=mapKind==="safe"?createHarborRecords(scene,map):null;
  const sunlight=new THREE.Vector3(),skyAir=new THREE.Color();
  const lightAnchor=new THREE.Vector3(),fogColor=new THREE.Color();
  const regionalSun=new THREE.Color(theme.sun);
  if (mood.sun != null) regionalSun.lerp(new THREE.Color(mood.sun), 0.8);
  const indoorLight=new THREE.PointLight(0xffdeae,0,12,2);
  scene.add(indoorLight);
  let skyBlend=0,lastShadow=-1,roll=0;

  const actors = createActors(scene,camera,map,canvas), bodies = impactBodies(scene,maps,theme);
  const items = createItemView(scene, map);
  const camFocus = new THREE.Vector3(), look = actors.look;
  const evolving = createEvolvingView(scene,map);
  let time = 0,
    low = false,
    autoRatio = 1.5,
    canvasW = 0,
    canvasH = 0,
    lagging = 0;
  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth),
      height = Math.max(1, canvas.clientHeight || window.innerHeight);
    const cap = quality === "auto" ? autoRatio : low ? 1 : 1.85;
    const ratio = Math.min(window.devicePixelRatio || 1, cap);
    if (
      width === canvasW &&
      height === canvasH &&
      renderer.getPixelRatio() === ratio
    )
      return;
    canvasW = width;
    canvasH = height;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  function setQuality(mode = "auto") {
    detail.setQuality(mode);
    quality = mode;
    low =
      mode === "low" ||
      (mode === "auto" && matchMedia("(pointer: coarse)").matches);
    autoRatio = low ? 1 : 1.45;
    lagging = 0;
    renderer.shadowMap.enabled = true;
    sun.shadow.mapSize.set(low?768:1536,low?768:1536);
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  setQuality(quality);
  function update(dt, state = {}, view = {}) {
    if (disposed) return;
    const step = Math.min(0.12, Math.max(0, dt || 0));
    time += step;
    resize();
    if (quality === "auto" && dt > 0.04 && dt < 0.25) lagging += dt;
    else lagging = Math.max(0, lagging - step * 0.5);
    if (lagging > 2.8 && autoRatio > 0.78) {
      autoRatio = Math.max(0.76, autoRatio - 0.18);
      lagging = 0;
      resize();
    }
    const allPlayers=Array.isArray(state.players)?state.players:Object.values(state.players||{});
    const classic=state.mode==="classic",simKind=state.mapKind||mapKind;
    records?.update(allPlayers);
    const belongs=(p,kind)=>p.space?p.space===kind:simKind===kind&&!p.spectating;
    const players=allPlayers.filter(p=>classic?belongs(p,mapKind):!p.spectating);
    const homeState={...(state.safeWorld||{}),mapKind:"safe",seed:state.safeSeed??seed,phase:"lobby",disaster:null,secondaryDisaster:null,hazard:{},debris:state.safeWorld?.debris||[],cargo:state.safeWorld?.cargo||[],doors:state.safeWorld?.doors||{},destroyed:state.safeWorld?.destroyed||{},objective:null};
    let distant=null;
    if(classic&&simKind==="field"&&Number.isFinite(state.safeSeed)){
      if(mapKind==="safe"){
        distant={...state,players:allPlayers.filter(p=>belongs(p,"field"))};
        state=homeState;
      }else distant={...homeState,players:allPlayers.filter(p=>belongs(p,"safe"))};
    }
    offshore.update(distant,time,low);
    fault?.update(state);
    const gone = (x, z) =>
      state.collapse && failureAt(fault?.plan, x, z) <= state.collapse.t;
    const self = actors.update(step,state,view,players,gone,time,items.dress);
    items.update(state, step);
    const hazard = state.hazard || {},
      strength = hazard.intensity || 0;
    if (
      hazardFor(state,"quake")?.quake &&
      state.phase === "impact" &&
      !view.reducedMotion && !view.overview
    ) {
      const field=hazardFor(state,"quake");
      const envelope=field.quake.aftershock ? quakeMotionAt(field.quake,state.elapsed,camera.position.x,camera.position.z).level : 1;
      const shake = Math.min(0.15, 0.11 * field.intensity * envelope);
      camera.position.x += Math.sin(time * 33) * shake;
      camera.position.y += Math.sin(time * 27) * shake * 0.7;
    }
    const bedShock =
      groundFX?.update(state, fault.plan, camera.position, low) || 0;
    // The lookout tower stands clear of the quake: a spectator there watches without the shake.
    const steady = view.reducedMotion || view.overview;
    let structuralShock = steady ? 0 : bedShock * 0.85;
    if(!steady&&state.phase==="impact"){
      for(const hit of state.fractures||[]){
        const age=state.elapsed-hit.at;
        if(age<0||age>.63||!(hit.stage==="break"||hit.stage==="drop"))continue;
        const distance=camera.position.distanceTo(camFocus.set(hit.x,hit.y,hit.z));
        structuralShock=Math.max(structuralShock,Math.exp(-distance/14-age*7));
      }
      if(structuralShock>.01){
        camera.position.y+=structuralShock*Math.sin(time*33)*.22;
        camera.position.x+=structuralShock*Math.sin(time*24)*.11;
      }
    }
    camera.lookAt(look);
    roll=THREE.MathUtils.damp(roll,steady?0:structuralShock*Math.sin(time*28)*.026,10,step);
    camera.rotateZ(roll);
    terrain.update(camera,low,state);
    sinkholes.update(state, time);
    architecture.update(
      step,
      { ...state, renderPartById, groundPlan: state.collapse ? fault?.plan : null },
      camera.position,
      low,
    );
    const wet=["tsunami","tornado","lightning","hail"].some(kind=>hazardFor(state,kind));
    const obscured=state.phase==="impact"&&hazardFor(state,"wildfire");
    const darken=wet?(state.phase==="impact"?.70+.24*strength:.20+.32*strength):obscured?.29:0;
    skyBlend=THREE.MathUtils.damp(skyBlend,Math.max(darken,mood.storm||0),1.8,step);
    horizon.update(camera,skyBlend);
    // The solar arc is seeded per visit and advances modestly over a round.
    // Snap the shadow anchor so a camera crossing a hillside never outruns its shadows.
    const solarAngle=horizon.angle*.34+((map.seed>>>16)%9)*.14 + Math.sin(time*.009)*.09;
    sunlight.set(-Math.sin(solarAngle)*.78, mood.sunY ?? .75+((map.seed>>>8)%5)*.07, Math.cos(solarAngle)*.90).normalize();
    lightAnchor.set(Math.round(camera.position.x/2)*2,Math.round(camera.position.y/2)*2,Math.round(camera.position.z/2)*2);
    sun.target.position.copy(lightAnchor);
    sun.position.copy(lightAnchor).addScaledVector(sunlight,70);
    sun.color.copy(regionalSun).lerp(fogColor.setHex(0xdbe6ea),skyBlend*.76);
    sun.intensity=(3.1-1.66*skyBlend)*mood.sunGain;
    hemi.intensity=(1.04+.34*skyBlend)*mood.hemi;
    skyAir.setHex(obscured?0x99988a:mood.fog ?? 0x91a6ac).lerp(fogColor.setHex(0x809399),skyBlend*(mood.storm?.6:1));
    scene.fog.color.copy(skyAir);
    scene.fog.density=theme.density*(.47+.25*skyBlend)*mood.density;
    if (obscured?.fire?.smokeReach) {
      const {x,y,z} = camera.position;
      const column = smokeDensityAt(obscured.fire, x, z);
      const local = column && wildfireExposureAt(map, obscured.fire, x, z, y - 1.6, state.destroyed, state.doors);
      const soot = Math.min(column, local);
      scene.fog.color.lerp(fogColor.setHex(0x837461), Math.min(.9, soot*1.9));
      scene.fog.density += soot*.094;
    }
    // A cycle round's rising sea drives the same surface, immersion and contact visuals.
    const waveState=hazardFor(state,"tsunami") || (state.mapKind==="field" && state.phase==="impact" && state.hazard?.seaRise>0 ? state.hazard : null);
    const seaLevel=waveState?waterHeightAt(waveState,camera.position.x,camera.position.z):0;
    const wetDepth=seaLevel-camera.position.y;
    const immersion=submerged.update(time,step,camera,wetDepth);
    if(immersion>.005){
      scene.fog.color.lerp(fogColor.setHex(0x2b6463),immersion);
      scene.fog.density=THREE.MathUtils.lerp(scene.fog.density,.064+.009*Math.min(5,Math.max(0,wetDepth)),immersion);
      hemi.intensity*=1.-immersion*.25;sun.intensity*=1.-immersion*.47;
    }
    const room=self&&map.buildingAt(self.x,self.z,state.destroyed);
    indoorLight.intensity=0;
    if(room && self.y<room.floor+room.h-.22){
      const open=!!state.doors?.[room.doorId];
      const rise = room.rise || room.interior?.decks?.[0]?.y || room.h;
      const level = Math.min(Math.floor(Math.max(0, self.y - room.floor + .12) / rise), Math.ceil(room.h / rise) - 1);
      const along = (level === 0 ? .24 : -.12) * room.d;
      indoorLight.position.set(room.x + room.sn * along, room.floor + level * rise + Math.min(2.55, rise - .24), room.z + room.cs * along);
      indoorLight.intensity = level === 0 && open ? 14 : 9;
      indoorLight.color.setHex(open?0xffebc8:0xf1cf9d);
    }
    if(lastShadow<0 || time-lastShadow>(low?.115:.040)){
      renderer.shadowMap.needsUpdate=true;lastShadow=time;
    }
    water.update(time,waveState||{},skyAir,sunlight,skyBlend,immersion,state.destroyed,state.doors);
    weather.update(time,state,camera,low);
    fx.update(state,step,time,camera,low,fault?.plan);
    evolving.update(state,low);
    bodies.update(state,step,time);
    fractures.update(state,camera,low,fault?.plan);
    renderer.render(scene, camera);
  }
  function dispose() {
    disposed = true;
    detail.dispose();
    architecture.dispose();
    bodies.dispose();fractures.dispose();
    terrain.dispose();
    groundFX?.dispose();
    fault?.dispose();
    submerged.dispose();
    horizon.dispose();sinkholes.dispose();items.dispose();weather.dispose();offshore.dispose();records?.dispose();
    fx.dispose();
    actors.dispose();
    disposeTree(scene);
    loaded.forEach((t) => t.dispose());
    sun.shadow.map?.dispose();
    // A replacement renderer reuses this canvas/context during ferry and camera transfers.
    renderer.resetState();
    renderer.dispose();
  }
  // The client's copy of the ground-collapse plan, for predicting where the ground holds.
  const faultPlan = () => fault?.plan ?? null;
  return { resize, setQuality, update, dispose, faultPlan, ready:baseReady };
}

function createAirWorld(canvas, seed, quality, flight) {
  const inCabin=isCabinRide(flight), subway=flight===SUBWAY_ID;
  const map=getMap(seed,inCabin ? "cabin" : "flight");
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:"high-performance"});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(67,1,.1,1400);
  scene.background = new THREE.Color(0x96bcd3);
  scene.fog = new THREE.FogExp2(0xc0d6df,.0025);
  scene.add(new THREE.HemisphereLight(0xe0f2ff,0xa6a7a5,1.95));
  const sun = new THREE.DirectionalLight(0xffe3bc,3.1);
  sun.position.set(-29,53,-34);
  sun.target.position.set(0,12,0);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-38,right:38,top:35,bottom:-35,far:140});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.035;
  scene.add(sun,sun.target);
  if (subway) {
    // Underground: no sky, dim fill, the car's own strip lights carry the scene.
    scene.background = new THREE.Color(0x0b0d10);
    scene.fog = new THREE.FogExp2(0x0b0d10, .018);
    sun.intensity = .35;
    scene.children.filter((o) => o.isHemisphereLight).forEach((h) => { h.intensity = .55; });
  }
  const plane = inCabin ? createCabinView(scene,seed,subway ? "subway" : "plane") : createFlightView(scene);
  const actors = createActors(scene,camera,map,canvas);
  const items = createItemView(scene, map);
  const openedAt=performance.now();
  const overview=new THREE.Vector3(30,38,41), focus=new THREE.Vector3(0,12,0), aim=new THREE.Vector3();
  let width=0,height=0,clock=0,lastSnapshot=null,sinceSnapshot=0,disposed=false;
  function resize() {
    const w=Math.max(1,canvas.clientWidth), h=Math.max(1,canvas.clientHeight);
    if(w===width && h===height) return;
    width=w; height=h;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  function setQuality(mode) {
    const low=mode==="low" || (mode==="auto" && matchMedia("(pointer:coarse)").matches);
    renderer.setPixelRatio(Math.min(devicePixelRatio||1, low ? 1 : 1.7));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    const size=low?768:1536;
    if(sun.shadow.mapSize.width!==size) {sun.shadow.map?.dispose();sun.shadow.map=null;}
    sun.shadow.mapSize.set(size,size);
    width=0;
    resize();
  }
  setQuality(quality);
  function update(dt,state,view) {
    if(disposed) return;
    resize();
    clock+=dt;
    // Phase and elapsed are replicated at 15 Hz. Fill the short gap between samples locally.
    const sample=state.phase+"/"+state.elapsed;
    if(sample!==lastSnapshot) {lastSnapshot=sample; sinceSnapshot=0;}
    else sinceSnapshot=Math.min(.075,sinceSnapshot+dt);
    const t=state.phase==="impact" ? state.elapsed+sinceSnapshot : -1;
    const cabin=state.cabin;
    const cabinTime=(cabin?.t ?? 0) + (state.phase==="impact" || state.phase==="warning" ? sinceSnapshot : 0);
    if (inCabin) plane.update(cabin,cabinTime,clock);
    else {
      const frame=flightFrame(state.flight,seed,flightTime(state,t));
      // The closing crosswind of a rotation round blows the same streamers as the gust deck.
      if(!frame.wind && t>=0) frame.wind=deckCrosswind(state,t,state.duration-t);
      plane.update(frame,clock);
    }
    const players=state.players.filter(p=>p.space==="field" && !p.spectating);
    const gone=inCabin ? (x,z)=>!Number.isFinite(cabinFloorAt(cabin,x,z)) : ()=>false;
    actors.update(dt,state,view,players,gone,clock,items.dress);
    items.update(state, dt);
    const remaining = !inCabin && state.phase==="warning" && !view.reducedMotion && !view.firstPerson && !view.overview &&
      !(view.lastInputAt>=openedAt) ? Math.max(0,1-clock/2.45) : 0;
    const blend=remaining*remaining*(3-2*remaining);
    camera.position.lerp(overview,blend);
    aim.copy(actors.look).lerp(focus,blend);
    if (inCabin && !view.reducedMotion && !view.overview) {
      const pose=cabinPose(seed,cabinTime,cabin?.kind);
      // The shell is our reference frame. The viewer's head lags the cabin motion.
      camera.position.x+=pose.ax*.009;
      camera.position.y-=pose.heave*.10;
      camera.lookAt(aim);
      camera.rotateZ(-pose.roll*.22);
    } else camera.lookAt(aim);
    renderer.render(scene,camera);
  }
  function dispose() {
    disposed=true; actors.dispose(); plane.dispose();
    disposeTree(scene); sun.shadow.map?.dispose(); renderer.resetState(); renderer.dispose();
  }
  return {update,resize,setQuality,dispose,ready:Promise.resolve()};
}

// The obstacle courses: the same actors and items as the islands, over a course view.
// A warden looks down on the castle from above instead of following a runner.
function createCourseWorld(canvas, seed, quality, id) {
  const map = getMap(seed, id);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1600);
  const castle = id === "course-castle";
  const sky = new THREE.TextureLoader().load("/fx/day-cape.webp");
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  scene.backgroundIntensity = castle ? 0.85 : 1;
  scene.fog = new THREE.Fog(castle ? 0xa9b9bf : 0xbcd8e6, 160, 620);
  scene.add(new THREE.HemisphereLight(0xe4f3ff, 0x6b6a5f, castle ? 1.55 : 1.8));
  const sun = new THREE.DirectionalLight(castle ? 0xffd9a8 : 0xfff0d6, castle ? 2.7 : 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const view3d = createCourseView(scene, id);
  const actors = createActors(scene, camera, map, canvas);
  const items = createItemView(scene, map);
  const L = view3d.layout;
  let width = 0, height = 0, clock = 0, lastSample = null, sinceSample = 0, disposed = false;
  const top = new THREE.Vector3(), aim = new THREE.Vector3(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -L.floorY), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (w === width && h === height) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function setQuality(mode) {
    const low = mode === "low" || (mode === "auto" && matchMedia("(pointer:coarse)").matches);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.7));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const size = low ? 1024 : 2048;
    if (sun.shadow.mapSize.width !== size) { sun.shadow.map?.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(size, size);
    width = 0;
    resize();
  }
  setQuality(quality);
  function update(dt, state, view) {
    if (disposed) return;
    resize();
    clock += dt;
    const sample = state.phase + "/" + state.elapsed;
    if (sample !== lastSample) { lastSample = sample; sinceSample = 0; }
    else sinceSample = Math.min(0.075, sinceSample + dt);
    const t = (state.course?.t ?? 0) + sinceSample;
    const frame = courseFrame(id, state.course, t);
    view3d.update(frame, state, clock, camera);
    const players = state.players.filter((p) => p.space === "field" && !p.spectating);
    actors.update(dt, state, view, players, () => false, clock, items.dress);
    items.update(state, dt);
    const warden = state.course?.warden && state.course.warden === view.selfId;
    if (warden) {
      // Top-down: look at the panned spot from high above, turned by the view's yaw.
      const pan = view.pan || { x: 0, z: -60 };
      const yaw = view.yaw || 0, zoom = view.zoom || 1;
      const reach = 30 * zoom;
      top.set(pan.x + Math.sin(yaw) * reach * 0.42, L.floorY + reach * 1.25, pan.z + Math.cos(yaw) * reach * 0.42);
      camera.position.lerp(top, 1 - Math.exp(-dt * 8));
      aim.set(pan.x, L.floorY, pan.z);
      camera.lookAt(aim);
    } else camera.lookAt(actors.look);
    const focus = warden ? aim : actors.look;
    sun.position.set(focus.x - 30, focus.y + 60, focus.z - 36);
    sun.target.position.copy(focus);
    renderer.render(scene, camera);
  }
  // Where on the course floor a click lands.
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }
  // Screen position of a world point, for labels over traps.
  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, visible: v.z < 1 };
  }
  function dispose() {
    disposed = true;
    actors.dispose();
    view3d.dispose();
    sky.dispose();
    disposeTree(scene);
    sun.shadow.map?.dispose();
    renderer.resetState();
    renderer.dispose();
  }
  return { update, resize, setQuality, dispose, pick, project, ready: Promise.resolve() };
}
