import assert from "node:assert/strict";
import test from "node:test";
import { createRadarExposure } from "../src/radar-exposure.js";
import { wildfireGround } from "../src/wildfire-ground.js";

const side = 51;
const map = {
  radius: 21.5,
  groundHeight: (_x, z) => z > 8 ? 12 : 2,
  protectedAt: (_kind, x) => x === 0,
  roofHeight: () => null,
  ceilingHeight: (x, _z, _y, destroyed) => x === 3 && !destroyed.roof ? 6 : null,
};

function makeRadar(t) {
  const oldDocument = globalThis.document;
  globalThis.document = {
    createElement: () => {
      const canvas = {
        getContext: () => ({
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: image => { canvas.pixels = image.data; },
        }),
      };
      return canvas;
    },
  };
  t.after(() => {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  });
  const paint = createRadarExposure(map, side).paint;
  return (state) => {
    const canvas = paint(state);
    if (!canvas) return null;
    return (x, z) => {
      const offset = ((z + 25) * side + x + 25) * 4;
      return Array.from(canvas.pixels.slice(offset, offset + 4));
    };
  };
}

const field = (disaster, hazard) => ({
  disaster, hazard, phase: "impact", mapKind: "field", elapsed: 10, destroyed: {}, stage: 1,
});
const tip = (x) => ({ x, z: 0, dx: 1, dz: 0, length: 8, spread: 4 });

test("radar shades flooded ground and the trailing crest while dry ridges stay clear", t => {
  const draw = makeRadar(t);
  const wave = {dirX: 1, dirZ: 0, front: 18, crest: 5, water: 0, width: 3,
    trailFront: -8, trailCrest: 4};
  const state = field("tsunami", wave), at = draw(state);
  assert.ok(at(18, 0)[3] > 200);
  assert.ok(at(-8, 0)[3] > 200);
  assert.equal(at(-8, 11)[3], 0);
  assert.equal(at(4, 0)[3], 0);
  assert.equal(draw({...state, phase: "unknown"}), null);
  assert.equal(draw({...state, mapKind: "safe"}), null);
});

test("secondary spot fires appear separately on the map and respect firebreaks", t => {
  const draw = makeRadar(t), state = field("landslide", {});
  state.secondaryDisaster = "wildfire";
  state.secondaryHazard = {fire: {...tip(-4), spot: tip(15)}};
  const at = draw(state);
  assert.ok(at(-2, 0)[0] > 200 && at(-2, 0)[3] > 100);
  assert.ok(at(17, 0)[3] > 100);
  assert.equal(at(0, 0)[3], 0);
  assert.equal(at(10, 0)[3], 0);
});

test("the mobile hail band moves and an intact roof shields its footprint", t => {
  const draw = makeRadar(t);
  const state = field("hail", {hailFlux: 1, squall: {dx: 1, dz: 0, front: 1, width: 4}});
  let at = draw(state);
  assert.ok(at(1, 0)[3] > 110);
  assert.equal(at(3, 0)[3], 0);
  assert.equal(at(19, 0)[3], 0);
  state.destroyed.roof = true;
  at = draw(state);
  assert.ok(at(3, 0)[3] > 70);
  state.hazard.squall.front = 18;
  state.elapsed += .4;
  at = draw(state);
  assert.ok(at(18, 0)[3] > 110);
  assert.equal(at(1, 0)[3], 0);
});

test("ground char persists behind a front and starts clean on the next island event", () => {
  const burn = wildfireGround(map);
  const state = field("wildfire", {fire: tip(-7)});
  const {image} = burn.uniforms.burnScar.value;
  const index = (x, z) => 2 * (Math.floor((z / 63 + .5) * image.height) * image.width + Math.floor((x / 63 + .5) * image.width));
  const site = index(-4, 0);
  burn.update(state);
  assert.ok(image.data[site] > 100);
  state.hazard.fire = tip(15);
  state.elapsed += 1;
  burn.update(state);
  assert.equal(image.data[site], 0);
  assert.ok(image.data[site+1] > 100);
  burn.update({...state, phase: "unknown"});
  assert.equal(image.data[site+1], 0);
  burn.dispose();
});
