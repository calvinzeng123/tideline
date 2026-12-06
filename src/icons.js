const paths = {
  bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2M9 13h6"/>',
  radio: '<path d="M8 11h8v10H8zM10 11l5-8m-4 12h2m-7-8a6 6 0 0 0 0 6m12-6a6 6 0 0 1 0 6M3 5a10 10 0 0 0 0 10m18-10a10 10 0 0 1 0 10"/>',
  qr: '<rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="3" y="15" width="6" height="6"/><path d="M13 13h3v3h-3zm6 1h2v4h-3v3h-4v-2m-4-8h3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  book: '<path d="M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15"/>',
  settings:
    '<path d="m10 3-1 2-2 1-2.2-.2-1.9 3.3 1.3 1.8v2.2L2.9 15l1.9 3.3L7 18l2 1 1 2h4l1-2 2-1 2.2.3 1.9-3.3-1.3-1.9v-2.2l1.3-1.8-1.9-3.3L17 6l-2-1-1-2z"/><circle cx="12" cy="12" r="3"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  user: '<circle cx="12" cy="7.8" r="3.4"/><path d="M5 20v-2a7 6 0 0 1 14 0v2z"/>',
  users:
    '<circle cx="9" cy="8" r="3"/><path d="M2.5 20v-2a6.5 6 0 0 1 13 0v2zM16 5a3 3 0 0 1 0 6m1 3a5.5 5.5 0 0 1 4.5 5.5"/>',
  cabin: '<rect x="3" y="5" width="18" height="13" rx="4"/><path d="M7 8v3m5-3v3m5-3v3M7 18v2m10-2v2m-7-6 2-2 1 2 2-1"/>',
  grip: '<path d="M6 10V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v4M8 12l1 2V9a1 1 0 0 1 2 0v3-4a1 1 0 0 1 2 0v4-3a1 1 0 0 1 2 0v3-2a1 1 0 0 1 2 0v5l-2 5H9l-3-6a1.4 1.4 0 0 1 2-2z"/>',
  enter: '<path d="M13 4h7v16h-7M3 12h12m-4-4 4 4-4 4"/>',
  play: '<path d="m7 4 12 8-12 8z"/>',
  crosshair:
    '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  network: '<path d="M3 19v-4m5 4v-7m5 7V9m5 10V5"/>',
  wave: '<path d="M2 16c6 0 6-11 14-11 2 0 4 1 5 3-6-2-8 6-3 7q2 1 4 0M2 20q3-3 6 0 3-3 6 0 3-3 7 0"/>',
  tornado:
    '<path d="M2 5q8-3 19 0M4 9q7-2 14 0M6 13q5-2 10 0m-8 4 5-.5M9 21l3-1"/>',
  hail: '<path d="M4 12a4 4 0 0 1 0-8 6 6 0 0 1 10 0 4 4 0 1 1 3 8H6"/><circle cx="6" cy="17" r="1"/><circle cx="12" cy="20" r="1"/><circle cx="17" cy="16" r="1"/>',
  lightning: '<path d="m14 2-10 12h7l-1 8 10-13h-7z"/>',
  landslide:
    '<path d="m2 19 8-14 5 8M2 19h10m3-6 2-3 3 2-1 3zm-2 6 2-2 2 2-1 2zm7 0 2-1 1 2-2 1"/>',
  wildfire:
    '<path d="M12 2c1 5 6 6 6 10l2-3c5 8-1 13-8 13-7 0-12-7-6-13-.1 4 2 4 3 5 1-4-1-7 3-12z"/>',
  quake: '<path d="M1 13h5l3-7 3 13 3-15 3 9h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="1"/><path d="M16 6V3H3v14h3"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  castle: '<path d="M3 21V9h3V6h3v3h2V4h2v5h2V6h3v3h3v12h-6v-5a2 2 0 0 0-4 0v5z"/>',
  wall: '<path d="M3 4h18v16H3zM3 9h18M3 14h18M8 4v5m8-5v5M12 9v5m-6 0v6m12-6v6"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>',
  plank: '<rect x="2" y="9" width="5" height="11" rx="1"/><rect x="17" y="9" width="5" height="11" rx="1"/><path d="M7 11h10v2.5H7z"/>',
  hex: '<path d="M12 2.5 20.2 7.3v9.4L12 21.5l-8.2-4.8V7.3z"/><path d="M12 7.5 16 9.8v4.4L12 16.5l-4-2.3V9.8z"/>',
  crown: '<path d="M3 18 4.5 7l5 5L12 4l2.5 8 5-5L21 18z"/><path d="M4 21h16"/>',
  fin: '<path d="M4 17q4-13 14-14-4 6-2 14"/><path d="M2 19q2.5-2 5 0t5 0 5 0 5 0"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/>',
  flag: '<path d="M5 21V3q4-3 8 0t8 0v10q-4 3-8 0t-8 0"/>',
  heart: '<path d="M12 20 4 12C-2 3 8 0 12 7c4-7 14-4 8 5z"/>',
  jump: '<path d="m6 10 6-6 6 6m-6-5v11M4 20h16"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  link: '<path d="m10 15 5-5M8 10l-3 3a4 4 0 0 0 6 6l3-3m-4-7 3-3a4 4 0 0 1 6 6l-3 3"/>',
};
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
    (paths[name] || "") +
    "</svg>"
  );
}
export function drawIcons(scope = document) {
  scope
    .querySelectorAll("[data-icon]")
    .forEach((e) => (e.innerHTML = icon(e.dataset.icon)));
}
