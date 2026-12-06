import { SKINS } from "./skins.js";
import { ITEMS } from "./items.js";
import { buy, equip, loadWallet, saveWallet } from "./wallet.js";

const hex = (n) => "#" + n.toString(16).padStart(6, "0");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function skinCard(skin, wallet) {
  const owned = wallet.skins.includes(skin.id),
    worn = wallet.skin === skin.id;
  const swatch = skin.kind === "rescuer"
    ? '<span class="swatch" style="background:linear-gradient(135deg,#e7792b 0 60%,#2c3a40 60%)"></span>'
    : '<span class="swatch" style="background:linear-gradient(135deg,' + hex(skin.suit) + " 0 58%," + hex(skin.trim) + " 58% 70%," + hex(skin.boots) + ' 70%)"></span>';
  const action = worn
    ? '<button class="button secondary" disabled>已穿上</button>'
    : owned
      ? '<button class="button secondary" data-action="shop-wear" data-id="' + skin.id + '">穿上</button>'
      : '<button class="button primary" data-action="shop-buy-skin" data-id="' + skin.id + '"' + (wallet.points < skin.price ? " disabled" : "") + ">" + skin.price + " 积分</button>";
  return '<article class="shop-card' + (worn ? " active" : "") + '">' + swatch + "<strong>" + esc(skin.name) + "</strong><small>" + esc(skin.blurb) + "</small>" + action + "</article>";
}

// One compact row per item: tap the button to carry one you own, or to buy one (which also
// carries it), so the whole list fits a screen without category pages.
function itemCard(item, wallet) {
  const count = wallet.items[item.id] || 0,
    carried = wallet.item === item.id,
    poor = wallet.points < item.price;
  const action = count && !carried
    ? '<button class="button primary" data-action="shop-carry" data-id="' + item.id + '">带上</button>'
    : '<button class="button ' + (carried ? "secondary" : "primary") + '" data-action="shop-buy-item" data-id="' + item.id + '"' + (poor ? " disabled" : "") + ">" + (carried ? "再买 " : "买 ") + item.price + "</button>";
  return (
    '<article class="shop-card item-card' + (carried ? " active" : "") + (count ? " owned" : "") + '"><span class="item-icon">' + item.icon +
    (count ? "<em>×" + count + "</em>" : "") + '</span><div class="item-text"><strong>' + esc(item.name) + (carried ? ' <i class="carry-tag">带着</i>' : "") +
    '</strong><small><b>' + esc(item.cat) + '</b> <span class="blurb">' + esc(item.blurb) + "</span></small></div>" + action + "</article>"
  );
}

export function shopHtml(tab = "skins") {
  const wallet = loadWallet();
  const carried = ITEMS.find((i) => i.id === wallet.item);
  const head =
    '<div class="shop-head"><div class="shop-wallet"><span class="shop-points">' + wallet.points + ' <small>积分</small></span><span class="shop-earned">累计获得 ' + wallet.earned +
    '</span></div><div class="shop-carry">' + (carried ? '<span class="item-icon">' + carried.icon + '</span>带着：<b>' + esc(carried.name) + "</b> ×" + (wallet.items[carried.id] || 0) : "还没带道具") +
    '</div><div class="shop-tabs segmented" role="tablist"><button role="tab" data-action="shop-tab" data-id="skins" aria-selected="' + (tab === "skins") +
    '">人物</button><button role="tab" data-action="shop-tab" data-id="items" aria-selected="' + (tab === "items") + '">道具</button></div></div>';
  const note = tab === "skins"
    ? '<p class="shop-note">撑到回合结束就能拿积分，回合越靠后、最后一个站着，拿得越多。</p>'
    : '<p class="shop-note">买下就自动带上。场上按 <kbd>Q</kbd> 或点道具键使用，有几个就能用几次；用完自动换上你另一样道具。局内按 <kbd>B</kbd> 或点道具键旁的 ⇄ 快速换、快速买。</p>';
  const body = tab === "skins"
    ? '<div class="shop-grid skin-grid">' + SKINS.map((s) => skinCard(s, wallet)).join("") + "</div>"
    : '<div class="shop-grid item-grid">' + ITEMS.map((i) => itemCard(i, wallet)).join("") + "</div>";
  return head + note + body;
}

// Returns the new loadout when it changed, so the caller can tell the room.
export function shopAction(action, id) {
  const wallet = loadWallet();
  const before = loadoutKey(wallet);
  if (action === "shop-buy-skin") {
    const skin = SKINS.find((s) => s.id === id);
    if (skin && buy(wallet, "skin", id, skin.price)) equip(wallet, "skin", id);
  } else if (action === "shop-wear") equip(wallet, "skin", id);
  else if (action === "shop-buy-item") {
    const item = ITEMS.find((i) => i.id === id);
    if (item && buy(wallet, "item", id, item.price)) equip(wallet, "item", id);
  } else if (action === "shop-carry") equip(wallet, "item", id || null);
  saveWallet(wallet);
  return loadoutKey(wallet) !== before ? loadoutOf(wallet) : null;
}

const loadoutKey = (w) => [w.skin, w.item, w.items[w.item] || 0].join("/");
export const loadoutOf = (w) => ({ skin: w.skin, item: w.item, stock: w.item ? w.items[w.item] || 0 : 0 });
export function currentLoadout() {
  return loadoutOf(loadWallet());
}

// The in-round quick bar: one tap carries an item you own, or buys one and carries it.
export function quickItem(id) {
  const wallet = loadWallet(), item = ITEMS.find((i) => i.id === id);
  if (!item) return { ok: false };
  let bought = false;
  if (!(wallet.items[id] > 0) || wallet.item === id) {
    if (!buy(wallet, "item", id, item.price)) return { ok: false, message: "积分不够买" + item.name };
    bought = true;
  }
  equip(wallet, "item", id);
  saveWallet(wallet);
  return { ok: true, loadout: loadoutOf(wallet), message: (bought ? "买下" : "换上") + item.name + " · 共 " + wallet.items[id] + " 个" };
}

export function quickBarHtml() {
  const wallet = loadWallet();
  return '<div class="item-bar-head"><b>道具</b><span>' + wallet.points + ' 积分</span><button data-action="shop" data-id="items">商店</button><button data-action="item-bar" aria-label="关闭">✕</button></div><div class="item-bar-grid">' +
    ITEMS.map((i) => {
      const n = wallet.items[i.id] || 0, carried = wallet.item === i.id;
      return '<button data-action="quick-item" data-id="' + i.id + '" class="' + (carried ? "carried " : "") + (n ? "owned" : "") + '"' + (!n && wallet.points < i.price ? " disabled" : "") +
        ' title="' + esc(i.name + "：" + i.blurb) + '"><span>' + i.icon + "</span><b>" + esc(i.name) + "</b><small>" + (n ? (carried ? "带着 " : "") + "×" + n : i.price + " 分") + "</small></button>";
    }).join("") + '</div><p class="item-bar-note">有的点一下换上，没有的点一下花积分买下并带上；带着的再点就再买一个。</p>';
}

