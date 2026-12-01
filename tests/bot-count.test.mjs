import test from "node:test";
import assert from "node:assert/strict";
import { newGame, addPlayer, removePlayer, stepGame, startRound, STEP, MAX_PLAYERS } from "../src/sim.js";
import { setBotCount, createBotController, BOT_LIMIT } from "../src/bots.js";
import { Room } from "../src/room.js";

test("any number of bots up to the room's free seats", () => {
  const g = newGame("ROOM", 3);
  addPlayer(g, "h", "房主");
  assert.equal(BOT_LIMIT, MAX_PLAYERS - 1);
  assert.equal(setBotCount(g, "h", 5), 5);
  assert.equal(g.players.filter((p) => p.isBot).length, 5);
  assert.equal(setBotCount(g, "h", 2), 2);
  assert.deepEqual(g.players.filter((p) => p.isBot).map((p) => p.id).sort(), ["bot-1", "bot-2"]);
  assert.equal(setBotCount(g, "h", 99), 11);
  assert.equal(g.players.length, 12);
  assert.equal(setBotCount(g, "someone-else", 0), false, "only the host");
});

test("a joining person takes a bot's seat, and the host is never a bot", () => {
  const g = newGame("ROOM", 4);
  addPlayer(g, "h", "房主");
  setBotCount(g, "h", 11);
  const guest = addPlayer(g, "g", "来宾");
  assert.ok(guest);
  assert.equal(g.players.length, 12);
  assert.equal(g.players.filter((p) => p.isBot).length, 10);
  removePlayer(g, "h");
  assert.equal(g.hostId, "g");
});

test("public match rooms do not take bot requests", () => {
  const g = newGame("PUB", 5);
  g.publicMatch = true;
  addPlayer(g, "h", "甲");
  assert.equal(setBotCount(g, "h", 3), false);
});

test("bots in a room move by themselves once the round starts", () => {
  const room = new Room("BOTS", "k", () => {});
  addPlayer(room.game, "h", "房主");
  room.game.hostId = "h";
  setBotCount(room.game, "h", 3);
  const drive = createBotController(room.game);
  startRound(room.game, "h");
  const inputs = new Map();
  for (let i = 0; i < 30 / STEP && room.game.phase !== "impact"; i++) {
    if (room.game.remaining > STEP * 2) room.game.elapsed = Math.max(room.game.elapsed, room.game.duration - STEP * 2);
    drive(inputs);
    stepGame(room.game, inputs);
  }
  const bots = room.game.players.filter((p) => p.isBot);
  const start = bots.map((b) => [b.x, b.z]);
  for (let i = 0; i < 3 / STEP; i++) { drive(inputs); stepGame(room.game, inputs); }
  assert.ok(bots.some((b, i) => Math.hypot(b.x - start[i][0], b.z - start[i][1]) > 1), "bots moved");
});
