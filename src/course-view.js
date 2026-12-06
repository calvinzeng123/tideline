import * as T from "three";
import { CASTLE_ID, RACE_ID, WALL_ID, PLANK_ID, PAD_SIZE, PLANK_W, plankSpan, COLOR_ID, HEX_ID, HILL_ID, TAG_ID, COLORS, GRID, CELL, HEX_SIZE, cellCenter, TRAPS, DRAGON_DEPTH, courseLayout, trapById, trapLive, trapReady, wallPieces, WALL_DEPTH, WALL_HALF, WALL_TOP } from "./course.js";

// The obstacle courses in Three.js: platforms and castle masonry with the project's PBR
// materials, a moving sea, decorations, the race machines, and the castle's traps both
// dormant (so runners can read the course) and live (as the room's frame moves them).

const TAU = Math.PI * 2;
const BASE = -3.5; // blocks rise from below the water line

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const stripes = (a, b, n = 8) => canvasTexture(256, 64, (g, w, h) => {
  g.fillStyle = a;
  g.fillRect(0, 0, w, h);
  g.fillStyle = b;
  for (let i = -2; i < n + 2; i++) {
    g.beginPath();
    const x = i * w / n;
    g.moveTo(x, h); g.lineTo(x + w / n / 2, h); g.lineTo(x + w / n, 0); g.lineTo(x + w / n / 2, 0);
    g.fill();
  }
});
function banner(text, { bg = "#14324a", fg = "#ffffff", accent = "#ffb53b", w = 1024, h = 192, font = "900 112px 'Barlow Condensed', 'Arial Narrow', sans-serif" } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, 0, w, 14);
    g.fillRect(0, h - 14, w, 14);
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = fg;
    g.fillText(text, w / 2, h / 2 + 4);
  });
}
const checker = () => canvasTexture(256, 256, (g, w, h) => {
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    g.fillStyle = (i + j) % 2 ? "#111418" : "#f4f4ef";
    g.fillRect(i * 32, j * 32, 32, 32);
  }
});
function iconPlate(symbol, tint) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    g.strokeStyle = tint;
    g.lineWidth = 14;
    g.beginPath();
    g.arc(0, 0, 104, 0, TAU);
    g.stroke();
    g.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      g.beginPath();
      g.moveTo(Math.cos(a) * 82, Math.sin(a) * 82);
      g.lineTo(Math.cos(a) * 94, Math.sin(a) * 94);
      g.stroke();
    }
    g.fillStyle = tint;
    g.font = "900 116px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(symbol, 0, 6);
  });
}

// Corrugated steel for the containers: light and shade bands the material colour tints.
const ribs = () => canvasTexture(256, 64, (g, w, h) => {
  for (let x = 0; x < w; x++) {
    const v = 0.72 + 0.28 * Math.cos(x / w * TAU * 10);
    g.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(255 * v)},${Math.round(255 * v)})`;
    g.fillRect(x, 0, 1, h);
  }
  g.fillStyle = "rgba(60,40,30,.18)";
  for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % h, 3 + (i % 5), 2);
});

// A box whose UVs tile by metres, so a texture keeps its scale on any size of block.
function tiledBox(w, h, d, tile = 2.5) {
  const geo = new T.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile);
  }
  return geo;
}

export function createCourseView(scene, id) {
  const L = courseLayout(id), castle = id === CASTLE_ID, race = id === RACE_ID, wallMode = id === WALL_ID, plankMode = id === PLANK_ID;
  const colorMode = id === COLOR_ID, hexMode = id === HEX_ID, hillMode = id === HILL_ID, tagMode = id === TAG_ID;
  const root = new T.Group();
  root.name = "Course " + id;
  scene.add(root);
  const loader = new T.TextureLoader();
  const textures = [];
  const tex = (url, color = false) => {
    const t = loader.load(url);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    if (color) t.colorSpace = T.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const pbr = (path, opts = {}) => new T.MeshStandardMaterial({
    map: tex(path + ".webp", true), normalMap: tex(path + "-normal.webp"), roughnessMap: tex(path + "-rough.webp"),
    normalScale: new T.Vector2(opts.normal ?? 1, opts.normal ?? 1), color: opts.color ?? 0xffffff,
    metalness: opts.metalness ?? 0, roughness: opts.roughness ?? 1,
  });
  const own = (t) => (textures.push(t), t);
  const plate = { normal: null, rough: null };
  const painted = (color) => {
    plate.normal ??= tex("/materials/regions/deckPlate-normal.webp");
    plate.rough ??= tex("/materials/regions/deckPlate-rough.webp");
    return new T.MeshStandardMaterial({ color, normalMap: plate.normal, roughnessMap: plate.rough, metalness: 0.15, roughness: 0.75 });
  };
  const m = {
    brick: pbr("/materials/regions/brick", { color: 0xc8b8a4 }),
    cobble: pbr("/materials/regions/cobble", { color: 0xd8d0c4 }),
    granite: pbr("/materials/granite"),
    planks: pbr("/materials/cargo/planks", { color: 0xd8b48a }),
    // Painted tread plate: the plate's relief and wear, with bright race paint for colour.
    deck: painted(0xd3dde2), deckBlue: painted(0x2f86d8), deckTeal: painted(0x2fb9a6), deckOrange: painted(0xff8a3d),
    concrete: pbr("/materials/regions/concrete", { color: 0xe9eef2 }),
    hazard: new T.MeshStandardMaterial({ map: own(stripes("#ffc928", "#1c1d22")), roughness: 0.6 }),
    redWhite: new T.MeshStandardMaterial({ map: own(stripes("#f4f2ea", "#e5452f", 6)), roughness: 0.45 }),
    finish: new T.MeshStandardMaterial({ map: own(checker()), roughness: 0.7 }),
    steel: new T.MeshStandardMaterial({ color: 0x9fb0b6, metalness: 0.75, roughness: 0.35 }),
    iron: new T.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.7, roughness: 0.5 }),
    orange: new T.MeshStandardMaterial({ color: 0xff7a2f, roughness: 0.45 }),
    red: new T.MeshStandardMaterial({ color: 0xd8332b, roughness: 0.5 }),
    white: new T.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.5 }),
    gold: new T.MeshStandardMaterial({ color: 0xe8b64a, metalness: 0.8, roughness: 0.3 }),
    wood: new T.MeshStandardMaterial({ color: 0x7b5534, roughness: 0.85 }),
    cloth: new T.MeshStandardMaterial({ color: 0xa3202a, roughness: 0.9, side: T.DoubleSide }),
    blueCloth: new T.MeshStandardMaterial({ color: 0x1f4f8f, roughness: 0.9, side: T.DoubleSide }),
    flame: new T.MeshBasicMaterial({ color: 0xffa13a }),
    glow: new T.MeshBasicMaterial({ color: 0x8cffc8 }),
    rubber: new T.MeshStandardMaterial({ color: 0x23262c, roughness: 0.9 }),
    ball: new T.MeshStandardMaterial({ map: own(stripes("#ff5c3a", "#fff4e0", 4)), roughness: 0.4 }),
    glove: new T.MeshStandardMaterial({ color: 0xc81d25, roughness: 0.35 }),
    marble: pbr("/materials/granite", { color: 0xf1e6cf, roughness: 0.8 }),
    sandstone: pbr("/materials/regions/cobble", { color: 0xe9c995 }),
    ruinBrick: pbr("/materials/regions/brick", { color: 0xd9b98f }),
    neonBase: new T.MeshStandardMaterial({ color: 0x15121f, metalness: 0.6, roughness: 0.4 }),
    pierDeck: pbr("/materials/cargo/planks", { color: 0xb59a7c }),
    crate: pbr("/materials/cargo/planks", { color: 0xc9925a }),
  };
  for (const k of ["redWhite", "hazard", "ball"]) {
    m[k].map.wrapS = m[k].map.wrapT = T.RepeatWrapping;
  }
  const geos = [];
  const keep = (g) => (geos.push(g), g);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (parent, mat, x, y, z, w, h, d, tile = 2.5) => add(parent, keep(tiledBox(w, h, d, tile)), mat, x, y, z);
  const cyl = (parent, mat, x, y, z, r0, r1, h, seg = 16) => add(parent, keep(new T.CylinderGeometry(r0, r1, h, seg)), mat, x, y, z);

  // ---- Water and islets ----
  const fields = tex("/fx/sea-fields.webp");
  const water = new T.ShaderMaterial({
    uniforms: {
      clock: { value: 0 }, fields: { value: fields },
      deep: { value: new T.Color(castle ? 0x0e3a3c : 0x0b4f78) }, shallow: { value: new T.Color(castle ? 0x2f6f62 : 0x2aa6c9) },
      sky: { value: new T.Color(0xbfdbea) }, fogColor: { value: new T.Color(castle ? 0xa9b9bf : 0xbcd8e6) },
      sun: { value: new T.Vector3(-0.45, 0.75, -0.5).normalize() },
    },
    vertexShader: `varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float clock;uniform sampler2D fields;uniform vec3 deep,shallow,sky,fogColor,sun;varying vec3 wp;
      void main(){
        vec3 a=texture2D(fields,wp.xz/41.+vec2(clock*.011,clock*.007)).rgb;
        vec3 b=texture2D(fields,wp.xz/17.-vec2(clock*.016,-clock*.012)).rgb;
        vec2 slope=(a.rg+b.rg-1.)*.9;
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        vec3 v=normalize(cameraPosition-wp);
        float fres=pow(1.-max(dot(n,v),0.),4.);
        vec3 col=mix(deep,shallow,clamp(.25+n.y*.25+slope.x*.3,0.,1.));
        col=mix(col,sky,fres*.7);
        col+=pow(max(dot(reflect(-sun,n),v),0.),90.)*1.2;
        col+=smoothstep(.6,.95,a.b*b.b*1.7)*.18;
        float fog=smoothstep(140.,560.,length(cameraPosition.xz-wp.xz));
        gl_FragColor=vec4(mix(col,fogColor,fog),1.);
        #include <colorspace_fragment>
      }`,
  });
  const sea = new T.Mesh(keep(new T.PlaneGeometry(1600, 1600, 1, 1)), water);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, 0, -120);
  root.add(sea);
  // A ring of rocks gives the water a sense of scale.
  const rock = keep(new T.DodecahedronGeometry(1, 1));
  let s = 9127;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, z = 20 - rand() * 280, x = side * (22 + rand() * 60), r = 2 + rand() * 6;
    const islet = add(root, rock, m.granite, x, r * 0.25 - 0.5, z);
    islet.scale.set(r, r * (0.5 + rand() * 0.6), r * (0.8 + rand() * 0.5));
    islet.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  }

  // ---- The course itself ----
  const topFor = (b) => {
    if (castle) return b.kind === "bridge" ? m.planks : b.kind === "pad" || b.kind === "pillar" ? m.granite : b.kind === "wall" || b.kind === "tower" ? m.brick : m.cobble;
    if (b.kind === "bridge") return m.planks;
    if (b.kind === "pad") return m.deckOrange;
    return b.tone === "stage" ? m.deckBlue : b.tone === "start" ? m.deckBlue : b.tone === "ramp" ? m.deckTeal : b.tone === "finish" ? m.finish : m.deck;
  };
  const sideFor = (b) => castle ? (b.kind === "pad" || b.kind === "pillar" ? m.granite : m.brick) : b.kind === "bridge" ? m.wood : m.concrete;
  const ribTex = tagMode ? own(ribs()) : null;
  const containerMats = tagMode ? [0xc8402f, 0x2f6fb8, 0x3c9a5a, 0xe08a2a].map((c) => new T.MeshStandardMaterial({ color: c, map: ribTex, metalness: 0.35, roughness: 0.6 })) : [];
  if (ribTex) ribTex.wrapS = ribTex.wrapT = T.RepeatWrapping;
  for (const b of L.blocks) {
    if (b.kind === "disc" || (colorMode && b.tone === "neon") || plankMode) continue;
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.top - BASE;
    if (hillMode || tagMode) {
      arenaBlock(b, w, d);
      continue;
    }
    const geo = keep(tiledBox(w, h, d, castle ? 2.2 : 3));
    const side = sideFor(b), top = topFor(b);
    const mesh = new T.Mesh(geo, [side, side, top, side, side, side]);
    mesh.position.set((b.x0 + b.x1) / 2, BASE + h / 2, (b.z0 + b.z1) / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    if (b.tone === "finish") {
      // The finish is a checker band, not the whole pad.
      mesh.material = [side, side, m.deckBlue, side, side, side];
      box(root, m.finish, 0, b.top + 0.01, L.finishZ, w, 0.02, 2, 2);
    }
    if (!castle && (b.kind === "floor" || b.kind === "bridge" || b.kind === "pad")) {
      // Hazard trim along every top edge of a race platform.
      for (const [x, z, ww, dd] of [[(b.x0 + b.x1) / 2, b.z0, w, 0.3], [(b.x0 + b.x1) / 2, b.z1, w, 0.3], [b.x0, (b.z0 + b.z1) / 2, 0.3, d], [b.x1, (b.z0 + b.z1) / 2, 0.3, d]])
        box(root, m.hazard, x, b.top + 0.015, z, ww, 0.04, dd, 1.2);
    }
    if (castle && b.kind === "wall" && b.top < 10) {
      // Battlements: a merlon every 1.6 m along the longer side.
      const long = w > d, len = long ? w : d, n = Math.max(1, Math.floor(len / 1.6));
      for (let i = 0; i < n; i++) {
        if (i % 2) continue;
        const u = -len / 2 + (i + 0.5) * len / n;
        box(root, m.brick, (b.x0 + b.x1) / 2 + (long ? u : 0), b.top + 0.45, (b.z0 + b.z1) / 2 + (long ? 0 : u),
          long ? len / n : w, 0.9, long ? d : len / n, 2.2);
      }
    }
  }

  // ---- Decorations ----
  const deco = new T.Group();
  root.add(deco);
  const signs = [];
  function arch(z, text, colors) {
    const g = new T.Group();
    g.position.set(0, L.floorY, z);
    const width = 9;
    for (const x of [-width / 2, width / 2]) {
      cyl(g, colors.post, x, 2.4, 0, 0.35, 0.42, 4.8, 18);
      cyl(g, m.white, x, 4.9, 0, 0.5, 0.5, 0.25, 18);
    }
    const t = own(banner(text, colors.banner));
    signs.push(t);
    const board = add(g, keep(new T.BoxGeometry(width + 1, 1.3, 0.3)), [m.iron, m.iron, m.iron, m.iron,
      new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), new T.MeshStandardMaterial({ map: t, roughness: 0.6 })], 0, 5.3, 0);
    board.castShadow = true;
    deco.add(g);
    return g;
  }
  const flag = (x, z, mat, h = 5) => {
    cyl(deco, m.iron, x, L.floorY + h / 2, z, 0.06, 0.08, h, 8);
    const cloth = add(deco, keep(new T.PlaneGeometry(1.6, 1)), mat, x + 0.8, L.floorY + h - 0.6, z);
    cloth.userData.flutter = Math.random() * 6;
    return cloth;
  };
  const cloths = [];
  if (race) {
    arch(L.gateZ - 0.4, "START", { post: m.deckBlue, banner: { bg: "#1a4f8f" } });
    L.checkpoints.forEach((c, i) => arch(c.z, "CHECKPOINT " + (i + 1), { post: m.orange, banner: { bg: "#e2621f", accent: "#ffffff" } }));
    arch(L.finishZ - 0.2, "FINISH", { post: m.red, banner: { bg: "#111418", accent: "#e5452f" } });
    // Marker buoys along the water lanes.
    for (let z = 4; z > -255; z -= 9) for (const x of [-12, 12]) {
      const b = cyl(deco, (Math.round(z / 9) % 2) ? m.red : m.white, x, 0.35, z, 0.5, 0.6, 1.2, 14);
      b.userData.bob = z * 0.3 + x;
    }
    for (const [x, z] of [[-9, 4], [9, 4], [-9, -248], [9, -248], [-8, -46], [8, -46], [-7, -100], [7, -100], [-9, -142], [9, -142]])
      cloths.push(flag(x, z, (x > 0) ? m.blueCloth : m.cloth));
    // Gantries carry the bridge hammers.
    for (const mach of L.machines) if (mach.type === "hammer") {
      for (const x of [-3.2, 3.2]) cyl(deco, m.steel, x, mach.top + 4.2, mach.z, 0.18, 0.22, 8.6, 10);
      const beam = box(deco, m.hazard, 0, mach.top + 8.25, mach.z, 7, 0.45, 0.6, 1.2);
      beam.castShadow = true;
    }
    for (const mach of L.machines) if (mach.type === "piston") {
      box(deco, m.iron, mach.wall + (mach.dir > 0 ? -0.6 : 0.6), mach.top + 1.6, mach.z, 1.2, 3.2, 4.6);
      box(deco, m.hazard, mach.wall + (mach.dir > 0 ? -0.6 : 0.6), mach.top + 3.25, mach.z, 1.25, 0.1, 4.65, 1.2);
    }
    for (const mach of L.machines) if (mach.type === "press")
      for (const x of [-6.4, 6.4]) for (const z of [-209, -231]) cyl(deco, m.steel, x, mach.top + 4, z, 0.25, 0.25, 8, 10);
    for (const mach of L.machines) if (mach.type === "press") box(deco, m.hazard, 0, mach.top + 8, -220, 13.2, 0.5, 0.5, 1.2),
      box(deco, m.iron, -6.4, mach.top + 8, -220, 0.5, 0.5, 22.5), box(deco, m.iron, 6.4, mach.top + 8, -220, 0.5, 0.5, 22.5);
  } else if (castle) {
    // Portcullis at the gate, braziers and banners at the checkpoints, a throne at the finish.
    const gate = new T.Group();
    for (let x = -3.3; x <= 3.31; x += 0.6) cyl(gate, m.iron, x, 2.2, 0, 0.06, 0.06, 4.4, 6);
    for (let y = 0.3; y < 4.4; y += 0.7) {
      const bar = cyl(gate, m.iron, 0, y, 0, 0.05, 0.05, 6.8, 6);
      bar.rotation.z = Math.PI / 2;
    }
    gate.position.set(0, L.floorY, L.gateZ - 0.75);
    deco.add(gate);
    root.userData.gate = gate;
    // A tall gatehouse the raised portcullis slides up into.
    box(deco, m.brick, 0, L.floorY + 6.6, L.gateZ - 0.75, 9, 5.4, 1.5, 2.2);
    for (const x of [-4, -2, 0, 2, 4]) box(deco, m.brick, x, L.floorY + 9.65, L.gateZ - 0.75, 0.9, 0.7, 1.5, 0.6);
    const crest = own(banner("TRAP CASTLE", { bg: "#2a1a12", accent: "#e8b64a", fg: "#f1d58a" }));
    const sign = add(deco, keep(new T.PlaneGeometry(6, 1.1)), new T.MeshStandardMaterial({ map: crest, roughness: 0.7 }), 0, L.floorY + 4.6, L.gateZ + 0.01);
    sign.castShadow = false;
    const brazier = (x, z) => {
      cyl(deco, m.iron, x, L.floorY + 0.7, z, 0.12, 0.2, 1.4, 8);
      cyl(deco, m.iron, x, L.floorY + 1.5, z, 0.45, 0.25, 0.35, 12);
      const fire = add(deco, keep(new T.ConeGeometry(0.32, 0.9, 10)), m.flame, x, L.floorY + 2.05, z);
      fire.castShadow = false;
      fire.userData.flicker = x * 3 + z;
    };
    for (const c of L.checkpoints) {
      for (const x of [-4.6, 4.6]) brazier(x, c.z);
      for (const x of [-5.5, 5.5]) cloths.push(flag(x, c.z - 0.6, m.blueCloth, 5.5));
    }
    for (const [x, z] of [[-3, -20], [3, -32], [-3, -44], [9, -118], [-9, -130], [9, -142]]) {
      // Wall torches.
      const tx = Math.sign(x) * (Math.abs(x) + 0.35);
      box(deco, m.iron, tx, L.floorY + 2.4, z, 0.3, 0.6, 0.3);
      const fire = add(deco, keep(new T.ConeGeometry(0.18, 0.5, 8)), m.flame, tx, L.floorY + 2.95, z);
      fire.castShadow = false;
      fire.userData.flicker = z;
    }
    // Hanging banners on the hall walls.
    for (const z of [-114, -126, -138]) for (const x of [-8.95, 8.95]) {
      const c = add(deco, keep(new T.PlaneGeometry(1.6, 3.2)), m.cloth, x, L.floorY + 4.2, z);
      c.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    // Throne and finish.
    const throne = new T.Group();
    box(throne, m.gold, 0, 0.5, 0, 2.4, 1, 1.8);
    box(throne, m.gold, 0, 2.2, -0.75, 2.4, 3.4, 0.4);
    box(throne, m.cloth, 0, 1.05, 0.1, 2, 0.12, 1.4);
    for (const x of [-1.15, 1.15]) box(throne, m.gold, x, 1.4, 0, 0.3, 0.8, 1.8);
    throne.position.set(0, L.floorY, L.finishZ - 5);
    deco.add(throne);
    box(deco, m.gold, 0, L.floorY + 0.015, L.finishZ, 16, 0.04, 0.6, 1);
    const finishSign = own(banner("FINISH", { bg: "#2a1a12", accent: "#e8b64a", fg: "#f1d58a" }));
    const fs = add(deco, keep(new T.PlaneGeometry(5, 0.95)), new T.MeshStandardMaterial({ map: finishSign }), 0, L.floorY + 5.2, L.finishZ - 7.4);
    fs.castShadow = false;
    for (const x of [-6, 6]) cloths.push(flag(x, L.finishZ - 2, m.cloth, 6));
    // The warden's tower: a cone roof and a pennant.
    const tw = L.blocks.find((b) => b.kind === "tower");
    const roof = add(deco, keep(new T.ConeGeometry(3.4, 4, 4)), m.cloth, (tw.x0 + tw.x1) / 2, tw.top + 4.6, (tw.z0 + tw.z1) / 2);
    roof.rotation.y = Math.PI / 4;
    for (const [dx, dz] of [[-1.6, -3.6], [1.6, -3.6], [-1.6, 3.6], [1.6, 3.6]])
      cyl(deco, m.iron, (tw.x0 + tw.x1) / 2 + dx * 1.1, tw.top + 1.3, (tw.z0 + tw.z1) / 2 + dz * 1.05, 0.12, 0.12, 2.6, 6);
  }

  // ---- Arenas ----
  // A banner on a truss whose legs stand in the sea.
  function billboard(x, z, text, colors, width = 12, y = 9) {
    for (const dx of [-width / 2, width / 2]) {
      cyl(deco, m.steel, x + dx, y / 2, z, 0.22, 0.28, y, 10);
      box(deco, m.hazard, x + dx, 0.6, z, 0.8, 1.2, 0.8, 1.2);
    }
    const t = own(banner(text, colors));
    const board = add(deco, keep(new T.BoxGeometry(width + 1, 1.8, 0.35)), [m.iron, m.iron, m.iron, m.iron,
      new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), new T.MeshStandardMaterial({ map: t, roughness: 0.6 })], x, y, z);
    board.castShadow = true;
    return board;
  }
  const wallPool = new Map();
  const wallMats = [painted(0xff6f91), painted(0xffb02e), painted(0x41b6ff), painted(0x8fe36b)];
  const doorTrim = new T.MeshBasicMaterial({ color: 0x78f1c5 }), windowTrim = new T.MeshBasicMaterial({ color: 0xff9e34 });
  function buildWall(w) {
    const g = new T.Group(), mat = wallMats[(w.n - 1) % wallMats.length].clone();
    mat.transparent = true;
    g.userData.mat = mat;
    for (const q of wallPieces(w)) {
      const h = q.y1 - q.y0;
      if (q.x1 - q.x0 < 0.01) continue;
      box(g, mat, (q.x0 + q.x1) / 2, q.y0 + h / 2, 0, q.x1 - q.x0, h, WALL_DEPTH, 1.6);
    }
    // White top rail and a coloured frame round each hole (mint for a door, orange for a window).
    box(g, m.white, 0, WALL_TOP + 0.08, 0, WALL_HALF * 2, 0.16, WALL_DEPTH + 0.06);
    for (const hole of w.holes) {
      const trim = hole.kind === "door" ? doorTrim : windowTrim, y0 = hole.kind === "door" ? 0 : 0.9, y1 = hole.kind === "door" ? 2.4 : 3.6;
      for (const sx of [-1, 1]) box(g, trim, hole.x + sx * (hole.w / 2 + 0.05), (y0 + y1) / 2, 0, 0.1, y1 - y0, WALL_DEPTH + 0.04);
      box(g, trim, hole.x, y1 + 0.05, 0, hole.w + 0.2, 0.1, WALL_DEPTH + 0.04);
      if (hole.kind === "window") box(g, trim, hole.x, y0 - 0.05, 0, hole.w + 0.2, 0.1, WALL_DEPTH + 0.04);
    }
    root.add(g);
    return g;
  }
  const tileMeshes = [];
  const warnCapMat = new T.MeshStandardMaterial({ color: 0xff7a5c, map: m.cobble.map, normalMap: m.cobble.normalMap, emissive: new T.Color(0xff2a1a), roughness: 0.7 });
  const warnCap = [warnCapMat, warnCapMat, warnCapMat, warnCapMat, warnCapMat, warnCapMat];
  if (wallMode) {
    billboard(0, -40, "HOLE IN THE WALL", { bg: "#d6336c", accent: "#ffd43b" }, 16, 10);
    // Lamps and flags stand in the water beside the stage, clear of the walls' path.
    for (const [x, z] of [[-9.4, -7], [9.4, -7], [-9.4, 8], [9.4, 8]]) {
      cyl(deco, m.steel, x, L.floorY / 2 + 2.5, z, 0.16, 0.2, L.floorY + 5, 10);
      const lamp = add(deco, keep(new T.SphereGeometry(0.35, 14, 10)), m.flame, x, L.floorY + 5.1, z);
      lamp.castShadow = false;
    }
    for (const [x, z] of [[-9.4, 0.5], [9.4, 0.5]]) {
      cyl(deco, m.white, x, L.floorY / 2, z, 0.3, 0.35, L.floorY, 10);
      cloths.push(flag(x, z, x > 0 ? m.blueCloth : m.cloth, 5));
    }
    for (let z = 10; z > -42; z -= 6) for (const x of [-12, 12]) {
      const b = cyl(deco, (Math.round(z / 6) % 2) ? m.red : m.white, x, 0.35, z, 0.5, 0.6, 1.2, 14);
      b.userData.bob = z * 0.3 + x;
    }
  }
  // Plank bridges: stone pillars that sink, planks that slide into their housings.
  const padViews = [], plankViews = [];
  if (plankMode) {
    const H = PAD_SIZE / 2, capMat = [painted(0x2fb9a6), painted(0xffb02e), painted(0x41b6ff)];
    for (const q of L.pads) {
      const g = new T.Group();
      g.position.set(q.x, 0, q.z);
      const pillar = box(g, m.granite, 0, (L.floorY - 0.5 + BASE - 3) / 2, 0, PAD_SIZE - 0.3, L.floorY - 0.5 - BASE + 3, PAD_SIZE - 0.3, 2.2);
      const cap = cobbleCap(capMat[(q.row + q.col) % 3]);
      const top = box(g, cap, 0, L.floorY - 0.25, 0, PAD_SIZE, 0.5, PAD_SIZE, 1.6);
      // A ring of studs round the cap so its edge reads from far away.
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(top, m.white, sx * (H - 0.18), 0.27, sz * (H - 0.18), 0.12, 0.12, 0.08, 10);
      root.add(g);
      padViews.push({ g, top, pillar, cap });
    }
    for (const k of L.planks) {
      const g = new T.Group();
      const mat = m.planks.clone();
      mat.emissive = new T.Color(0xffc928);
      mat.emissiveIntensity = 0;
      const len = k.to - k.from;
      const board = box(g, mat, 0, -0.09, 0, len, 0.18, PLANK_W, 1.2);
      // Rails of rope-coloured trim along both edges.
      for (const e of [-1, 1]) box(board, m.hazard, 0, 0.1, e * (PLANK_W / 2 - 0.04), len, 0.03, 0.08, 1.2);
      root.add(g);
      plankViews.push({ g, board, mat, k, len });
      // The housing on each pad edge the plank slides into.
      for (const end of [k.from, k.to]) {
        const hx = k.axis === "x" ? end + (end === k.from ? -0.25 : 0.25) : k.at, hz = k.axis === "z" ? end + (end === k.from ? -0.25 : 0.25) : k.at;
        box(root, m.iron, hx, L.floorY - 0.35, hz, k.axis === "x" ? 0.5 : PLANK_W + 0.3, 0.3, k.axis === "x" ? PLANK_W + 0.3 : 0.5);
      }
    }
    for (let k = 0; k < 28; k++) {
      const a = k * TAU / 28, r = 17;
      const b = cyl(deco, k % 2 ? m.red : m.white, Math.cos(a) * r, 0.35, Math.sin(a) * r, 0.5, 0.6, 1.2, 14);
      b.userData.bob = k * 0.7;
    }
    billboard(0, -16, "PLANK BRIDGES", { bg: "#2a1a12", accent: "#ffc928", fg: "#ffe7a0" }, 14, 9);
    for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      cyl(deco, m.white, x, L.floorY / 2, z, 0.3, 0.35, L.floorY, 10);
      cloths.push(flag(x, z, x > 0 ? m.blueCloth : m.cloth, 6));
    }
  }
  function cobbleCap(paint) {
    // Cobbles on top, a painted band to tell the pads apart.
    return [paint, paint, m.cobble, paint, paint, paint];
  }

  // ---- The newer arenas' own blocks ----
  function arenaBlock(b, w, d) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.kind === "pillar") {
      // A fluted column on a square plinth, its capital square like its footprint.
      const foot = hillMode ? L.floorY : BASE;
      box(root, m.marble, cx, foot + 0.25, cz, w, 0.5, d, 1.3);
      cyl(root, m.marble, cx, (foot + 0.5 + b.top - 0.4) / 2, cz, w * 0.42, w * 0.47, b.top - 0.4 - foot - 0.5, 20);
      box(root, m.marble, cx, b.top - 0.2, cz, w + 0.15, 0.4, d + 0.15, 1.3);
      return;
    }
    if (b.kind === "container") {
      const mat = containerMats[b.tone ?? 0], high = b.top - L.floorY > 3;
      const levels = high ? [[L.floorY, L.floorY + 2.6], [L.floorY + 2.6, b.top]] : [[L.floorY, b.top]];
      levels.forEach(([y0, y1], k) => {
        const mm = k ? containerMats[(b.tone + 2) % 4] : mat;
        box(root, mm, cx, (y0 + y1) / 2, cz, w - 0.02, y1 - y0 - 0.04, d - 0.02, 2.5);
        // Corner posts and the top rail in dark steel.
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
          box(root, m.iron, cx + sx * (w / 2 - 0.08), (y0 + y1) / 2, cz + sz * (d / 2 - 0.08), 0.18, y1 - y0, 0.18);
        for (const e of [-1, 1]) {
          box(root, m.iron, cx, y1 - 0.06, cz + e * (d / 2 - 0.05), w + 0.02, 0.12, 0.12);
          box(root, m.iron, cx + e * (w / 2 - 0.05), y1 - 0.06, cz, 0.12, 0.12, d + 0.02);
        }
        // Door bars on the short ends.
        const long = w > d;
        for (const e of [-1, 1]) for (const u of [-0.45, 0.45]) {
          const bx = long ? cx + e * (w / 2 + 0.02) : cx + u * w * 0.5, bz = long ? cz + u * d * 0.5 : cz + e * (d / 2 + 0.02);
          box(root, m.steel, bx, (y0 + y1) / 2, bz, long ? 0.05 : 0.06, y1 - y0 - 0.4, long ? 0.06 : 0.05);
        }
      });
      return;
    }
    if (b.kind === "crate") {
      box(root, m.crate, cx, (L.floorY + b.top) / 2, cz, w, b.top - L.floorY, d, 1.6);
      for (const y of [L.floorY + 0.12, b.top - 0.12]) box(root, m.wood, cx, y, cz, w + 0.04, 0.1, d + 0.04, 1.6);
      return;
    }
    const top = hillMode ? (b.tone === "dais" ? m.marble : b.tone === "step" ? m.marble : b.kind === "ruin" ? m.ruinBrick : m.sandstone) : m.pierDeck;
    const side = hillMode ? (b.kind === "ruin" ? m.ruinBrick : m.sandstone) : m.concrete;
    const foot = b.kind === "floor" ? BASE : L.floorY;
    const geo = keep(tiledBox(w, b.top - foot, d, hillMode ? 2.2 : 3));
    const mesh = new T.Mesh(geo, [side, side, top, side, side, side]);
    mesh.position.set(cx, (foot + b.top) / 2, cz);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    if (b.tone === "dais") {
      // Gold inlay round the dais: the circle's first home.
      const ring = add(root, keep(new T.RingGeometry(2.3, 2.45, 48)), m.gold, cx, b.top + 0.012, cz);
      ring.rotation.x = -Math.PI / 2;
    }
    if (tagMode && b.kind === "floor") {
      // Yellow lane paint and the pier's edge kerb.
      for (const [x, z, ww, dd] of [[0, -17, 34, 0.35], [0, 17, 34, 0.35], [-17, 0, 0.35, 34], [17, 0, 0.35, 34]])
        box(root, m.hazard, x, b.top + 0.1, z, ww, 0.2, dd, 1.2);
      for (const x of [-7.5, 7.5]) box(root, new T.MeshBasicMaterial({ color: 0xe8c547 }), x, b.top + 0.006, 0, 0.18, 0.01, 30);
    }
  }

  // Colour rush: the LED floor and the board that calls the colour.
  const colorTiles = [];
  let screen = null;
  if (colorMode) {
    const H = GRID * CELL / 2;
    const tileGeo = keep(tiledBox(CELL - 0.12, 0.6, CELL - 0.12, 2));
    for (let i = 0; i < GRID * GRID; i++) {
      const c = cellCenter(i);
      const mat = painted(0xffffff);
      mat.emissive = new T.Color(0x000000);
      const mesh = add(root, tileGeo, mat, c.x, L.floorY - 0.3, c.z);
      colorTiles.push({ mesh, mat, y: L.floorY - 0.3, cell: -1 });
    }
    // The frame under the floor, and a deep pit beneath it.
    for (let k = 0; k <= GRID; k++) {
      const u = -H + k * CELL;
      box(root, m.neonBase, u, L.floorY - 0.45, 0, 0.12, 0.3, GRID * CELL + 0.12);
      box(root, m.neonBase, 0, L.floorY - 0.45, u, GRID * CELL + 0.12, 0.3, 0.12);
    }
    const neon = [new T.MeshBasicMaterial({ color: 0xff3fa4 }), new T.MeshBasicMaterial({ color: 0x3ff2ff })];
    for (const [x, z, w, d, k] of [[0, -H - 0.2, 2 * H + 0.5, 0.15, 0], [0, H + 0.2, 2 * H + 0.5, 0.15, 0], [-H - 0.2, 0, 0.15, 2 * H + 0.5, 1], [H + 0.2, 0, 0.15, 2 * H + 0.5, 1]])
      box(root, neon[k], x, L.floorY - 0.05, z, w, 0.12, d);
    for (const [x, z] of [[-H - 1.2, -H - 1.2], [H + 1.2, -H - 1.2], [-H - 1.2, H + 1.2], [H + 1.2, H + 1.2]]) {
      cyl(deco, m.iron, x, L.floorY / 2 + 2.5, z, 0.18, 0.24, L.floorY + 5, 10);
      const lamp = add(deco, keep(new T.SphereGeometry(0.4, 14, 10)), neon[(x > 0) === (z > 0) ? 0 : 1], x, L.floorY + 5.2, z);
      lamp.castShadow = false;
    }
    // The board: a big screen on a truss behind the stage.
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const tex = own(new T.CanvasTexture(canvas));
    tex.colorSpace = T.SRGBColorSpace;
    const sy = L.floorY + 8.5, sz = -H - 9;
    for (const dx of [-6.2, 6.2]) cyl(deco, m.steel, dx, sy / 2, sz - 0.3, 0.28, 0.34, sy + 2, 10);
    box(deco, m.iron, 0, sy, sz - 0.25, 12.6, 6.6, 0.4);
    const face = add(deco, keep(new T.PlaneGeometry(12, 6)), new T.MeshBasicMaterial({ map: tex }), 0, sy, sz);
    face.castShadow = false;
    screen = { canvas, tex, key: "" };
    for (let k = 0; k < 24; k++) {
      const a = k * TAU / 24, r = H + 6.5;
      const b = cyl(deco, k % 2 ? m.red : m.white, Math.cos(a) * r, 0.35, Math.sin(a) * r, 0.5, 0.6, 1.2, 14);
      b.userData.bob = k * 0.7;
    }
  }
  function drawScreen(board) {
    const show = board?.safe != null && board.phase !== "rest" && board.phase !== "done";
    const key = board ? board.phase + ":" + board.round + ":" + board.safe + ":" + Math.ceil(board.left * 10) : "none";
    if (key === screen.key) return;
    screen.key = key;
    const g = screen.canvas.getContext("2d"), w = 1024, h = 512;
    g.fillStyle = "#0d0b16";
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (show) {
      const col = COLORS[board.safe];
      g.fillStyle = col.hex;
      g.fillRect(40, 40, w - 80, 300);
      g.fillStyle = board.safe === 2 ? "#1a1420" : "#ffffff";
      g.font = "900 190px 'Noto Sans SC', 'PingFang SC', sans-serif";
      g.fillText(col.name, w / 2, 196);
      g.fillStyle = "#ffffff";
      g.font = "900 120px 'Barlow Condensed', sans-serif";
      g.fillText(board.phase === "drop" ? "DROP!" : board.left.toFixed(1), w / 2, 430);
    } else {
      g.fillStyle = "#ff3fa4";
      g.font = "900 150px 'Barlow Condensed', sans-serif";
      g.fillText("COLOR RUSH", w / 2, 190);
      g.fillStyle = "#3ff2ff";
      g.font = "800 90px 'Barlow Condensed', sans-serif";
      g.fillText(board?.round ? "ROUND " + board.round : board?.phase === "done" ? "FINAL" : "GET READY", w / 2, 380);
    }
    screen.tex.needsUpdate = true;
  }

  // Ice layers: three stacked fields of hexagonal floes.
  const hexLayers = [];
  if (hexMode) {
    const geo = keep(new T.CylinderGeometry(HEX_SIZE * 0.95, HEX_SIZE * 0.9, 0.5, 6));
    geo.rotateY(Math.PI / 6);
    const tints = [0xeef9ff, 0x9fe6ee, 0x7fb0f0];
    const iceNormal = tex("/materials/lighthouse-plaster-normal.webp");
    L.layers.forEach((top, layer) => {
      // Frosted tops, glassier blue flanks.
      const frost = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, normalMap: iceNormal, normalScale: new T.Vector2(0.6, 0.6) });
      const flank = new T.MeshStandardMaterial({ color: 0x8fc3df, roughness: 0.2, metalness: 0.1, emissive: new T.Color(0x0b2a40) });
      const mesh = new T.InstancedMesh(geo, [flank, frost, flank], L.cells.length);
      mesh.castShadow = mesh.receiveShadow = true;
      const base = new T.Color(tints[layer]);
      const dummy = new T.Object3D();
      L.cells.forEach((c) => {
        dummy.position.set(c.x, top - 0.25, c.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(c.i, dummy.matrix);
        const shade = 0.9 + 0.1 * Math.sin(c.q * 1.7 + c.r * 2.3);
        mesh.setColorAt(c.i, base.clone().multiplyScalar(shade));
      });
      root.add(mesh);
      hexLayers.push({ mesh, base, top, dummy, dirty: new Set() });
    });
    // Icebergs in the water below.
    for (let i = 0; i < 14; i++) {
      const a = i * TAU / 14 + rand(), r = 22 + rand() * 18, size = 2 + rand() * 4;
      const berg = add(deco, keep(new T.DodecahedronGeometry(1, 0)), m.white, Math.cos(a) * r, size * 0.2, Math.sin(a) * r);
      berg.scale.set(size, size * (0.6 + rand()), size);
      berg.rotation.y = rand() * 3;
    }
    billboard(0, -18, "ICE LAYERS", { bg: "#0f3550", accent: "#9fe3f0" }, 14, L.layers[0] + 4);
  }

  // King of the hill: braziers, banners and the moving circle of light.
  let zoneRing = null, zoneNext = null, zoneBeam = null, crown = null;
  if (hillMode) {
    const brazier = (x, z) => {
      cyl(deco, m.iron, x, L.floorY + 0.7, z, 0.14, 0.22, 1.4, 8);
      cyl(deco, m.gold, x, L.floorY + 1.5, z, 0.55, 0.3, 0.4, 12);
      const fire = add(deco, keep(new T.ConeGeometry(0.38, 1, 10)), m.flame, x, L.floorY + 2.1, z);
      fire.castShadow = false;
      fire.userData.flicker = x * 3 + z;
    };
    for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) brazier(x, z);
    for (const [x, z] of [[-13.2, -7], [13.2, 7], [-13.2, 7], [13.2, -7]]) cloths.push(flag(x, z, x > 0 ? m.blueCloth : m.cloth, 6));
    // Cliffs under the summit.
    for (let i = 0; i < 18; i++) {
      const a = i * TAU / 18, r = 15 + rand() * 4, size = 4 + rand() * 4;
      const crag = add(deco, rock, m.granite, Math.cos(a) * r, L.floorY - size * 0.95, Math.sin(a) * r);
      crag.scale.set(size, size * 1.2, size);
      crag.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    }
    const ringMat = new T.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false });
    zoneRing = add(root, keep(new T.RingGeometry(2.55, 2.8, 64)), ringMat);
    zoneRing.rotation.x = -Math.PI / 2;
    zoneRing.castShadow = zoneRing.receiveShadow = false;
    const fillMat = new T.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false });
    const fill = new T.Mesh(keep(new T.CircleGeometry(2.55, 48)), fillMat);
    fill.position.z = 0.001;
    zoneRing.add(fill);
    zoneRing.userData.fill = fillMat;
    zoneBeam = add(root, keep(new T.CylinderGeometry(2.8, 2.8, 7, 48, 1, true)), new T.MeshBasicMaterial({ color: 0xffe7a0, transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false }));
    zoneBeam.castShadow = zoneBeam.receiveShadow = false;
    const dashes = new T.Group();
    for (let k = 0; k < 16; k++) {
      const seg = new T.Mesh(keep(new T.RingGeometry(2.55, 2.8, 6, 1, k * TAU / 16, TAU / 32)), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }));
      dashes.add(seg);
    }
    dashes.rotation.x = -Math.PI / 2;
    root.add(dashes);
    zoneNext = dashes;
    crown = new T.Group();
    cyl(crown, m.gold, 0, 0, 0, 0.42, 0.42, 0.3, 18);
    for (let k = 0; k < 6; k++) {
      const a = k * TAU / 6;
      add(crown, keep(new T.ConeGeometry(0.1, 0.38, 6)), m.gold, Math.cos(a) * 0.38, 0.32, Math.sin(a) * 0.38);
    }
    root.add(crown);
    billboard(0, -19, "KING OF THE HILL", { bg: "#3a2410", accent: "#ffd25a", fg: "#ffe7a0" }, 16, L.floorY + 7);
  }

  // Shark tag: a crane, bollards and lamps on the pier; fins over the sharks.
  const finPool = new Map();
  let finGeo = null, finMat = null, sharkRingMat = null;
  if (tagMode) {
    for (let x = -16; x <= 16; x += 4) for (const z of [-17.6, 17.6]) {
      cyl(deco, m.iron, x, L.floorY + 0.3, z, 0.22, 0.28, 0.6, 10);
      cyl(deco, m.wood, x, L.floorY / 2 - 1, z + Math.sign(z) * 0.6, 0.35, 0.35, L.floorY + 3, 10);
    }
    for (const [x, z] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
      cyl(deco, m.steel, x, L.floorY + 3, z, 0.14, 0.18, 6, 8);
      const lamp = add(deco, keep(new T.SphereGeometry(0.3, 12, 8)), m.flame, x, L.floorY + 6.1, z);
      lamp.castShadow = false;
    }
    // A gantry crane straddling the back row.
    for (const x of [-15, 15]) for (const z of [-15.5, -12.5]) box(deco, m.orange, x, L.floorY + 5, z, 0.6, 10, 0.6);
    box(deco, m.orange, 0, L.floorY + 10.2, -14, 31, 0.9, 3.6);
    box(deco, m.iron, -3, L.floorY + 9.2, -14, 2.4, 1.2, 2.4);
    cyl(deco, m.steel, -3, L.floorY + 7.5, -14, 0.05, 0.05, 3, 6);
    billboard(0, -23, "SHARK TAG", { bg: "#0d2c44", accent: "#ff5a4a" }, 14, L.floorY + 14);
    const fin = new T.Shape();
    fin.moveTo(-0.45, 0);
    fin.quadraticCurveTo(0, 0.25, 0.25, 0.95);
    fin.quadraticCurveTo(0.3, 0.4, 0.45, 0);
    finGeo = keep(new T.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: false }));
    finGeo.translate(0, 0, -0.04);
    finMat = new T.MeshStandardMaterial({ color: 0x5a6b78, roughness: 0.5, emissive: new T.Color(0x220000) });
    sharkRingMat = new T.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false });
  }
  function syncFins(state, clock) {
    const sharks = state.course?.sharks ?? {}, seen = new Set();
    const penned = (state.course?.release ?? 0) > (state.course?.t ?? 0);
    for (const p of state.players) {
      if (sharks[p.id] == null || p.space !== "field" || p.spectating) continue;
      seen.add(p.id);
      let g = finPool.get(p.id);
      if (!g) {
        g = new T.Group();
        const f = new T.Mesh(finGeo, finMat);
        f.position.y = 2.25;
        g.add(f);
        const ring = new T.Mesh(keep(new T.RingGeometry(0.75, 0.95, 32)), sharkRingMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        g.add(ring);
        root.add(g);
        finPool.set(p.id, g);
      }
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = (p.yaw ?? 0) + Math.PI / 2;
      g.children[0].position.y = 2.25 + Math.sin(clock * 4 + p.x) * 0.06;
      g.children[1].scale.setScalar(penned ? 1 : 1 + 0.12 * Math.sin(clock * 8));
    }
    for (const [pid, g] of finPool) if (!seen.has(pid)) { root.remove(g); finPool.delete(pid); }
  }

  // ---- Bodies (machines and live traps) ----
  function buildBody(b) {
    const g = new T.Group();
    if (b.model === "sweeper") {
      const bar = cyl(g, m.redWhite, 0, 0, 0, b.r, b.r, b.length, 14);
      bar.rotation.z = Math.PI / 2;
      cyl(g, m.iron, 0, -0.3, 0, 0.6, 0.8, 0.6, 18);
      cyl(g, m.hazard, 0, 0.15, 0, 0.45, 0.45, 0.35, 18);
    } else if (b.model === "hammer" || b.model === "pendulum") {
      // Built around the pivot; the group turns with the swing.
      const arm = cyl(g, m.steel, 0, -b.arm / 2, 0, 0.12, 0.16, b.arm, 10);
      arm.castShadow = true;
      if (b.model === "hammer") {
        box(g, m.iron, 0, -b.arm, 0, b.w, b.h, b.d);
        box(g, m.orange, 0, -b.arm, 0, b.w + 0.04, b.h * 0.35, b.d + 0.04);
      } else {
        const blade = add(g, keep(new T.CylinderGeometry(1.5, 1.5, 0.22, 24, 1, false, -Math.PI / 2 - 0.9, 1.8)), m.steel, 0, -b.arm + 0.4, 0);
        blade.rotation.x = Math.PI / 2;
        blade.rotation.z = Math.PI;
        box(g, m.iron, 0, -b.arm + 0.55, 0, 0.5, 0.9, 0.5);
      }
      cyl(g, m.iron, 0, 0, 0, 0.3, 0.3, 0.6, 12).rotation.x = Math.PI / 2;
    } else if (b.model === "piston") {
      box(g, m.iron, 0, 0, 0, b.w, b.h, b.d);
      box(g, m.orange, 0, 0, 0, b.w + 0.04, b.h * 0.4, b.d + 0.04);
      g.userData.rod = box(g, m.steel, 0, 0, 0, 1, 0.5, 0.6);
    } else if (b.model === "ball") {
      add(g, keep(new T.SphereGeometry(b.r, 28, 18)), m.ball);
    } else if (b.model === "boulder") {
      const rockMesh = add(g, keep(new T.IcosahedronGeometry(b.r, 2)), m.granite);
      rockMesh.scale.set(1, 0.96, 1.02);
    } else if (b.model === "slider") {
      box(g, m.redWhite, 0, 0, 0, b.w, b.h, b.d, 2.5);
      box(g, m.iron, 0, b.h / 2 + 0.1, 0, b.w + 0.1, 0.2, b.d + 0.1);
    } else if (b.model === "press") {
      box(g, m.iron, 0, 0, 0, b.w, b.h, b.d);
      box(g, m.hazard, 0, -b.h / 2 + 0.15, 0, b.w + 0.04, 0.3, b.d + 0.04, 1.2);
      cyl(g, m.steel, 0, b.h / 2 + 3, 0, 0.35, 0.35, 6, 12);
    } else if (b.model === "punch") {
      add(g, keep(new T.SphereGeometry(0.75, 18, 12)), m.glove).scale.set(0.9, 0.85, 1);
      box(g, m.white, 0, -0.1, 0, 0.6, 0.6, 1.2);
      g.userData.rod = cyl(g, m.steel, 0, 0, 0, 0.18, 0.18, 1, 8);
      g.userData.rod.rotation.z = Math.PI / 2;
    } else if (b.model === "dart") {
      const shaft = cyl(g, m.wood, 0, 0, 0, 0.04, 0.04, 0.9, 6);
      shaft.rotation.z = Math.PI / 2;
      const tip = add(g, keep(new T.ConeGeometry(0.08, 0.25, 8)), m.steel, -0.55, 0, 0);
      tip.rotation.z = Math.PI / 2;
      g.userData.flip = true;
    } else if (b.model === "spikes") {
      const cone = keep(new T.ConeGeometry(0.16, 0.9, 6));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) add(g, cone, m.steel, -1.2 + i * 0.6, 0, -1.2 + j * 0.6);
    } else if (b.model === "flame") {
      // Sheets of fire across the corridor: additive cones that flicker, plus a hot core.
      const cone = keep(new T.ConeGeometry(0.55, 2.6, 7, 1, true));
      const outer = flameMats[0], inner = flameMats[1];
      const cols = Math.max(4, Math.round(b.w / 0.9)), rows = Math.round(b.d / 0.9);
      const flames = [];
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = -b.w / 2 + (i + 0.5) * b.w / cols, z = -b.d / 2 + (j + 0.5) * b.d / rows;
        const f = add(g, cone, (i + j) % 3 ? outer : inner, x, -b.h / 2 + 1.3, z);
        f.userData.seed = i * 7.3 + j * 3.1;
        flames.push(f);
      }
      g.userData.flames = flames;
      g.userData.w = b.w;
    } else if (b.model === "anvil") {
      box(g, m.iron, 0, 0, 0, b.w, b.h, b.d);
      box(g, m.iron, 0, b.h / 2 + 0.25, 0, b.w * 0.6, 0.5, b.d * 0.6);
      cyl(g, m.steel, 0, b.h / 2 + 5, 0, 0.08, 0.08, 10, 6);
    }
    return g;
  }
  function syncBody(g, b) {
    if (b.model === "hammer" || b.model === "pendulum") {
      g.position.set(b.pivot[0], b.pivot[1], b.pivot[2]);
      g.rotation.z = b.tilt;
      return;
    }
    g.position.set(b.x, b.y, b.z);
    if (b.model === "sweeper") g.rotation.y = -b.angle;
    else if (b.model === "ball" || b.model === "boulder") g.rotation.x = b.spin;
    else if (b.model === "piston" || b.model === "punch") {
      const rod = g.userData.rod, len = Math.max(0.02, Math.abs(b.x - b.originX));
      rod.scale.set(b.model === "punch" ? 1 : len, b.model === "punch" ? len : 1, 1);
      rod.position.x = (b.originX - b.x) / 2;
    } else if (b.model === "dart") g.rotation.y = b.vx > 0 ? Math.PI : 0;
    else if (b.model === "spikes") g.scale.y = Math.max(0.01, b.h / 0.9);
    else if (b.model === "flame") {
      const now = performance.now() / 1000, w = g.userData.w, from = b.side * w / 2;
      for (const f of g.userData.flames) {
        // The jet reaches across from the dragon's side of the corridor.
        const along = (from - f.position.x) * b.side / w;
        const lit = b.reach >= 1 - along ? 1 : 0;
        const k = lit * b.fade * (0.75 + 0.35 * Math.sin(now * 17 + f.userData.seed));
        f.scale.set(0.8 + 0.3 * k, Math.max(0.01, k), 0.8 + 0.3 * k);
        f.visible = k > 0.02;
      }
    }
  }
  const flameMats = [0xff5a14, 0xffd23a].map((color) => own(new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })));
  const bodyPool = new Map();
  let pusherMesh = null;
  function buildPusher() {
    const g = new T.Group(), W = 44, H = 7;
    box(g, m.iron, 0, H / 2, 0, W, H, 0.7, 2);
    // Hazard bands and a row of rams on the face that does the pushing.
    for (const y of [0.9, H - 0.6]) box(g, m.redWhite, 0, y, 0.38, W, 0.5, 0.08, 2);
    for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 4) box(g, m.steel, x, 2.2, 0.6, 1.2, 1.2, 0.5, 1);
    for (const x of [-W / 2, W / 2]) box(g, m.iron, x, H / 2, -0.6, 0.8, H + 0.6, 1.6, 2);
    g.visible = false;
    root.add(g);
    return g;
  }

  // ---- Dormant traps (what the warden has set) ----
  const plates = Object.fromEntries(TRAPS.map((t) => [t.id, own(iconPlate(t.icon, "#ffd27a"))]));
  const plateGeo = keep(new T.PlaneGeometry(2.2, 2.2));
  plateGeo.rotateX(-Math.PI / 2);
  const fixtures = new Map();
  function buildFixture(trap) {
    const g = new T.Group();
    const plateMat = new T.MeshBasicMaterial({ map: plates[trap.kind], transparent: true, depthWrite: false, color: 0xffffff });
    const plate = new T.Mesh(plateGeo, plateMat);
    plate.position.set(trap.x, trap.floor + 0.03, trap.z);
    plate.renderOrder = 3;
    g.add(plate);
    g.userData.plate = plate;
    const wallX = trap.cx + trap.side * (trap.hw + 0.25);
    if (trap.kind === "boulder") {
      const b = add(g, keep(new T.IcosahedronGeometry(1.45, 2)), m.granite, trap.x, trap.floor + 1.45, trap.z - 5);
      g.userData.idle = b;
    } else if (trap.kind === "punch" || trap.kind === "darts" || trap.kind === "fan") {
      const housing = box(g, m.iron, wallX, trap.floor + (trap.kind === "fan" ? 1.6 : 1.1), trap.z, 0.5, trap.kind === "fan" ? 3 : 1.6, trap.kind === "darts" ? 5 : trap.kind === "fan" ? 3 : 1.8);
      housing.material = m.iron;
      if (trap.kind === "fan") {
        const rotor = new T.Group();
        rotor.position.set(wallX - trap.side * 0.35, trap.floor + 1.6, trap.z);
        for (let i = 0; i < 4; i++) {
          const blade = box(rotor, m.steel, 0, 0.6, 0, 0.06, 1.2, 0.35);
          const holder = new T.Group();
          holder.add(blade);
          holder.rotation.x = i * Math.PI / 2;
          rotor.add(holder);
        }
        g.add(rotor);
        g.userData.rotor = rotor;
      }
      if (trap.kind === "darts") for (let j = -2; j <= 2; j++)
        box(g, m.rubber, wallX - trap.side * 0.26, trap.floor + 0.45, trap.z + j * 1.1, 0.04, 0.16, 0.4);
    } else if (trap.kind === "pendulum") {
      box(g, m.wood, trap.cx, trap.floor + 7.2, trap.z, trap.hw * 2 + 1.5, 0.5, 0.6);
      for (const x of [trap.cx - trap.hw - 0.4, trap.cx + trap.hw + 0.4]) cyl(g, m.wood, x, trap.floor + 3.6, trap.z, 0.2, 0.25, 7.2, 8);
      const rest = buildBody({ model: "pendulum", arm: 5.6, w: 1.4, h: 1.5, d: 2.4 });
      rest.position.set(trap.cx, trap.floor + 7, trap.z);
      g.add(rest);
      g.userData.idle = rest;
    } else if (trap.kind === "sweeper") {
      cyl(g, m.iron, trap.cx, trap.floor + 0.25, trap.z, 0.6, 0.8, 0.5, 16);
    } else if (trap.kind === "anvil") {
      const a = buildBody({ model: "anvil", w: 2.6, h: 1.4, d: 2.6 });
      a.position.set(trap.x, trap.floor + 9.7, trap.z);
      g.add(a);
      g.userData.idle = a;
    } else if (trap.kind === "trapdoor") {
      const leaves = [];
      for (const s of [-1, 1]) {
        const hinge = new T.Group();
        hinge.position.set(trap.x + s * 1.6, trap.floor - 0.06, trap.z);
        const leaf = box(hinge, m.planks, -s * 0.8, 0, 0, 1.6, 0.1, 3.2, 1.6);
        leaf.receiveShadow = true;
        g.add(hinge);
        leaves.push([hinge, s]);
      }
      // The pit under the door.
      const pit = box(g, new T.MeshBasicMaterial({ color: 0x07090b }), trap.x, trap.floor - 0.12, trap.z, 3.15, 0.02, 3.15);
      pit.visible = false;
      g.userData.leaves = leaves;
      g.userData.pit = pit;
    } else if (trap.kind === "spikes") {
      box(g, m.iron, trap.x, trap.floor + 0.02, trap.z, 3, 0.04, 3, 0.6);
    } else if (trap.kind === "dragon") {
      // A stone dragon's head set in the wall, jaws towards the corridor.
      const head = new T.Group(), s = trap.side;
      head.position.set(wallX, trap.floor + 2.1, trap.z);
      head.rotation.y = s > 0 ? Math.PI : 0;
      box(head, m.granite, 0.35, 0.25, 0, 1.3, 1.2, 1.5);
      box(head, m.granite, 1.25, 0.4, 0, 1.1, 0.55, 1.1);
      box(head, m.granite, 1.15, -0.32, 0, 1.0, 0.3, 1.0);
      const hornGeo = keep(new T.ConeGeometry(0.16, 0.9, 6));
      for (const z of [-0.5, 0.5]) {
        const horn = add(head, hornGeo, m.iron, 0.05, 1.05, z);
        horn.rotation.z = 0.6;
      }
      const eyeMat = new T.MeshBasicMaterial({ color: 0x4a1a10 });
      for (const z of [-0.42, 0.42]) box(head, eyeMat, 0.95, 0.62, z, 0.18, 0.14, 0.12);
      const maw = box(head, eyeMat, 1.72, 0.05, 0, 0.1, 0.32, 0.8);
      g.add(head);
      g.userData.eyes = eyeMat;
      g.userData.maw = maw;
      box(g, m.iron, trap.cx, trap.floor + 0.02, trap.z, trap.hw * 2, 0.04, DRAGON_DEPTH, 0.35);
    }
    root.add(g);
    return g;
  }

  // ---- Warnings ----
  const warnMat = (color) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { tint: { value: new T.Color(color) }, level: { value: 1 }, clock: { value: 0 }, size: { value: new T.Vector2(1, 1) }, shadow: { value: 0 } },
    vertexShader: `varying vec2 tile;void main(){tile=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 tile;uniform vec3 tint;uniform vec2 size;uniform float level,clock,shadow;
      void main(){
        vec2 edge=min(tile,1.-tile)*size;float rim=1.-smoothstep(.06,.22,min(edge.x,edge.y));
        float hatch=smoothstep(.5,.7,fract((tile.x*size.x+tile.y*size.y)*.6-clock*1.5));
        float flash=.7+.3*sin(clock*14.);
        float r=length(tile-.5)*2.;
        float a=shadow>.5?level*(1.-smoothstep(.55,1.,r))*.7:level*flash*(.14+rim*.7+hatch*.16);
        gl_FragColor=vec4(shadow>.5?vec3(0.):tint,a);
        #include <colorspace_fragment>
      }`,
  });
  const warnGeo = keep(new T.PlaneGeometry(1, 1));
  warnGeo.rotateX(-Math.PI / 2);
  const warnPool = [];

  // ---- Fan streaks ----
  const streakGeo = new T.BufferGeometry();
  const streakCount = 60, streakPos = new T.BufferAttribute(new Float32Array(streakCount * 6), 3).setUsage(T.DynamicDrawUsage);
  streakGeo.setAttribute("position", streakPos);
  keep(streakGeo);
  const streakMat = new T.LineBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.7, depthWrite: false });
  const streaks = new T.LineSegments(streakGeo, streakMat);
  streaks.frustumCulled = false;
  root.add(streaks);

  function update(frame, state, clock, camera = null) {
    water.uniforms.clock.value = clock;
    for (const c of cloths) {
      c.rotation.y = Math.sin(clock * 3 + c.userData.flutter) * 0.25;
    }
    deco.children.forEach((o) => {
      if (o.userData.bob != null) o.position.y = 0.35 + Math.sin(clock * 1.6 + o.userData.bob) * 0.12;
      if (o.userData.flicker != null) o.scale.set(1, 0.85 + 0.3 * Math.abs(Math.sin(clock * 9 + o.userData.flicker)), 1);
    });
    if (root.userData.gate) {
      const open = state.phase === "impact" ? 1 : 0;
      const g = root.userData.gate;
      g.position.y += ((L.floorY + open * 4.3) - g.position.y) * 0.08;
    }
    // Arena walls and falling tiles.
    const liveWalls = new Set();
    for (const w of frame?.walls ?? []) {
      liveWalls.add(w.key);
      let g = wallPool.get(w.key);
      if (!g) wallPool.set(w.key, (g = buildWall(w)));
      g.position.set(0, L.floorY - (1 - w.rise) * (WALL_TOP + 3.5), w.z);
      // A wall the camera is inside (or just behind) turns see-through.
      const near = camera ? Math.abs(camera.position.z - w.z) : 99;
      g.userData.mat.opacity = near < 1.5 ? 0.18 : near < 3.5 ? 0.18 + 0.82 * (near - 1.5) / 2 : 1;
      g.userData.mat.depthWrite = g.userData.mat.opacity > 0.99;
    }
    for (const [key, g] of wallPool) if (!liveWalls.has(key)) { root.remove(g); g.userData.mat.dispose(); wallPool.delete(key); }
    if (padViews.length && frame?.pads) {
      for (const st of frame.pads) {
        const v = padViews[st.i];
        v.g.position.y = -st.down * 7 + (st.warn > 0 ? Math.sin(clock * 40 + st.i) * 0.03 * st.warn : 0);
        v.g.visible = st.down < 0.99;
        const scale = st.half / (PAD_SIZE / 2);
        v.top.scale.set(scale, 1, scale);
        const flash = st.warn > 0 ? (0.35 + 0.45 * st.warn) * (0.55 + 0.45 * Math.sin(clock * 14)) : 0;
        v.top.material = flash > 0 ? warnCap : v.cap;
        warnCapMat.emissiveIntensity = 0.3 + 0.5 * Math.abs(Math.sin(clock * 9));
      }
      for (const st of frame.planks) {
        const v = plankViews[st.i], k = v.k, [lo, hi] = plankSpan(L, state.course?.plan, k, st.extent), n = hi - lo;
        v.g.visible = n > 0.02;
        v.board.scale.x = Math.max(0.001, n / v.len);
        const mid = (lo + hi) / 2;
        if (k.axis === "x") v.g.position.set(mid, L.floorY, k.at);
        else { v.g.position.set(k.at, L.floorY, mid); v.g.rotation.y = Math.PI / 2; }
        v.mat.emissiveIntensity = st.warn > 0 ? 0.25 + 0.45 * Math.abs(Math.sin(clock * 11)) : 0;
      }
    }
    if (tileMeshes.length) {
      const states = new Map((frame?.tiles ?? []).map((tile) => [tile.i, tile]));
      for (const entry of tileMeshes) {
        if (!entry) continue;
        const st = states.get(entry.tile.i), { mesh, mat } = entry;
        if (!st) { mesh.visible = true; mesh.position.set(0, L.floorY, 0); mesh.rotation.set(0, 0, 0); mat.emissiveIntensity = 0; continue; }
        if (st.fall == null) {
          const shake = 0.04 * st.warn;
          mesh.position.set(Math.sin(clock * 47 + entry.tile.i) * shake, L.floorY + Math.sin(clock * 31 + entry.tile.i) * shake * 0.5, Math.cos(clock * 41 + entry.tile.i) * shake);
          mat.emissiveIntensity = (0.25 + 0.35 * st.warn) * (0.6 + 0.4 * Math.sin(clock * 16));
        } else {
          const drop = 4.9 * st.fall * st.fall;
          mesh.position.set(0, L.floorY - drop, 0);
          mesh.visible = drop < 9;
          mat.emissiveIntensity = 0.2;
        }
      }
    }
    if (colorTiles.length) {
      const board = frame?.board;
      drawScreen(board);
      for (let i = 0; i < colorTiles.length; i++) {
        const tile = colorTiles[i], k = board ? Number(board.cells[i]) : i % COLORS.length;
        if (tile.cell !== k) { tile.cell = k; tile.mat.color.set(COLORS[k].hex); tile.mat.emissive.set(COLORS[k].hex); }
        const safe = board?.safe != null && k === board.safe;
        const down = board?.phase === "drop" && board.safe != null && !safe;
        const target = down ? L.floorY - 9 : L.floorY - 0.3;
        tile.y += (target - tile.y) * (down ? 0.08 : 0.15);
        tile.mesh.position.y = tile.y;
        tile.mesh.visible = tile.y > L.floorY - 8.5;
        const live = board?.phase === "show" && board.safe != null;
        tile.mat.emissiveIntensity = live ? (safe ? 0.45 + 0.25 * Math.sin(clock * 10) : 0.04) : 0.18;
      }
    }
    if (hexLayers.length) {
      const cracked = new Map((frame?.tiles ?? []).map((tile) => [tile.key, tile]));
      const hot = new T.Color(0xff8a6a);
      hexLayers.forEach((layer, k) => {
        const { mesh, dummy, top, base, dirty } = layer;
        let touched = false;
        for (const key of dirty) if (!cracked.has(key)) {
          // A new round: the floe is whole again.
          const i = Number(key.split(":")[1]), c = L.cells[i];
          dummy.position.set(c.x, top - 0.25, c.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, base);
          dirty.delete(key);
          touched = true;
        }
        for (const st of frame?.tiles ?? []) {
          if (st.layer !== k) continue;
          const c = L.cells[st.i];
          dirty.add(st.key);
          touched = true;
          if (st.fall == null) {
            const shake = 0.05 * st.crack;
            dummy.position.set(c.x + Math.sin(clock * 53 + st.i) * shake, top - 0.25 - 0.08 * st.crack, c.z + Math.cos(clock * 47 + st.i) * shake);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(1);
            mesh.setColorAt(st.i, base.clone().lerp(hot, 0.35 + 0.5 * st.crack));
          } else {
            const drop = 4.9 * st.fall * st.fall;
            dummy.position.set(c.x, top - 0.25 - drop, c.z);
            dummy.rotation.set(st.fall * 2.1, 0, st.fall * 1.3);
            dummy.scale.setScalar(Math.max(0.001, 1 - st.fall * 1.6));
          }
          dummy.updateMatrix();
          mesh.setMatrixAt(st.i, dummy.matrix);
        }
        if (touched) {
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      });
    }
    if (zoneRing) {
      const z = frame?.zone;
      zoneRing.visible = zoneBeam.visible = crown.visible = Boolean(z);
      if (z) {
        zoneRing.position.set(z.x, z.y + 0.03, z.z);
        zoneBeam.position.set(z.x, z.y + 3.5, z.z);
        crown.position.set(z.x, z.y + 3.4 + Math.sin(clock * 2) * 0.15, z.z);
        crown.rotation.y = clock * 0.9;
        const held = state.course?.hold, contested = held === "contested";
        const tint = contested ? 0xff7a4a : held ? 0x8cffc8 : 0xffd25a;
        zoneRing.material.color.set(tint);
        zoneRing.userData.fill.color.set(tint);
        zoneRing.userData.fill.opacity = 0.14 + 0.06 * Math.sin(clock * 5);
        zoneBeam.material.color.set(tint);
        const ending = z.next ? 0.5 + 0.5 * Math.sin(clock * 14) : 1;
        zoneRing.material.opacity = 0.85 * ending;
      }
      zoneNext.visible = Boolean(z?.next);
      if (z?.next) {
        zoneNext.position.set(z.next.x, z.next.y + 0.04, z.next.z);
        zoneNext.rotation.z = clock * 0.8;
      }
    }
    if (finGeo) syncFins(state, clock);
    // Live bodies by key.
    const seen = new Set();
    for (const b of frame?.bodies ?? []) {
      const layout = [b.model, b.key, b.w, b.d, b.length, b.r].join(":");
      seen.add(b.key);
      let entry = bodyPool.get(b.key);
      if (entry && entry.layout !== layout) {
        root.remove(entry.group);
        entry = null;
      }
      if (!entry) {
        entry = { layout, group: buildBody(b) };
        bodyPool.set(b.key, entry);
        root.add(entry.group);
      }
      syncBody(entry.group, b);
    }
    for (const [key, entry] of bodyPool) if (!seen.has(key)) {
      root.remove(entry.group);
      bodyPool.delete(key);
    }
    // The big pusher: rises at the throne, then sweeps the whole castle back to the gate.
    const plate = frame?.pusher;
    if (plate && !pusherMesh) pusherMesh = buildPusher();
    if (pusherMesh) {
      pusherMesh.visible = Boolean(plate);
      if (plate) pusherMesh.position.set(0, L.floorY - 7.2 * plate.warn, plate.z);
    }
    // Dormant traps.
    const traps = state.course?.traps ?? [];
    const ids = new Set(traps.map((t) => t.id));
    for (const [tid, g] of fixtures) if (!ids.has(tid)) {
      root.remove(g);
      g.userData.plate.material.dispose();
      fixtures.delete(tid);
    }
    const t = frame?.time ?? 0;
    for (const trap of traps) {
      let g = fixtures.get(trap.id);
      if (!g) fixtures.set(trap.id, (g = buildFixture(trap)));
      const live = trapLive(trap, t);
      const ready = trapReady(trap, t);
      g.userData.plate.material.color.set(live ? 0xff6a3a : ready ? (trap.auto ? 0x7fe8ff : 0xffffff) : 0x6c7378);
      g.userData.plate.material.opacity = live ? 0.95 : 0.75;
      if (g.userData.idle) g.userData.idle.visible = !live;
      if (g.userData.rotor) g.userData.rotor.rotation.x += live && live.u >= 0 ? 0.6 : 0.02;
      if (g.userData.eyes) g.userData.eyes.color.setHex(live ? (Math.sin(clock * 20) > 0 ? 0xffd23a : 0xff3a14) : ready ? 0xb2381c : 0x4a1a10);
      if (g.userData.leaves) {
        const hole = frame?.holes?.find((h) => h.key === "hole" + trap.id);
        const open = hole ? hole.open : 0;
        for (const [hinge, s] of g.userData.leaves) hinge.rotation.z = s * open * 1.45;
        g.userData.pit.visible = open > 0.02;
        g.userData.plate.visible = !open;
      }
    }
    // Warnings.
    const warnings = frame?.warnings ?? [];
    for (let i = 0; i < Math.max(warnPool.length, warnings.length); i++) {
      const w = warnings[i];
      let piece = warnPool[i];
      if (!w) { if (piece) piece.visible = false; continue; }
      if (!piece) {
        piece = new T.Mesh(warnGeo, warnMat("#ff9e34"));
        piece.renderOrder = 4;
        root.add(piece);
        warnPool[i] = piece;
      }
      piece.visible = true;
      piece.position.set(w.x, L.floorY + 0.03, w.z);
      piece.scale.set(w.w, 1, w.d);
      const u = piece.material.uniforms;
      u.level.value = w.level;
      u.clock.value = clock;
      u.size.value.set(w.w, w.d);
      u.shadow.value = w.style === "shadow" ? 1 : 0;
      u.tint.value.set(w.style === "mint" ? "#78f1c5" : w.style === "fire" ? "#ff3418" : "#ff9e34");
    }
    // Fan wind.
    const zones = frame?.zones ?? [];
    streaks.visible = zones.length > 0;
    if (zones.length) {
      for (let j = 0; j < streakCount; j++) {
        const z = zones[j % zones.length], seed = j * 12.9898;
        const f = ((clock * 1.4 + (Math.sin(seed) * 0.5 + 0.5)) % 1);
        const dir = Math.sign(z.ax) || 1;
        const x = z.x - dir * z.w / 2 + dir * f * z.w;
        const zz = z.z + (Math.sin(seed * 1.7) * 0.5) * z.d;
        const y = L.floorY + 0.3 + (Math.sin(seed * 2.3) * 0.5 + 0.5) * 2.2;
        streakPos.setXYZ(j * 2, x, y, zz);
        streakPos.setXYZ(j * 2 + 1, x - dir * 1.2, y, zz);
      }
      streakPos.needsUpdate = true;
    }
  }
  function dispose() {
    scene.remove(root);
    const mats = new Set();
    root.traverse((o) => {
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => mats.add(x));
    });
    Object.values(m).forEach((x) => mats.add(x));
    mats.forEach((x) => x.dispose());
    root.traverse((o) => o.geometry && geos.push(o.geometry));
    new Set(geos).forEach((g) => g.dispose());
    textures.forEach((t) => t.dispose());
  }
  return { update, dispose, layout: L };
}
