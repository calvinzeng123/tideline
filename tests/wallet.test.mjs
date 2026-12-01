import test from "node:test";
import assert from "node:assert/strict";
import { pointsForRound, loadWallet, saveWallet, creditRound, buy, equip, spendItem } from "../src/wallet.js";

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

test("surviving pays more in later rounds and for the last of several; going out early pays a little", () => {
  assert.equal(pointsForRound({ survived: true, stage: 1, survivors: 3, total: 4 }), 12);
  assert.equal(pointsForRound({ survived: true, stage: 6, survivors: 2, total: 4 }), 22);
  assert.equal(pointsForRound({ survived: true, stage: 3, survivors: 1, total: 5 }), 24);
  assert.equal(pointsForRound({ survived: true, stage: 3, survivors: 1, total: 1 }), 16);
  assert.equal(pointsForRound({ survived: false, elapsed: 33 }), 4);
});

test("a round is credited once, purchases spend points, items are consumed", () => {
  const store = memory();
  const w = loadWallet(store);
  assert.equal(w.skin, "rescuer");
  assert.equal(creditRound(w, "r1", 30), 30);
  assert.equal(creditRound(w, "r1", 30), 0);
  assert.equal(buy(w, "skin", "dawn", 50), false);
  assert.equal(buy(w, "item", "shield", 20), true);
  assert.equal(w.points, 10);
  assert.equal(equip(w, "skin", "dawn"), false);
  assert.equal(equip(w, "item", "shield"), true);
  saveWallet(w, store);
  const again = loadWallet(store);
  assert.equal(again.item, "shield");
  assert.equal(spendItem(again, "shield"), true);
  assert.equal(again.item, null);
  assert.equal(spendItem(again, "shield"), false);
});
