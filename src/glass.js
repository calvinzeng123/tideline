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
