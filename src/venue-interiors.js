// Floor plans are authored in fractions of the usable footprint, then converted once
// to metres. Rendering, character support, cover and fragment ownership use the same data.
const plans = {
  shipyard:{foundry:"gantry",engine:"concourse",locker:"signal",freight:"gantry",depot:"classwing"},
  hillside:{lodge:"bunks",market:"auction",visitor:"balconies",gallery:"classwing",nursery:"canopy"},
  downtown: {library:"classwing",depot:"concourse",gallery:"auction",market:"balconies",dispatch:"signal"},
  oldtown: {market:"auction",ferry:"concourse",lodge:"bunks",cafe:"balconies",theatre:"balconies"},
  tramway: {depot:"gantry",dispatch:"signal",ferry:"concourse",locker:"bunks",foundry:"gantry"},
  harbor: {
    market: "auction",
    ferry: "concourse",
    gallery: "classwing",
    boathouse: "gantry",
  },
  farm: {
    stable: "haylofts",
    haybarn: "haylofts",
    farmhouse: "bunks",
    dairy: "signal",
  },
  quarry: { foundry: "gantry", engine: "concourse", locker: "classwing" },
  freight: { depot: "signal", dispatch: "signal", freight: "gantry" },
  research: { classroom: "classwing", library: "concourse", studio: "auction" },
  gorge: { theatre: "balconies", visitor: "concourse", lodge: "bunks" },
  forest: { lodge: "bunks", nursery: "canopy", cabin: "haylofts" },
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const within = (p, u, v, margin = 0) =>
  Math.abs(u - p.u) <= p.w / 2 + margin &&
  Math.abs(v - p.v) <= p.d / 2 + margin;
function box(x1, z1, x2, z2) {
  return {
    u: (x1 + x2) / 2,
    v: (z1 + z2) / 2,
    w: Math.abs(x2 - x1),
    d: Math.abs(z2 - z1),
  };
}
function decorateOpenEdges(interior, W, D) {
  for (const deck of interior.decks) {
    for (const across of [true, false])
      for (const sign of [-1, 1]) {
        const half = (across ? deck.w : deck.d) / 2;
        const mid = across ? deck.u : deck.v;
        const edge =
          (across ? deck.v : deck.u) + (sign * (across ? deck.d : deck.w)) / 2;
        if (Math.abs(edge) >= (across ? D : W) - 0.05) continue;
        const intervals = [];
        for (const other of interior.decks) {
          if (other === deck || other.y !== deck.y) continue;
          const outside = edge + 0.045 * sign;
          const side = across ? other.v : other.u,
            depth = across ? other.d : other.w;
          if (Math.abs(outside - side) > depth / 2) continue;
          const c = across ? other.u : other.v,
            h = (across ? other.w : other.d) / 2;
          intervals.push([c - h - 0.04, c + h + 0.04]);
        }
        for (const stair of interior.stairs) {
          for (const [u, v, y] of [
            [stair.u0, stair.v0, stair.y0],
            [stair.u1, stair.v1, stair.y1],
          ]) {
            if (y !== deck.y || Math.abs((across ? v : u) - edge) > 0.09)
              continue;
            const origin = across ? u : v;
            intervals.push([
              origin - stair.width / 2 - 0.12,
              origin + stair.width / 2 + 0.12,
            ]);
          }
        }
        let start = mid - half;
        const finish = mid + half;
        const rail = (a, b) => {
          if (b - a < 0.27) return;
          interior.walls.push({
            ...box(
              across ? a : edge,
              across ? edge : a,
              across ? b : edge,
              across ? edge : b,
            ),
            y: deck.y,
            h: 0.94,
            kind: "rail",
            key: deck.key,
          });
        };
        intervals.sort((a, b) => a[0] - b[0]);
        for (const [a, b] of intervals) {
          if (b < start || a > finish) continue;
          rail(start, Math.min(a, finish));
          start = Math.max(start, b);
        }
        rail(start, finish);
      }
  }
}
export function venueInterior(b, district) {
  const W = b.w / 2 - 0.2,
    D = b.d / 2 - 0.2;
  const plan = b.d > 6 ? plans[district]?.[b.use] : null;
  const result = {
    plan: plan || b.use,
    decks: [],
    stairs: [],
    walls: [],
    sections: [],
    furnishings: [],
    route: [],
  };
  const { decks, stairs, walls, sections, furnishings, route } = result;
  const level = plan === "gantry" ? 3.75 : plan === "classwing" ? 3.35 : 3.05;
  const mirror =
    b.use === "haybarn" ||
    b.use === "engine" ||
    b.use === "dispatch" ||
    b.use === "library"
      ? -1
      : 1;
  const x = (n) => n * W * mirror,
    z = (n) => n * D;
  function deck(x1, z1, x2, z2, y = level) {
    const area = {
      ...box(x(x1), z(z1), x(x2), z(z2)),
      key: "deck" + (decks.length + 1),
      y,
    };
    decks.push(area);
    sections.push({ ...area, y: y - 0.1, h: 0.2, hp: 82, role: "floor" });
    return area;
  }
  function stair(a, b, c, d, target, width = 1.85, y0 = 0) {
    const u0 = x(a),
      v0 = z(b),
      u1 = x(c),
      v1 = z(d);
    const len = Math.hypot(u1 - u0, v1 - v0);
    stairs.push({
      u0,
      v0,
      u1,
      v1,
      y0,
      y1: target.y,
      width,
      len,
      du: (u1 - u0) / len,
      dv: (v1 - v0) / len,
      key: target.key,
    });
  }
  function wall(x1, z1, x2, z2, kind = "wall", h = 2.58, owner = null) {
    const piece = {
      ...box(x(x1), z(z1), x(x2), z(z2)),
      y: owner?.y || 0,
      h,
      kind,
      key: owner?.key || "partition" + (walls.length + 1),
    };
    walls.push(piece);
    if (!owner)
      sections.push({
        ...piece,
        w: Math.max(0.15, piece.w),
        d: Math.max(0.15, piece.d),
        y: h / 2,
        role: "wall",
        hp: 58,
      });
  }
  function fixture(kind, u, v, w, d, h, owner) {
    furnishings.push({
      kind,
      u: x(u),
      v: z(v),
      w,
      d,
      h,
      y: owner.y,
      key: owner.key,
    });
  }
  function path(...waypoints) {
    for (const [u, v, y = 0] of waypoints) route.push({ u: x(u), v: z(v), y });
  }
  if (plan === "auction") {
    // Auction floor opens onto a deep, single-sided buyers' gallery.
    const gallery = deck(-1, -1, -0.37, 1);
    stair(0.43, 0.3, -0.37, 0.3, gallery, 2.1);
    wall(0.12, -1, 0.12, -0.18, "glass");
    wall(0.12, -0.18, 0.4, -0.18, "half", 1.12);
    wall(-0.76, -0.15, -0.37, -0.15, "glass", 2.23, gallery);
    fixture("desk", -0.65, -0.62, 1.38, 0.76, 0.82, gallery);
    path(
      [0, 0.8],
      [0.43, 0.8],
      [0.43, 0.3],
      [-0.37, 0.3, level],
      [-0.67, 0.3, level],
    );
  } else if (plan === "haylofts") {
    // Paired haymows span the stall aisles; only the rear beam bridge connects them.
    const left = deck(-1, -1, -0.45, 1),
      right = deck(0.45, -1, 1, 1);
    deck(-0.45, -1, 0.45, -0.56);
    stair(-0.33, 0.25, 0.45, 0.25, right, 1.8);
    wall(-0.53, -0.78, -0.53, -0.29, "slats", 1.8);
    wall(0.52, -0.8, 0.52, -0.31, "slats", 1.8);
    fixture("shelf", -0.73, 0.62, 1.55, 0.74, 1.62, left);
    fixture("bench", 0.76, 0.72, 1.42, 0.57, 0.55, right);
    path(
      [0, 0.79],
      [-0.33, 0.79],
      [-0.33, 0.25],
      [0.45, 0.25, level],
      [0.72, 0.25, level],
      [0.72, -0.74, level],
      [-0.69, -0.74, level],
    );
  } else if (plan === "gantry") {
    // The maintenance catwalk turns twice around a full-height machine hall.
    const far = deck(-1, -1, 1, -0.58),
      side = deck(0.7, -0.58, 1, 1);
    deck(-1, -0.58, -0.7, 0.1);
    stair(-0.61, 0.7, -0.61, -0.58, far, 1.74);
    wall(-0.05, -0.25, 0.4, -0.25, "mesh", 2.82);
    wall(0.4, -0.25, 0.4, 0.22, "mesh", 2.82);
    fixture("machine", 0.85, 0.59, 1.28, 1.08, 1.25, side);
    path(
      [0, 0.76],
      [-0.61, 0.76],
      [-0.61, 0.7],
      [-0.61, -0.58, level],
      [-0.61, -0.78, level],
      [0.84, -0.78, level],
      [0.84, 0.13, level],
    );
  } else if (plan === "signal") {
    // A glazed control cabin projects from a mezzanine above the rear loading lane.
    const back = deck(-1, -1, 1, -0.3),
      booth = deck(-0.49, -0.3, 0.2, 0.34);
    stair(0.53, 0.82, 0.53, -0.3, back, 1.76);
    wall(-0.49, -0.3, -0.49, 0.34, "glass", 2.3, booth);
    wall(-0.49, 0.34, 0.2, 0.34, "glass", 2.3, booth);
    wall(-0.67, -1, -0.67, -0.57, "mesh", 2.5);
    wall(-0.67, -0.57, -0.31, -0.57, "mesh", 2.5);
    fixture("desk", -0.3, 0.12, 1.52, 0.63, 0.88, booth);
    path(
      [0, 0.82],
      [0.53, 0.82],
      [0.53, -0.3, level],
      [0.53, -0.62, level],
      [0.02, -0.62, level],
      [0.02, 0.08, level],
    );
  } else if (plan === "classwing") {
    // A front corridor gives access to separate teaching rooms; the stairwell stays open.
    const main = deck(-1, -1, 0.37, 1);
    deck(0.37, -1, 1, -0.49);
    deck(0.37, 0.43, 1, 1);
    stair(0.84, -0.02, 0.37, -0.02, main, 1.8);
    for (const at of [0, level]) {
      const owner = at ? main : null;
      wall(-0.42, -1, -0.42, 0.19, "wall", 2.75, owner);
      wall(-1, 0.19, -0.72, 0.19, "glass", 2.75, owner);
      wall(-0.26, 0.19, -0.04, 0.19, "glass", 2.75, owner);
    }
    fixture("desk", -0.69, -0.58, 1.3, 0.69, 0.76, main);
    fixture("bookcase", -0.15, -0.87, 1.64, 0.58, 1.8, main);
    path(
      [0, 0.7],
      [0.84, 0.7],
      [0.84, -0.02],
      [0.37, -0.02, level],
      [0.17, -0.02, level],
      [0.17, 0.65, level],
      [-0.56, 0.65, level],
      [-0.56, -0.18, level],
    );
  } else if (plan === "balconies") {
    // A transverse aisle meets a low side box, then a second flight reaches the rear dress circle.
    const boxSeat = deck(0.46, -0.19, 1, 1, 1.68),
      circle = deck(-1, -1, 1, -0.68, 3.35);
    const returnLanding = deck(0.46, -0.68, 1, -0.19, 3.35);
    stair(-0.11, 0.35, 0.46, 0.35, boxSeat, 2.18);
    stair(0.74, 0.5, 0.74, -0.19, returnLanding, 1.78, boxSeat.y);
    wall(-0.63, -0.95, -0.63, -0.29, "curtain", 2.77);
    wall(-0.63, -0.29, -0.32, -0.29, "curtain", 2.77);
    fixture("seat", -0.52, -0.84, 1.6, 0.56, 0.88, circle);
    path(
      [0, 0.82],
      [-0.11, 0.82],
      [-0.11, 0.35],
      [0.46, 0.35, 1.68],
      [0.59, 0.35, 1.68],
      [0.59, 0.65, 1.68],
      [0.74, 0.65, 1.68],
      [0.74, 0.5, 1.68],
      [0.74, -0.19, 3.35],
      [0.74, -0.82, 3.35],
      [0, -0.82, 3.35],
    );
  } else if (plan === "bunks") {
    // The bunkrooms face each other across the open fireplace hall with an upper timber passage.
    const near = deck(-1, 0.38, 1, 1),
      rear = deck(-1, -1, -0.22, -0.21);
    deck(-1, -0.21, -0.69, 0.38);
    stair(0.61, -0.85, 0.61, 0.38, near, 1.75);
    wall(-0.22, -1, -0.22, -0.54, "slats", 2.6);
    wall(-0.44, -0.21, -0.22, -0.21, "slats", 2.6);
    wall(-0.6, -1, -0.6, -0.55, "slats", 2.02, rear);
    fixture("bunk", -0.38, -0.68, 0.97, 1.76, 1.7, rear);
    fixture("bunk", 0.83, 0.73, 1, 1.72, 1.7, near);
    path(
      [0, 0.8],
      [0, -0.85],
      [0.61, -0.85],
      [0.61, 0.38, level],
      [0.61, 0.65, level],
      [-0.84, 0.65, level],
      [-0.84, -0.65, level],
    );
  } else if (plan === "canopy") {
    const perch = deck(-1, -1, 1, -0.54),
      spine = deck(-0.13, -0.54, 0.13, 0.65);
    deck(-0.62, 0.65, 0.62, 1);
    stair(0.68, 0.84, 0.68, -0.54, perch, 1.65);
    wall(-0.5, 0.22, -0.5, 0.92, "glass", 2.45);
    fixture("seedbed", -0.43, -0.8, 1.5, 0.74, 0.81, perch);
    path(
      [0, 0.82],
      [0.68, 0.82],
      [0.68, -0.54, level],
      [0.68, -0.76, level],
      [0, -0.76, level],
      [0, 0.78, level],
    );
  } else if (plan === "concourse") {
    const end = deck(0.48, -1, 1, 1),
      hall = deck(-1, 0.38, 0.48, 1);
    stair(-0.43, -0.48, 0.48, -0.48, end, 2.02);
    wall(-0.24, -1, -0.24, -0.78, "glass");
    wall(-1, 0.2, -0.67, 0.2, "glass");
    fixture("seat", -0.64, 0.76, 1.8, 0.57, 0.89, hall);
    path(
      [0, 0.77],
      [-0.43, 0.77],
      [-0.43, -0.48],
      [0.48, -0.48, level],
      [0.72, -0.48, level],
      [0.72, 0.63, level],
      [0, 0.63, level],
    );
  } else {
    const compact = b.d < 6.1;
    // Small shops retain a clear front door, with open passages to a trade-specific back room.
    if (["ticket", "market", "fishery", "produce", "shop"].includes(b.use)) {
      wall(-1, -0.06, -0.4, -0.06, "half", 1.03);
      wall(-0.4, -0.06, -0.4, -0.7, "glass", 1.82);
    } else if (["assay", "studio", "gallery", "locker"].includes(b.use)) {
      wall(0.26, -1, 0.26, -0.1, "glass");
      wall(0.26, -0.1, 0.61, -0.1, "glass");
    } else if (["cabin", "outfit", "toolroom"].includes(b.use)) {
      wall(-0.29, -1, -0.29, compact ? -0.16 : 0.22, "slats", 2.19);
    } else if (b.use === "gym") {
      wall(-1, -0.55, -0.68, -0.55, "mesh", 2.35);
      wall(-0.68, -0.55, -0.68, -1, "mesh", 2.35);
    } else {
      wall(0.33, -1, 0.33, 0.07, b.style === "timber" ? "slats" : "wall", 2.35);
      if (!compact) wall(0.33, 0.07, 0.62, 0.07, "half", 1.2);
    }
  }
  decorateOpenEdges(result, W, D);
  result.upperHeight = Math.max(0, ...decks.map((d) => d.y));
  return result;
}
function stairSurface(s, u, v) {
  const x = u - s.u0,
    z = v - s.v0,
    progress = x * s.du + z * s.dv;
  if (
    progress < -0.035 ||
    progress > s.len + 0.035 ||
    Math.abs(x * s.dv - z * s.du) > s.width / 2
  )
    return null;
  return s.y0 + (s.y1 - s.y0) * clamp(progress / s.len, 0, 1);
}
export function venueSurfaces(b, u, v, destroyed, take) {
  for (const s of b.interior.stairs) {
    if (destroyed?.[b.parts?.[s.key]]) continue;
    const y = stairSurface(s, u, v);
    if (y !== null) take(b.floor + y, s.key);
  }
  for (const deck of b.interior.decks)
    if (!destroyed?.[b.parts?.[deck.key]] && within(deck, u, v, 0.018))
      take(b.floor + deck.y, deck.key);
}
function nearPath(item, a, b, r) {
  const dx = b.u - a.u,
    dz = b.v - a.v,
    length = dx * dx + dz * dz;
  const t = length
    ? clamp(((item.u - a.u) * dx + (item.v - a.v) * dz) / length, 0, 1)
    : 0;
  return within(item, a.u + dx * t, a.v + dz * t, r);
}
export function furnishInterior(building, items) {
  const interior = building.interior;
  const ground = items.filter((item) => {
    if (
      interior.walls.some(
        (w) =>
          w.y === 0 &&
          Math.abs(item.u - w.u) < (item.w + w.w) / 2 + 0.12 &&
          Math.abs(item.v - w.v) < (item.d + w.d) / 2 + 0.12,
      )
    )
      return false;
    if (
      interior.stairs.some((s) =>
        nearPath(
          item,
          { u: s.u0, v: s.v0 },
          { u: s.u1, v: s.v1 },
          s.width / 2 + 0.16,
        ),
      )
    )
      return false;
    return !interior.route.some(
      (p, i) => i && !p.y && nearPath(item, interior.route[i - 1], p, 0.57),
    );
  });
  return [...ground, ...interior.furnishings];
}
