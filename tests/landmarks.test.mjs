import test from "node:test";
import assert from "node:assert/strict";
import { getMap, FIELD_IDS } from "../src/terrain.js";
import { damageProp, obstaclePresent } from "../src/structures.js";
import { addPlayer, newGame, operateDoor, stepGame } from "../src/sim.js";

function field(seed, kind = "field") {
  const map = getMap(seed, kind),
    game = newGame("LANDMARK", seed, "expedition"),
    player = addPlayer(game, "p", "测绘员");
  Object.defineProperty(game, "map", { value: map, configurable: true });
  game.cargo = [];
  return { map, game, player };
}
function walkTo(game, p, dest) {
  const control = { x: 0, z: 0 },
    inputs = new Map([[p.id, control]]);
  for (let i = 0; i < 620; i++) {
    const dx = dest.x - p.x,
      dz = dest.z - p.z,
      d = Math.hypot(dx, dz);
    if (d < 0.09) return;
    const speed = Math.min(1, 2.2 * d);
    control.x = (dx / d) * speed;
    control.z = (dz / d) * speed;
    stepGame(game, inputs);
  }
  assert.fail(
    "Missed waypoint on " + game.map.id + " near " + JSON.stringify(dest) + " from " + JSON.stringify(game.map.localPoint(game.map.landmark, p.x, p.z)) + " relative elevation " + (p.y-game.map.landmark.floor),
  );
}
test("all landmarks allow walking in, climbing every flight to the roof and descending", () => {
  for (let i = -1; i < FIELD_IDS.length; i++) {
    const {
        map,
        game,
        player: p,
      } = field(Math.max(0, i), i === -1 ? "safe" : "field"),
      b = map.landmark,
      st = b.stairs;
    const point = (u, v) => map.worldPoint(b, u, v),
      walk = (u, v) => walkTo(game, p, point(u, v));
    Object.assign(p, point(0, b.d / 2 + 1.4), { y: b.floor });
    assert.equal(operateDoor(game, p.id, b.doorId, true), true);
    if (b.layout) {
      const vestibule = { u: 0, v: b.d / 2 - 1.18 };
      walk(vestibule.u, vestibule.v);
      for (let level=0; level<b.stories; level++) {
        for (const p of b.layout.levels[level].climb.route) walk(p.u,p.v);
        assert.ok(Math.abs(p.y-b.floor-(level+1)*b.rise)<.16, map.id+" ascent "+(level+1));
      }
      for (let level=b.stories-1;level>=0;level--) {
        for (const p of [...b.layout.levels[level].climb.route].reverse()) walk(p.u,p.v);
        assert.ok(Math.abs(p.y-b.floor-level*b.rise)<.18, map.id+" descent "+level);
      }
      walk(vestibule.u, vestibule.v);
      continue;
    }
    walk(0, st.front + 0.38);
    for (let level = 1; level <= b.stories; level++) {
      const left = level % 2 === 1,
        u = left ? (st.minU + st.midU) / 2 : (st.midU + st.maxU) / 2;
      walk(u, left ? st.front + 0.38 : st.rear - 0.38);
      walk(u, left ? st.rear - 0.38 : st.front + 0.38);
      assert.ok(
        Math.abs(p.y - b.floor - level * b.rise) < 0.16,
        map.id + " level " + level,
      );
    }
    const landing = b.stories % 2 ? st.rear - 0.38 : st.front + 0.38;
    walk(1.02, landing);
    walk(1.02, 0);
    for (let level = b.stories; level >= 1; level--) {
      const left = level % 2 === 1,
        u = left ? (st.minU + st.midU) / 2 : (st.midU + st.maxU) / 2,
        v = left ? st.rear - 0.38 : st.front + 0.38;
      walk(1.02, v);
      walk(u, v);
      walk(u, left ? st.front + 0.38 : st.rear - 0.38);
    }
    assert.ok(Math.abs(p.y - b.floor) < 0.12, map.id + " ground floor");
  }
});
test("farm silo roof is accessible through the barn's upper railing opening", () => {
  const { map, game, player: p } = field(1),
    b = map.landmark,
    W = b.w / 2,
    z = -b.d * 0.25;
  Object.assign(p, map.worldPoint(b, W - 1.48, z), { y: b.floor + b.h });
  walkTo(game, p, map.worldPoint(b, W + 2.05, z));
  assert.ok(Math.abs(p.y - b.floor - b.h) < 0.06);
});
test("the gorge bridge physical deck connects both approaches without collision or dropping below the water", () => {
  for (const seed of [0, 1, 2, 5].map(i => FIELD_IDS.indexOf("gorge") + i * FIELD_IDS.length)) {
    const { map, game, player: p } = field(seed),
      s = map.scenery.find((v) => v.kind === "truss-bridge");
    Object.assign(p, {
      x: s.x - 24.1,
      z: s.z,
      y: map.groundHeight(s.x - 24.1, s.z),
    });
    walkTo(game, p, { x: s.x, z: s.z });
    assert.ok(Math.abs(p.y - s.base) < 0.1);
    walkTo(game, p, { x: s.x + 24.1, z: s.z });
    for (let tick = 0; tick < 50; tick++) stepGame(game, new Map());
    assert.ok(Math.abs(p.y - map.groundHeight(p.x, p.z)) < 0.3);
  }
});
test("roof, front entrance and upper floors have independent structural state", () => {
  const m = getMap(4),
    b = m.landmark,
    q = m.worldPoint(b, 1.25, 0),
    d = { [b.parts.roof]: true };
  assert.equal(m.roofHeight(q.x, q.z, d), null);
  assert.ok(
    Math.abs(m.ceilingHeight(q.x, q.z, b.floor, d) - b.floor - b.rise) < 0.05,
  );
  assert.equal(m.nearestDoor(b.door.x, b.door.z, 2.7, d).id, b.doorId);
  d[b.parts.front] = true;
  assert.equal(m.nearestDoor(b.door.x, b.door.z, 2.7, d), null);
  d[b.parts.floor1] = true;
  assert.ok(
    Math.abs(m.ceilingHeight(q.x, q.z, b.floor, d) - b.floor - 2 * b.rise) <
      0.05,
  );
});

test("every visible building entrance blocks a responder when shut and admits them when opened", () => {
  for (let n = -1; n < FIELD_IDS.length; n++) {
    const {
      map,
      game,
      player: p,
    } = field(Math.max(0, n), n < 0 ? "safe" : "field");
    for (const b of map.buildings) {
      const W = b.d / 2,
        point = (u, v) => map.worldPoint(b, u, v);
      Object.assign(p, point(0, W + 1.39), {
        y: b.floor,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
      });
      const input = new Map([[p.id, { x: -b.sn, z: -b.cs }]]);
      for (let i = 0; i < 40; i++) stepGame(game, input);
      assert.ok(
        map.localPoint(b, p.x, p.z).v > W + 0.22,
        map.id + " " + b.label + " shut",
      );
      assert.equal(operateDoor(game, p.id, b.doorId, true), true);
      walkTo(game, p, point(0, W - 1.18));
      assert.equal(map.buildingAt(p.x, p.z)?.id, b.id);
      walkTo(game, p, point(0, W + 1.53));
      assert.equal(operateDoor(game, p.id, b.doorId, false), true);
    }
  }
});
test("a responder standing on a detached roof falls onto the next intact floor", () => {
  const { map, game, player: p } = field(4),
    b = map.landmark,
    at = map.worldPoint(b, 1.45, 0.63);
  Object.assign(p, at, { y: b.floor + b.h, grounded: true });
  game.destroyed[b.parts.roof] = true;
  for (let i = 0; i < 150; i++) stepGame(game, new Map());
  assert.ok(Math.abs(p.y - (b.floor + b.h - b.rise)) < 0.09);
  game.destroyed[b.parts["floor" + (b.stories - 1)]] = true;
  for (let i = 0; i < 150; i++) stepGame(game, new Map());
  assert.ok(Math.abs(p.y - (b.floor + b.h - 2 * b.rise)) < 0.09);
});

test("stockpiled pipes, crates and heavy racks rest on a suitable footprint on each field", () => {
  for (let seed = 0; seed < 14; seed++) {
    const m = getMap(seed),
      sizes = {
        pipe: [1.51, 0.65, 0.14],
        crates: [1.05, 0.73, 0.12],
        pallet: [0.85, 0.77, 0.12],
        scaffold: [1.35, 0.88, 0.16],
      };
    for (const p of m.props) {
      const ext = sizes[p.type];
      if (!ext) continue;
      const r = m.groundRange(
        p.x,
        p.z,
        ext[0] * p.scale,
        ext[1] * p.scale,
        p.rot,
      );
      assert.ok(r.span <= ext[2], m.id + " slope " + p.type);
      assert.ok(p.baseY <= r.min + 0.005, m.id + " contact " + p.type);
    }
    for (const s of m.scenery) {
      const f = s.foundation;
      if (!f) continue;
      const r = m.groundRange(s.x, s.z, f.w * s.scale, f.d * s.scale, s.rot);
      assert.ok(
        s.base >= r.max && s.base - f.depth * s.scale < r.min,
        m.id + " foundation " + s.kind,
      );
    }
  }
});


test("both new landmarks release only the failed floor and the partitions attached to it", () => {
  for (const kind of ["shipyard", "hillside"]) {
    const { map, game, player } = field(FIELD_IDS.indexOf(kind));
    const b = map.landmark,
      level = 2,
      standing = map.worldPoint(b, 1.4, 5.65);
    game.phase = "impact";
    game.duration = game.remaining = 40;
    game.disaster = "hail";
    const part = map.parts.find((item) => item.id === b.parts.floor2);
    const fence = map.obstacles.find((item) => item.partId === part.id);
    assert.ok(fence && obstaclePresent(game, fence), kind);
    Object.assign(player, standing, { y: b.floor + level * b.rise, grounded: true });
    assert.equal(map.walkHeight(standing.x, standing.z, player.y), player.y);
    damageProp(game, part, 100000);
    assert.equal(obstaclePresent(game, fence), false);
    assert.ok(!game.destroyed[b.parts.floor1] && !game.destroyed[b.parts.roof]);
    assert.equal(
      map.walkHeight(standing.x, standing.z, player.y, game.destroyed),
      b.floor + b.rise,
    );
    if (kind === "shipyard") {
      const fixtures = b.layout.levels[b.stories].fixtures;
      assert.ok(fixtures.some((item) => item.type === "davit"));
      assert.equal(fixtures.filter((item) => item.type === "exhaust").length, 2);
      const q = map.worldPoint(b, 0, 0);
      assert.ok(
        Math.abs(
          map.ceilingHeight(q.x, q.z, b.floor, game.destroyed) - b.floor - 3 * b.rise,
        ) < 0.1,
        "two-storey open well",
      );
    }
    // The released deck may carry enough energy to break the floor below on contact.
    for (let t = 0; t < 200; t++) stepGame(game, new Map());
    const support = b.floor + (game.destroyed[b.parts.floor1] ? 0 : b.rise);
    assert.ok(
      player.y >= support - 0.12 && player.y < support + 0.95,
      kind + " lands on the remaining floor or the wreckage lying on it",
    );
    assert.ok(
      !game.destroyed[b.parts.floor3] && !game.destroyed[b.parts.roof],
      kind + " higher floors remain intact",
    );
  }
});
test("both mountain guildhall guest rooms can be entered through the gaps beside the beds", () => {
  const { map, game, player } = field(FIELD_IDS.indexOf("hillside")),
    b = map.landmark;
  const point = (u, v) => map.worldPoint(b, u, v);
  Object.assign(player, point(0, b.d / 2 + 1.4), { y: b.floor });
  assert.ok(operateDoor(game, player.id, b.doorId, true));
  const route = [
    [0, b.d / 2 - 1.18],
    ...b.layout.levels
      .slice(0, 2)
      .flatMap((level) => level.climb.route.map((p) => [p.u, p.v])),
    [4.85, 5.45],
    [0, 5.45],
    [0, -5.62],
    [-3.06, -5.62],
    [-3.06, -4.82],
    [-4.38, -4.82],
    [-3.05, -4.82],
    [-3.05, -5.88],
    [4.59, -5.88],
    [4.59, -4.65],
    [6.29, -5.02],
  ];
  for (const [u, v] of route) walkTo(game, player, point(u, v));
  assert.ok(Math.abs(player.y - b.floor - 2 * b.rise) < 0.15);
});

test("the pitched mountain terrace roof intercepts hail and falling characters only below its own slopes", () => {
  const { map } = field(FIELD_IDS.indexOf("hillside")),
    b = map.landmark,
    c = b.layout.canopy;
  const terrace = b.floor + b.h,
    ridge = map.worldPoint(b, c.u, c.v);
  const slope = map.worldPoint(b, c.u + c.w * 0.25, c.v);
  const open = map.worldPoint(b, b.w * 0.38, c.v + 2.4);
  assert.equal(map.ceilingHeight(ridge.x, ridge.z, terrace), terrace + c.eave + c.pitchRise);
  assert.ok(
    Math.abs(
      map.walkHeight(slope.x, slope.z, terrace + c.eave + c.pitchRise) -
        (terrace + c.eave + c.pitchRise / 2),
    ) < 0.03,
  );
  assert.equal(map.walkHeight(slope.x, slope.z, terrace), terrace);
  assert.ok(map.protectedAt("hail", slope.x, slope.z, {}, terrace));
  assert.equal(map.protectedAt("hail", open.x, open.z, {}, terrace), false);
  assert.equal(map.ceilingHeight(ridge.x, ridge.z, terrace, { [b.parts.roof]: true }), null);
});
