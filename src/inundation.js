import * as T from "three";

// Build the contact lines once from the same wall dimensions and door gaps as the map.
export function floodContactLines(map) {
  const lines = [];
  for (const house of map.buildings) {
    const add = (face, u0, v0, u1, v1, low, high, door) => {
      lines.push({
        a: map.worldPoint(house, u0, v0),
        b: map.worldPoint(house, u1, v1),
        low: house.floor + low,
        high: house.floor + high,
        owner: house.propId || house.id,
        part: house.parts?.[face],
        door,
      });
    };
    const w = house.w / 2,
      d = house.d / 2,
      gap = house.door.width / 2;
    const ceiling = house.hero ? house.rise : house.h;
    add("rear", -w, -d, w, -d, 0, ceiling);
    add("left", -w, -d, -w, d, 0, ceiling);
    add("right", w, -d, w, d, 0, ceiling);
    add("front", -w, d, -gap, d, 0, ceiling);
    add("front", gap, d, w, d, 0, ceiling);
    add("front", -gap, d, gap, d, 0, house.door.height, house.door.id);
    for (const wall of house.interior?.walls || []) {
      if (wall.kind === "rail" || wall.kind === "mesh") continue;
      add(
        wall.key,
        wall.u - wall.w / 2,
        wall.v - wall.d / 2,
        wall.u + wall.w / 2,
        wall.v + wall.d / 2,
        wall.y,
        wall.y + wall.h,
      );
    }
    for (const item of house.refuge?.fixtures || []) {
      if (item.type !== "partition") continue;
      const du = item.w > item.d ? item.w / 2 : 0,
        dv = item.d >= item.w ? item.d / 2 : 0;
      add(null, item.u - du, item.v - dv, item.u + du, item.v + dv, 0, item.h);
    }
  }
  return lines;
}

export function floodContactOpen(line, destroyed, doors) {
  return Boolean(
    destroyed?.[line.owner] ||
      (line.part && destroyed?.[line.part]) ||
      (line.door && doors?.[line.door]),
  );
}

export function createFloodContacts(scene, map, uniforms, profileSource) {
  const lines = floodContactLines(map),
    starts = [],
    points = [],
    banks = [],
    heights = [],
    indices = [];
  for (const line of lines) {
    starts.push(points.length / 3);
    const dx = line.b.x - line.a.x,
      dz = line.b.z - line.a.z,
      len = Math.hypot(dx, dz);
    const segments = Math.max(1, Math.ceil(len / 1.25));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      // The two halves of the strip cover the exterior and interior side of a wall.
      for (const side of [-1, 1]) {
        points.push(
          line.a.x + t * dx - ((side * dz) / len) * 0.91,
          0,
          line.a.z + t * dz + ((side * dx) / len) * 0.91,
        );
        banks.push(side, t * len);
        heights.push(line.low, line.high);
      }
      if (i) {
        const k = points.length / 3 - 4;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }
  starts.push(points.length / 3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("bank", new T.Float32BufferAttribute(banks, 2));
  geometry.setAttribute("interval", new T.Float32BufferAttribute(heights, 2));
  const intact = new T.BufferAttribute(
    new Uint8Array(starts.at(-1)).fill(1),
    1,
  ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("intact", intact);
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader:
      profileSource +
      `
      attribute vec2 bank,interval; attribute float intact;
      varying vec2 foamBank; varying vec3 wallBand;
      void main(){
        vec3 wave=profile(position.xz);
        wave.x=max(wave.x,boreAt(position.xz));wp=surfacePoint(position.xz,wave);
        wp.y+=.045; foamBank=bank;
        wallBand=vec3(interval,intact);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:
      profileSource +
      `
      uniform sampler2D fields;uniform float strength; varying vec2 foamBank;varying vec3 wallBand;
      void main(){
        float level=max(profile(wp.xz).x,boreAt(wp.xz));
        float submerged=smoothstep(.025,.19,level-wallBand.x)*(1.-smoothstep(-.13,.10,level-wallBand.y));
        if(wallBand.z<.5||submerged<.01)discard;
        float dist=abs(foamBank.x);
        vec3 grains=texture2D(fields,wp.xz*.64-direction*clock*.26).rgb;
        float eddy=.5+.5*sin(foamBank.y*3.1-clock*2.4+grains.g*4.0);
        float ridge=exp(-pow((dist-(.32+.28*grains.r+.14*eddy))/.18,2.));
        float foam=(ridge*.52+.43*(1.-smoothstep(.15,.95,dist)))*smoothstep(.12,.79,grains.b+.28*eddy);
        float a=submerged*strength*foam*.86;
        if(a<.02)discard;
        gl_FragColor=vec4(mix(vec3(.42,.52,.47),vec3(.93,.91,.78),grains.g),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "Floodwater against walls and doorways";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  return (enabled, destroyed, doors) => {
    mesh.visible = enabled;
    if (!enabled) return;
    let changed = false;
    for (let i = 0; i < lines.length; i++) {
      const value = Number(!floodContactOpen(lines[i], destroyed, doors));
      if (intact.array[starts[i]] === value) continue;
      intact.array.fill(value, starts[i], starts[i + 1]);
      changed = true;
    }
    if (changed) intact.needsUpdate = true;
  };
}
