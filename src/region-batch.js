// Static and moving pieces share a single GPU batch per shape and surface.
import { failureAt } from "./ground-collapse.js";

export function createRegionBatch(T, root, fault) {
  const geometries = new Map(),
    buckets = new Map(),
    dynamic = new Map(),
    doors = new Map(),
    groups = [],
    batches = [];
  const identity = new T.Matrix4(),
    zero = new T.Matrix4().makeScale(0, 0, 0),
    v = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  const scratch = new T.Object3D(),
    local = new T.Object3D(),
    bucketsDirty = new Set();
  const poseMatrix=new T.Object3D(), restMatrix=new T.Object3D(), movingMatrix=new T.Matrix4(),
    hinge=new T.Vector3(), before=new Map();
  let lastKeys="",sleepKey="",sleeping=new Map();
  const recordPanel=(moving,b,p)=>{
    const rows=Math.min(2,Math.max(1,Math.ceil(p.height/6))),cols=Math.min(2,Math.max(1,Math.ceil(p.width/7)));
    const index=b.id%4,col=index%cols,row=Math.floor(index/cols),u=(col+.5-cols/2)*b.width;
    const x=p.x+u*Math.cos(p.rot),y=p.y+(row+.5-rows/2)*b.height,z=p.z-u*Math.sin(p.rot);
    restMatrix.position.set(x,y,z);restMatrix.rotation.set(0,p.rot,0);restMatrix.updateMatrix();
    poseMatrix.position.set(b.x,b.y,b.z);poseMatrix.rotation.set(b.rx||0,b.ry||0,b.rz||0);poseMatrix.updateMatrix();
    const transform=new T.Matrix4().copy(poseMatrix.matrix).multiply(restMatrix.matrix.invert());
    if(!moving.has(b.partId))moving.set(b.partId,[]);
    moving.get(b.partId).push({b,transform,x,y,z});
  };
  let foundationPlan = null,
    foundationRevision = -1,
    lastGroundTick = -1;
  let previous = new Set(),
    lastView = "";
  function geom(name) {
    if (geometries.has(name)) return geometries.get(name);
    let geo;
    if (name === "box") geo = new T.BoxGeometry(1, 1, 1);
    else if (name === "pane") geo = new T.PlaneGeometry(1, 1);
    else if(name==="courtCircle"||name==="courtArc"){
      geo=new T.RingGeometry(.977,1,48,1,0,name==="courtArc"?Math.PI:2*Math.PI);geo.rotateX(Math.PI/2);geo.rotateZ(Math.PI);
    } else if(name==="sail"){
      geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute([-.5,-.6,-.52,.5,1,.48,-.5,-.6,.5, -.5,-.6,-.52,.5,-.53,-.49,.5,1,.48],3));
      geo.setAttribute("uv",new T.Float32BufferAttribute([0,0,1,1,0,1,0,0,1,0,1,1],2));geo.computeVertexNormals();
    }
    else if (name === "rock") geo = new T.DodecahedronGeometry(1, 0);
    else if (name === "sphere") geo = new T.SphereGeometry(1, 16, 10);
    else if (name === "dome") geo = new T.IcosahedronGeometry(1, 1);
    else if (name === "ring") geo = new T.TorusGeometry(1, 0.125, 6, 20);
    else if (name === "dish")
      geo = new T.LatheGeometry(
        Array.from(
          { length: 8 },
          (_, i) => new T.Vector2(i / 7, 0.35 * (i / 7) ** 2),
        ),
        22,
      );
    else if (name === "hull") {
      const section = new T.Shape();
      section.moveTo(-0.35, -0.45);
      section.lineTo(0.35, -0.45);
      section.lineTo(0.56, 0.42);
      section.lineTo(0, 0.6);
      section.lineTo(-0.56, 0.42);
      section.closePath();
      geo = new T.ExtrudeGeometry(section, {
        depth: 1,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.1,
        bevelThickness: 0.18,
      });
      geo.translate(0, 0, -0.5);
    } else if (name === "gable") {
      const s = new T.Shape();
      s.moveTo(-0.5, 0);
      s.lineTo(0.5, 0);
      s.lineTo(0, 1);
      s.closePath();
      geo = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      geo.translate(0, 0, -0.5);
    } else {
      const [, ratio, segments] = name.split("/");
      geo = new T.CylinderGeometry(Number(ratio), 1, 1, Number(segments));
    }
    geometries.set(name, geo);
    return geo;
  }
  function mark(mesh) {
    bucketsDirty.add(mesh);
  }
  function frame(x, z, y = 0, rot = 0, scale = 1, owner = null, door = null) {
    const base = new T.Object3D();
    base.position.set(x, y, z);
    base.rotation.y = rot;
    base.scale.setScalar(scale);
    base.updateMatrix();
    const matrix = base.matrix;
    function record(
      shape,
      m,
      a,
      b,
      c,
      sx,
      sy,
      sz,
      rx = 0,
      ry = 0,
      rz = 0,
      q = null,
    ) {
      if (!m) return;
      const geometry = geom(shape),
        key = geometry.uuid + m.uuid;
      if (!buckets.has(key)) buckets.set(key, { m, geometry, list: [] });
      scratch.position.set(a, b, c);
      scratch.scale.set(sx, sy, sz);
      if (q) scratch.quaternion.copy(q);
      else scratch.rotation.set(rx, ry, rz, "YXZ");
      scratch.updateMatrix();
      const relative = scratch.matrix.clone(),
        transform = new T.Matrix4().multiplyMatrices(matrix, relative);
      // Projected extent keeps walls, roofs and whole trees visible at every distance.
      const dimensions = [sx, sy, sz].sort((a, b) => b - a),
        size = Math.sqrt(dimensions[0] * dimensions[1]) * scale;
      const range =
        dimensions[0]>=4 && dimensions[1]>=.11 ? Infinity :
        dimensions[0]>=2 && dimensions[1]>=.11 ? 85 :
        size < 0.68 ? 27 : size < 1.28 ? 48 : size < 2.0 ? 85 : Infinity;
      buckets.get(key).list.push({
        transform,
        owner,
        parent: owner?.includes(":") ? owner.split(":")[0] : null,
        door,
        range,
        relative: door ? relative : null,
        base: door ? matrix : null,
      });
    }
    const bar = (ax, ay, az, bx, by, bz, r, m, box = false) => {
      v.set(bx - ax, by - ay, bz - az);
      const len = v.length();
      if (len < 0.001) return;
      const q = new T.Quaternion().setFromUnitVectors(up, v.normalize());
      record(
        box ? "box" : "cyl/1/8",
        m,
        (ax + bx) / 2,
        (ay + by) / 2,
        (az + bz) / 2,
        r,
        len,
        r,
        0,
        0,
        0,
        q,
      );
    };
    return {
      box: (x, y, z, w, h, d, m, rx = 0, ry = 0, rz = 0) =>
        record("box", m, x, y, z, w, h, d, rx, ry, rz),
      pane: (x, y, z, w, h, m, rot = 0, rx = 0) =>
        record("pane", m, x, y, z, w, h, 1, rx, rot, 0),
      cyl: (x, y, z, r, top, h, m, n = 12, rx = 0, ry = 0, rz = 0) =>
        record(
          "cyl/" + Math.round((top / r) * 100) / 100 + "/" + n,
          m,
          x,
          y,
          z,
          r,
          h,
          r,
          rx,
          ry,
          rz,
        ),
      shape: (shape, x, y, z, sx, sy, sz, m, rx = 0, ry = 0, rz = 0) =>
        record(shape, m, x, y, z, sx, sy, sz, rx, ry, rz),
      bar,
      beam: (ax, ay, az, bx, by, bz, w, m) =>
        bar(ax, ay, az, bx, by, bz, w, m, true),
    };
  }
  function commit() {
    for (const b of buckets.values()) {
      let geometry = b.geometry,
        mask = null;
      if (fault && !b.m.userData.faultOverlay) {
        // Each draw batch has its own instance attributes; vertex and index buffers stay shared.
        geometry = new T.BufferGeometry();
        geometry.setIndex(b.geometry.index);
        for (const [name, buffer] of Object.entries(b.geometry.attributes))
          geometry.setAttribute(name, buffer);
        for (const group of b.geometry.groups)
          geometry.addGroup(group.start, group.count, group.materialIndex);
        mask = {};
        for (const [name, n] of [
          ["footingX", 4],
          ["footingZ", 4],
          ["releaseTime", 1],
        ]) {
          mask[name] = new T.InstancedBufferAttribute(
            new Float32Array(b.list.length * n),
            n,
          ).setUsage(T.DynamicDrawUsage);
          geometry.setAttribute(name, mask[name]);
        }
      }
      const mesh = new T.InstancedMesh(
        geometry,
        fault?.shell(b.m) ?? b.m,
        b.list.length,
      );
      mesh.userData.footingMask = mask;
      if (mask) mesh.userData.ownGeometry = true;
      mesh.name = b.m.name;
      mesh.castShadow = !b.m.userData.noShadow;
      mesh.receiveShadow = true;
      b.list.forEach((r, index) => {
        mesh.setMatrixAt(index, r.transform);
        r.mesh = mesh;
        r.index = index;
        for (const key of [r.owner, r.parent]) {
          if (!key) continue;
          if (!dynamic.has(key)) dynamic.set(key, []);
          dynamic.get(key).push(r);
        }
        if (r.door) {
          if (!doors.has(r.door)) doors.set(r.door, { angle: 0, rows: [] });
          doors.get(r.door).rows.push(r);
        }
      });
      mesh.computeBoundingSphere();
      root.add(mesh);
      groups.push(mesh);
      batches.push({ mesh, rows: b.list });
    }
    buckets.clear();
  }
  function update(dt, state, camera, low = false) {
    const plan = state.groundPlan,
      clock = state.collapse?.t ?? -20;
    const footingsChanged = plan && (plan !== foundationPlan || plan.revision !== foundationRevision);
    if (footingsChanged) {
      foundationRevision = plan.revision;
      foundationPlan = plan;
      for (const { rows } of batches)
        for (const r of rows) {
          const e = r.transform.elements;
          const anchor =
            plan.anchors.get(r.owner) || plan.anchors.get(r.parent);
          r.foot = anchor || {
            x: e[12],
            z: e[14],
            at: failureAt(plan, e[12], e[14]),
          };
          // The plaza pavement is cut per fragment, just like the road strips.
          if (r.mesh.material.userData.faultOverlay) r.foot = null;
        }
    }
    const groundTick = state.collapse ? Math.floor(clock * 3) : -1;
    const parts=state.renderPartById,strain=state.strain||{},rest=state.rubble||[];
    // Resting sheets retain the last complete physical pose across network ticks.
    // Only live rigid bodies need their visual frames rebuilt every frame.
    const fixedKey=rest.map(b=>b.id).join(",");
    const restChanged=fixedKey!==sleepKey;
    if(restChanged){
      sleepKey=fixedKey;sleeping=new Map();
      if(parts)for(const b of rest){const p=parts.get(b.partId);if(p)recordPanel(sleeping,b,p);}
    }
    const moving=new Map(sleeping),live=new Set();
    if(parts)for(const b of state.debris||[]){
      if(b.kind!=="panel")continue;
      const p=parts.get(b.partId);if(!p)continue;
      if(!live.has(b.partId)&&moving.has(b.partId))moving.set(b.partId,moving.get(b.partId).slice());
      live.add(b.partId);recordPanel(moving,b,p);
    }
    const dynamicKey=fixedKey+"|"+Array.from(live).join(",")+"|"+Object.keys(strain).join(",");
    const dest = state.destroyed || {},
      now = new Set(Object.keys(dest).filter((k) => dest[k]));
    const changed =
      now.size !== previous.size ||
      Array.from(now).some((id) => !previous.has(id));
    const view = camera
      ? Math.floor(camera.x / 8) +
        "/" +
        Math.floor(camera.z / 8) +
        "/" +
        (low ? 1 : 0)
      : "";
    const repack =
      !!camera &&
      (view !== lastView || footingsChanged ||
        changed ||
        dynamicKey !== lastKeys ||
        groundTick !== lastGroundTick);
    lastKeys = dynamicKey;
    lastGroundTick = groundTick;
    if (repack) {
      lastView = view;
      const detail = low ? 1 : 1.95;
      for (const { mesh, rows } of batches) {
        let count = 0;
        for (const r of rows) {
          const e = r.transform.elements,
            body=moving.get(r.owner)?.[0]?.b,
            dx = (body?.x??e[12]) - camera.x,
            dz = (body?.z??e[14]) - camera.z,
            range = r.range * detail;
          const age = r.foot ? clock - r.foot.at : -20;
          const baseFailed =
            plan &&
            (plan.buildings.get(r.parent || r.owner) ?? Infinity) <= clock;
          if (
            (age>3.7 && !moving.has(r.owner)) ||
            (now.has(r.owner) && !moving.has(r.owner) && !(baseFailed && !r.parent)) ||
            (now.has(r.parent) && !moving.has(r.owner) && !baseFailed) ||
            dx * dx + dz * dz > range * range
          ) {
            r.index = -1;
            continue;
          }
          r.index = count++;
          const mask = mesh.userData.footingMask;
          if (mask) {
            mask.footingX.setXYZW(r.index, e[0], e[4], e[8], e[12]);
            mask.footingZ.setXYZW(r.index, e[2], e[6], e[10], e[14]);
            mask.releaseTime.setX(
              r.index,
              Math.min(r.foot?.at ?? 512, body?.brokenAt ?? 512),
            );
          }
          mesh.setMatrixAt(r.index, r.transform);
        }
        if (mesh.userData.footingMask)
          for (const attr of Object.values(mesh.userData.footingMask))
            attr.needsUpdate = true;
        mesh.count = count;
        mesh.visible = count > 0;
        mark(mesh);
      }
    }
    function hide(id, hidden) {
      for (const r of dynamic.get(id) || []) {
        if (r.index < 0) continue;
        r.mesh.setMatrixAt(
          r.index,
          hidden || now.has(r.owner) || now.has(r.parent) ? zero : r.transform,
        );
        mark(r.mesh);
      }
    }
    for (const id of now) if (!previous.has(id)) hide(id, true);
    for (const id of previous) if (!now.has(id)) hide(id, false);
    // Original railings, window bays, brackets and cladding travel with the rigid
    // sheet that carried them. Each server sheet defines its own rest-frame pivot.
    for(const [partId,pieces] of moving){
      if(!live.has(partId)&&!repack&&!restChanged)continue;
      for(const r of dynamic.get(partId)||[]){
        if(r.index<0||r.owner!==partId)continue;
        const e=r.transform.elements;
        let piece=pieces[0],nearest=Infinity;
        for(const q of pieces){
          const d=(e[12]-q.x)**2+(e[13]-q.y)**2+(e[14]-q.z)**2;
          if(d<nearest){nearest=d;piece=q;}
        }
        const b=piece.b,p=parts.get(partId);
        const dx=e[12]-piece.x,dz=e[14]-piece.z;
        const across=Math.abs(dx*Math.cos(p.rot)-dz*Math.sin(p.rot));
        if(across>b.width*.5+.22||Math.abs(e[13]-piece.y)>b.height*.5+.22){
          r.mesh.setMatrixAt(r.index,zero);mark(r.mesh);continue;
        }
        // A continuous facade beam longer than its broken sheet gets replaced
        // by the matching physical panel instead of spanning an empty fracture.
        const longest=Math.max(Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10]));
        if(longest>Math.max(b.width,b.height,b.depth)*1.35){r.mesh.setMatrixAt(r.index,zero);mark(r.mesh);continue;}
        movingMatrix.multiplyMatrices(piece.transform,r.transform);
        r.mesh.setMatrixAt(r.index,movingMatrix);mark(r.mesh);
      }
    }
    if(parts){
      for(const id of before.keys())if(!strain[id])before.delete(id);
      for(const [id,level] of Object.entries(strain)){
        const p=parts.get(id),rows=dynamic.get(id);
        if(!p||!rows||now.has(id))continue;
        const clock=(before.get(id)||0)+dt;before.set(id,clock);
        const amplitude=(level===2?.019:.006)*(p.role==="roof"?1.5:1);
        const tilt=amplitude*(.45+.55*Math.sin(clock*12.1+Math.sin(clock*4.3)*.7));
        hinge.set(p.x,p.y-(p.role==="roof"?0:p.height*.48),p.z);
        restMatrix.position.copy(hinge);restMatrix.rotation.set(0,p.rot,0);restMatrix.updateMatrix();
        poseMatrix.position.copy(hinge);poseMatrix.rotation.set(tilt,p.rot,tilt*.36,"YXZ");poseMatrix.updateMatrix();
        const deflect=movingMatrix.copy(poseMatrix.matrix).multiply(restMatrix.matrix.invert());
        for(const r of rows)if(r.index>=0&&r.owner===id){
          identity.multiplyMatrices(deflect,r.transform);r.mesh.setMatrixAt(r.index,identity);mark(r.mesh);
        }
      }
    }
    const doorState = state.doors || {};
    for (const [id, d] of doors) {
      if (id.startsWith("@rot/")) {
        d.angle = (d.angle + dt * Number(id.split("/")[1])) % (Math.PI * 2);
        local.rotation.set(0, 0, d.angle);
        local.updateMatrix();
        for (const r of d.rows) {
          if (r.index < 0) continue;
          identity.multiplyMatrices(r.base, local.matrix).multiply(r.relative);
          r.mesh.setMatrixAt(r.index, identity);
          mark(r.mesh);
        }
        continue;
      }
      const target = doorState[id] ? 1.53 : 0,
        next =
          d.angle +
          (target - d.angle) *
            Math.min(1, 1 - Math.exp(-Math.max(0.001, dt) * 12));
      const val = Math.abs(next - target) < 0.001 ? target : next;
      const restored = d.rows.some(
        (r) =>
          (previous.has(r.owner) || previous.has(r.parent)) &&
          !now.has(r.owner) &&
          !now.has(r.parent),
      );
      if (!repack && !restored && val === d.angle) continue;
      d.angle = val;
      local.rotation.set(0, val, 0);
      local.updateMatrix();
      for (const r of d.rows) {
        if (r.index < 0 || now.has(r.owner) || now.has(r.parent)) continue;
        identity.multiplyMatrices(r.base, local.matrix).multiply(r.relative);
        r.mesh.setMatrixAt(r.index, identity);
        mark(r.mesh);
      }
    }
    if (state.collapse)
      for (const { rows } of batches)
        for (const r of rows) {
          if (r.index < 0 || !r.foot || moving.has(r.owner)) continue;
          const age = clock - r.foot.at;
          if (age < -0.65 || age > 3.7) continue;
          if (r.parent && now.has(r.owner)) continue;
          const e = r.transform.elements,
            { x, z } = r.foot;
          const sign = Math.sin(x * 3.19 + z * 0.91),
            fall = Math.max(0, age);
          const flex =
            Math.max(0, 1 + Math.min(0, age) / 0.65) *
            0.011 *
            Math.sin(clock * 23 + sign);
          const tip = fall * (0.18 + 0.11 * sign) + flex;
          const footingY = r.foot.y ?? e[13];
          restMatrix.position.set(x, footingY, z);
          restMatrix.rotation.set(0, 0, 0);
          restMatrix.updateMatrix();
          poseMatrix.position.set(
            x + fall * sign * 0.42,
            footingY - 4.905 * fall * fall,
            z + fall * 0.22,
          );
          poseMatrix.rotation.set(tip * 0.72, 0, tip * sign);
          poseMatrix.updateMatrix();
          movingMatrix
            .copy(poseMatrix.matrix)
            .multiply(restMatrix.matrix.invert())
            .multiply(r.transform);
          r.mesh.setMatrixAt(r.index, movingMatrix);
          mark(r.mesh);
        }
    for (const m of bucketsDirty) m.instanceMatrix.needsUpdate = true;
    bucketsDirty.clear();
    previous = now;
  }
  function dispose() {
    for (const m of groups) {
      root.remove(m);
      if (m.userData.ownGeometry) m.geometry.dispose();
      m.dispose();
    }
    for (const g of geometries.values()) g.dispose();
  }
  return { frame, commit, update, dispose };
}
