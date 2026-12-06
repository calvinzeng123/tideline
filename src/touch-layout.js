export const touchControls = {
  stick: { label: "摇杆", icon: "crosshair", base: 98, min: 75, max: 145 },
  jump: { label: "跳跃", icon: "jump", base: 60, min: 75, max: 160 },
  door: { label: "交互键", icon: "enter", base: 58, min: 80, max: 160 },
  map: { label: "小地图", icon: "grid", base: 72, min: 80, max: 155 },
  item: { label: "道具键", icon: "bag", base: 62, min: 75, max: 160 },
};

const presets = {
  portrait: {
    stick: [0.045, 0.965],
    jump: [0.965, 0.94],
    door: [0.735, 0.85],
    map: [0.965, 0.72],
    item: [0.5, 0.985],
  },
  landscape: {
    stick: [0.025, 0.945],
    jump: [0.98, 0.91],
    door: [0.8, 0.62],
    map: [0.978, 0.49],
    item: [0.82, 0.97],
  },
};
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const number = (value, fallback, low, high) =>
  typeof value === "number" && Number.isFinite(value)
    ? clamp(value, low, high)
    : fallback;

export function normalizeTouchLayout(value) {
  const layout = { sensitivity: number(value?.sensitivity, 100, 50, 180) };
  for (const [orientation, defaults] of Object.entries(presets)) {
    layout[orientation] = {};
    for (const [name, [x, y]] of Object.entries(defaults)) {
      const saved = value?.[orientation]?.[name];
      const definition = touchControls[name];
      layout[orientation][name] = {
        x: number(saved?.x, x, 0, 1),
        y: number(saved?.y, y, 0, 1),
        size: number(saved?.size, 100, definition.min, definition.max),
      };
    }
  }
  return layout;
}

export function loadTouchLayout(serialized) {
  try {
    return normalizeTouchLayout(JSON.parse(serialized));
  } catch {
    return normalizeTouchLayout();
  }
}

export function touchViewport(width, height, safe = {}) {
  const left = (safe.left || 0) + 8;
  const right = width - (safe.right || 0) - 8;
  // Keep the permanent top-row buttons accessible at every control size.
  const top = Math.max(18, safe.top || 0) + 48;
  const bottom = height - (safe.bottom || 0) - 8;
  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    orientation: width > height ? "landscape" : "portrait",
  };
}

export function controlRect(frame, name, item) {
  const diameter = Math.min(
    Math.max(44, Math.round((touchControls[name].base * item.size) / 100)),
    frame.right - frame.left,
    frame.bottom - frame.top,
  );
  return {
    left:
      frame.left + Math.max(0, frame.right - frame.left - diameter) * item.x,
    top: frame.top + Math.max(0, frame.bottom - frame.top - diameter) * item.y,
    diameter,
  };
}

export function placeControl(frame, name, item, centerX, centerY) {
  const { diameter } = controlRect(frame, name, item);
  item.x = clamp(
    (centerX - diameter / 2 - frame.left) /
      Math.max(1, frame.right - frame.left - diameter),
    0,
    1,
  );
  item.y = clamp(
    (centerY - diameter / 2 - frame.top) /
      Math.max(1, frame.bottom - frame.top - diameter),
    0,
    1,
  );
}

export function deviceViewport() {
  const style = getComputedStyle(document.querySelector("#touch-insets"));
  return touchViewport(
    document.documentElement.clientWidth,
    window.innerHeight,
    {
      left: parseFloat(style.paddingLeft),
      right: parseFloat(style.paddingRight),
      top: parseFloat(style.paddingTop),
      bottom: parseFloat(style.paddingBottom),
    },
  );
}

export function applyTouchLayout(layout) {
  const frame = deviceViewport();
  const game = document.querySelector("#game");
  for (const [name, item] of Object.entries(layout[frame.orientation])) {
    const { left, top, diameter } = controlRect(frame, name, item);
    game.style.setProperty("--" + name + "-left", left + "px");
    game.style.setProperty("--" + name + "-top", top + "px");
    game.style.setProperty("--" + name + "-size", diameter + "px");
  }
}
