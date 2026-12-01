import test from "node:test";
import assert from "node:assert/strict";
import {emitSignal,liveSignals} from "../src/crew-signals.js";
import {nearbyThreat} from "../src/threat-cues.js";

test("crew calls use the sender position, expire, and clear when the sender changes islands", () => {
  const player={id:"a",space:"field",alive:true,x:2.75,z:-6.1};
  const game={seed:81,safeSeed:1,mapKind:"field",round:2,players:[player],phase:"impact"};
  assert.equal(emitSignal(game,"a","regroup",1000),true);
  assert.equal(liveSignals(game,1000)[0].x,2.8);
  assert.equal(emitSignal(game,"a","danger",2200),false);
  assert.equal(emitSignal(game,"a","invalid",4200),false);
  player.space="safe";
  assert.deepEqual(liveSignals(game,4200),[]);
  assert.equal(emitSignal(game,"a","shelter",4300),true);
  assert.equal(liveSignals(game,4400)[0].seed,1);
  assert.deepEqual(liveSignals(game,10300),[]);
});

test("a vertically falling beam warns the player underneath in any active disaster", () => {
  const p={x:0,y:2,z:0};
  const game={phase:"impact",disaster:"hail",hazard:{},debris:[{
    kind:"panel",x:0,y:9,z:0,vx:0,vy:-3,vz:0,radius:1
  }]};
  assert.equal(nearbyThreat(game,p).label,"构件砸向这里");
  assert.equal(nearbyThreat(game,{...p,x:11}),null);
  assert.equal(nearbyThreat({...game,phase:"unknown"},p),null);
});

test("the returning wave cue points toward its opposite shore", () => {
  const p={x:0,y:2,z:0};
  const h={dirX:1,dirZ:0,front:80,width:9,returnCrest:5,returnFront:16};
  assert.deepEqual(nearbyThreat({phase:"impact",disaster:"tsunami",hazard:h},p),
    {x:16,z:0,label:"回涌浪头",distance:16});
});

test("the next crest is reported after the first wave passes", () => {
  const h={dirX:0,dirZ:1,front:80,width:9,trailCrest:6,trailFront:-22};
  assert.deepEqual(nearbyThreat({phase:"impact",disaster:"tsunami",hazard:h},{x:2,y:2,z:0}),
    {x:2,z:-22,label:"后续浪头",distance:22});
});
