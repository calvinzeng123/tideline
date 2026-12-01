// The entry is at +v. Positions and dimensions are in metres, shared by the renderer and simulation.
const cabinet = (u, v, w = 1.4, d = 0.68) => ({
  type: "cabinet",
  u,
  v,
  w,
  d,
  h: 1.94,
});
const partition = (u, v, w, d, opaque = true) => ({
  type: opaque ? "partition" : "glazing",
  u,
  v,
  w,
  d,
  h: 2.72,
});
const berth = (u, v) => ({ type: "berth", u, v, w: 1.0, d: 2.05, h: 1.72 });
const bench = (u, v, w, d, type = "bench") => ({
  type,
  u,
  v,
  w,
  d,
  h: type === "console" ? 1.28 : 0.54,
});
const rack = (u, v, w, d, type) => ({ type, u, v, w, d, h: 1.88 });

function room(label, w, d, h, style, fixtures) {
  return Object.freeze({
    label,
    w,
    d,
    h,
    style,
    fixtures: Object.freeze(fixtures.map(Object.freeze)),
  });
}

export const refugePlans = {
  shipyard: [
    room("坞门班组避风室", 9.46, 7.82, 3.79, "metal", [
      partition(-1.83, -0.88, 0.14, 4.56),
      berth(-3.21, -2.1),
      cabinet(-3.48, 1.75, 1.33, 0.8),
      rack(3.38, -2.59, 1.68, 1.56, "bottles"),
      bench(2.68, 1.64, 2.59, 0.71),
    ]),
    room("泵站应急配电室", 8.96, 8.32, 4.36, "concrete", [
      partition(2.39, -0.41, 2.99, 0.14, false),
      rack(2.55, -2.41, 2.41, 1.21, "gauges"),
      cabinet(-3.24, -0.44, 0.74, 4.72),
      bench(2.65, 1.67, 2.7, 0.83, "console"),
    ]),
  ],
  hillside: [
    room("石阶街互助茶棚", 8.44, 8.71, 3.68, "timber", [
      partition(-2.63, -0.76, 2.36, 0.16),
      berth(-2.77, -2.54),
      bench(2.85, 0.49, 0.65, 3.66),
      rack(1.77, -3.26, 2.12, 1.02, "tea"),
    ]),
    room("山区电讯值守所", 7.94, 9.62, 3.94, "brick", [
      bench(-2.59, -2.19, 1.47, 1.48, "console"),
      rack(2.55, -2.86, 1.27, 2.35, "gauges"),
      partition(2.4, -0.54, 2.49, 0.15, false),
      cabinet(-2.66, 2.17, 0.78, 2.87),
    ]),
  ],
  downtown: [
    room("市政应急接待厅", 10.86, 7.61, 4.05, "plaster", [
      partition(-3.08, -0.54, 3.9, 0.15, false),
      bench(-3.06, -2.27, 3.17, 1.03, "console"),
      bench(3.62, 1.31, 0.82, 3.45),
      cabinet(2.46, -3.11, 3.32),
    ]),
    room("城市供电监控室", 8.04, 9.34, 4.13, "concrete", [
      cabinet(-2.95, -0.97, 0.92, 5.37),
      rack(2.53, -2.77, 1.42, 2.4, "gauges"),
      partition(2.38, 0.27, 2.77, 0.15),
      bench(2.64, 2.46, 1.03, 2.42, "console"),
    ]),
  ],
  oldtown: [
    room("南街会馆避风厢房", 7.64, 9.18, 3.72, "brick", [
      partition(-1.54, -0.3, 0.18, 4.64),
      berth(-2.7, -2.77),
      bench(2.45, 0.5, 0.64, 4.96),
      cabinet(1.31, -3.73, 3.38),
    ]),
    room("邮政电报设备间", 9.3, 6.77, 3.8, "timber", [
      bench(-2.87, -1.96, 2.8, 1.03, "console"),
      rack(2.84, -1.89, 1.73, 1.92, "gauges"),
      partition(3.25, 0.34, 2.17, 0.15, false),
      bench(-3.08, 1.54, 2.46, 0.53),
    ]),
  ],
  tramway: [
    room("乘务换班休息室", 10.24, 6.37, 3.67, "brick", [
      partition(2.2, -1.63, 0.18, 2.59),
      berth(3.72, -1.47),
      bench(-2.88, 0.64, 0.74, 3.36),
      cabinet(-2.81, -2.43, 2.94),
    ]),
    room("电车线路继电室", 7.58, 9.72, 4.06, "metal", [
      rack(-2.47, -2.57, 1.32, 2.8, "gauges"),
      rack(2.5, -2.57, 1.32, 2.8, "gauges"),
      partition(-2.08, 0.04, 2.76, 0.15, false),
      bench(2.38, 2.49, 0.84, 2.54, "console"),
    ]),
  ],
  harbor: [
    room("港务船员避风舱", 9.2, 6.8, 3.72, "metal", [
      partition(-1.42, -1.68, 0.18, 2.85),
      berth(-3.4, -1.78),
      berth(3.52, -1.72),
      bench(2.82, 1.94, 2.46, 0.53),
    ]),
    room("港湾潮位观测所", 10.3, 7.6, 4.0, "brick", [
      partition(-2.94, -0.75, 3.98, 0.13, false),
      bench(2.84, -2.6, 3.5, 0.75, "console"),
      rack(-3.91, -2.38, 1.22, 1.12, "gauges"),
    ]),
  ],
  farm: [
    room("牧场饲料避风库", 7.3, 8.65, 3.92, "timber", [
      partition(1.5, -2.61, 0.19, 3.13),
      rack(2.61, -2.26, 1.52, 2.75, "fodder"),
      rack(-2.61, 0.84, 1.42, 3.14, "fodder"),
      bench(-2.03, -3.54, 2.6, 0.57),
    ]),
    room("农事种子检验室", 8.2, 9.45, 3.86, "plaster", [
      partition(2.26, -0.62, 3.32, 0.16, false),
      rack(2.9, -3.43, 1.4, 1.5, "samples"),
      rack(-2.57, -2.85, 1.34, 2.46, "samples"),
      bench(-2.54, 1.38, 2.5, 0.87, "console"),
    ]),
  ],
  quarry: [
    room("矿井救护硐室", 7.05, 8.98, 3.55, "concrete", [
      partition(-1.48, 1.64, 0.25, 3.43),
      berth(-2.57, -2.74),
      cabinet(2.65, 1.79, 0.75, 2.18),
      rack(1.84, -3.49, 2.55, 0.74, "bottles"),
    ]),
    room("岩芯地震记录室", 9.85, 8.0, 4.15, "brick", [
      rack(-2.58, -1.69, 0.87, 3.4, "samples"),
      rack(1.13, -1.69, 0.87, 3.4, "samples"),
      bench(3.55, 1.73, 1.65, 1.14, "console"),
    ]),
  ],
  freight: [
    room("货场调度避风室", 9.8, 5.93, 3.58, "metal", [
      partition(-2.94, 0.21, 3.52, 0.16, false),
      bench(-2.83, -1.61, 2.86, 0.74, "console"),
      bench(2.99, -0.83, 0.62, 2.42),
      cabinet(3.52, 1.82),
    ]),
    room("牵引变电值班室", 7.62, 10.0, 4.42, "concrete", [
      cabinet(-2.98, -2.13, 0.76, 4.16),
      cabinet(1.55, -2.55, 0.75, 3.74),
      rack(2.39, 2.03, 1.62, 1.2, "gauges"),
      partition(-2.54, 1.11, 2.05, 0.18),
    ]),
  ],
  research: [
    room("实验园应急护理站", 9.15, 6.96, 3.85, "plaster", [
      partition(-1.5, -2.04, 0.12, 2.6, false),
      partition(1.46, -2.04, 0.12, 2.6, false),
      berth(-2.88, -1.97),
      berth(3.05, -1.97),
      cabinet(-3.21, 2.37),
    ]),
    room("气象仪器校准室", 9.01, 8.95, 4.5, "plaster", [
      partition(-1.29, -0.9, 0.14, 5.12, false),
      rack(-2.72, -1.88, 1.33, 1.56, "gauges"),
      bench(2.74, -0.08, 0.93, 3.86, "console"),
      cabinet(1.34, -3.74, 2.51),
    ]),
  ],
  gorge: [
    room("桥隧养护避险间", 7.66, 8.44, 3.78, "brick", [
      partition(2.21, 0.21, 2.94, 0.19),
      rack(2.78, -1.76, 0.87, 2.76, "bottles"),
      bench(-2.82, 0.29, 0.62, 4.25),
      cabinet(-1.69, -3.36, 2.35),
    ]),
    room("峡谷水文测站", 10.15, 7.72, 3.87, "concrete", [
      partition(1.72, -1.73, 0.19, 3.7),
      rack(3.33, -2.02, 1.72, 1.64, "gauges"),
      bench(-2.02, -2.74, 4.12, 0.88, "console"),
      bench(-3.88, 1.17, 0.52, 2.38),
    ]),
  ],
  forest: [
    room("巡林员夜宿棚", 7.95, 8.16, 3.85, "timber", [
      berth(-2.96, 1.44),
      berth(-2.96, -1.5),
      partition(-1.71, -0.85, 0.16, 3.91),
      bench(2.56, 1.08, 0.64, 2.87),
      cabinet(1.58, -3.29, 2.15),
    ]),
    room("林火无线电台", 7.96, 9.8, 4.18, "timber", [
      partition(2.17, -1.36, 3.16, 0.17),
      cabinet(2.28, -3.96, 2.39),
      bench(-2.77, 1.49, 0.82, 3.16, "console"),
      cabinet(-2.68, -2.33, 0.74, 2.77),
    ]),
  ],
};
