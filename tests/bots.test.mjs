import { KNOCKDOWN_SECONDS } from "../src/sim.js";
import test from "node:test";
import assert from "node:assert/strict";
import { addPlayer, newGame, startFieldPractice, stepGame } from "../src/sim.js";
import { addSoloBots, createBotController } from "../src/bots.js";
import { openSession } from "../src/network.js";
import { flightFrame, flightDeckHeight } from "../src/flight.js";
import { CABIN_ID, cabinPanelAt, newCabin } from "../src/cabin.js";

function advance(game, drive, input, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    drive(input);
    stepGame(game, input);
  }
}

test("the single-player entry accepts an optional crew, including direct-entry practice and retries", async () => {
  for (const bots of [false, true, true, false]) {
    const session = await openSession({mode:"solo",name:"试飞员",bots,practice:"wildfire",practiceForm:"standard"});
    try {
      const {state} = session;
      assert.equal(session.botCount, bots ? 3 : 0);
      assert.equal(state.players.length, bots ? 4 : 1);
      assert.equal(state.hostId, session.id);
      assert.equal(state.phase, "warning");
      assert.equal(state.players[0].isBot, undefined);
      for (const member of state.players.slice(1)) {
        assert.ok(member.isBot && member.name.startsWith("BOT · "));
        assert.equal(member.space, "field");
        assert.equal(member.spectating, false);
      }
    } finally { session.close(); }
  }
  const room = newGame("FJ8JQ4", 11);
  addPlayer(room, "host", "房主");
  assert.equal(addSoloBots(room, 3), 0);
});

test("crew move using ordinary inputs and follow classic knockouts and next-round respawns", () => {
  const g = newGame("", 13);
  const pilot = addPlayer(g, "pilot", "试飞员");
  addSoloBots(g, 3);
  const drive = createBotController(g), input = new Map();
  assert.ok(startFieldPractice(g, pilot.id, "hail", "standard"));
  const crew = g.players.slice(1);
  const starts = crew.map(p => [p.x, p.z]);
  const humanStart = [pilot.x,pilot.z];
  drive(input);
  assert.ok(!input.has(pilot.id));
  assert.deepEqual(crew.map(p => [p.x,p.z]), starts);
  assert.ok(crew.every(p => Number.isFinite(input.get(p.id)?.x)));
  advance(g, drive, input, 2.4);
  assert.ok(crew.every((p,i) => Math.hypot(p.x - starts[i][0], p.z - starts[i][1]) > 1.3));
  assert.ok(Math.hypot(pilot.x - humanStart[0],pilot.z - humanStart[1]) < .3);

  crew[0].hp = 0;
  // The knocked-out bot slumps for a moment before it is sent to the gallery.
  advance(g, drive, input, KNOCKDOWN_SECONDS + .05);
  assert.equal(crew[0].spectating, true);
  assert.equal(crew[0].space, "safe");
  assert.equal(input.has(crew[0].id), false);
  assert.equal(g.hostId, pilot.id);

  g.elapsed = g.duration;
  advance(g, drive, input, .02);
  assert.equal(g.phase,"impact");
  g.elapsed = g.duration;
  advance(g, drive, input, .02);
  assert.equal(g.phase,"intermission");
  assert.ok(g.lastOutcome.knockouts.some(p => p.id === crew[0].id));
  g.elapsed = g.duration;
  advance(g, drive, input, .1);
  assert.equal(g.phase,"warning");
  assert.ok(crew.every(p => p.alive && p.space === "field" && p.isBot && !p.spectating && input.has(p.id)));
});

test("an expedition bot reaches a downed human and uses the shared three-second rescue rule", () => {
  const g = newGame("", 15, "expedition");
  const pilot = addPlayer(g, "pilot", "试飞员");
  addSoloBots(g, 1);
  assert.ok(startFieldPractice(g, pilot.id, "quake", "standard"));
  const bot = g.players[1];
  pilot.hp = 0; pilot.alive = false;
  const drive = createBotController(g), input = new Map();
  advance(g,drive,input,1.6);
  assert.equal(pilot.alive,false);
  assert.ok(pilot.revive > 0);
  advance(g,drive,input,2);
  assert.equal(pilot.alive, true);
  assert.equal(bot.rescues,1);
  assert.equal(g.hostId,pilot.id);
});

test("an exposed bot takes the moving ball's impulse and actually falls from the wing", () => {
  const g = newGame("", 21), input = new Map();
  const human = addPlayer(g,"pilot","试飞员");
  addSoloBots(g,3);
  assert.ok(startFieldPractice(g,human.id,"flight-ball"));
  const drive = createBotController(g), bot = g.players[1];
  g.elapsed = g.duration;
  advance(g,drive,input,1/60);
  assert.equal(g.phase,"impact");
  let contact = null;
  for (let t=.02; t<34 && !contact; t+=.04) {
    const ball = flightFrame(g.flight,g.seed,t).bodies.find(b=> Math.abs(b.x)>22 &&
      b.x*b.vx>0 && Number.isFinite(flightDeckHeight(b.x,b.z)));
    if (ball) contact = {ball,t};
  }
  assert.ok(contact,"the rolling hazard reaches a supported wing tip");
  const {ball,t} = contact;
  Object.assign(bot,{x:ball.x,y:12,z:ball.z,vx:0,vy:0,vz:0,grounded:true});
  g.elapsed = t - 1/60;
  advance(g,drive,input,1/60);
  assert.ok(bot.hp < 100 && bot.vy > 0 && bot.vx * ball.vx > 0);
  advance(g,drive,input,4 + KNOCKDOWN_SECONDS);
  assert.equal(bot.elimination?.cause,"overboard");
  assert.equal(bot.spectating,true);
  assert.equal(g.hostId,human.id);
});

test("a cabin crew braces, evacuates fractured bays and reaches the final supporting floor", () => {
  const g = newGame("",111,"expedition"), input = new Map();
  const pilot = addPlayer(g,"pilot","试飞员");
  addSoloBots(g,3);
  assert.ok(startFieldPractice(g,pilot.id,CABIN_ID));
  g.cabin = newCabin(26,16767121);
  g.seed = 387;
  const drive = createBotController(g), crew = g.players.slice(1);
  const held = new Map();
  let relocated = false;
  for (let i=0; i<34*60 && g.cabin.breaks.length<9; i++) {
    drive(input);
    stepGame(g,input);
    for (const member of crew) {
      if (member.holdPanel!=null) held.set(member.id,member.holdPanel);
      const previous = held.get(member.id);
      const current = cabinPanelAt(member.x,member.z);
      if (previous!=null && current>=0 && current!==previous &&
          g.cabin.warnings.some(w=>w.id===previous)) relocated = true;
    }
  }
  assert.equal(g.cabin.breaks.length,9);
  assert.ok(held.size>0 && relocated,"at least one crew member lets go and moves clear of a warning");
  const broken = new Set(g.cabin.breaks.map(b=>b.id));
  assert.ok(crew.every(member=>member.alive && member.space==="field" &&
    !broken.has(cabinPanelAt(member.x,member.z))));
  assert.ok(!input.has(pilot.id));
});
