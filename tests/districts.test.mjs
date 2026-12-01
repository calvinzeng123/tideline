import assert from "node:assert/strict";
import test from "node:test";
import { FIELD_IDS,getMap } from "../src/terrain.js";
import { newGame, addPlayer, stepGame, operateDoor } from "../src/sim.js";
import { damageProp, obstaclePresent, strikeFloor, stepDamage } from "../src/structures.js";
function simulated(seed) {
  const m = getMap(seed),
    g = newGame("CIVIC", seed, "expedition"),
    p = addPlayer(g, "p", "巡查员");
  Object.defineProperty(g, "map", { configurable: true, value: m });
  g.cargo = [];
  return { m, g, p };
}
function walk(m, g, p, u, v, frame = m.district) {
  const q = m.worldPoint(frame, u, v),
    control = { x: 0, z: 0 },
    input = new Map([[p.id, control]]);
  for (let i = 0; i < 300; i++) {
    const dx = q.x - p.x,
      dz = q.z - p.z,
      d = Math.hypot(dx, dz);
    if (d < 0.095) return;
    const amp = Math.min(1, 2.2 * d);
    Object.assign(control, { x: (amp * dx) / d, z: (amp * dz) / d });
    stepGame(g, input);
  }
  const here = m.localPoint(frame, p.x, p.z);
  assert.fail(m.id + " " + (frame.label || "") + " walkway missed " + [u, v] + " from " + [here.u,here.v,p.y-frame.floor]);
}
test("the twelve playable venues have distinct arrival activities and destructible street frontage", () => {
  const seen = new Set();
  for (let seed = 0; seed < 28; seed++) {
    const m = getMap(seed),
      s = m.district;
    seen.add(s.title);
    assert.ok(s.fixtures.length >= 5);
    assert.ok(
      new Set(m.buildings.filter((b) => b.use).map((b) => b.use)).size >= 5,
    );
    const front = m.buildings
      .filter((b) => b.use && b.parts)
      .map((b) => Math.hypot(b.x - s.x, b.z - s.z));
    assert.ok(Math.min(...front) < 32, "nearby front on " + m.id);
    assert.ok(m.props.some((p) => p.fixture));
    for (const i of [-0.5, 0, 0.5])
      for (const j of [-0.5, 0, 0.5]) {
        const q = m.worldPoint(s, s.w * i, s.d * j);
        assert.ok(
          Math.abs(m.groundHeight(q.x, q.z) - s.floor) < 0.16,
          "court grade on " + m.id,
        );
      }
  }
  assert.equal(seen.size, FIELD_IDS.length);
});
test("quarry platform, flatbed train, theatre stage and forest suspension walkway admit walking from grade", () => {
  for (const [seed, u, begin, end, alt] of [
    [2, -5.8, -2.6, 5.3, 1.68],
    [3, -5.9, -9.6, 1.4, 1.05],
    [5, 0, 1.36, 7.7, 1.14],
    [6, -5.3, -10.0, 7.42, 1.8],
  ]) {
    const { m, g, p } = simulated(seed),
      s = m.district;
    Object.assign(p, m.worldPoint(s, u, begin), { y: s.floor, grounded: true });
    walk(m, g, p, u, end);
    assert.ok(
      Math.abs(p.y - s.floor - alt) < 0.12,
      m.id + " actual deck height",
    );
    walk(m, g, p, u, begin);
    assert.ok(Math.abs(p.y - s.floor) < 0.12, m.id + " walk down");
  }
});
test("a destroyed canopy bridge frees its surface and a failed market stall frees its former collision", () => {
  const { m, g, p } = simulated(6),
    s = m.district,
    q = m.worldPoint(s, -5.3, 2.3),
    bridge = m.props.find((i) => i.fixture === "ropebridge");
  Object.assign(p, q, { y: s.floor + 1.8, grounded: true });
  assert.ok(m.walkHeight(q.x, q.z, p.y) > s.floor + 1.67);
  damageProp(g, bridge, 9000);
  for (let i = 0; i < 80; i++) stepGame(g, new Map());
  assert.ok(Math.abs(p.y - s.floor) < 0.1);
  const market = simulated(0),
    booth = market.m.props.find((i) => i.fixture === "fishstall"),
    collider = market.m.obstacles.find((o) => o.propId === booth.id);
  assert.ok(obstaclePresent(market.g, collider));
  damageProp(market.g, booth, 9000);
  assert.equal(obstaclePresent(market.g, collider), false);
});
test("a ground floor facade can be breached while the wall one storey above and its rail remain intact", () => {
  const { m, g } = simulated(4),
    b = m.landmark,
    f = m.parts.find((p) => p.id === b.parts.front),
    u = m.parts.find((p) => p.id === b.parts.front1);
  assert.equal(u.face, "front");
  assert.equal(u.level, 1);
  assert.ok(Math.abs(u.y - f.y - b.rise) < 0.01);
  const below = m.obstacles.find((o) => o.partId === f.id),
    above = m.obstacles.find((o) => o.partId === u.id),
    rail = m.obstacles.find((o) => o.partId === b.parts.roof && o.bands);
  damageProp(g, f, 9000);
  assert.equal(obstaclePresent(g, below), false);
  assert.ok(obstaclePresent(g, above));
  assert.ok(obstaclePresent(g, rail));
});

test("every district has a distinct, connected multi-storey street venue and working ground-floor rooms", () => {
  const types = new Set();
  for (let seed=0;seed<FIELD_IDS.length;seed++) {
    const {m,g,p} = simulated(seed);
    const street = m.buildings.filter(b=>b.interior?.decks.length);
    assert.ok(street.length>=2,m.id+" multi-level buildings");
    types.add(street[0].interior.plan);
    for (const b of street) {
      const {route}=b.interior;
      g.doors={};
      Object.assign(p,b.access,{y:b.floor,grounded:true,vx:0,vy:0,vz:0});
      assert.ok(operateDoor(g,p.id,b.doorId,true),b.label+" opens from the street");
      for (const pt of [...route,...route.slice(0,-1).reverse()]) {
        walk(m,g,p,pt.u,pt.v,b);
        for(let i=0;i<10;i++) stepGame(g,new Map());
        assert.ok(Math.abs(p.y-b.floor-pt.y)<.21,b.label+" at "+[pt.u,pt.v,pt.y,p.y-b.floor]);
      }
      walk(m,g,p,0,b.d/2+1,b);
      const wall=b.interior.walls.find(w=>w.kind!=="rail" && !w.y);
      if (wall) {
        const here=m.worldPoint(b,wall.u,wall.v);
        assert.ok(m.nearbyObstacles(here.x,here.z,.8).some(o=>o.propId===b.id && Math.hypot(o.x-here.x,o.z-here.z)<o.r+.30),b.label+" blocks at its interior wall");
      }
    }
  }
  assert.equal(types.size,7);
});
test("a shop floor fails locally, releasing its furniture, railing and player support", () => {
  const {m,g,p}=simulated(1);
  const b=m.buildings.find(b=>b.use==="stable"&&b.parts);
  g.phase = "impact"; g.disaster = "hail"; g.duration = g.remaining = 40;
  const [failed,other]=b.interior.decks;
  const q=m.worldPoint(b,failed.u,failed.v);
  const pId=b.parts[failed.key];
  const rail=m.obstacles.find(o=>o.partId===pId && o.bands);
  assert.ok(rail);
  assert.equal(m.ceilingHeight(q.x,q.z,b.floor,g.destroyed),b.floor+failed.y);
  Object.assign(p,q,{y:b.floor+failed.y,grounded:true});
  damageProp(g,m.parts.find(item=>item.id===pId),10000);
  assert.equal(obstaclePresent(g,rail),false);
  assert.ok(m.walkHeight(q.x,q.z,p.y,g.destroyed)<p.y-2.7);
  const next=m.worldPoint(b,other.u,other.v);
  assert.equal(m.walkHeight(next.x,next.z,p.y,g.destroyed),b.floor+other.y);
  for(let i=0;i<90;i++) stepGame(g,new Map());
  assert.ok(p.y < b.floor+1.1,"floor="+b.floor+" player="+p.y+" debris="+g.debris.map(d=>d.y)+" rubble="+g.rubble.map(d=>d.y));
});


test("falling debris transfers impact to the gallery it actually touches", () => {
  const {m, g} = simulated(1);
  const barn = m.buildings.find(b => b.use === "stable" && b.parts);
  const [left, right] = barn.interior.decks;
  const at = m.worldPoint(barn, right.u, right.v);
  g.phase = "impact"; g.disaster = "hail";
  stepDamage(g, 1/60, false);
  const body = { mass: 150, width: 1.5, depth: 1, hitFloors: new Set() };
  strikeFloor(g, body, at.x, at.z, barn.floor + right.y, 4);
  assert.ok(body.hitFloors.has(barn.parts[right.key]));
  assert.ok(!body.hitFloors.has(barn.parts[left.key]));
});

test("urban footbridge and low-floor streetcar are reachable on foot at their physical elevations", () => {
  for (const [seed, route, height] of [
    [7, [[-6.65,-7.1],[-6.65,4.8],[0,4.8],[6.65,4.8],[6.65,-7.1]],3.35],
    [9, [[-3.37,-9.4],[-3.37,.2],[-5.9,.2],[-3.37,.2],[-3.37,-9.4]],.73],
  ]) {
    const {m,g,p}=simulated(seed), s=m.district;
    Object.assign(p,m.worldPoint(s,...route[0]),{y:s.floor,grounded:true});
    for (let i=1;i<route.length;i++) {
      walk(m,g,p,...route[i]);
      assert.ok(Math.abs(p.y-s.floor-(i===route.length-1 ? 0 : height))<.14,s.title+" waypoint "+i);
    }
  }
});
test("intact urban shelters provide hail cover that disappears with the owning structure", () => {
  for (const [seed,kind,u,v] of [[7,"footbridge",0,4.8],[8,"streetarcade",-6.65,-7],[9,"tramcanopy",5.65,.4],[9,"streetcar",-5.9,.2]]) {
    const {m,g}=simulated(seed),s=m.district,q=m.worldPoint(s,u,v);
    const owner=m.props.find(p=>p.fixture===kind && Math.hypot(p.x-q.x,p.z-q.z)<.2);
    assert.ok(owner,s.title);
    const y=s.floor+(kind==="streetcar"?.73:0);
    assert.ok(m.protectedAt("hail",q.x,q.z,g.destroyed,y));
    assert.ok(m.ceilingHeight(q.x,q.z,y,g.destroyed)>y+2);
    assert.equal(m.protectedAt("hail",q.x,q.z,g.destroyed,s.floor+owner.height+.16),false);
    damageProp(g,owner,9000);
    assert.equal(m.ceilingHeight(q.x,q.z,y,g.destroyed),null);
    assert.equal(m.protectedAt("hail",q.x,q.z,g.destroyed,y),false);
  }
});

test("the graving dock has a recessed floor, a vehicle approach and a walkable service truss above it", () => {
  for(const seed of [10,22,94]) {
    const {m,g,p}=simulated(seed), s=m.district;
    const q=(u,v)=>m.worldPoint(s,u,v);
    Object.assign(p,q(3.7,-12),{y:s.floor,grounded:true});
    walk(m,g,p,3.7,1.1);
    assert.ok(Math.abs(p.y-(s.floor-1.82))<.1, "dry dock floor");
    const bottom=q(3.7,1.1);
    assert.ok(Math.abs(m.groundHeight(bottom.x,bottom.z)-(s.floor-1.82))<.1);
    walk(m,g,p,3.7,-12);
    assert.ok(Math.abs(p.y-s.floor)<.1);
    Object.assign(p,q(-10.16,-6.9),{y:s.floor,vx:0,vy:0,vz:0,grounded:true});
    for(const pt of [[-10.16,5.55],[3.65,5.55],[10.16,5.55]]) {
      walk(m,g,p,...pt);
      assert.ok(Math.abs(p.y-s.floor-3.6)<.1,s.title+" crane walkway");
    }
    walk(m,g,p,10.16,-6.7);
    assert.ok(Math.abs(p.y-s.floor)<.1);
    const under=q(3.65,5.55), crane=m.props.find(o=>o.fixture==="dockcrane");
    assert.ok(m.protectedAt("hail",under.x,under.z,g.destroyed,s.floor-1.82));
    damageProp(g,crane,9000);
    assert.equal(m.protectedAt("hail",under.x,under.z,g.destroyed,s.floor-1.82),false);
    assert.ok(m.walkHeight(under.x,under.z,s.floor+3.6,g.destroyed)<s.floor-1.70);
  }
});

test("two opposed stone stair flights meet at the middle landing and reach the sheltered tea terrace", () => {
  for(const seed of [11,23,95]){
    const {m,g,p}=simulated(seed),s=m.district,q=(u,v)=>m.worldPoint(s,u,v);
    Object.assign(p,q(-8.5,-10.1),{y:s.floor,grounded:true});
    const route=[[-8.5,4.25,2.12],[-4.25,4.25,2.12],[-4.25,-8.35,4.24],[-4.25,4.25,2.12],[-8.5,4.25,2.12],[-8.5,-10.1,0]];
    for(const [u,v,y] of route){
      walk(m,g,p,u,v);
      assert.ok(Math.abs(p.y-s.floor-y)<.20,s.title+" at "+[u,v,y,p.y-s.floor]);
    }
    const top=q(-4.25,-8.35);
    assert.ok(m.protectedAt("hail",top.x,top.z,g.destroyed,s.floor+4.24));
    assert.ok(Math.abs(m.ceilingHeight(top.x,top.z,s.floor,g.destroyed)-s.floor-3.96)<.02);
    assert.ok(Math.abs(m.ceilingHeight(top.x,top.z,s.floor+4.24,g.destroyed)-s.floor-7.04)<.02);
    assert.equal(m.protectedAt("hail",top.x,top.z,g.destroyed,s.floor+7.2),false);
    damageProp(g,m.props.find(o=>o.fixture==="teaterrace"),9000);
    assert.equal(m.ceilingHeight(top.x,top.z,s.floor,g.destroyed),null);
    assert.ok(m.walkHeight(top.x,top.z,s.floor+4.24,g.destroyed)<s.floor+.12);
  }
});
