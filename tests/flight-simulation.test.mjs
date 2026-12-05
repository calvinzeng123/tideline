import { KNOCKDOWN_SECONDS } from "../src/sim.js";
import test from "node:test";
import assert from "node:assert/strict";
import {FLIGHT_CHALLENGES,flightDeckHeight} from "../src/flight.js";
import {newGame,addPlayer,startFieldPractice,setOpeningField,startRound,stepGame,STEP} from "../src/sim.js";

function next(g) {
  g.elapsed=g.duration-.001;
  stepGame(g,new Map());
}
test("all nine solo and hosted flight openings use the aircraft, preserve the field clock and settle after seven expedition stops",()=>{
  for(const {id} of FLIGHT_CHALLENGES){
    const solo=newGame("",31), pilot=addPlayer(solo,"p","P");
    assert.ok(startFieldPractice(solo,"p",id));
    assert.equal(solo.map.id,"flight");
    assert.equal(solo.disaster,id);
    assert.equal(pilot.y,flightDeckHeight(pilot.x,pilot.z));
    assert.equal(solo.groundPlan,null);
    const room=newGame("ABCDEF",32,"expedition");
    addPlayer(room,"h","H");addPlayer(room,"g","G");
    assert.equal(setOpeningField(room,"g",id),false);
    assert.ok(setOpeningField(room,"h",id));assert.ok(startRound(room,"h"));next(room);
    assert.equal(room.disaster,id);
    for(let i=1;i<=7;i++){
      assert.equal(room.stage,i);
      assert.equal(room.phase,"warning");
      assert.equal(room.map.id,"flight");
      next(room);next(room);
      if(i<7){assert.equal(room.phase,"recovery");next(room);}
    }
    assert.equal(room.phase,"result");assert.equal(new Set(room.history).size,7);
  }
});
test("air steering reverses heading while aloft and the landing buffer starts the next jump during movement",()=>{
  const game=newGame("",5),p=addPlayer(game,"p","P");
  startFieldPractice(game,"p","flight-ball");
  const input={x:1,z:0,sprint:true,jump:true}, inputs=new Map([["p",input]]);
  for(let i=0;i<14;i++)stepGame(game,inputs);
  assert.ok(!p.grounded && p.vx>3.4 && p.y>12.8);
  input.x=-1;
  for(let i=0;i<20;i++)stepGame(game,inputs);
  assert.ok(!p.grounded && p.vx< -3.6);
  input.x=0;input.z=1;
  let buffered=false,relaunched=false;
  for(let i=0;i<100;i++){
    if(!buffered && p.vy<0 && p.y<12.32){input.jump=true;buffered=true;}
    stepGame(game,inputs);
    if(buffered && p.vy>4.7 && p.vz>3){relaunched=true;break;}
  }
  assert.ok(relaunched);
});
test("a real contact accelerates a stationary responder off the deck and other clients receive the elimination",()=>{
  const game=newGame("ABCDEF",91);addPlayer(game,"host","Host");const p=addPlayer(game,"g","Rider");
  setOpeningField(game,"host","flight-piston");startRound(game,"host");next(game);next(game);
  let hit=false,aloft=false,offEdge=false;
  for(let i=0;i<42/STEP;i++){
    stepGame(game,new Map());
    if(p.hitAt!=null && Math.abs(p.driftX)>6)hit=true;
    if(hit && p.space==="field" && p.y>12.3) aloft=true;
    if(aloft && p.space==="field" && !Number.isFinite(flightDeckHeight(p.x,p.z)) && p.y<11.5)offEdge=true;
    if(p.elimination) break;
  }
  assert.ok(hit && aloft && offEdge);
  assert.equal(p.elimination?.cause,"overboard");assert.equal(p.space,"field");
  for(let i=0;i<KNOCKDOWN_SECONDS/STEP+2;i++) stepGame(game,new Map());
  assert.equal(p.space,"safe");
  const snapshot=JSON.parse(JSON.stringify(game));
  assert.equal(snapshot.players.find(q=>q.id==="g").elimination.cause,"overboard");
  assert.equal(snapshot.collapse,null);
});
test("the closing crosswind of a rotation round is announced ahead, and blows the way the warning said",async()=>{
  const {deckCrosswind,crosswindAhead,CROSSWIND_LEAD}=await import("../src/pressure.js");
  const {stackCycleDeck}=await import("../src/sim.js");
  for(const {id} of FLIGHT_CHALLENGES.filter(s=>s.id!=="flight-gust")){
    const g=newGame("",41),p=addPlayer(g,"p","P");
    stackCycleDeck(g,[id]);startRound(g,"p");
    for(let i=0;i<60*200&&g.phase!=="impact";i++)stepGame(g,new Map());
    assert.equal(g.phase,"impact");
    // Nothing before the lead-in; a countdown and a heading during it.
    assert.equal(crosswindAhead(g,g.duration-15,15),null);
    const ahead=crosswindAhead(g,g.duration-13,13);
    assert.ok(ahead && Math.abs(ahead.in-3)<1e-9 && CROSSWIND_LEAD>=3,id);
    assert.equal(deckCrosswind(g,g.duration-13,13),null);
    g.elapsed=g.duration-10.02;g.remaining=10.02;
    Object.assign(p,{x:0,z:0,vx:0,vz:0,driftX:0,driftZ:0,hitAt:null});
    for(let i=0;i<20;i++)stepGame(g,new Map());
    const gale=deckCrosswind(g,g.elapsed,g.remaining);
    assert.deepEqual([gale.dx,gale.dz],[ahead.dx,ahead.dz],id);
    // The room pushes the player exactly that way (unless a machine on this random deck struck first).
    if(p.hitAt==null)
      assert.ok(p.driftX*gale.dx+p.driftZ*gale.dz>1.5 && Math.abs(p.driftX*gale.dz-p.driftZ*gale.dx)<1e-9,id);
    assert.ok(gale.turnIn>0 && gale.turnIn<=3.5 && Math.hypot(gale.next.dx,gale.next.dz)===1);
  }
});
