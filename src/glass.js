// Liquid glass support: the refraction filter the glass bends its backdrop through, turned on
// only where backdrop filters accept an SVG reference (Chromium) and the pointer is fine, and a
// highlight that follows the pointer across whichever glass control it is over.
const GLASS = ".button, .icon-button, .glass-icon, #spectate-panel button, #watch-list button, .item-bar-grid button, .item-bar-head button, #item-swap, #use-item, #door-action, .touch-choices button, .topbar nav button";

export function mountGlass(doc = document) {
  if (doc.querySelector("#glass-defs")) return;
  const holder = doc.createElement("div");
  holder.id = "glass-defs";
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  holder.innerHTML =
    '<svg width="0" height="0"><filter id="glass-refract" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.011 0.016" numOctaves="2" seed="11" result="noise"/>' +
    '<feGaussianBlur in="noise" stdDeviation="2.4" result="soft"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="soft" scale="22" xChannelSelector="R" yChannelSelector="G"/>' +
    "</filter></svg>";
  doc.body.append(holder);
  const brands = navigator.userAgentData?.brands?.map((b) => b.brand).join(" ") || "";
  const chromium = /Chromium|Google Chrome|Microsoft Edge/.test(brands);
  const fine = matchMedia("(pointer: fine)").matches;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (chromium && fine && !still) doc.documentElement.classList.add("glass-refract");
  doc.addEventListener("pointermove", (e) => {
    const el = e.target.closest?.(GLASS);
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--gx", (((e.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
    el.style.setProperty("--gy", (((e.clientY - r.top) / r.height) * 100 - 30).toFixed(1) + "%");
  }, { passive: true });
}

// Sliding lens for tab strips and segmented choices. It sits under the chosen option and
// springs to the next one; hold it (or anywhere on the strip) and drag to slide it along,
// and let go to choose the option it rests on.
const TRACKS = ".segmented, .topbar nav";
const CHOSEN = '[aria-checked="true"], [aria-selected="true"], .nav-active';
const lastLeft = new Map();
const trackKey = (track) => track.dataset.setting || (track.matches(".shop-tabs") ? "shop-tabs" : track.matches("nav") ? "nav" : "") ;

function options(track) {
  return [...track.children].filter((el) => el.tagName === "BUTTON");
}
function place(track, lens, button, animate) {
  if (!button) { lens.style.opacity = "0"; return; }
  const left = button.offsetLeft, width = button.offsetWidth;
  if (!width) return;
  lens.style.opacity = "1";
  lens.classList.toggle("still", !animate);
  lens.style.left = left + "px";
  lens.style.width = width + "px";
  const key = trackKey(track);
  if (key) lastLeft.set(key, { left, width });
  if (!animate) requestAnimationFrame(() => lens.classList.remove("still"));
}

function enhance(track) {
  if (track.querySelector(":scope > .glass-lens")) return;
  let drag = null;
  const lens = document.createElement("span");
  lens.className = "glass-lens";
  lens.setAttribute("aria-hidden", "true");
  track.prepend(lens);
  // A strip drawn afresh (the dialog re-renders on every choice) slides from where its
  // predecessor's lens stood.
  const before = lastLeft.get(trackKey(track));
  requestAnimationFrame(() => {
    if (before) {
      lens.classList.add("still");
      lens.style.left = before.left + "px";
      lens.style.width = before.width + "px";
      lens.style.opacity = "1";
      requestAnimationFrame(() => { lens.classList.remove("still"); place(track, lens, track.querySelector(CHOSEN), true); });
    } else place(track, lens, track.querySelector(CHOSEN), false);
  });
  new MutationObserver((records) => {
    if (drag?.moved || records.every((r) => r.target === lens)) return;
    place(track, lens, track.querySelector(CHOSEN), true);
  })
    .observe(track, { subtree: true, attributes: true, attributeFilter: ["aria-checked", "aria-selected", "class"] });

  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, moved: false, start: lens.offsetLeft };
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      drag.moved = true;
      track.setPointerCapture(e.pointerId);
      track.classList.add("drag");
      lens.classList.add("dragging");
      lens.style.opacity = "1";
      const r = track.getBoundingClientRect();
      drag.start = e.clientX - r.left - lens.offsetWidth / 2;
      drag.x = e.clientX;
    }
    const max = track.clientWidth - lens.offsetWidth;
    const left = Math.max(0, Math.min(max, drag.start + (e.clientX - drag.x)));
    lens.style.left = left + "px";
    // Let the lens take the width of the option under its centre as it passes.
    const centre = left + lens.offsetWidth / 2;
    const under = options(track).find((b) => centre >= b.offsetLeft && centre < b.offsetLeft + b.offsetWidth);
    if (under) lens.style.width = under.offsetWidth + "px";
    for (const b of options(track)) b.classList.toggle("magnified", b === under);
  });
  const finish = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    track.classList.remove("drag");
    lens.classList.remove("dragging");
    for (const b of options(track)) b.classList.remove("magnified");
    if (!moved) return;
    const centre = lens.offsetLeft + lens.offsetWidth / 2;
    let best = null, gap = Infinity;
    for (const b of options(track)) {
      const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - centre);
      if (d < gap && !b.disabled) { gap = d; best = b; }
    }
    const chosen = track.querySelector(CHOSEN);
    if (best && best !== chosen) best.click();
    place(track, lens, best && !best.matches(".topbar nav button") ? best : track.querySelector(CHOSEN), true);
  };
  track.addEventListener("pointerup", finish);
  track.addEventListener("pointercancel", finish);
}

export function mountGlassTabs(doc = document) {
  let queued = false;
  const scan = () => { queued = false; doc.querySelectorAll(TRACKS).forEach(enhance); };
  scan();
  // Dialogs draw new strips; look for them once per frame at most.
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } })
    .observe(doc.querySelector("#modal") || doc.body, { childList: true, subtree: true });
  addEventListener("resize", () => doc.querySelectorAll(TRACKS).forEach((t) => {
    const lens = t.querySelector(":scope > .glass-lens");
    if (lens) place(t, lens, t.querySelector(CHOSEN), false);
  }));
}
