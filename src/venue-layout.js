import { cityDistricts } from "./city-districts.js";
// Each lot faces a shared public space. u is across the street, v is along its main axis.
const site = (use, name, u, v, w, d, h, roof, style, rot = 0) => ({
  use,
  name,
  u,
  v,
  w,
  d,
  h,
  roof,
  style,
  rot,
});
const E = Math.PI / 2,
  W = -E,
  N = Math.PI;
export const venuePlans = {
  ...Object.fromEntries(Object.entries(cityDistricts).map(([id, city]) => [id, {
    ...city.plaza,
    lots: city.lots.map(([use, name, u, v, w, d, h, roof, style, heading]) =>
      site(use, name, u, v, w, d, h, roof, style, heading * E)),
  }])) ,
  harbor: {
    title: "鱼市滨海步道",
    code: "FISHERMEN'S QUAY",
    surface: "pavers",
    lots: [
      site("market", "海产拍卖厅", -24, 15, 21, 10, 4.0, "saw", "metal", E),
      site("cafe", "海员咖啡馆", 22, 7, 14, 9, 4.2, "flat", "plaster", W),
      site("ferry", "旅客候船廊", 29, 37, 27, 10, 4.5, "barrel", "metal", W),
      site("shop", "帆具商行", -28, 43, 14, 11, 5.0, "gable", "brick", E),
      site("fishery", "潮湾渔业社", -20, -27, 18, 10, 3.8, "gable", "timber"),
      site("gallery", "海事陈列馆", 17, -29, 21, 12, 5.1, "flat", "plaster"),
      site("boathouse", "海艇修造棚", 5, 70, 22, 13, 5.4, "barrel", "metal", N),
    ],
  },
  farm: {
    title: "风谷马术训练场",
    code: "WIND VALLEY RIDING CLUB",
    surface: "sand",
    lots: [
      site("stable", "双排马厩", -22, 5, 26, 10, 3.4, "gambrel", "timber", E),
      site("dairy", "牛奶合作社", 26, 28, 21, 11, 4.2, "gable", "plaster", W),
      site("farmhouse", "农庄大屋", 18, -22, 14, 12, 4.0, "gable", "plaster"),
      site("produce", "农夫市集", -24, -25, 17, 8, 3.5, "gable", "timber"),
      site("haybarn", "干草大仓", -28, 43, 22, 13, 5.4, "gambrel", "timber", E),
      site("toolroom", "农机修理间", 24, 54, 18, 12, 3.9, "saw", "metal", W),
      site("stable", "幼马育成厩", 2, 72, 18, 9, 3.4, "gambrel", "timber", N),
    ],
  },
  quarry: {
    title: "赤岩矿车上料场",
    code: "RED ROCK ORE WORKS",
    surface: "aggregate",
    lots: [
      site("foundry", "炉前铸造车间", -24, 18, 24, 12, 6.9, "saw", "brick", E),
      site("assay", "矿样化验室", 21, 4, 15, 9, 4.3, "flat", "brick", W),
      site("engine", "绞车机修大厅", 29, 37, 24, 13, 5.8, "barrel", "metal", W),
      site("canteen", "矿工公社食堂", -20, -25, 19, 11, 4.4, "gable", "brick"),
      site("gallery", "矿脉陈列室", 19, -28, 17, 10, 4.2, "flat", "brick"),
      site("locker", "淋浴更衣楼", -30, 49, 17, 12, 5.2, "saw", "brick", E),
      site("foundry", "熟料装袋厂", 5, 73, 25, 11, 5.7, "saw", "metal", N),
    ],
  },
  freight: {
    title: "北陆铁路货站",
    code: "NORTHLINE FREIGHT TERMINAL",
    surface: "concrete",
    lots: [
      site("depot", "铁路检修库", -25, 19, 30, 14, 5.3, "barrel", "metal", E),
      site("dispatch", "行车信号楼", 21, 4, 13, 9, 4.7, "flat", "brick", W),
      site("freight", "零担转运棚", 27, 43, 27, 11, 4.7, "saw", "metal", W),
      site("diner", "司机餐厅", 18, -25, 17, 9, 3.7, "flat", "plaster"),
      site("ticket", "旧站票房", -21, -26, 17, 11, 4.1, "gable", "brick"),
      site("toolroom", "信号维修段", -29, 53, 18, 9, 4.0, "saw", "metal", E),
      site("depot", "机车联合车库", 0, 75, 25, 14, 6.0, "barrel", "metal", N),
    ],
  },
  research: {
    title: "镜海科学中学校园",
    code: "MIRROR BAY SCIENCE ACADEMY",
    surface: "court",
    lots: [
      site(
        "classroom",
        "自然科学教学楼",
        -22,
        11,
        26,
        11,
        4.0,
        "flat",
        "plaster",
        E,
      ),
      site("gym", "风雨体育馆", 25, 15, 26, 17, 6.1, "barrel", "brick", W),
      site("library", "海洋图书馆", -23, 45, 22, 11, 5.2, "saw", "plaster", E),
      site("cafeteria", "学生食堂", 19, -25, 18, 12, 3.9, "flat", "plaster"),
      site("studio", "海洋美术教室", -22, -24, 16, 9, 3.8, "saw", "plaster"),
      site(
        "classroom",
        "物理实验楼",
        25,
        49,
        22,
        11,
        4.2,
        "flat",
        "plaster",
        W,
      ),
      site("gallery", "天文科普馆", 1, 73, 21, 12, 4.9, "barrel", "metal", N),
    ],
  },
  gorge: {
    title: "赤砂河露天剧场",
    code: "RED CANYON RIVER THEATRE",
    surface: "pavers",
    lots: [
      site(
        "theatre",
        "河岸排演厅",
        -24,
        14,
        24,
        11,
        5.5,
        "barrel",
        "timber",
        E,
      ),
      site("cafe", "桥头茶室", 20, 3, 14, 8, 3.7, "gable", "plaster", W),
      site(
        "visitor",
        "峡谷游客中心",
        27,
        37,
        23,
        12,
        4.6,
        "gable",
        "timber",
        W,
      ),
      site("outfit", "漂流装备店", -19, -24, 15, 10, 3.8, "gable", "timber"),
      site("gallery", "砂岩地质馆", 19, -24, 19, 11, 4.3, "saw", "plaster"),
      site("lodge", "河湾旅舍", -29, 47, 20, 11, 4.5, "gable", "timber", E),
      site("outfit", "渡口桨具房", -6, 71, 16, 9, 3.3, "gable", "timber", N),
    ],
  },
  forest: {
    title: "雾岭树冠探险营",
    code: "MIST RIDGE CANOPY CAMP",
    surface: "mulch",
    lots: [
      site(
        "lodge",
        "木梁探险会馆",
        -23,
        15,
        22,
        13,
        4.8,
        "alpine",
        "timber",
        E,
      ),
      site("outfit", "绳索装备室", 21, 4, 16, 9, 3.6, "alpine", "timber", W),
      site("nursery", "林木育苗温室", 24, 39, 22, 11, 3.7, "glass", "metal", W),
      site("cabin", "杉木营房", -20, -24, 14, 9, 3.7, "alpine", "timber"),
      site("canteen", "营地公共厨房", 19, -23, 17, 12, 4.2, "gable", "timber"),
      site("cabin", "林间宿舍", -27, 46, 17, 10, 4.1, "alpine", "timber", E),
      site("lodge", "山脊自然教室", 0, 72, 18, 11, 4.5, "alpine", "timber", N),
    ],
  },
};
const frontage = {
  ...Object.fromEntries(Object.entries(cityDistricts).map(([id, city]) => [id, city.shops])),
  harbor: [
    ["ticket", "轮渡售票处", "flat", "plaster"],
    ["market", "鲜鱼档口", "gable", "timber"],
  ],
  farm: [
    ["produce", "马术用品社", "gable", "timber"],
    ["dairy", "乳品小铺", "gambrel", "plaster"],
  ],
  quarry: [
    ["dispatch", "矿车调度室", "saw", "brick"],
    ["assay", "矿样分拣站", "gable", "brick"],
  ],
  freight: [
    ["ticket", "货站票务室", "gable", "brick"],
    ["dispatch", "站台信号房", "flat", "plaster"],
  ],
  research: [
    ["studio", "校园美术社", "saw", "plaster"],
    ["locker", "校队器材室", "flat", "plaster"],
  ],
  gorge: [
    ["ticket", "剧场票房", "gable", "timber"],
    ["outfit", "河岸租桨处", "flat", "timber"],
  ],
  forest: [
    ["outfit", "探险装备租赁", "alpine", "timber"],
    ["cabin", "营地值班室", "gable", "timber"],
  ],
};
export function districtLots(id, spec) {
  const shops = frontage[id].map(([use, name, roof, style], i) => ({
    ...site(
      use,
      name,
      i ? -14.2 : 14.65,
      i ? 4.4 : 8.65,
      i ? 7.8 : 9.3,
      i ? 4.8 : 5.1,
      i ? 3.06 : 3.47,
      roof,
      style,
      i ? E : W,
    ),
    frontage: true,
  }));
  return [...shops, ...spec.lots];
}
export function roofProfile(type, halfWidth, rise, u) {
  const t = Math.min(1, Math.abs(u) / halfWidth);
  if (type === "barrel") return rise * Math.sqrt(Math.max(0, 1 - t * t));
  if (type === "gambrel")
    return rise * (t < 0.58 ? 1 - (0.32 * t) / 0.58 : (0.68 * (1 - t)) / 0.42);
  if (type === "saw") {
    const s = Math.max(0, Math.min(0.999999, (u / halfWidth + 1) * 0.5)) * 3;
    return rise * (s % 1);
  }
  return rise * (1 - t);
}
export function roofRise(type, w) {
  if (type === "flat") return 0;
  const ratio =
    {
      gambrel: 0.24,
      alpine: 0.31,
      barrel: 0.15,
      saw: 0.085,
      glass: 0.18,
      gable: 0.16,
    }[type] || 0.13;
  return Math.min(type === "alpine" ? 5.3 : 4.2, w * ratio);
}
// Exactly the same metre-space footprints describe both visible furnishings and obstacles.
export function venueFurniture(b) {
  if (!b.use) return [];
  const W = b.w / 2,
    D = b.d / 2,
    rows = [],
    add = (kind, u, v, w, d, h) => rows.push({ kind, u, v, w, d, h });
  const inside = (kind, dims, along = 3.35) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const u = side * (2.1 + (i * (W - 3.1)) / 3);
        add(kind, u, -D + 0.85 + along, dims[0], dims[1], dims[2]);
      }
  };
  if (b.d < 6.1) {
    const kind =
      {
        ticket: "seat",
        market: "counter",
        produce: "counter",
        dairy: "counter",
        dispatch: "desk",
        assay: "display",
        studio: "desk",
        locker: "shelf",
        outfit: "shelf",
        cabin: "bunk",
      }[b.use] || "desk";
    for (const k of [-1, 1])
      add(
        kind,
        k * (W - 1.39),
        -D + 1.04,
        1.64,
        kind === "bunk" ? 1.78 : 0.77,
        kind === "shelf" ? 1.68 : kind === "bunk" ? 1.61 : 0.89,
      );
    return rows;
  }
  switch (b.use) {
    case "classroom":
    case "studio":
      inside("desk", [1.22, 0.7, 0.76], 1.1);
      inside("desk", [1.22, 0.7, 0.76], 3.15);
      break;
    case "library":
    case "gallery":
    case "assay":
      for (let u = -W + 1.65; u < W; u += 3.1)
        add(
          b.use === "library" ? "bookcase" : "display",
          u,
          -D + 0.82,
          2.4,
          0.68,
          b.use === "library" ? 2.12 : 1.23,
        );
      break;
    case "cafe":
    case "cafeteria":
    case "canteen":
    case "diner":
      inside("table", [1.55, 1.17, 0.84], 1.1);
      inside("table", [1.55, 1.17, 0.84], 3.8);
      break;
    case "stable":
    case "haybarn":
      for (let i = -W + 1.8; i <= W - 1.4; i += 3.2)
        add("stall", i, -D + 1.72, 2.6, 2.85, 1.32);
      break;
    case "cabin":
    case "lodge":
    case "farmhouse":
      for (let i = -W + 1.2; i < W - 1; i += 2.85)
        add("bunk", i, -D + 1.6, 1.03, 2.24, 1.68);
      break;
    case "market":
    case "fishery":
    case "produce":
    case "shop":
      inside("counter", [1.55, 0.88, 1.02], 0.7);
      break;
    case "theatre":
    case "ferry":
    case "visitor":
    case "ticket":
      inside("seat", [1.6, 0.6, 0.87], 1);
      inside("seat", [1.6, 0.6, 0.87], 3);
      break;
    case "nursery":
      inside("seedbed", [1.72, 1.01, 0.85], 0.8);
      inside("seedbed", [1.72, 1.01, 0.85], 3.2);
      break;
    case "gym":
      add("bench", -W + 2.3, -D + 0.9, 3.6, 0.66, 0.53);
      add("bench", W - 2.3, -D + 0.9, 3.6, 0.66, 0.53);
      break;
    default:
      for (const k of [-1, 1]) {
        add("machine", k * (W - 2.65), -D + 2.1, 2.5, 2.1, 1.67);
        add("shelf", k * (W - 2.4), D - 1.1, 2.65, 0.67, 1.85);
      }
  }
  return rows;
}
