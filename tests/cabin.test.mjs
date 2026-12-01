import test from "node:test";
import assert from "node:assert/strict";
import {
  CABIN_ID, CABIN_PANELS, CABIN_SEATS, CABIN_Y, CABIN_LOOSE_SHAPES,
  cabinBodyContact, cabinBreachLoad, cabinCeilingAt, cabinConstrain, cabinFloorAt,
  cabinFragmentPose, cabinHandleAt, cabinHandlePoint, cabinNeighbors, cabinPanelAt,
  cabinWalkHeight, newCabin, updateCabin,
} from "../src/cabin.js";
import {
  STEP,addPlayer,newGame,removePlayer,setOpeningField,startFieldPractice,startRound,stepGame,toggleCabinHold,
} from "../src/sim.js";
import {FLIGHT_CHALLENGES} from "../src/flight.js";

function connected(cabin) {
  const usable=CABIN_PANELS.filter(p=>Number.isFinite(cabinFloorAt(cabin,p.x,p.z))).map(p=>p.id);
  const reached=new Set([usable[0]]);
  for (const id of reached) for (const n of cabinNeighbors(id)) if (usable.includes(n)) reached.add(n);
  return usable.length===reached.size;
}
function impact(seed,mode="expedition") {
  const game=newGame("",seed,mode);
  const player=addPlayer(game,"pilot","Pilot");
  assert.ok(startFieldPractice(game,"pilot",CABIN_ID));
  assert.equal(game.map.id,"cabin");assert.equal(game.groundPlan,null);
  game.seed=seed;
  game.cabin=newCabin(mode==="classic"?42:26,Math.imul(seed,98312419));
  game.elapsed=game.duration-.001;
  stepGame(game,new Map());
  return {game,player};
}
function nextMove(game,p) {
  const c=game.cabin,start=cabinPanelAt(p.x,p.z);
  if(start<0)return {};
  const warned=new Set(c.warnings.map(e=>e.id)),gone=new Set(c.breaks.map(e=>e.id));
  const queue=[[start,[]]],seen=new Set([start]);
  let target=start;
  for(let i=0;i<queue.length;i++) {
    const [id,route]=queue[i];
    if(!warned.has(id)&&!gone.has(id)){target=route[0]??id;break;}
    for(const n of cabinNeighbors(id)) if(!seen.has(n)&&!gone.has(n)){seen.add(n);queue.push([n,[...route,n]]);}
  }
  const panel=CABIN_PANELS[target];
  const dx=((panel.col ? .86 : -.86)-p.x)*3-(p.driftX||0);
  const dz=(panel.z+.8-p.z)*3-(p.driftZ||0);
  const norm=Math.max(6.2,Math.hypot(dx,dz));
  return {x:dx/norm,z:dz/norm,sprint:true};
}
test("intact shell, aisle, seats and overhead clearance match the support geometry; broken bays expose sky",()=>{
  const c=newCabin(26,193),s=CABIN_SEATS[0];
  assert.equal(cabinFloorAt(c,-2,-9),12);assert.equal(cabinCeilingAt(c,-2,-9),15.35);
  assert.equal(cabinFloorAt(c,-5,-9),-Infinity);
  const p={x:-3.18,z:-8.2,y:12}, limit=cabinConstrain(c,p,-3.75,p.z);
  assert.ok(limit.x>=-3.30 && limit.x<=-3.28);
  assert.equal(cabinWalkHeight(c,s.x,s.z,13.25),13.24);
  const approach={x:s.x+1.25,z:s.z,y:12};
  assert.ok(cabinConstrain(c,approach,s.x+.64,s.z).x>=s.x+s.w/2+.3);
  c.breaks.push({id:0,at:4});
  assert.equal(cabinWalkHeight(c,s.x,s.z,13.25),-Infinity);
  assert.equal(cabinCeilingAt(c,s.x,s.z),null);
  assert.equal(cabinConstrain(c,p,-3.75,p.z).x,-3.75);
  assert.equal(cabinWalkHeight(c,1,0,11.5),-Infinity);
});
test("only current threats are public; both travel times give advance warning, a connected route and a hidden varying final bay",()=>{
  const final=new Set();
  for (const duration of [26,42]) for(let seed=1;seed<=30;seed++) {
    const cabin=newCabin(duration,Math.imul(seed,98312419)), game={seed:33,cabin,phase:"impact",elapsed:0};
    const publicBlank=JSON.parse(JSON.stringify(cabin));
    // The ride kind (plane or subway) is public; the breakup order is not.
    assert.deepEqual(Object.keys(publicBlank).sort(),["kind","t","warnings","breaks","loose"].sort());
    assert.deepEqual(publicBlank.warnings,[]);assert.deepEqual(publicBlank.breaks,[]);
    const warned=new Map();
    for(let tick=0;tick<=duration*10;tick++){
      game.elapsed=tick*.1;updateCabin(game,.1);
      const snapshot=JSON.parse(JSON.stringify(cabin));
      assert.ok(connected(snapshot));
      for(const e of snapshot.warnings){
        assert.ok(e.at<=game.elapsed && e.fall>game.elapsed);
        assert.ok(e.fall-e.at>=3.399);
        if(!warned.has(e.id))warned.set(e.id,game.elapsed);
        const bay=CABIN_PANELS[e.id];assert.equal(cabinFloorAt(snapshot,bay.x,bay.z),CABIN_Y);
      }
      for(const b of snapshot.breaks){
        assert.ok(warned.has(b.id) && b.at-warned.get(b.id)>=3.29);
        assert.ok(b.at<=game.elapsed+1e-6);
      }
      if(game.elapsed>duration-2.9)assert.equal(snapshot.breaks.length,9);
    }
    final.add(CABIN_PANELS.find(p=>Number.isFinite(cabinFloorAt(cabin,p.x,p.z))).id);
  }
  assert.equal(final.size,10);
  assert.ok(!FLIGHT_CHALLENGES.some(c=>c.id===CABIN_ID));
});
test("an intact rail braces the passenger against turbulence, releases on jump or cabin break, and cannot be operated from afar",()=>{
  const {game,player}=impact(2);
  player.x=0;player.z=0;
  assert.equal(toggleCabinHold(game,player.id,true),false);
  const id=0, rail=cabinHandlePoint(id);
  Object.assign(player,{x:rail.x+.43,y:12,z:rail.z,grounded:true});
  assert.equal(cabinHandleAt(game.cabin,player),0);
  assert.ok(toggleCabinHold(game,player.id,true));
  const reference={x:player.x,z:player.z};
  for(let i=0;i<3*60;i++)stepGame(game,new Map());
  assert.equal(player.holdPanel,id);
  assert.ok(Math.sin(player.yaw)<-.97);
  assert.ok(Math.hypot(player.x-reference.x,player.z-reference.z)<.11);
  stepGame(game,new Map([[player.id,{jump:true}]]));
  assert.equal(player.holdPanel,undefined);
  assert.ok(player.vy>4.9);
  Object.assign(player,{x:reference.x,y:12,z:reference.z,vx:0,vy:0,vz:0,grounded:true});
  assert.ok(toggleCabinHold(game,player.id,true));
  game.cabin.breaks.push({id,at:game.elapsed});
  for(let i=0;i<45;i++)stepGame(game,new Map());
  assert.equal(player.holdPanel,undefined);
  assert.ok(player.y<11 && !player.grounded);
  assert.equal(toggleCabinHold(game,player.id,true),false);
});
test("turbulent heave and roll move loose cabin masses; collision transfers velocity and a released panel spins while falling under gravity",()=>{
  const {game,player}=impact(13),c=game.cabin;
  const cart=c.loose[0], initial={...cart};let amplitude=0,maxSpeed=0;
  for(let i=0;i<200;i++){
    game.elapsed+=STEP;const pose=updateCabin(game,STEP);
    amplitude=Math.max(amplitude,Math.abs(pose.roll));maxSpeed=Math.max(maxSpeed,Math.hypot(cart.vx,cart.vz));
  }
  assert.ok(amplitude>.16 && maxSpeed>.7);
  assert.ok(Math.hypot(initial.x-cart.x,initial.z-cart.z)>.4);
  assert.equal(c.loose.find(b=>b.id===1).locked,false);
  const r=(CABIN_LOOSE_SHAPES.cart.w+CABIN_LOOSE_SHAPES.cart.d)/4;
  Object.assign(cart,{x:-.5,y:12.525,z:0,vx:3.8,vy:0,vz:0});
  Object.assign(player,{x:cart.x+r+.16,y:12,z:0,vx:0,vz:0});
  assert.ok(cabinBodyContact(c,player).vx>2.5);
  const startV=cart.vx;stepGame(game,new Map());
  assert.ok(player.driftX>2 && cart.vx<startV-1);
  c.t=8;c.breaks=[{id:5,at:8}];
  assert.ok(cabinBreachLoad(c,-.2,12,0).ax>3);
  const d1=cabinFragmentPose(23,1,.4),d2=cabinFragmentPose(23,1,.8);
  assert.ok(d2.y<d1.y-1.7 && Math.abs(d2.rz)>Math.abs(d1.rz));
});
test("the same initial cabin eliminates a stationary player but a player reacting to revealed warnings can survive by steering alone",()=>{
  for(const mode of ["expedition","classic"]) for (const seed of [1,2,3,12,16,23]){
    for(const active of [false,true]){
      const {game,player}=impact(seed,mode);
      for(let i=0;i<42*60+2 && game.phase==="impact";i++) {
        stepGame(game,new Map([[player.id,active?nextMove(game,player):{}]]));
        if(player.elimination)break;
      }
      const survived=mode==="classic"?!!game.lastOutcome?.survivors.includes(player.id):game.completed===1&&player.alive;
      assert.equal(survived,active,`${mode} ${seed}, active=${active}`);
      if(!active && mode==="classic")assert.equal(player.elimination.cause,"cabin-fall");
      if(!active && mode==="expedition")assert.ok(player.lost);
    }
  }
});
test("a private room honors explicit cabin choice, late join space, and post-break rescue or elimination",()=>{
  for(const mode of ["classic","expedition"]){
    const g=newGame("ABCDEF",81,mode),host=addPlayer(g,"h","H");
    const guest=addPlayer(g,"g","G");
    assert.equal(setOpeningField(g,"g",CABIN_ID),false);assert.ok(setOpeningField(g,"h",CABIN_ID));
    assert.ok(startRound(g,"h"));
    g.elapsed=g.duration-.001;stepGame(g,new Map());g.elapsed=g.duration-.001;stepGame(g,new Map());
    assert.equal(g.phase,"impact");
    for(let i=0;i<19*60;i++)stepGame(g,new Map([[host.id,nextMove(g,host)],[guest.id,nextMove(g,guest)]]));
    const late=addPlayer(g,"l","Late");
    if(mode==="classic"){
      assert.equal(late.spectating,true);assert.equal(late.space,"safe");
    }else{
      assert.equal(late.spectating,false);assert.equal(late.y,CABIN_Y);
      assert.equal(cabinFloorAt(g.cabin,late.x,late.z),CABIN_Y);
      const id=cabinPanelAt(late.x,late.z);
      assert.ok(!g.cabin.warnings.some(e=>e.id===id));
      const gap=CABIN_PANELS[g.cabin.breaks[0].id];
      Object.assign(late,{x:gap.x,y:CABIN_Y,z:gap.z,alive:false,hp:0,revive:.95});
      for(let i=0;i<145;i++)stepGame(g,new Map([[host.id,nextMove(g,host)],[guest.id,nextMove(g,guest)]]));
      assert.equal(late.alive,false);assert.ok(late.lost);assert.equal(late.revive,0);
    }
    removePlayer(g,late.id);
  }
});

test("in the cycle each wave goes for the most crowded bay, so nobody can camp", async () => {
  const { newGame, addPlayer, startRound, stepGame, stackCycleDeck, STEP } = await import("../src/sim.js");
  const { cabinPanelAt, CABIN_PANELS } = await import("../src/cabin.js");
  const g = newGame("", 64, "classic");
  for (const id of ["a", "b", "c"]) addPlayer(g, id, id);
  stackCycleDeck(g, ["flight-cabin"]);
  startRound(g, "a");
  for (let i = 0; i < 100000 && g.phase !== "impact"; i++) {
    if (g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, new Map());
  }
  // Everyone crowds one middle bay that can drop without splitting the cabin.
  const target = CABIN_PANELS.find((p) => p.row === 2 && p.col === 0);
  const crowd = () => { for (const p of g.players) Object.assign(p, { x: target.x, z: target.z, y: 12, vx: 0, vz: 0, hp: 1e6, grace: 99, alive: true }); };
  let first = null;
  for (let i = 0; i < 20 / STEP && !first; i++) {
    crowd();
    stepGame(g, new Map());
    first = g.cabin.warnings[0]?.id ?? null;
  }
  assert.equal(first, target.id, "the crowded bay is warned first");
  // Then the crowd moves; the next wave follows them.
  const other = CABIN_PANELS.find((p) => p.row === 4 && p.col === 1);
  let next = null;
  for (let i = 0; i < 30 / STEP && next == null; i++) {
    for (const p of g.players) Object.assign(p, { x: other.x, z: other.z, y: 12, vx: 0, vz: 0, hp: 1e6, grace: 99, alive: true });
    stepGame(g, new Map());
    next = g.cabin.warnings.find((w) => w.id !== first)?.id ?? null;
  }
  assert.equal(next, other.id);
  assert.equal(cabinPanelAt(other.x, other.z), other.id);
});

test("the subway car rides with hard surges along the car rather than an aircraft roll", async () => {
  const { cabinPose, SUBWAY_ID, isCabinRide } = await import("../src/cabin.js");
  assert.ok(isCabinRide(SUBWAY_ID));
  let maxSurge = 0, maxRoll = 0, planeRoll = 0;
  for (let t = 0; t < 30; t += 0.05) {
    const s = cabinPose(9, t, "subway"), p = cabinPose(9, t);
    maxSurge = Math.max(maxSurge, Math.abs(s.az));
    maxRoll = Math.max(maxRoll, Math.abs(s.roll));
    planeRoll = Math.max(planeRoll, Math.abs(p.roll));
  }
  assert.ok(maxSurge > 3.5, "surge " + maxSurge);
  assert.ok(maxRoll < planeRoll * 0.6);
});

async function hardRide(card = "flight-cabin", players = ["a"]) {
  const { newGame, addPlayer, startRound, stepGame, stackCycleDeck, STEP } = await import("../src/sim.js");
  const g = newGame("", 71, "classic");
  for (const id of players) addPlayer(g, id, id);
  stackCycleDeck(g, [card]);
  startRound(g, players[0]);
  for (let i = 0; i < 100000 && g.phase !== "impact"; i++) {
    if (g.remaining > STEP * 2) g.elapsed = Math.max(g.elapsed, g.duration - STEP * 2);
    stepGame(g, new Map());
  }
  return { g, stepGame, STEP };
}

test("cycle rides warn later, shake harder and keep throwing luggage", async () => {
  const { g, stepGame, STEP } = await hardRide("subway-car");
  assert.equal(g.cabin.hard, true);
  const leads = new Map();
  let early = 0, late = 0;
  const thrown = new Set();
  const { CABIN_PANELS } = await import("../src/cabin.js");
  for (let i = 0; i < g.duration / STEP && g.phase === "impact" && g.cabin; i++) {
    // Keep the rider on a bay that is neither gone nor warned, so the whole ride plays out.
    const safe = CABIN_PANELS.find((q) => !g.cabin.breaks.some((b) => b.id === q.id) && !g.cabin.warnings.some((w) => w.id === q.id));
    for (const p of g.players) Object.assign(p, { hp: 1e6, grace: 99, alive: true, x: safe.x, z: safe.z, y: 12, vx: 0, vz: 0, vy: 0 });
    stepGame(g, new Map());
    if (!g.cabin) break;
    for (const w of g.cabin.warnings) if (!leads.has(w.id)) leads.set(w.id, w.fall - w.at);
    for (const o of g.cabin.loose) thrown.add(o.id);
    if (g.elapsed < 6) early = Math.max(early, Math.abs(g.cabin.gain || 1));
    if (g.remaining < 8) late = Math.max(late, Math.abs(g.cabin.gain || 1));
  }
  const all = [...leads.values()];
  assert.ok(all[0] > 2.4 && all.at(-1) < 1.7, "leads " + all.map((v) => v.toFixed(2)));
  assert.ok(late > early * 1.6, `gain ${early} -> ${late}`);
  // Three items start aboard; the bins keep adding more through the ride.
  assert.ok(thrown.size >= 12, "luggage " + thrown.size);
});

test("a rail cannot be held forever in a cycle ride", async () => {
  const { toggleCabinHold } = await import("../src/sim.js");
  const { cabinHandlePoint } = await import("../src/cabin.js");
  const { g, stepGame, STEP } = await hardRide();
  const p = g.players[0];
  // Stand by a bay rail that the first waves will not take (nobody else is aboard, so the
  // hunt goes for this bay first — keep re-placing the player on an intact one).
  const grab = () => {
    const id = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((k) => !g.cabin.breaks.some((b) => b.id === k) && !g.cabin.warnings.some((w) => w.id === k));
    const h = cabinHandlePoint(id);
    Object.assign(p, { x: h.x - Math.sign(h.x) * 0.45, z: h.z, y: 12, vx: 0, vz: 0, hp: 1e6, grace: 99 });
    return toggleCabinHold(g, "a", true);
  };
  assert.ok(grab());
  let held = 0;
  for (let i = 0; i < 4 / STEP && p.holdPanel != null; i++) { stepGame(g, new Map()); held += STEP; }
  assert.ok(held > 2.3 && held < 2.7, "released after " + held.toFixed(2));
  assert.equal(grab(), false, "cannot regrab at once");
  for (let i = 0; i < 1.3 / STEP; i++) stepGame(g, new Map());
  assert.ok(grab(), "can grab again after the cooldown");
});
