// Matching CC0 scans at twice the linear resolution of the base texture set.
const defaultChannels = [
  ["moor", "moor"],
  ["rock", "granite"],
  ["normal", "granite-normal"],
  ["shingle", "shingle"],
];

async function decode(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Texture unavailable: " + response.status);
  const source = URL.createObjectURL(await response.blob());
  const image = new Image();
  try {
    image.src = source;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(source);
  }
}

function replaceImage(texture, image) {
  // WebGL2 immutable storage must be reallocated when the dimensions change.
  // Keep the Three.Texture itself: terrain uniforms and many materials share it.
  texture.dispose();
  texture.image = image;
  texture.needsUpdate = true;
}

export function createDetailTextures(
  maps,
  baseReady,
  channels = defaultChannels,
) {
  const originals = new Map();
  let active = null;
  let disposed = false;
  async function upgrade(signal) {
    await baseReady;
    for (const [key, name] of channels) {
      if (signal.aborted) return;
      const texture = maps[key];
      if (!texture?.image) continue;
      try {
        const image = await decode("/materials/hd/" + name + ".webp", signal);
        if (signal.aborted) return;
        originals.set(texture, texture.image);
        replaceImage(texture, image);
      } catch {
        // An unavailable map retains its base resolution while the next one loads.
        if (signal.aborted) return;
      }
    }
  }
  function restore() {
    active?.abort();
    active = null;
    for (const [texture, image] of originals) replaceImage(texture, image);
    originals.clear();
  }
  return {
    setQuality(quality) {
      if (disposed) return;
      if (quality !== "high") {
        if (active) restore();
        return;
      }
      if (active) return;
      active = new AbortController();
      void upgrade(active.signal);
    },
    dispose() {
      disposed = true;
      restore();
    },
  };
}
