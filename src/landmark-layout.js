import { makeLandmarkPlan, landmarkSurfaces } from "./landmark-plans.js";
import { cityDistricts } from "./city-districts.js";

export const HEROES = Object.freeze({
  ...Object.fromEntries(Object.entries(cityDistricts).map(([id, district]) => [id, district.landmark])),
  safe: { name: "灯塔观景楼", w: 9.8, d: 11.2, stories: 4, rise: 3.05 },
  harbor: { name: "海峡轮渡总站", w: 16.2, d: 13.0, stories: 3, rise: 3.55 },
  farm: {
    name: "谷物提升仓",
    silos: true,
    w: 13.6,
    d: 13.1,
    stories: 3,
    rise: 3.34,
  },
  quarry: {
    name: "赤岩选矿井架",
    open: true,
    w: 11.7,
    d: 13.4,
    stories: 4,
    rise: 3.33,
  },
  freight: { name: "立体转运仓", w: 15.3, d: 12.6, stories: 4, rise: 3.14 },
  research: { name: "潮汐天文研究楼", w: 15.6, d: 14.0, stories: 4, rise: 3.3 },
  gorge: { name: "桥头水文塔", w: 11.4, d: 12.4, stories: 3, rise: 3.22 },
  forest: {
    name: "高架瞭望塔",
    open: true,
    w: 10.1,
    d: 12.0,
    stories: 5,
    rise: 3.1,
  },
});
export function installLandmark(h, profile) {
  h.hero = true;
  h.stories = profile.stories;
  h.openDecks = !!profile.open;
  h.silos = !!profile.silos;
  h.rise = profile.rise;
  h.h = h.stories * h.rise;
  h.roofRise = 0;
  const kind = Object.keys(HEROES).find(key => HEROES[key] === profile);
  h.layout = makeLandmarkPlan(h, kind);
  if (h.layout) return;
  const W = h.w / 2,
    D = h.d / 2;
  h.stairs = Object.freeze({
    minU: -W + 0.33,
    midU: -W + 1.99,
    maxU: -W + 3.65,
    front: D - 1.62,
    rear: -D + 1.62,
  });
}
export function createParts(h, world) {
  const result = [],
    keys = {};
  const put = (
    section,
    role,
    u,
    y,
    v,
    w,
    height,
    d,
    hp,
    rot = h.rot,
    face,
    level,
  ) => {
    const p = world(h, u, v),
      id = h.id + ":" + section;
    keys[section] = id;
    result.push(
      Object.freeze({
        id,
        buildingId: h.id,
        role,
        section,
        ...(face ? { face, level } : {}),
        type: "part",
        destructible: true,
        x: p.x,
        y: h.floor + y,
        z: p.z,
        width: w,
        height,
        depth: d,
        rot,
        r: Math.max(0.3, Math.hypot(w, d) / 2),
        hp,
        mass: Math.round(
          (role === "support" ? 175 : role === "roof" ? 66 : 90) *
            Math.max(0.6, w * height * d),
        ),
        material: h.style,
      }),
    );
  };
  const W = h.w / 2,
    D = h.d / 2;
  for (const [k, u, v] of [
    ["supportFL", -W, D],
    ["supportFR", W, D],
    ["supportRL", -W, -D],
    ["supportRR", W, -D],
  ]) {
    put(k, "support", u, h.h / 2, v, 0.36, h.h, 0.36, h.hero ? 175 : 83);
  }
  const count = h.hero ? h.stories : 1,
    rise = h.h / count;
  for (let level = 0; level < count; level++) {
    const offset = level ? String(level) : "",
      y = (level + 0.5) * rise;
    for (const [face, u, v, len, rot] of [
      ["front", 0, D, h.w, h.rot],
      ["rear", 0, -D, h.w, h.rot],
      ["left", -W, 0, h.d, h.rot + Math.PI / 2],
      ["right", W, 0, h.d, h.rot + Math.PI / 2],
    ])
      put(
        face + offset,
        "wall",
        u,
        y,
        v,
        len,
        rise,
        0.23,
        h.hero ? 125 : 79,
        rot,
        face,
        level,
      );
  }
  put(
    "roof",
    "roof",
    0,
    h.h + 0.11,
    0,
    h.w + 0.4,
    0.23,
    h.d + 0.4,
    h.hero ? 115 : 65,
  );
  if (h.hero) {
    for (let i = 1; i < h.stories; i++)
      put("floor" + i, "floor", 0, i * h.rise, 0, h.w, 0.21, h.d, 112);
  } else if (h.loft) {
    put("loft", "floor", 0, h.upper, -D + 1.45, h.w - 0.3, 0.18, 2.64, 63);
  }
  for (const s of h.interior?.sections || [])
    put(s.key, s.role, s.u, s.y, s.v, s.w, s.h, s.d, s.hp);
  if (h.silos) {
    put(
      "siloNorth",
      "support",
      W + 2.05,
      h.h / 2,
      -D * 0.5,
      3.56,
      h.h,
      3.56,
      240,
    );
    put(
      "siloSouth",
      "support",
      W + 2.05,
      h.h / 2,
      D * 0.48,
      3.56,
      h.h,
      3.56,
      240,
    );
  }
  h.parts = Object.freeze(keys);
  return result;
}
export function heroFloor(h, u, v, y, destroyed) {
  if (h.layout) {
    let surface = h.floor;
    landmarkSurfaces(h, u, v, destroyed, level => {
      if (level <= y + 0.46) surface = Math.max(surface, level);
    });
    return surface;
  }
  const st = h.stairs,
    D = h.d / 2;
  let surface = h.floor;
  const atEdge = v <= st.rear || v >= st.front,
    outsideStairs = u > st.maxU || u < st.minU;
  const eligible = (height) => height <= y + 0.46 && height > surface;
  for (let i = 1; i <= h.stories; i++) {
    const part = i === h.stories ? "roof" : "floor" + i;
    if (destroyed?.[h.parts?.[part]]) continue;
    const level = h.floor + i * h.rise;
    const deck =
      atEdge ||
      (outsideStairs &&
        (!h.openDecks || i === h.stories || u >= h.w / 2 - 1.35));
    if (deck && eligible(level)) surface = level;
    if (v < st.rear - 0.12 || v > st.front + 0.12) continue;
    const left = i % 2 === 1;
    if (
      u < (left ? st.minU : st.midU) - 0.035 ||
      u > (left ? st.midU : st.maxU) + 0.035
    )
      continue;
    const t = Math.max(
      0,
      Math.min(
        1,
        left
          ? (st.front - v) / (st.front - st.rear)
          : (v - st.rear) / (st.front - st.rear),
      ),
    );
    const ramp = level - h.rise + t * h.rise;
    if (eligible(ramp)) surface = ramp;
  }
  return surface;
}
