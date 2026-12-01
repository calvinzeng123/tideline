import assert from "node:assert/strict";
import test from "node:test";
import { fireHeatAt, sampleBurnGround, wildfireExposureAt } from "../src/disasters.js";
import { wildfireGround } from "../src/wildfire-ground.js";
import { newGame,addPlayer,startFieldPractice,stepGame,STEP } from "../src/sim.js";
import { getMap } from "../src/terrain.js";

const flat = {
  radius: 81,
  groundHeight: () => 2,
  roofHeight: () => null,
  protectedAt: (_kind,x) => x < -8,
};
const flame = length => ({ x:0,z:0,dx:1,dz:0,length,spread:2.6+.32*length });
const snap = length => ({ seed:1, stage:1, round:1, phase:"impact", mapKind:"field", disaster:"wildfire", hazard:{fire:flame(length)}, elapsed:length/2,destroyed:{} });
const groundTexel = (ground,x,z) => {
  const { width,height,data }=ground.uniforms.burnScar.value.image;
  const extent=ground.uniforms.fireExtent.value;
  const offset=2*(Math.floor((z/extent+.5)*height)*width+Math.floor((x/extent+.5)*width));
  return { heat:data[offset],scar:data[offset+1] };
};

test("wind-driven surface fuel burns, cools behind the line and keeps its footing", () => {
  const x=8,z=0,base=flat.groundHeight(x,z);
  assert.equal(fireHeatAt(flat,flame(1),x,z,{}),0);
  assert.ok(wildfireExposureAt(flat,flame(11),x,z,base)>.5);
  assert.equal(wildfireExposureAt(flat,flame(56),x,z,base),0);
  assert.equal(sampleBurnGround(flat,flame(56),x,z,{},{}).scar,1);
  assert.ok(fireHeatAt(flat,flame(56),54,0,{})>.4);
  assert.deepEqual(sampleBurnGround(flat,flame(56),-11,0,{},{}),{heat:0,scar:0});
  assert.equal(flat.groundHeight(x,z),base);
});

test("a late wildfire snapshot reconstructs fuel scars and its active front on mobile and desktop", () => {
  const live=wildfireGround(flat),joined=wildfireGround(flat);
  for(let i=2;i<=56;i+=2) live.update(snap(i));
  joined.update(snap(56));
  for(const [x,z] of [[8,0],[22,1],[37,12],[54,-2],[72,0],[-12,0]])
    assert.deepEqual(groundTexel(joined,x,z),groundTexel(live,x,z));
  assert.deepEqual(groundTexel(joined,8,0),{heat:0,scar:255});
  assert.ok(groundTexel(joined,54,0).heat>120);
  joined.update({...snap(56),phase:"recovery"});
  assert.equal(groundTexel(joined,54,0).heat,0);
  assert.equal(groundTexel(joined,8,0).scar,255);
  joined.update({...snap(56),phase:"unknown"});
  assert.deepEqual(groundTexel(joined,8,0),{heat:0,scar:0});
  joined.dispose();live.dispose();
});

test("street asphalt, the firebreak and open water retain zero heat and soot", () => {
  const map=getMap(8), {x,z}=map.district;
  const fire={...flame(70),x:x-9,z};
  assert.deepEqual(sampleBurnGround(map,fire,x,z,{},{}),{heat:0,scar:0});
  assert.deepEqual(sampleBurnGround({...flat,groundHeight:()=>0},flame(20),9,0,{},{}),{heat:0,scar:0});
});

test("the ground-fire practice round damages nearby timber walls before they detach", () => {
  const game=newGame("",123);
  addPlayer(game,"player","队员");
  startFieldPractice(game,"player","wildfire","variant");
  game.elapsed=game.duration-.001;
  stepGame(game,new Map());
  const wood=game.map.parts.filter(p=>p.role==="wall" && p.material==="timber");
  const heated=new Set();
  for(let i=0;i<24/STEP;i++){
    stepGame(game,new Map());
    for(const p of wood) if(game.strain[p.id]) heated.add(p.id);
  }
  assert.equal(game.collapse,null);
  assert.ok(wood.some(p=>heated.has(p.id) && game.destroyed[p.id]));
});
