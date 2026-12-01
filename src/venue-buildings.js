import { roofProfile } from "./venue-layout.js";
const HALF = Math.PI / 2;
function caption(f, M, b, text, w, y, z) {
  f.box(0, y, z, w + 0.12, w * 0.26 + 0.11, 0.15, M.ink);
  f.pane(0, y, z + 0.087, w, w * 0.26, M.sign(b.label, text));
}
function sheet(f, x1, y1, x2, y2, z, d, mat, thick = 0.15) {
  f.box(
    (x1 + x2) / 2,
    (y1 + y2) / 2,
    z,
    Math.hypot(x2 - x1, y2 - y1),
    thick,
    d,
    mat,
    0,
    0,
    Math.atan2(y2 - y1, x2 - x1),
  );
}
function roof(f, b, M, material, wall) {
  const W = b.w * 0.5 + 0.4,
    D = b.d * 0.5 + 0.41,
    H = b.h,
    R = b.roofRise,
    type = b.roofType;
  if (type === "flat") {
    f.box(0, H + 0.08, 0, W * 2, 0.2, D * 2, material);
    for (const k of [-1, 1])
      f.box(0, H + 0.23, k * D, W * 2, 0.31, 0.17, M.pale);
    for (const k of [-1, 1])
      f.box(k * W, H + 0.23, 0, 0.17, 0.31, D * 2, M.pale);
    return;
  }
  const points = [];
  if (type === "saw") {
    for (let i = 0; i < 3; i++) {
      const a = -W + (i * 2 * W) / 3,
        c = -W + ((i + 1) * 2 * W) / 3;
      points.push([a, H], [c, H + R], [c, H]);
    }
  } else {
    const xs =
      type === "barrel"
        ? Array.from(
            { length: 17 },
            (_, i) => Math.sin((i / 16 - 0.5) * Math.PI) * W,
          )
        : type === "gambrel"
          ? [-W, -0.58 * W, 0, 0.58 * W, W]
          : [-W, 0, W];
    for (const x of xs) points.push([x, H + roofProfile(type, W, R, x)]);
  }
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1],
      [bx, by] = points[i];
    if (ax === bx && ay === by) continue;
    const vertical = Math.abs(bx - ax) < 0.01;
    sheet(
      f,
      ax,
      ay + 0.07,
      bx,
      by + 0.07,
      0,
      D * 2,
      vertical || type === "glass" ? M.glass : material,
    );
    for (const k of [-1, 1]) {
      sheet(f, ax, ay + 0.1, bx, by + 0.1, k * D, 0.22, M.pale, 0.16);
      if (!vertical) {
        const n = Math.ceil((bx - ax) / 0.64);
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n,
            y = ay + (by - ay) * t - H;
          if (y > 0.02)
            f.box(
              ax + (bx - ax) * t,
              H + y / 2,
              k * (D - 0.36),
              (bx - ax) / n + 0.012,
              y,
              0.16,
              type === "glass" ? M.glass : wall,
            );
        }
      }
    }
    if (type === "glass" || type === "barrel" || vertical) {
      for (let v = -D + 0.67; v < D; v += 2.55)
        sheet(f, ax, ay + 0.14, bx, by + 0.14, v, 0.082, M.steel, 0.09);
    }
  }
}
function roomFurniture(f, a, M, use) {
  const { u: x, v: z, w, d, h, kind } = a;
  const panel = (y, h, m, ww = w, dd = d) => f.box(x, y, z, ww, h, dd, m);
  const legs = (height, hx = 0.39, hz = 0.34, mat = M.ink) => {
    for (const k of [-1, 1])
      for (const l of [-1, 1])
        f.box(
          x + k * w * hx,
          height / 2,
          z + l * d * hz,
          0.077,
          height,
          0.077,
          mat,
        );
  };
  if (kind === "desk" || kind === "table" || kind === "bench") {
    panel(h - 0.048, 0.095, M.timber);
    legs(h - 0.095);
    if (kind === "desk") {
      f.box(x - 0.15, h + 0.021, z - 0.03, 0.36, 0.028, 0.26, M.pale, 0, 0.11);
      f.box(x, 0.48, z + 0.38, 0.38, 0.09, 0.34, M.blue);
    }
    if (kind === "table")
      for (const k of [-1, 1])
        f.box(x, 0.46, z + k * d * 0.49, w * 0.78, 0.105, 0.23, M.accent);
  } else if (kind === "bookcase" || kind === "shelf") {
    for (const k of [-1, 1])
      f.box(x + k * w * 0.48, h / 2, z, 0.08, h, d, M.wood);
    for (let j = 0; j < 4; j++) {
      const y = 0.21 + (j * (h - 0.31)) / 3;
      panel(y, 0.083, M.timber);
      if (j === 3) continue;
      for (let i = 0; i < 9; i++)
        f.box(
          x - w * 0.41 + i * w * 0.097,
          y + 0.19 + (i % 2) * 0.038,
          z + 0.06,
          w * 0.07,
          0.28 + (i % 3) * 0.065,
          d * 0.69,
          [M.red, M.ink, M.grain, M.blue, M.pale][(i + j) % 5],
          0,
          0,
          i % 4 === 0 ? 0.08 : 0,
        );
    }
  } else if (kind === "bunk") {
    for (const y of [0.36, 1.38]) {
      panel(y, 0.14, M.wood);
      panel(y + 0.11, 0.14, M.blue, w * 0.92, d * 0.94);
      f.box(x, y + 0.21, z - d * 0.31, w * 0.72, 0.09, d * 0.23, M.pale);
    }
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        f.box(
          x + i * w * 0.47,
          h / 2,
          z + j * d * 0.47,
          0.082,
          h,
          0.082,
          M.wood,
        );
  } else if (kind === "stall") {
    for (const k of [-1, 1]) {
      f.box(x + k * w * 0.47, h * 0.46, z, 0.12, h * 0.88, d, M.siding);
      f.box(x + k * w * 0.47, h * 0.95, z, 0.16, 0.11, d, M.timber);
    }
    f.box(x, h * 0.36, z + d * 0.49, w, 0.71 * h, 0.14, M.siding);
    for (const k of [-1, 1])
      f.beam(
        x - k * w * 0.47,
        0.09,
        z + d * 0.53,
        x + k * w * 0.47,
        h * 0.71,
        z + d * 0.53,
        0.1,
        M.pale,
      );
    f.box(x + 0.15, 0.22, z - 0.12, w * 0.48, 0.4, d * 0.45, M.grain);
  } else if (kind === "display" || kind === "counter" || kind === "seedbed") {
    panel(h * 0.4, h * 0.8, kind === "display" ? M.plaster : M.timber);
    panel(h * 0.82, 0.1, M.ink, w + 0.06, d + 0.05);
    if (kind === "display") {
      panel(h, 0.36, M.glass, w * 0.93, d * 0.9);
      for (const k of [-1, 0, 1])
        f.shape(
          "rock",
          x + k * w * 0.24,
          h + 0.01,
          z,
          0.17,
          0.12,
          0.15,
          M.rock,
          0,
          k * 0.5,
        );
    } else
      for (let i = 0; i < 7; i++)
        f.shape(
          "sphere",
          x + ((i % 4) - 1.5) * w * 0.19,
          h * 0.93,
          z + (i < 4 ? -0.14 : 0.14),
          0.135,
          0.12,
          0.14,
          kind === "seedbed" ? M.leaf : i % 2 ? M.grain : M.red,
        );
  } else if (kind === "seat") {
    panel(0.47, 0.12, M.blue);
    f.box(x, 0.71, z - d * 0.43, w, 0.48, 0.086, M.blue);
    legs(0.43);
  } else {
    panel(0.12, 0.2, M.concrete);
    panel(0.49, 0.61, M.ink, w * 0.83, d * 0.74);
    f.cyl(x, h * 0.66, z, w * 0.23, w * 0.23, d * 0.73, M.steel, 14, HALF);
    for (let i = 0; i < 4; i++)
      f.box(
        x,
        h * 0.77,
        z + (i - 1.5) * d * 0.14,
        w * 0.57,
        0.105,
        0.074,
        M.ink,
      );
  }
}
function awning(f, M, u, w, z, y, style) {
  const n = Math.max(3, Math.round(w / 1.05));
  for (let i = 0; i < n; i++) {
    const x = u - w / 2 + ((i + 0.5) * w) / n,
      mat = i % 2 ? (style === "shop" ? M.red : M.blue) : M.pale;
    f.box(x, y, z + 0.98, w / n + 0.01, 0.09, 2.0, mat, 0.13);
    f.box(x, y - 0.25, z + 1.94, w / n + 0.01, 0.27, 0.064, mat);
  }
  for (const k of [-1, 1])
    f.bar(
      u + k * (w / 2 - 0.1),
      y + 0.65,
      z + 0.06,
      u + k * (w / 2 - 0.1),
      y - 0.1,
      z + 1.92,
      0.047,
      M.steel,
    );
}
function graduation(f, M, b, code) {
  const H = b.h,
    W = b.w / 2,
    D = b.d / 2,
    roof = f("roof"),
    front = f("front"),
    use = b.use;
  const retail = [
    "market",
    "fishery",
    "produce",
    "shop",
    "cafe",
    "diner",
    "outfit",
    "ticket",
  ].includes(use);
  if (retail) {
    for (const k of [-1, 1])
      awning(
        front,
        M,
        (k * (W + 1.6)) / 2,
        W - 1.25,
        D + 0.13,
        2.94,
        ["cafe", "diner", "produce", "shop"].includes(use) ? "shop" : "fish",
      );
    if (use === "diner" || use === "cafe") {
      for (const k of [-1, 1])
        front.box(
          0,
          H + 0.14 + k * 0.13,
          D + 0.17,
          b.w + 0.48,
          0.115,
          0.28,
          k === 1 ? M.pale : M.red,
        );
    }
  } else if (use === "classroom" || use === "library" || use === "studio") {
    for (let i = 0; i < Math.floor(b.w / 2.5); i++) {
      const x = -W + 1.12 + i * 2.52;
      if (Math.abs(x) < 1.5) continue;
      front.box(
        x,
        H * 0.5,
        D + 0.22,
        0.18,
        H,
        0.66,
        i % 3 ? M.accent : M.yellow,
      );
    }
    front.box(0, H - 0.33, D + 0.66, b.w + 0.62, 0.19, 1.66, M.pale);
    const back = f("rear");
    back.box(0, 2.04, -D + 0.21, 5.4, 1.37, 0.14, M.instrument);
    for (let i = 0; i < 6; i++)
      back.box(
        -1.9 + i * 0.56,
        2.02 + (i % 2) * 0.21,
        -D + 0.29,
        0.28,
        0.034,
        0.018,
        M.pale,
        0,
        0,
        i * 0.12,
      );
  } else if (
    use === "stable" ||
    use === "haybarn" ||
    use === "lodge" ||
    use === "cabin"
  ) {
    for (const k of [-1, 1])
      for (const v of [D + 0.15, -D - 0.14]) {
        const g = v > 0 ? front : f("rear");
        g.beam(
          k * W * 0.92,
          H - 0.13,
          v,
          0,
          H + b.roofRise - 0.18,
          v,
          0.15,
          M.pale,
        );
      }
    for (const k of [-1, 1]) {
      front.beam(
        k * 1.62,
        0.26,
        D + 0.16,
        k * (W - 0.3),
        2.37,
        D + 0.16,
        0.105,
        M.pale,
      );
      front.beam(
        k * 1.62,
        2.37,
        D + 0.16,
        k * (W - 0.3),
        0.26,
        D + 0.16,
        0.105,
        M.pale,
      );
    }
    if (use === "stable" || use === "haybarn") {
      const y = H + b.roofRise;
      roof.box(0, y + 0.49, 0, 1.72, 1.12, 1.98, M.pale);
      for (let i = 0; i < 4; i++)
        roof.box(0, y + 0.19 + i * 0.17, 1.01, 1.38, 0.07, 0.08, M.ink);
      roof.cyl(0, y + 1.29, 0, 1.58, 0.03, 0.55, M.roof, 4, 0, Math.PI / 4);
    }
  } else if (
    use === "foundry" ||
    use === "engine" ||
    use === "depot" ||
    use === "freight"
  ) {
    const industrial = use === "foundry";
    for (const k of [-1, 1]) {
      const x = k * (W - 1.2);
      front.box(
        x,
        H * 0.5,
        D + 0.2,
        0.46,
        H,
        0.42,
        industrial ? M.brick : M.yellow,
      );
      front.box(x, 0.36, D + 0.45, 0.54, 0.73, 0.2, M.ink);
    }
    if (industrial) {
      const x = W - 2.1,
        y = H + b.roofRise * 0.65;
      roof.cyl(x, y + 2.8, -D * 0.51, 0.8, 0.54, 5.8, M.brick, 14);
      for (let i = 0; i < 4; i++)
        roof.cyl(
          x,
          y + 0.6 + i * 1.41,
          -D * 0.51,
          0.83 - i * 0.059,
          0.8 - i * 0.059,
          0.17,
          M.ink,
          14,
        );
    } else {
      front.box(0, H - 0.45, D + 0.43, b.w + 0.68, 0.44, 1.03, M.yellow);
      for (let x = -W + 0.5; x < W; x += 0.91)
        front.box(x, H - 0.45, D + 0.97, 0.24, 0.41, 0.05, M.dark, 0, 0, -0.43);
    }
  } else if (use === "gym") {
    for (const k of [-1, 1]) {
      const side = f(k < 0 ? "left" : "right"),
        x = k * (W - 0.23);
      side.box(x, 3.12, 0, 0.11, 1.04, 1.8, M.pale);
      side.shape("ring", x - k * 0.39, 2.79, 0, 0.29, 0.29, 0.15, M.red, HALF);
    }
  } else if (use === "nursery") {
    for (let x = -W + 0.5; x < W; x += 1.55)
      front.box(x, H / 2, D + 0.08, 0.09, H, 0.11, M.steel);
  }
  const signW = Math.min(4.4, Math.max(2.8, b.w * 0.23));
  caption(front, M, b, code, signW, Math.max(2.85, H - 0.59), D + 0.37);
}
function drawInterior(frame, b, M) {
  const timber = b.style === "timber", structural = timber ? M.wood : M.steel;
  const tread = timber ? M.timber : M.concrete;
  for (const deck of b.interior.decks) {
    const f = frame(deck.key), { u, v, w, d, y } = deck;
    f.box(u, y - .10, v, w, .2, d, tread);
    for (const sign of [-1,1])
      f.box(u, y - .22, v + sign * (d / 2 - .08), w, .26, .15, structural);
    if (timber) {
      for (let x = u-w/2+.6; x < u+w/2-.24; x += 1.18)
        f.box(x, y-.23, v, .12, .26, d, structural);
    }
  }
  for (const s of b.interior.stairs) {
    const f=frame(s.key), count=Math.ceil((s.y1-s.y0)/.18), step=s.len/count;
    for (let i=0; i<count; i++) {
      const t=(i+.5)/count, u=s.u0+s.du*s.len*t, v=s.v0+s.dv*s.len*t;
      const y=s.y0+(s.y1-s.y0)*(i+1)/count;
      f.box(u,y-.08,v,s.du ? step+.025 : s.width,.16,s.dv ? step+.025 : s.width,tread);
    }
    for (const sign of [-1,1]) {
      const offset=sign*(s.width/2-.045), u=s.u0-s.dv*offset, v=s.v0+s.du*offset;
      const u1=s.u1-s.dv*offset, v1=s.v1+s.du*offset;
      f.beam(u,s.y0-.12,v,u1,s.y1-.12,v1,.15,structural);
      const bars = Math.ceil(s.len/1.45);
      for(let i=0;i<=bars;i++){
        const t=i/bars,y=s.y0+(s.y1-s.y0)*t;
        f.box(u+(u1-u)*t,y+.42,v+(v1-v)*t,.07,.88,.07,structural);
      }
      f.beam(u,s.y0+.9,v,u1,s.y1+.9,v1,.082,timber ? M.timber : M.yellow);
    }
  }
  for (const wall of b.interior.walls) {
    const {u,v,y,h,kind}=wall, f=frame(wall.key);
    const across=wall.w>wall.d, length=Math.max(wall.w,wall.d);
    const bar=(pos,cy,w,h,thick,mat) =>
      f.box(u+(across?pos:0),y+cy,v+(across?0:pos),across?w:thick,h,across?thick:w,mat);
    if(kind==="rail" || kind==="slats" || kind==="mesh"){
      const posts=Math.max(1,Math.ceil(length/(kind==="slats"?.57:1.5)));
      for(let i=0;i<=posts;i++) bar(length*(i/posts-.5),h/2,kind==="slats"?.21:.08,h,.10,structural);
      bar(0,h-.05,length,.095,.115,timber?M.timber:M.yellow);
      bar(0,h*.46,length,.075,.09,structural);
      if(kind==="mesh") {
        for(let i=1;i<Math.ceil(length/.38);i++) bar(-length/2+i*.38,h/2,.035,h,.035,M.steel);
        for(let i=1;i<Math.ceil(h/.38);i++) bar(0,i*.38,length,.037,.036,M.steel);
      }
    } else if(kind==="glass") {
      bar(0,.42,length,.84,.16,timber?M.siding:M.plaster);
      bar(0,(h+.84)/2,length,h-.84,.07,M.glass);
      bar(0,h-.045,length,.09,.14,structural);
      const n=Math.max(1,Math.ceil(length/1.45));
      for(let i=0;i<=n;i++) bar(length*(i/n-.5),h*.5,.065,h,.105,structural);
    } else if(kind==="curtain"){
      const n=Math.ceil(length/.32);
      for(let i=0;i<n;i++) bar((i+.5)*length/n-length/2,h/2,length/n+.015,h,i%2?.12:.22,i%2?M.red:M.terracotta);
    } else {
      bar(0,h/2,length,h,.18,kind==="half"?M.timber:timber?M.siding:M.plaster);
      bar(0,kind==="half"?h:.14,length,.095,.22,structural);
    }
  }
}
export function drawVenue(batch, b, M, map) {
  const frame = (name, elevation = 0) =>
    batch.frame(b.x, b.z, b.floor + elevation, b.rot, 1, b.parts?.[name] || b.id);
  const f = frame(),
    W = b.w / 2,
    D = b.d / 2,
    H = b.h,
    door = b.door;
  const wall = {
    timber: M.siding,
    metal: M.sidingMetal,
    plaster: M.plaster,
    brick: M.brick,
  }[b.style];
  const finish = b.roofType === "glass" ? M.glass : wall,
    enamel =
      b.use === "classroom" ? M.blue : b.style === "brick" ? M.brick : M.ink;
  f.box(0, -0.16, 0, b.w + 0.36, 0.46, b.d + 0.38, M.concrete);
  f.box(
    0,
    0.045,
    0,
    b.w - 0.17,
    0.055,
    b.d - 0.17,
    b.style === "timber" ? M.timber : M.concrete,
  );
  const sidewall = (side, zAxis, L, sv, openFront = false) => {
    const ff = frame(side),
      hSill = b.use === "nursery" ? 0.34 : b.use === "gym" ? 2.3 : 0.84,
      hHead =
        b.roofType === "glass"
          ? H - 0.14
          : Math.min(H - 0.32, hSill + (H > 4.6 ? 1.83 : 1.51));
    const panel = (u, cy, length, h, thickness, mt, off = 0) => {
      if (length < 0.02 || h < 0.02) return;
      if (zAxis)
        ff.box(u, cy, sv + Math.sign(sv) * off, length, h, thickness, mt);
      else ff.box(sv + Math.sign(sv) * off, cy, u, thickness, h, length, mt);
    };
    const spans = openFront
      ? [
          [-L, -door.width / 2],
          [door.width / 2, L],
        ]
      : [[-L, L]];
    for (const [a, c] of spans) {
      const len = c - a,
        mid = (c + a) / 2;
      panel(mid, hSill / 2, len, hSill, 0.23, finish);
      const upper = b.interior.upperHeight;
      if (upper && hHead < upper+.64) {
        const sill = upper+.64, head = Math.min(H-.28, upper+2.15);
        panel(mid,(hHead+sill)/2,len,sill-hHead,.23,finish);
        panel(mid,(H+head)/2,len,H-head,.23,finish);
        const count = Math.max(1, Math.ceil(len / (b.style==="metal" ? 2.45 : 3.50)));
        for (let j=0;j<count;j++) {
          const pitch=len/count, u=a+(j+.5)*pitch, ww=pitch*.73;
          panel(u,(head+sill)/2,ww,head-sill,.065,M.glass);
          for(const k of [-1,1]) panel(u+k*(ww+pitch)/4,(head+sill)/2,(pitch-ww)/2,head-sill,.23,finish);
          panel(u,(head+sill)/2,.065,head-sill,.12,enamel);
          panel(u,sill,ww,.10,.32,enamel,.04);
        }
      } else panel(mid, (hHead + H) / 2, len, H - hHead, 0.23, finish);
      const n = Math.max(1, Math.round(len / (b.use === "gym" ? 4.3 : 2.85)));
      for (let i = 0; i < n; i++) {
        const pitch = len / n,
          u = a + (i + 0.5) * pitch,
          solid =
            b.use === "stable" || b.use === "haybarn" || b.use === "lodge"
              ? 0.32
              : 0.17,
          slit = pitch - solid;
        panel(u, (hHead + hSill) / 2, slit, hHead - hSill, 0.052, M.glass);
        for (const k of [-1, 1])
          panel(
            u + k * (pitch / 2 - solid / 4),
            (hHead + hSill) / 2,
            solid / 2,
            hHead - hSill,
            0.27,
            finish,
          );
        panel(
          u,
          (hHead + hSill) / 2,
          0.053,
          hHead - hSill,
          0.095,
          enamel,
          0.022,
        );
      }
      panel(mid, hSill, len, 0.105, 0.31, enamel, 0.05);
    }
    if (openFront)
      panel(
        0,
        (H + door.height) / 2,
        door.width,
        H - door.height,
        0.25,
        finish,
      );
  };
  sidewall("front", true, W, D, true);
  sidewall("rear", true, W, -D);
  sidewall("left", false, D, -W);
  sidewall("right", false, D, W);
  for (const [key, x, z] of [
    ["supportFL", -W, D],
    ["supportFR", W, D],
    ["supportRL", -W, -D],
    ["supportRR", W, -D],
  ])
    frame(key).box(x, H / 2, z, 0.26, H, 0.26, enamel);
  roof(frame("roof"), b, M, b.use === "dairy" ? M.red : M.roof, finish);
  graduation(frame, M, b, map.district.code);
  drawInterior(frame, b, M);
  for (const a of b.furniture) roomFurniture(a.y ? frame(a.key, a.y) : f, a, M, b.use);
  if (b.use === "gym") {
    const stripe = (x, z, w, d) => f.box(x, 0.082, z, w, 0.015, d, M.pale);
    for (const k of [-1, 1]) {
      stripe(0, k * (D - 1.4), b.w - 3, 0.075);
      stripe(k * (W - 1.5), 0, 0.075, b.d - 2.8);
    }
    stripe(0, 0, 0.075, b.d - 2.8);
  }
}
