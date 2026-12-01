import test from "node:test";
import assert from "node:assert/strict";
import {FLIGHT_CHALLENGES, flightContact, flightDeckHeight, flightFrame} from "../src/flight.js";
import {newGame, addPlayer, startFieldPractice, stepGame, STEP} from "../src/sim.js";

test("the aircraft's spine, main wings and horizontal tail share one continuous support skin", () => {
  for (const [x,z] of [[0,-20],[0,0],[0,20],[22,5],[-22,5],[8,18],[-8,18]]) {
    assert.equal(flightDeckHeight(x,z),12);
  }
  for (const [x,z] of [[0,-22.5],[4.4,-12],[16,13],[-14,19],[27,5]]) {
    assert.equal(flightDeckHeight(x,z),-Infinity);
  }
  for(let x=0;x<=25.5;x+=.1) assert.equal(flightDeckHeight(x,5),12);
});

test("all nine courses reconstruct the same poses, cues and approach warnings without a history buffer", () => {
  for (const {id} of FLIGHT_CHALLENGES) {
    const recorded=[.4,1.78,8.6,16.5].map(t=>flightFrame(id,628,t));
    for (const state of recorded.reverse()) {
      assert.deepEqual(state,flightFrame(id,628,state.time));
      assert.ok(state.cue?.length>3);
      assert.ok(state.bodies.every(b=>Number.isFinite(b.x+b.y+b.z+b.vx+b.vy+b.vz)));
      const staged=flightFrame(id,628,-3);
      assert.equal(flightContact(staged,{x:0,z:0,y:12}),null);
    }
  }
});

test("every flight course reaches fixed camps on the fuselage, wing edges and tail within a short round", () => {
  const sites=[];
  for(let x=-26;x<=26;x+=1.3)for(let z=-21.3;z<21.5;z+=1.3) {
    if(Number.isFinite(flightDeckHeight(x,z)))sites.push({x,z,y:12});
  }
  assert.ok(sites.length>400);
  for(const {id} of FLIGHT_CHALLENGES)for(const seed of [0,7,9933,65834]) {
    const waiting=new Set(sites);
    for(let t=0;t<26 && waiting.size;t+=.08) {
      const frame=flightFrame(id,seed,t);
      for(const p of waiting)if(flightContact(frame,p))waiting.delete(p);
    }
    assert.equal(waiting.size,0,id+" / "+seed+" still leaves a fixed camp outside the event");
  }
});

test("rolling velocity, reversals, sheet-metal sweeps, pulses and sliding pallets transfer the expected momentum",()=>{
  const ball=flightFrame("flight-ball",0,2.2);
  const lead=ball.bodies[0], contact=flightContact(ball,{x:lead.x,z:lead.z,y:12});
  assert.ok(contact.vy>5 && contact.vz*lead.vz>0 && Math.abs(contact.vx)<.001);
  const ram=flightFrame("flight-piston",2,2);
  const retract=flightFrame("flight-piston",2,5);
  assert.ok(ram.bodies[0].vx*retract.bodies[0].vx<0);
  for(const state of [ram,retract]) {
    const b=state.bodies[0], hit=flightContact(state,{x:b.x,y:12,z:b.z});
    assert.ok(hit.vx*b.vx>0);
  }
  const sweeper=flightFrame("flight-sweeper",0,0);
  assert.ok(flightContact(sweeper,{x:3,z:0,y:12}));
  assert.equal(flightContact(sweeper,{x:3,z:0,y:13.1}),null);
  const pulse=flightFrame("flight-shock",0,2.1);
  const wave=pulse.bodies[0], edge={x:wave.x+wave.r,z:wave.z,y:12};
  assert.ok(flightContact(pulse,edge).vx>0);
  assert.equal(flightContact(pulse,{...edge,y:13.1}),null);
  const falling=flightFrame("flight-cargo",0,1.4).bodies[0];
  const landed=flightFrame("flight-cargo",0,1.78).bodies[0];
  const sliding=flightFrame("flight-cargo",0,2.6).bodies[0];
  assert.ok(falling.vy<0 && falling.chute && !landed.chute && !sliding.chute);
  assert.equal(landed.y,sliding.y);
  assert.ok(Math.abs(sliding.vx)<Math.abs(landed.vx));
});

function fly(mode,steer) {
  const game=newGame("",73),p=addPlayer(game,"pilot","Pilot");
  assert.ok(startFieldPractice(game,p.id,mode));
  // Keep map geometry and opening flow intact, and replay exactly one fixture.
  game.seed=0;
  game.elapsed=game.duration-.005;
  stepGame(game,new Map());
  const inputs=new Map(),unit=x=>Math.max(-1,Math.min(1,x));
  let travel=0;
  for(let i=0;i<26/STEP;i++) {
    const frame=flightFrame(mode,game.seed,game.elapsed);
    const drive={sprint:true,x:0,z:0};
    if(steer&&frame.wind){
      const w=frame.wind;
      drive.x=unit((-.9*p.x-((p.driftX||0)+w.dx*w.acceleration*.46))/6.2);
      drive.z=unit((-.9*p.z-((p.driftZ||0)+w.dz*w.acceleration*.46))/6.2);
    } else if(steer) {
      const gate=frame.warnings.find(mark=>mark.style==="mint");
      drive.x=unit((gate.x-p.x)*1.6);
    }
    const x=p.x,z=p.z;
    inputs.set(p.id,drive);stepGame(game,inputs);
    if(p.space!=="field" || !p.alive)return {fall:p.elimination?.cause};
    travel+=Math.hypot(p.x-x,p.z-z);
  }
  return {hp:p.hp,travel};
}
test("on the authoritative movement loop, following gates or leaning into gusts saves a player who otherwise falls",()=>{
  for(const id of ["flight-gate","flight-gust"]){
    assert.equal(fly(id,false).fall,"overboard");
    const moved=fly(id,true);
    assert.equal(moved.hp,100);
    assert.ok(moved.travel>14);
  }
});
