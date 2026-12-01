// Coordinates are in building space. Entry is centred on the positive v wall.
// Each level owns its slab, and the stair flight coming up to that slab.
const point = (u, v) => ({ u, v });
const rect = (u0, v0, u1, v1) => ({ u0, v0, u1, v1 });
const contains = (r, u, v) => u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1;
function subtract(r, hole) {
  const u0 = Math.max(r.u0, hole.u0),
    u1 = Math.min(r.u1, hole.u1);
  const v0 = Math.max(r.v0, hole.v0),
    v1 = Math.min(r.v1, hole.v1);
  if (u0 >= u1 || v0 >= v1) return [r];
  return [
    rect(r.u0, r.v0, u0, r.v1),
    rect(u1, r.v0, r.u1, r.v1),
    rect(u0, r.v0, u1, v0),
    rect(u0, v1, u1, r.v1),
  ].filter((s) => s.u1 - s.u0 > 0.002 && s.v1 - s.v0 > 0.002);
}

const floorNames = {
  shipyard: ["排水泵站", "泵井检修廊", "阀门监控层", "配载制图室", "船坞调度台"],
  hillside: ["山街茶堂", "天井回廊", "西厢客房", "山路议事厅"],
  downtown: ["市民办事大厅", "城市规划展厅", "联合办公层", "公共听证厅", "应急指挥中心", "市政议事厅"],
  oldtown: ["商号账房", "绸缎展廊", "同业议事厅", "钟楼报时房"],
  tramway: ["客运售票厅", "线路展廊", "行车调度所", "乘务培训厅"],
  harbor: ["轮渡候船厅", "登船廊桥", "调度席"],
  farm: ["收粮磅房", "筛分仓廊", "筒仓配料间"],
  quarry: ["提升井口", "绞车检修台", "矿石分选台", "卷扬机房"],
  freight: ["拆箱货道", "分拣线", "集货平台", "发运调度室"],
  research: ["标本接收厅", "海水分析室", "光学校准室", "观测控制室"],
  gorge: ["河段测流室", "水尺检修层", "防汛值班室"],
  forest: [
    "护林工具间",
    "木材测量台",
    "巡林歇脚台",
    "火情测向层",
    "林冠观察室",
  ],
};
const wrap = (corners, level) => [
  corners[level % corners.length],
  corners[(level + 1) % corners.length],
];
function stairs(kind, i) {
  const even = i % 2 === 0;
  switch (kind) {
    case "shipyard": {
      // Longitudinal flights alternate between port and starboard of the open pump well.
      const side = even ? -1 : 1,
        u = side * 5.9,
        start = -side * 4.66;
      return {
        via: i
          ? [
              [-u, -side * 5.41],
              [u, -side * 5.41],
            ]
          : [[u, 5.48]],
        points: [
          [u, start],
          [u, -start],
        ],
        width: 1.72,
      };
    }
    case "hillside":
      return even
        ? {
            via: i
              ? [
                  [4.85, 5.38],
                  [-4.85, 5.38],
                ]
              : [[-4.85, 5.38]],
            points: [
              [-4.85, 4.71],
              [-4.85, 0.55],
              [-2.42, 0.55],
              [-2.42, -4.83],
            ],
            fractions: [0, 0.45, 0.45, 1],
            width: 1.57,
          }
        : {
            via: [
              [-2.42, -5.44],
              [2.42, -5.44],
            ],
            points: [
              [2.42, -4.83],
              [2.42, 0.55],
              [4.85, 0.55],
              [4.85, 4.71],
            ],
            fractions: [0, 0.55, 0.55, 1],
            width: 1.57,
          };
    case "downtown":
      return {
        via: i ? [] : [[-6.15, 6.02]],
        points: [
          [-6.15, 5.04],
          [-6.15, -5.14],
          [-3.39, -5.14],
          [-3.39, 5.04],
        ],
        fractions: [0, 0.5, 0.5, 1],
        width: 2.04,
      };
    case "oldtown":
      return {
        points: even
          ? [
              [-4.92, 4.66],
              [-4.92, -4.66],
              [4.89, -4.66],
            ]
          : [
              [4.89, -4.66],
              [4.89, 4.66],
              [-4.92, 4.66],
            ],
        fractions: [0, 0.55, 1],
        width: 1.53,
      };
    case "tramway":
      return even
        ? {
            via: i ? [] : [[-6.18, 4.96]],
            points: [
              [-6.18, 2.97],
              [6.18, 2.97],
            ],
            width: 2.36,
          }
        : {
            points: [
              [6.18, -2.48],
              [-6.18, -2.48],
            ],
            width: 1.82,
          };
    case "harbor":
      return even
        ? {
            points: [
              [0, 4.55],
              [0, -4.35],
            ],
            width: 2.85,
          }
        : {
            via: [[4.85, -4.35]],
            points: [
              [4.85, -4.35],
              [4.85, 4.55],
            ],
            width: 1.8,
          };
    case "farm":
      return even
        ? {
            via: i ? [[-4.9, -3.7]] : [[-4.9, 4.85]],
            points: [
              [-4.9, -3.7],
              [4.9, -3.7],
            ],
            width: 1.8,
          }
        : {
            points: [
              [4.9, 2.9],
              [-4.9, 2.9],
            ],
            width: 1.85,
          };
    case "quarry": {
      const corners = [
        [-3.9, 4.55],
        [-3.9, -4.4],
        [3.62, -4.4],
        [3.62, 4.55],
      ];
      return {
        points: [
          corners[(2 * i) % 4],
          corners[(2 * i + 1) % 4],
          corners[(2 * i + 2) % 4],
        ],
        width: 1.6,
      };
    }
    case "freight":
      return {
        via: i ? [[-5.7, 3.65]] : [[-5.7, 5.28]],
        points: [
          [-5.7, 3.65],
          [4.95, 3.65],
          [4.95, 1.25],
          [-5.7, 1.25],
        ],
        fractions: [0, 0.5, 0.5, 1],
        width: 1.7,
      };
    case "research":
      return {
        via: i
          ? [
              [7.06, -3.55],
              [7.06, 2.95],
            ]
          : [],
        points: [
          [0, 2.95],
          [0, -3.55],
          [5.05, -3.55],
        ],
        branch: [
          [0, -3.55],
          [-5.05, -3.55],
        ],
        fractions: [0, 0.55, 1],
        width: 2.04,
      };
    case "gorge":
      return {
        points: wrap(
          [
            [3.65, 4.2],
            [3.65, -4.2],
            [-3.65, -4.2],
            [-3.65, 4.2],
          ],
          i,
        ),
        width: 1.78,
      };
    case "forest":
      return {
        points: wrap(
          [
            [-3.31, 4.12],
            [-3.31, -4.12],
            [3.31, -4.12],
            [3.31, 4.12],
          ],
          i,
        ),
        width: 1.43,
      };
  }
}
function flight(spec) {
  const points = spec.points.map(([u, v]) => point(u, v)),
    r = spec.width / 2;
  const surfaces = [];
  function leg(a, b, low, high) {
    const len = Math.hypot(b.u - a.u, b.v - a.v);
    const du = (b.u - a.u) / len,
      dv = (b.v - a.v) / len;
    const start = point(a.u + du * r, a.v + dv * r),
      end = point(b.u - du * r, b.v - dv * r);
    const bounds = rect(
      Math.min(start.u, end.u) - Math.abs(dv) * r,
      Math.min(start.v, end.v) - Math.abs(du) * r,
      Math.max(start.u, end.u) + Math.abs(dv) * r,
      Math.max(start.v, end.v) + Math.abs(du) * r,
    );
    surfaces.push({ ...bounds, start, end, low, high, width: spec.width });
  }
  const fractions =
    spec.fractions ?? points.map((_, i) => i / (points.length - 1));
  points.forEach((p, i) => {
    if (i) leg(points[i - 1], p, fractions[i - 1], fractions[i]);
    if (i && i < points.length - 1)
      surfaces.push({
        ...rect(p.u - r, p.v - r, p.u + r, p.v + r),
        low: fractions[i],
        high: fractions[i],
      });
  });
  if (spec.branch) {
    const [a, b] = spec.branch.map(([u, v]) => point(u, v));
    leg(a, b, fractions[1], 1);
  }
  return {
    surfaces,
    route: [...(spec.via ?? []).map(([u, v]) => point(u, v)), ...points],
    branch: spec.branch,
  };
}

const wall = (u0, v0, u1, v1, style) => ({ u0, v0, u1, v1, style });
const fixture = (type, u, v, w, d, h) => ({ type, u, v, w, d, h });
function rooms(kind, i) {
  switch (kind) {
    case "shipyard": {
      const overlooksWell = i === 1 || i === 2;
      return {
        voids: overlooksWell ? [rect(-1.86, -2.05, 1.55, 1.35)] : [],
        walls: overlooksWell
          ? [
              wall(-2.03, -2.21, -2.03, 1.52, "rail"),
              wall(1.72, -2.21, 1.72, 1.52, "rail"),
              wall(-1.97, -2.23, 1.66, -2.23, "gauge"),
              wall(-1.97, 1.54, 1.66, 1.54, "rail"),
            ]
          : i > 2
            ? [
                wall(-3.56, -3.38, -3.56, 0.85, "glazing"),
                wall(-3.56, -3.38, 0.55, -3.38, "glazing"),
              ]
            : [wall(3.38, -0.55, 3.38, -3.96, "mesh")],
        fixtures: [
          [
            fixture("bilgePump", -0.15, -0.32, 3.28, 2.83, 2.36),
            fixture("tools", 2.99, 2.72, 2.9, 0.77, 1.58),
          ],
          [
            fixture("winch", 3.71, -1.46, 1.37, 2.05, 1.31),
            fixture("tools", 0.04, 3.63, 2.8, 0.75, 1.58),
          ],
          [fixture("valveBank", 0.09, 3.08, 3.72, 1.33, 2.04)],
          [
            fixture("linesPlan", -0.65, -0.48, 3.06, 2.06, 1.39),
            fixture("archives", 3.62, 1.42, 1.52, 1.02, 2.11),
          ],
          [
            fixture("console", -1.43, 0.44, 4.63, 1.41, 1.51),
            fixture("routeboard", 2.49, -2.76, 2.38, 0.8, 2.09),
          ],
        ][i],
      };
    }
    case "hillside": {
      return {
        voids: i === 1 ? [rect(-1.0, -1.95, 1.0, 0.14)] : [],
        walls:
          i === 1
            ? [
                wall(-1.16, -2.11, -1.16, 0.3, "cable"),
                wall(1.16, -2.11, 1.16, 0.3, "cable"),
                wall(-1.04, -2.12, 1.04, -2.12, "cable"),
                wall(-1.04, 0.31, 1.04, 0.31, "cable"),
              ]
            : i === 2
              ? [
                  wall(-3.48, -1.43, -3.48, -3.96, "timber"),
                  wall(-3.48, -5.63, -3.48, -6.36, "timber"),
                  wall(-3.52, -1.42, -5.04, -1.42, "timber"),
                  wall(-6.94, -2.91, -3.48, -2.91, "timber"),
                  wall(5.55, -0.96, 5.55, -3.67, "timber"),
                  wall(5.55, -5.39, 5.55, -5.97, "timber"),
                ]
              : [
                  wall(1.05, -0.94, 1.05, -3.68, "timber"),
                  wall(1.05, -0.94, 2.44, -0.94, "timber"),
                ],
        fixtures: [
          [
            fixture("teaService", 1.88, 2.34, 2.65, 1.48, 1.13),
            fixture("teaCupboard", 3.98, -2.05, 1.7, 1.02, 1.98),
          ],
          [
            fixture("teaCupboard", -5.45, -1.89, 2.02, 1.04, 1.98),
            fixture("fieldbench", 0.32, 3.04, 2.75, 1.04, 1.26),
          ],
          [
            fixture("guestBed", -5.66, -4.85, 1.48, 2.54, 1.25),
            fixture("guestBed", 6.55, -3.42, 1.14, 2.32, 1.25),
          ],
          [
            fixture("council", -0.42, 2.66, 3.79, 1.24, 1.18),
            fixture("teaCupboard", -5.66, -2.16, 2.28, 1, 1.98),
          ],
        ][i],
      };
    }
    case "downtown": {
      const gallery = i === 1 || i === 2;
      const fixtures = [
        [
          fixture("tickets", 2.32, -3.28, 4.75, 1.05, 1.75),
          fixture("seating", 5.8, 2.32, 3.5, 0.91, 1.1),
        ],
        [fixture("citymodel", 5.4, -3.58, 3.12, 2.1, 1.55)],
        [
          fixture("archives", 6.04, -3.9, 2.9, 0.8, 2.25),
          fixture("console", 5.75, 3.66, 3.1, 1.0, 1.45),
        ],
        [
          fixture("council", 3.6, -3.31, 5.45, 1.85, 1.2),
          fixture("seating", 2.8, 2.18, 3.4, 0.96, 1.1),
        ],
        [
          fixture("console", 2.21, -2.86, 3.54, 1.3, 1.55),
          fixture("console", 5.72, 2.87, 3.1, 1.14, 1.45),
        ],
        [fixture("council", 3, -0.85, 5.22, 2.6, 1.2)],
      ][i];
      return {
        voids: gallery ? [rect(0.71, -1.72, 3.33, 1.88)] : [],
        walls: gallery
          ? [wall(0.53, -1.8, 0.53, 2.03, "rail"), wall(3.51, -1.8, 3.51, 2.03, "rail")]
          : [
              wall(-1.92, -6.82, -1.92, -2.76, "glazing"),
              wall(-1.92, 0, -1.92, 2.76, "glazing"),
            ],
        fixtures,
      };
    }
    case "oldtown":
      return {
        voids: i === 1 || i === 2 ? [rect(-1.38, -1.43, 1.11, 0.86)] : [],
        walls:
          i === 1 || i === 2
            ? [wall(-1.57, -1.54, -1.57, 1.03, "cable"), wall(1.3, -1.54, 1.3, 1.03, "cable")]
            : [
                wall(-2.42, -2.44, -2.42, 1.17, "timber"),
                wall(-2.42, -2.44, -0.25, -2.44, "timber"),
              ],
        fixtures: [
          [
            fixture("ledger", 0, -0.6, 3.65, 1.35, 1.45),
            fixture("archives", 2.72, 0.38, 0.86, 2.26, 1.85),
          ],
          [fixture("textiles", 2.63, -0.54, 1.67, 2.19, 1.45)],
          [fixture("council", -0.42, 2.39, 3.85, 1.28, 1.26)],
          [fixture("clockwork", 0.59, -0.3, 2.95, 2.15, 1.95)],
        ][i],
      };
    case "tramway":
      return {
        voids: i === 1 ? [rect(-2.68, -0.81, 2.68, 1.03)] : [],
        walls:
          i === 1
            ? [wall(-2.71, -1.01, 2.69, -1.01, "rail"), wall(-2.71, 1.22, 2.69, 1.22, "rail")]
            : [wall(-3.6, -4.27, -3.6, -6.31, "mesh"), wall(3.47, -4.27, 3.47, -6.31, "mesh")],
        fixtures: [
          [
            fixture("tickets", 0, -2.48, 4.65, 1.4, 1.86),
            fixture("seating", 2.41, 0.58, 3.51, 0.89, 1.06),
          ],
          [fixture("routeboard", 0, -5.13, 4.08, 0.75, 2.1)],
          [
            fixture("console", -1.13, -5.25, 4.26, 1.31, 1.7),
            fixture("routeboard", 1.3, 0.18, 3.63, 0.65, 2.1),
          ],
          [
            fixture("simcab", -0.78, 0, 3.37, 2.09, 1.74),
            fixture("seating", 2.08, -5.21, 3.42, 0.87, 1.06),
          ],
        ][i],
      };
    case "harbor":
      return {
        voids: i === 1 ? [rect(2.05, -2.1, 6.85, 2.1)] : [],
        walls: [
          ...(i === 1
            ? [
                wall(1.91, -2.15, 1.91, 2.16, "rail"),
                wall(6.98, -2.15, 6.98, 2.16, "rail"),
              ]
            : []),
          wall(-3.1, -6.3, -3.1, -2.0, "glazing"),
          wall(-3.1, 0, -3.1, 2.25, "glazing"),
        ],
        fixtures:
          i === 0
            ? [
                fixture("tickets", -5.35, -1, 3.2, 1.2, 1.15),
                fixture("seating", 3.3, 0, 2.5, 1.15, 1.15),
                fixture("seating", 3.3, 2, 2.5, 1.15, 1.15),
              ]
            : [
                fixture(
                  i === 1 ? "seating" : "console",
                  -5.45,
                  -0.55,
                  2.8,
                  1.1,
                  1.35,
                ),
              ],
      };
    case "farm":
      return {
        walls: [
          wall(-2.85, -1.6, -2.85, 1.35, "timber"),
          wall(-2.85, -1.6, -0.8, -1.6, "timber"),
          wall(1.1, -1.6, 3.18, -1.6, "timber"),
          wall(3.18, -1.6, 3.18, 1.35, "timber"),
        ],
        fixtures: [
          fixture(
            i === 0 ? "sacks" : "hopper",
            0,
            -0.58,
            2.1,
            1.32,
            i === 0 ? 1.12 : 2.35,
          ),
          fixture("sacks", 2.18, 0.48, 1.55, 1.7, 1.12),
        ],
      };
    case "quarry":
      return {
        voids: i ? [rect(-2.3, -2.3, 1.4, 2.3)] : [],
        walls: [
          wall(-2.4, -2.35, -2.4, 0.8, "rail"),
          wall(-2.38, -2.42, 1.62, -2.42, "rail"),
          wall(1.58, -2.25, 1.58, 2.31, "rail"),
        ],
        fixtures: [
          fixture(i === 2 ? "sorter" : "winch", 0, 3.06, 1.92, 0.85, 1.18),
        ],
      };
    case "freight":
      return {
        voids: i === 1 || i === 3 ? [rect(2.65, -4.9, 6.6, -0.9)] : [],
        walls: [
          ...(i === 1 || i === 3
            ? [
                wall(2.52, -4.94, 2.52, -1.05, "rail"),
                wall(2.55, -0.78, 6.72, -0.78, "rail"),
              ]
            : []),
          wall(-2.3, -6.05, -2.3, -3.72, "mesh"),
          wall(-2.3, -2.05, -2.3, -0.3, "mesh"),
          wall(2, -6.05, 2, -3.72, "mesh"),
          ...(i % 2 === 0 ? [wall(2, -2.05, 2, -0.3, "mesh")] : []),
        ],
        fixtures: [
          fixture(i === 1 ? "sorter" : "pallets", -0.1, -4, 2.25, 2.05, 1.5),
          fixture(i === 3 ? "console" : "pallets", 4.9, -3.8, 2.25, 1.8, 1.48),
        ],
      };
    case "research":
      return {
        walls: [
          wall(-2.35, -1.55, -2.35, -0.25, "lab"),
          wall(-2.35, 1.55, -2.35, 5.9, "lab"),
          wall(2.35, -1.55, 2.35, -0.25, "lab"),
          wall(2.35, 1.55, 2.35, 2.14, "lab"),
          wall(2.35, 3.86, 2.35, 5.9, "lab"),
          wall(-7.55, 1.65, -5.25, 1.65, "lab"),
        ],
        fixtures: [
          fixture(
            i < 2 ? "specimens" : "optics",
            -5.12,
            -0.65,
            2.5,
            1.18,
            1.75,
          ),
          fixture(
            i === 3 ? "console" : "specimens",
            5.3,
            -0.53,
            2.54,
            1.2,
            1.72,
          ),
        ],
      };
    case "gorge":
      return {
        voids: i ? [rect(-1.32, -1.85, 1.05, 1.4)] : [],
        walls: [
          wall(-1.45, -1.95, -1.45, 1.78, "gauge"),
          wall(-1.4, -1.97, 1.32, -1.97, "rail"),
          wall(1.25, -1.88, 1.25, 1.53, "rail"),
        ],
        fixtures: [
          fixture(
            i === 2 ? "console" : "pump",
            i === 2 ? 0 : -3.4,
            i === 2 ? 3.08 : 0.82,
            1.65,
            1.36,
            1.65,
          ),
        ],
      };
    case "forest":
      return {
        voids: i > 0 && i < 4 ? [rect(-1.48, -2.08, 1.45, 1.45)] : [],
        walls:
          i === 0 || i === 4
            ? [
                wall(-1.45, -1.8, 1.45, -1.8, "timber"),
                wall(-1.45, -1.8, -1.45, 0.25, "timber"),
              ]
            : [
                wall(-1.5, -2.18, 1.55, -2.18, "cable"),
                wall(1.55, -2.15, 1.55, 1.48, "cable"),
              ],
        fixtures: [
          fixture(
            i === 0
              ? "tools"
              : i === 3
                ? "alidade"
                : i === 4
                  ? "optics"
                  : "fieldbench",
            0,
            i === 0 || i === 4 ? -0.75 : i === 3 ? -3.3 : 3.21,
            1.62,
            1.03,
            1.3,
          ),
        ],
      };
  }
}
export function makeLandmarkPlan(building, kind) {
  if (!floorNames[kind]) return;
  const levels = [],
    bounds = rect(
      -building.w / 2,
      -building.d / 2,
      building.w / 2,
      building.d / 2,
    );
  // The mountain hall has an open timber roof terrace. Its pitched canopy and
  // the terrace deck occupy separate elevations above the same footprint.
  const canopy =
    kind === "hillside"
      ? {
          u: -2.45,
          v: 0,
          w: 10.52,
          d: 14.36,
          eave: 2.44,
          pitchRise: 3.7,
        }
      : null;
  const roofPosts = [];
  if (canopy) {
    for (const side of [-1, 1])
      for (const v of [-6.02, 2.32, 6.02])
        roofPosts.push(
          fixture("roofPost", canopy.u + side * 4.88, v, 0.22, 0.25, canopy.eave + 0.2),
        );
  }
  const rooftop = {
    shipyard: [
      fixture("exhaust", -2.6, 3.06, 1.59, 1.59, 5.72),
      fixture("exhaust", 0.03, 3.06, 1.59, 1.59, 5.23),
      fixture("davit", -3.23, -0.62, 2.23, 2.13, 5.85),
    ],
    hillside: roofPosts,
    downtown: [fixture("antenna", 4.27, -2.94, 4.1, 3.39, 3.95)],
    oldtown: [fixture("clocktower", 0.47, 1.88, 3.55, 3.28, 6.75)],
  };
  for (let i = 0; i <= building.stories; i++) {
    const room = i < building.stories ? rooms(kind, i) : { fixtures: rooftop[kind] };
    const incoming = i ? levels[i - 1].climb.surfaces : [];
    const holes = [...incoming, ...(room.voids ?? [])];
    let slabs = [bounds];
    for (const hole of holes) slabs = slabs.flatMap((s) => subtract(s, hole));
    const climb = i < building.stories ? flight(stairs(kind, i)) : null;
    // Discard furnishings whose footprint intersects either the stair or the void.
    // A thin edge may rest on adjoining slab rectangles, so test holes directly.
    const forbidden = [...holes, ...(climb?.surfaces ?? [])];
    const clear = (r) =>
      !forbidden.some(
        (q) =>
          r.u1 > q.u0 + 0.01 &&
          r.u0 < q.u1 - 0.01 &&
          r.v1 > q.v0 + 0.01 &&
          r.v0 < q.v1 - 0.01,
      );
    const fixtures = (room.fixtures ?? []).filter((o) =>
      clear(rect(o.u - o.w / 2, o.v - o.d / 2, o.u + o.w / 2, o.v + o.d / 2)),
    );
    const walls = (room.walls ?? []).filter((w) =>
      clear(
        rect(
          Math.min(w.u0, w.u1) - 0.09,
          Math.min(w.v0, w.v1) - 0.09,
          Math.max(w.u0, w.u1) + 0.09,
          Math.max(w.v0, w.v1) + 0.09,
        ),
      ),
    );
    for (const w of walls) {
      w.height = ["rail", "cable", "gauge"].includes(w.style)
        ? 1.06
        : building.rise - 0.18;
    }
    levels.push({
      name: floorNames[kind][i] ?? "屋顶",
      slabs,
      climb,
      walls,
      fixtures,
      incoming,
    });
  }
  return { kind, levels, canopy };
}
export function slabAt(level, u, v) {
  return level.slabs.some((s) => contains(s, u, v));
}
export function landmarkCanopyAt(b, u, v) {
  const c = b.layout?.canopy;
  if (!c || Math.abs(u - c.u) > c.w / 2 || Math.abs(v - c.v) > c.d / 2) return null;
  return b.floor + b.h + c.eave + c.pitchRise * (1 - (2 * Math.abs(u - c.u)) / c.w);
}
export function landmarkSurfaces(b, u, v, destroyed, visit) {
  const canopy = !destroyed?.[b.parts?.roof] ? landmarkCanopyAt(b,u,v) : null;
  if (canopy != null) visit(canopy);
  for (let i = 1; i < b.layout.levels.length; i++) {
    const key = i === b.stories ? "roof" : "floor" + i;
    if (destroyed?.[b.parts?.[key]]) continue;
    const level = b.layout.levels[i];
    if (slabAt(level, u, v)) visit(b.floor + i * b.rise);
    for (const s of level.incoming) {
      if (!contains(s, u, v)) continue;
      let t = 0;
      if (s.low !== s.high)
        t =
          s.end.u === s.start.u
            ? (v - s.start.v) / (s.end.v - s.start.v)
            : (u - s.start.u) / (s.end.u - s.start.u);
      visit(b.floor + (i - 1 + s.low + (s.high - s.low) * t) * b.rise);
    }
  }
}
