// Points, owned skins and items, kept in this browser only (no account).
// Points are earned per round of the cycle and spent in the shop.
const KEY = "tideline-wallet";

export function pointsForRound({ survived, stage = 1, survivors = 0, total = 1, elapsed = 0 }) {
  if (survived) {
    const base = 10 + 2 * Math.min(stage, 10);
    // Outlasting a crowd is worth more: the last one standing of several gets a bonus.
    const lastOne = survivors === 1 && total > 1 ? 8 : 0;
    return base + lastOne;
  }
  return Math.floor(Math.max(0, elapsed) / 8);
}

const blank = () => ({ points: 0, earned: 0, skins: ["rescuer"], skin: "rescuer", items: {}, item: null, rounds: {} });

export function loadWallet(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? { ...blank(), ...JSON.parse(raw) } : blank();
  } catch {
    return blank();
  }
}

export function saveWallet(wallet, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(wallet));
  } catch {
    /* private browsing: keep it for this session only */
  }
  return wallet;
}

// Credit one finished round once (keyed so a reconnect or re-render never pays twice).
export function creditRound(wallet, key, points) {
  if (wallet.rounds[key] != null || points <= 0) return 0;
  wallet.rounds[key] = points;
  const keys = Object.keys(wallet.rounds);
  if (keys.length > 60) delete wallet.rounds[keys[0]];
  wallet.points += points;
  wallet.earned += points;
  return points;
}

export function buy(wallet, kind, id, price) {
  if (wallet.points < price) return false;
  if (kind === "skin") {
    if (wallet.skins.includes(id)) return false;
    wallet.skins.push(id);
  } else wallet.items[id] = (wallet.items[id] || 0) + 1;
  wallet.points -= price;
  return true;
}

export function equip(wallet, kind, id) {
  if (kind === "skin") {
    if (!wallet.skins.includes(id)) return false;
    wallet.skin = id;
    return true;
  }
  if (id !== null && !(wallet.items[id] > 0)) return false;
  wallet.item = id;
  return true;
}

// One carried item is spent when the room reports it used.
export function spendItem(wallet, id) {
  if (!(wallet.items[id] > 0)) return false;
  wallet.items[id]--;
  if (!wallet.items[id]) {
    delete wallet.items[id];
    if (wallet.item === id) wallet.item = null;
  }
  return true;
}
