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

function itemCard(item, wallet) {
  const count = wallet.items[item.id] || 0,
    carried = wallet.item === item.id;
  return (
    '<article class="shop-card item-card' + (carried ? " active" : "") + '"><span class="item-icon">' + item.icon + '</span><div class="item-text"><strong>' + esc(item.name) +
    (count ? ' <em>×' + count + "</em>" : "") + (carried ? ' <i class="carry-tag">已带上</i>' : "") + "</strong><small>" + esc(item.blurb) + '</small></div><div class="shop-buttons">' +
    '<button class="button secondary" data-action="shop-buy-item" data-id="' + item.id + '"' + (wallet.points < item.price ? " disabled" : "") + ">买 · " + item.price + "</button>" +
    (count ? (carried ? '<button class="button secondary" data-action="shop-carry" data-id="">不带</button>' : '<button class="button primary" data-action="shop-carry" data-id="' + item.id + '">带上</button>') : "") +
    "</div></article>"
  );
}

export function shopHtml(tab = "skins") {
  const wallet = loadWallet();
  const carried = ITEMS.find((i) => i.id === wallet.item);
  const head =
    '<div class="shop-head"><div class="shop-wallet"><span class="shop-points">' + wallet.points + ' <small>积分</small></span><span class="shop-earned">累计获得 ' + wallet.earned +
    '</span></div><div class="shop-carry">' + (carried ? '<span class="item-icon">' + carried.icon + '</span>本回合带：<b>' + esc(carried.name) + "</b> ×" + (wallet.items[carried.id] || 0) : "本回合没带道具") +
    '</div><div class="shop-tabs segmented" role="tablist"><button role="tab" data-action="shop-tab" data-id="skins" aria-selected="' + (tab === "skins") +
    '">人物</button><button role="tab" data-action="shop-tab" data-id="items" aria-selected="' + (tab === "items") + '">道具</button></div></div>';
  const note = tab === "skins"
    ? '<p class="shop-note">撑到回合结束就能拿积分，回合越靠后、最后一个站着，拿得越多。</p>'
    : '<p class="shop-note">每回合带一件，场上按 <kbd>Q</kbd> 或点道具键使用，用掉一件扣一件。</p>';
  const body = tab === "skins"
    ? '<div class="shop-grid">' + SKINS.map((s) => skinCard(s, wallet)).join("") + "</div>"
    : [...new Set(ITEMS.map((i) => i.cat))].map((cat) => '<h4 class="shop-cat">' + cat + '</h4><div class="shop-grid">' + ITEMS.filter((i) => i.cat === cat).map((i) => itemCard(i, wallet)).join("") + "</div>").join("");
  return head + note + body;
}

// Returns the new loadout when it changed, so the caller can tell the room.
export function shopAction(action, id) {
  const wallet = loadWallet();
  const before = wallet.skin + "/" + wallet.item;
  if (action === "shop-buy-skin") {
    const skin = SKINS.find((s) => s.id === id);
    if (skin && buy(wallet, "skin", id, skin.price)) equip(wallet, "skin", id);
  } else if (action === "shop-wear") equip(wallet, "skin", id);
  else if (action === "shop-buy-item") {
    const item = ITEMS.find((i) => i.id === id);
    if (item && buy(wallet, "item", id, item.price) && !wallet.item) equip(wallet, "item", id);
  } else if (action === "shop-carry") equip(wallet, "item", id || null);
  saveWallet(wallet);
  return wallet.skin + "/" + wallet.item !== before ? { skin: wallet.skin, item: wallet.item } : null;
}

export function currentLoadout() {
  const wallet = loadWallet();
  return { skin: wallet.skin, item: wallet.item };
}
