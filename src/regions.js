// New regions reuse a base region's buildings, landmark structure and disaster
// suitability, with their own name, landforms and palette. They only replace a
// base region on random cycle visits (large seeds), never on surveyed practice fields.
export const REGIONS = Object.freeze({
  lagoon: {
    base: "harbor",
    name: "白沙潟湖",
    hero: "潟湖渡轮站",
    profile: {
      main: "潟湖管理站",
      marker: "沙洲高台",
      store: "渔船棚",
      yard: "晒网场",
      houses: ["潮汐观测屋", "渔具棚", "冰库", "船工宿舍", "海草加工房"],
    },
  },
  volcano: {
    base: "quarry",
    name: "黑沙火山岸",
    hero: "火山观测井架",
    profile: {
      main: "火山监测站",
      marker: "熔岩台地",
      store: "地热泵房",
      yard: "火山灰堆场",
      houses: ["硫磺工棚", "测温小屋", "矿工宿舍", "地震仪室", "岩芯库"],
    },
  },
  snowfield: {
    base: "forest",
    name: "雪岭哨站",
    hero: "雪岭瞭望塔",
    profile: {
      main: "雪岭哨所",
      marker: "风口垭",
      store: "雪橇库",
      yard: "伐木雪场",
      houses: ["暖房", "雪具棚", "巡山宿舍", "气象棚", "柴房"],
    },
  },
  oasis: {
    base: "farm",
    name: "赤沙绿洲",
    hero: "绿洲提水仓",
    profile: {
      main: "绿洲驿站",
      marker: "沙丘望台",
      store: "椰枣仓",
      yard: "骆驼集市",
      houses: ["泥砖屋", "水窖房", "商队客栈", "织毯坊", "香料铺"],
    },
  },
});

const byBase = Object.fromEntries(Object.entries(REGIONS).map(([id, r]) => [r.base, id]));

export function regionFor(seed, baseId, surveyed) {
  const id = byBase[baseId];
  if (!id || seed < surveyed) return null;
  const h = Math.imul((seed >>> 0) ^ 0x7f4a7c15, 2654435761) >>> 0;
  return (h >>> 11) % 3 === 0 ? id : null;
}
