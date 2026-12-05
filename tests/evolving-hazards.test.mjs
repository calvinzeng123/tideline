import {test} from "node:test";
import assert from "node:assert/strict";
import {localWeather,localThreatAt,updateLocalWeather,boreLevelAt,eventPhase} from "../src/evolving-hazards.js";
import {newGame,addPlayer,startFieldPractice,stepGame,intactShelter} from "../src/sim.js";
import {evacuationInput} from "./field-evacuation.mjs";

function shelterTrial(kind,react) {
  const game=newGame("",123,"expedition"),p=addPlayer(game,"pilot","队员");
  startFieldPractice(game,p.id,kind,"standard");
  const m=game.map,refuges={
    tsunami:m.LIGHTHOUSE, wildfire:m.FIREBREAK,
    tornado:{x:1.51,z:-10.82}, lightning:{x:26.2,z:-1.83}, hail:{x:30.38,z:.62},
  };
  const start=refuges[kind], inputs=new Map(),memory={},notices=new Set();
  let shell=true;
  if (start) Object.assign(p,{x:start.x,z:start.z,y:m.groundHeight(start.x,start.z)});
  for(let i=0;i<3200 && ["warning","impact"].includes(game.phase) && p.alive;i++) {
    // Both geology replays take the same initial path out of the main rockfall.
    if (!start && i<165) inputs.set(p.id,{x:1,z:0,sprint:true});
    else inputs.clear();
    if (game.phase==="impact") {
      for(const e of game.hazard.localEvents ?? []) notices.add(e.id);
      if(react) evacuationInput(game,p,memory,inputs);
    }
    assert.equal(game.collapse,null);
    if (game.phase==="impact" && !intactShelter(game,m,p)) shell=false;
    stepGame(game,inputs);
  }
  return {alive:p.alive,hp:p.hp,notices:notices.size,phase:game.phase,shell};
}
test("all seven initial refuges expire, and a responder who follows successive warnings survives from the exact same refuge",()=>{
  for(const kind of Object.keys(localWeather)){
    const still=shelterTrial(kind,false),moving=shelterTrial(kind,true);
    // Staying put is fatal, unless the refuge is a building whose shell is never torn open.
    assert.ok((!still.alive || still.shell) && still.notices>0,kind+" stationary");
    assert.ok(moving.alive && moving.hp>50 && moving.phase==="recovery",kind+" reactive");
    assert.ok(moving.notices>=3,kind+" successive relocation");
  }
});
test("the room commits to one forecast per occupied area, shares full warning with late clients and spares the outpost",()=>{
  const p=(x,z,y=2)=>({x,z,y,alive:true,space:"field"});
  const a=p(0,0),near=p(.6,.5),upper=p(.6,.5,8),far=p(21,15),outpost={...p(40,40),space:"safe"};
  const game={hazard:{windX:0,windZ:1},disaster:"wildfire",elapsed:3.01,phase:"impact",
    seed:931,destroyed:{},players:[a,near,upper,far,outpost]};
  const map={groundHeight:()=>2,walkHeight:(x,z,y)=>y-.38};
  updateLocalWeather(game,map);
  assert.equal(game.hazard.localEvents.length,3);
  const first=JSON.parse(JSON.stringify(game));
  assert.ok(localThreatAt(first,a).timeToImpact>3.8);
  assert.ok(localThreatAt(first,a).intensity===0);
  assert.equal(localThreatAt(first,outpost),null);
  a.x=10;game.elapsed=7.8;updateLocalWeather(game,map);
  assert.deepEqual(game.hazard.localEvents,first.hazard.localEvents);
  assert.equal(localThreatAt(game,p(-100,-100)),null);
  const fractured={...game,collapse:{},hazard:{}};
  updateLocalWeather(fractured,map);assert.equal(fractured.hazard.localEvents,undefined);
});
test("run-up moves the actual water surface through the announced shore corridor and recedes",()=>{
  const e={kind:"tsunami",x:0,y:2,z:0,dx:1,dz:0,length:12,radius:5,start:3,lead:3.9,duration:4.8};
  const h={localEvents:[e],localTime:4};
  assert.equal(boreLevelAt(h,0,0),0);
  h.localTime=9.3;
  assert.ok(Math.abs(eventPhase(e,h.localTime)-.5)<1e-8);
  assert.ok(boreLevelAt(h,0,0)>20);
  assert.ok(boreLevelAt(h,0,11)<.3);
  assert.ok(boreLevelAt(h,-52,0)>18); // Incoming water stays connected to the coast.
  h.localTime=13;
  assert.equal(boreLevelAt(h,0,0),0);
});
