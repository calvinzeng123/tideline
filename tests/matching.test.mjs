import test from "node:test";
import assert from "node:assert/strict";
import { MAX_PLAYERS } from "../src/sim.js";
import { MatchSeats, MatchDirectory } from "../src/match-pool.js";

test("twelve independent public reservations fill one room before opening another", async () => {
  const directory = new MatchDirectory(),
    seats = new Map();
  let n = 0;
  const claim = (code) => ({
    exists: seats.has(code),
    slot: seats.get(code)?.take(0, MAX_PLAYERS) ? { code } : null,
  });
  const create = () => {
    const code = "public" + ++n;
    seats.set(code, new MatchSeats());
    return claim(code).slot;
  };
  const assignments = await Promise.all(
    Array.from({ length: MAX_PLAYERS + 1 }, () =>
      directory.find(claim, create),
    ),
  );
  assert.deepEqual(
    assignments.map((a) => a.code),
    [...Array(12).fill("public1"), "public2"],
  );
});
test("admitted sockets replace pending public seats and abandoned handshakes expire", () => {
  const seats = new MatchSeats();
  assert.equal(seats.take(0, 2, 100), true);
  assert.equal(seats.take(1, 2, 200), true);
  assert.equal(seats.take(1, 2, 300), false);
  assert.equal(seats.take(1, 2, 14500), true);
});
