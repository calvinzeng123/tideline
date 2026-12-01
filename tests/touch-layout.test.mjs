import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTouchLayout,
  loadTouchLayout,
  touchViewport,
  controlRect,
  placeControl,
  touchControls,
} from "../src/touch-layout.js";

test("corrupt, partial and obsolete layouts recover valid settings", () => {
  const defaults = normalizeTouchLayout();
  assert.deepEqual(loadTouchLayout("broken"), defaults);
  const layout = normalizeTouchLayout({
    portrait: { jump: { x: 2, y: NaN, size: 0 } },
    sensitivity: 999,
  });
  assert.equal(layout.portrait.jump.x, 1);
  assert.equal(layout.portrait.jump.y, defaults.portrait.jump.y);
  assert.equal(layout.portrait.jump.size, touchControls.jump.min);
  assert.equal(layout.sensitivity, 180);
  assert.deepEqual(layout.landscape, defaults.landscape);
});

test("resized controls stay inside notches, home indicator and HUD at each drag extreme", () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
  ]) {
    const frame = touchViewport(width, height, {
      left: 24,
      right: 24,
      bottom: 21,
      top: 36,
    });
    const layout = normalizeTouchLayout()[frame.orientation];
    for (const [id, item] of Object.entries(layout)) {
      for (const size of [touchControls[id].min, touchControls[id].max]) {
        item.size = size;
        for (const [x, y] of [
          [-1000, -1000],
          [1000, 1000],
        ]) {
          placeControl(frame, id, item, x, y);
          const r = controlRect(frame, id, item);
          assert.ok(
            r.diameter >= 44 && r.left >= frame.left && r.top >= frame.top,
          );
          assert.ok(
            r.left + r.diameter <= frame.right &&
              r.top + r.diameter <= frame.bottom,
          );
        }
      }
    }
  }
});

test("a drag round trips through storage without moving the other orientation", () => {
  const initial = normalizeTouchLayout(),
    draft = normalizeTouchLayout(initial);
  const frame = touchViewport(390, 844);
  const item = draft.portrait.stick;
  item.size = 135;
  placeControl(frame, "stick", item, 180, 430);
  const restored = loadTouchLayout(JSON.stringify(draft));
  const r = controlRect(frame, "stick", restored.portrait.stick);
  assert.ok(Math.abs(r.left + r.diameter / 2 - 180) < 0.01);
  assert.ok(Math.abs(r.top + r.diameter / 2 - 430) < 0.01);
  assert.deepEqual(restored.landscape, initial.landscape);
  assert.notDeepEqual(restored.portrait, initial.portrait);
});

test("the default action buttons have distinct touch areas on small phones and tablets", () => {
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [375, 667],
    [667, 375],
    [768, 1024],
  ]) {
    const f = touchViewport(width, height);
    const layout = normalizeTouchLayout()[f.orientation];
    const rects = Object.entries(layout).map(([id, item]) =>
      controlRect(f, id, item),
    );
    for (let i = 0; i < rects.length; i++)
      for (const b of rects.slice(i + 1)) {
        const a = rects[i];
        const centerDistance = Math.hypot(
          a.left + a.diameter / 2 - b.left - b.diameter / 2,
          a.top + a.diameter / 2 - b.top - b.diameter / 2,
        );
        assert.ok(
          centerDistance >= (a.diameter + b.diameter) / 2 + 2,
          width + "x" + height,
        );
      }
  }
});
