import { icon } from "./icons.js";
import {
  touchControls,
  normalizeTouchLayout,
  deviceViewport,
  controlRect,
  placeControl,
} from "./touch-layout.js";

const definitions = Object.entries(touchControls);
export const touchEditorMarkup = `
  <div class="touch-live-bar"><strong>拖动键位</strong><button type="button" data-action="touch-overview">返回调节</button></div>
  <div class="touch-workshop">
    <div class="touch-display">
      <div class="touch-preview" aria-label="键位位置预览">
        <div class="touch-safe-row" aria-hidden="true"><i></i><span></span></div>
        ${definitions.map(([id, item]) => `<button type="button" class="touch-piece" data-control="${id}" aria-label="移动${item.label}">${icon(item.icon)}</button>`).join("")}
      </div>
    </div>
    <div class="touch-format">
      <div class="touch-format-head"><h3><span id="touch-orientation"></span>布局</h3><button type="button" data-action="touch-full">全屏摆放</button></div>
      <p id="touch-position-hint" aria-live="polite"></p>
      <div class="touch-choices" aria-label="选择要调整的按键">
        ${definitions.map(([id, item]) => `<button type="button" data-select-control="${id}">${item.label}</button>`).join("")}
      </div>
      <label class="touch-range" for="touch-size"><span id="touch-size-label"></span><output for="touch-size" id="touch-size-value"></output></label>
      <input type="range" id="touch-size" step="1" aria-labelledby="touch-size-label">
      <label class="touch-range" for="touch-sensitivity">滑动视角灵敏度<output for="touch-sensitivity" id="touch-sensitivity-value"></output></label>
      <input type="range" id="touch-sensitivity" min="50" max="180" step="5">
      <button class="touch-restore" data-action="touch-reset">恢复本方向默认键位</button>
    </div>
  </div>
  <div class="touch-editor-actions"><button class="button secondary" data-action="touch-cancel">取消</button><button class="button primary" data-action="touch-save">保存布局</button></div>`;

export function mountTouchEditor(root, saved, commit, dismiss) {
  const $ = (selector) => root.querySelector(selector);
  const draft = normalizeTouchLayout(saved);
  const modal = root.closest("dialog");
  const preview = $(".touch-preview"),
    display = $(".touch-display");
  const scope = new AbortController();
  const listen = (node, event, callback) =>
    node.addEventListener(event, callback, { signal: scope.signal });
  const pieces = [...root.querySelectorAll("[data-control]")];
  const sizeSlider = $("#touch-size"),
    sensitivitySlider = $("#touch-sensitivity");
  let selected = "stick",
    frame,
    scale = 1,
    drag;
  function redraw() {
    const active = draft[frame.orientation];
    const def = touchControls[selected];
    $("#touch-orientation").textContent =
      frame.orientation === "landscape" ? "横屏" : "竖屏";
    $("#touch-size-label").textContent = def.label + "大小";
    sizeSlider.min = def.min;
    sizeSlider.max = def.max;
    sizeSlider.value = active[selected].size;
    $("#touch-size-value").textContent = sizeSlider.value + "%";
    sensitivitySlider.value = draft.sensitivity;
    $("#touch-sensitivity-value").textContent = sensitivitySlider.value + "%";
    const drawn = [];
    let covered;
    for (const button of pieces) {
      const id = button.dataset.control;
      const { left, top, diameter } = controlRect(frame, id, active[id]);
      const x = left + diameter / 2,
        y = top + diameter / 2;
      for (const other of drawn) {
        if (
          Math.hypot(x - other.x, y - other.y) <
          (diameter + other.diameter) / 2 - 3
        ) {
          covered =
            touchControls[other.id].label +
            "与" +
            touchControls[id].label +
            "有重叠";
        }
      }
      drawn.push({ id, x, y, diameter });
      Object.assign(button.style, {
        left: left * scale + "px",
        top: top * scale + "px",
        width: diameter * scale + "px",
        height: diameter * scale + "px",
      });
      button.setAttribute("aria-pressed", id === selected);
      $(`[data-select-control="${id}"]`).setAttribute(
        "aria-pressed",
        id === selected,
      );
    }
    const hint = $("#touch-position-hint");
    const message = covered || "拖动按键，或选中后点预览中的空位。";
    if (hint.textContent !== message) hint.textContent = message;
    hint.classList.toggle("touch-overlap", Boolean(covered));
  }
  function stopDrag() {
    if (drag && preview.hasPointerCapture(drag.pointer))
      preview.releasePointerCapture(drag.pointer);
    drag = null;
  }
  function resize() {
    stopDrag();
    frame = deviceViewport();
    scale = Math.min(
      display.clientWidth / frame.width,
      display.clientHeight / frame.height,
      1,
    );
    preview.style.width = frame.width * scale + "px";
    preview.style.height = frame.height * scale + "px";
    preview.style.setProperty("--preview-header", frame.top * scale + "px");
    redraw();
  }
  const activeItem = () => draft[frame.orientation][selected];
  function coords(e) {
    const rect = preview.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  }
  listen(preview, "pointerdown", (e) => {
    if (drag || e.button !== 0) return;
    const target = e.target.closest("[data-control]");
    const point = coords(e);
    if (target) selected = target.dataset.control;
    const item = activeItem();
    const rect = controlRect(frame, selected, item);
    drag = {
      pointer: e.pointerId,
      dx: target ? point.x - rect.left - rect.diameter / 2 : 0,
      dy: target ? point.y - rect.top - rect.diameter / 2 : 0,
    };
    if (!target) placeControl(frame, selected, item, point.x, point.y);
    e.preventDefault();
    preview.setPointerCapture(e.pointerId);
    redraw();
  });
  listen(preview, "pointermove", (e) => {
    if (drag?.pointer !== e.pointerId) return;
    const point = coords(e);
    placeControl(
      frame,
      selected,
      activeItem(),
      point.x - drag.dx,
      point.y - drag.dy,
    );
    redraw();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    listen(preview, event, (e) => {
      if (e.pointerId === drag?.pointer) stopDrag();
    });
  }
  listen(preview, "keydown", (e) => {
    if (!e.target.dataset.control) return;
    selected = e.target.dataset.control;
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (delta) {
      e.preventDefault();
      const item = activeItem(),
        rect = controlRect(frame, selected, item);
      const step = e.shiftKey ? 16 : 4;
      placeControl(
        frame,
        selected,
        item,
        rect.left + rect.diameter / 2 + delta[0] * step,
        rect.top + rect.diameter / 2 + delta[1] * step,
      );
    }
    redraw();
  });
  listen(root, "click", (e) => {
    const select = e.target.closest("[data-select-control]");
    if (select) {
      selected = select.dataset.selectControl;
      redraw();
    }
    switch (e.target.closest("[data-action]")?.dataset.action) {
      case "touch-full":
        modal.classList.add("placing-touch");
        resize();
        $('[data-action="touch-overview"]').focus();
        break;
      case "touch-overview":
        modal.classList.remove("placing-touch");
        resize();
        $('[data-action="touch-full"]').focus();
        break;
      case "touch-reset":
        draft[frame.orientation] = normalizeTouchLayout()[frame.orientation];
        redraw();
        break;
      case "touch-save":
        commit(draft);
        break;
      case "touch-cancel":
        dismiss();
        break;
    }
  });
  listen(sizeSlider, "input", () => {
    activeItem().size = Number(sizeSlider.value);
    redraw();
  });
  listen(sensitivitySlider, "input", () => {
    draft.sensitivity = Number(sensitivitySlider.value);
    redraw();
  });
  listen(window, "resize", resize);
  const observer = new ResizeObserver(resize);
  observer.observe(display);
  resize();
  return () => {
    stopDrag();
    observer.disconnect();
    scope.abort();
    modal.classList.remove("placing-touch");
  };
}
