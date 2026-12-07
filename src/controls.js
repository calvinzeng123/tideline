export function controls(
  canvas,
  getInputEnabled,
  getLookEnabled = getInputEnabled,
  getTouchSensitivity = () => 1,
) {
  const view = {
    yaw: 0.22,
    pitch: -0.08,
    selfId: "",
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    lastInputAt: 0,
  };
  const keys = new Set();
  const stick = document.querySelector("#stick"),
    knob = stick.querySelector("i");
  const jumpButton = document.querySelector("#jump");
  const scope = new AbortController(),
    options = { signal: scope.signal };
  let stickId = null,
    lookId = null,
    lookX = 0,
    lookY = 0,
    axisX = 0,
    axisZ = 0,
    jump = false,
    use = false;
  function reset() {
    keys.clear();
    axisX = axisZ = 0;
    jump = use = false;
    if (lookId !== null && canvas.hasPointerCapture(lookId)) canvas.releasePointerCapture(lookId);
    if (stickId !== null && stick.hasPointerCapture(stickId)) stick.releasePointerCapture(stickId);
    lookId = stickId = null;
    knob.style.transform = "";
  }
  const permitted = [
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Space",
    "KeyQ",
    "ShiftLeft",
    "ShiftRight",
  ];
  window.addEventListener(
    "keydown",
    (e) => {
      if (!getInputEnabled() || !permitted.includes(e.code)) return;
      e.preventDefault();
      view.lastInputAt = performance.now();
      keys.add(e.code);
      if (e.code === "Space" && !e.repeat) jump = true;
      if (e.code === "KeyQ" && !e.repeat) use = true;
    },
    options,
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), options);
  window.addEventListener("blur", reset, options);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) reset();
    },
    options,
  );
  function adjustStick(e) {
    if (stickId !== e.pointerId) return;
    view.lastInputAt = performance.now();
    const box = stick.getBoundingClientRect(),
      dx = e.clientX - box.left - box.width / 2,
      dz = e.clientY - box.top - box.height / 2;
    const max = box.width * 0.35,
      scale = Math.max(max, Math.hypot(dx, dz));
    axisX = dx / scale;
    axisZ = dz / scale;
    knob.style.transform =
      "translate(" + axisX * max + "px," + axisZ * max + "px)";
  }
  function releaseStick() {
    if (stickId !== null && stick.hasPointerCapture(stickId)) stick.releasePointerCapture(stickId);
    stickId = null;
    axisX = axisZ = 0;
    knob.style.transform = "";
  }
  function releaseLook() {
    if (lookId !== null && canvas.hasPointerCapture(lookId)) canvas.releasePointerCapture(lookId);
    lookId = null;
  }
  stick.addEventListener(
    "pointerdown",
    (e) => {
      if (!getInputEnabled()) return;
      e.preventDefault();
      // A new thumb on the stick always takes it: an old touch the browser never ended
      // must not leave it pushed and locked.
      if (stickId !== null && stickId !== e.pointerId) releaseStick();
      stickId = e.pointerId;
      stick.setPointerCapture(stickId);
      adjustStick(e);
    },
    options,
  );
  stick.addEventListener("pointermove", adjustStick, options);
  stick.addEventListener(
    "lostpointercapture",
    (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      axisX = axisZ = 0;
      knob.style.transform = "";
    },
    options,
  );
  document.querySelector("#use-item")?.addEventListener(
    "pointerdown",
    (e) => {
      e.preventDefault();
      if (getInputEnabled()) { use = true; view.lastInputAt = performance.now(); }
    },
    options,
  );
  jumpButton.addEventListener(
    "pointerdown",
    (e) => {
      e.preventDefault();
      if (getInputEnabled()) { jump = true; view.lastInputAt = performance.now(); }
    },
    options,
  );
  // Safari treats a held thumb as a long press (selection loupe, callout) and two thumbs as a
  // pinch: either cancels the touches and can zoom the page so the buttons drift from under
  // the fingers. The play surfaces claim their touches outright.
  const game = canvas.closest("#game") || document;
  const claimed = (t) => t instanceof Element && (t === canvas || t.closest("#stick, #jump, #use-item"));
  game.addEventListener("touchstart", (e) => { if (claimed(e.target)) e.preventDefault(); }, { ...options, passive: false });
  game.addEventListener("touchmove", (e) => { if (claimed(e.target)) e.preventDefault(); }, { ...options, passive: false });
  game.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  for (const type of ["gesturestart", "gesturechange"])
    document.addEventListener(type, (e) => { if (!document.querySelector("#game")?.hidden) e.preventDefault(); }, { ...options, passive: false });
  // Every way a touch can end lets go, not only the capture event, which some mobile
  // browsers skip after a system gesture or a long press.
  for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, (e) => {
      if (e.pointerId === stickId) releaseStick();
      if (e.pointerId === lookId) releaseLook();
    }, options);
  }
  // With no finger left on the glass, nothing can still be held.
  for (const type of ["touchend", "touchcancel"]) {
    window.addEventListener(type, (e) => {
      if (e.touches.length) return;
      if (stickId !== null) releaseStick();
      if (lookId !== null) releaseLook();
    }, options);
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!getLookEnabled(e)) return;
      if (lookId !== null) {
        if (e.pointerType !== "touch") return;
        // On a phone a second look finger replaces a stale one rather than being ignored.
        releaseLook();
      }
      view.lastInputAt = performance.now();
      lookId = e.pointerId;
      lookX = e.clientX;
      lookY = e.clientY;
      canvas.setPointerCapture(lookId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== lookId) return;
      view.lastInputAt = performance.now();
      const dx = e.clientX - lookX,
        dy = e.clientY - lookY;
      lookX = e.clientX;
      lookY = e.clientY;
      const sensitivity = e.pointerType === "touch" ? getTouchSensitivity() : 1;
      view.yaw -= dx * 0.0045 * sensitivity;
      view.pitch = Math.max(-0.9, Math.min(0.7, view.pitch - dy * 0.0035 * sensitivity));
    },
    options,
  );
  canvas.addEventListener("lostpointercapture", (e) => {
    if (e.pointerId === lookId) lookId = null;
  }, options);
  function input() {
    if (!getInputEnabled()) {
      if (keys.size || stickId !== null) reset();
      return { x: 0, z: 0, jump: false, sprint: false };
    }
    const ax =
      axisX +
      Number(keys.has("KeyD") || keys.has("ArrowRight")) -
      Number(keys.has("KeyA") || keys.has("ArrowLeft"));
    const az =
      axisZ +
      Number(keys.has("KeyS") || keys.has("ArrowDown")) -
      Number(keys.has("KeyW") || keys.has("ArrowUp"));
    const len = Math.max(1, Math.hypot(ax, az)),
      c = Math.cos(view.yaw),
      s = Math.sin(view.yaw);
    const data = {
      x: (ax * c + az * s) / len,
      z: (az * c - ax * s) / len,
      jump,
      use,
      sprint:
        keys.has("ShiftLeft") ||
        keys.has("ShiftRight") ||
        Math.hypot(axisX, axisZ) > 0.88,
    };
    jump = use = false;
    return data;
  }
  return {
    view,
    input,
    reset,
    dispose() {
      scope.abort();
      reset();
    },
  };
}
