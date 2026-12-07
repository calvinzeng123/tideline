import { crosswindAhead, deckCrosswind, flightTime, pressureLabel } from "./pressure.js";
import { moodFor } from "./moods.js";
import { createSelfPredictor } from "./predict.js";
const predictor = createSelfPredictor();
let predictionFault = false;
import { pointsForRound, loadWallet, saveWallet, creditRound } from "./wallet.js";
import { itemById, ITEMS, ITEM_COOLDOWN } from "./items.js";
import { shopHtml, shopAction, currentLoadout, quickItem, quickBarHtml, loadoutOf } from "./shop.js";
import { spendItem } from "./wallet.js";
import { CABIN_ID, SUBWAY_ID, isCabinRide, CABIN_DOORS, GRIP_SECONDS, cabinSection, cabinAirflow, cabinHandleAt, cabinPose, RUSH_SECONDS } from "./cabin.js";
import {deckSound,cabinSound} from "./audio.js";
import { CABIN_CHALLENGE, FLIGHT_CHALLENGES, isFlightChallenge, flightFrame, windSide } from "./flight.js";
import {HAZARD_VARIANTS} from "./disasters.js";
import {FAULT_COLLAPSE, practiceFields} from "./practice-fields.js";
import "./style.css";
import "./glass.css";
import { mountGlass, mountGlassTabs } from "./glass.js";
import { icon, drawIcons } from "./icons.js";
import { scenarios, scenarioById } from "./catalog.js";
import { openSession } from "./network.js";
import { controls } from "./controls.js";
import { loadTouchLayout, applyTouchLayout } from "./touch-layout.js";
import { touchEditorMarkup, mountTouchEditor } from "./touch-editor.js";
import {
  setAudio,
  weatherSound,
  cue,
  impactSound,
  structuralSound,
  groundSound,
  coastalSound,
} from "./audio.js";
import { visibleGround, failureAt } from "./ground-collapse.js";
import { radar } from "./radar.js";
import { nearbyThreat, relativeBearing } from "./threat-cues.js";
import { hazardTitle, hazardTip, hazardAdvice, mapHazardKeys } from "./field-guidance.js";
import { getMap, airKind } from "./terrain.js";
import { COURSE_INFO, CASTLE_ID, RACE_ID, WALL_ID, PLANK_ID, COLOR_ID, HEX_ID, HILL_ID, TAG_ID, COLORS, arenaKind, shoves, colorBoard, colorCell, hillZone, inZone, hexKey, CRACK, isArena, wallAt, WALL_DEPTH, WAVES, padState, padHalf, plankState, PAD_SIZE, isCourse, TRAPS, trapById, trapLive, trapReady, ENERGY_MAX, FIRE_COST, MAX_TRAPS, courseLayout, courseHint, courseFrame, PUSHER, pusherAt } from "./course.js";
import { SIGNALS } from "./crew-signals.js";

const $ = (selector) => document.querySelector(selector);
const modal = $("#modal"),
  body = $("#modal-body"),
  canvas = $("#world");
const read = (key, fallback) => {
  try {
    return localStorage.getItem("tideline-" + key) || fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem("tideline-" + key, value);
  } catch {}
};
const escapeText = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );

let callSign = read(
  "name",
  "生存者 " + String(Math.floor(Math.random() * 900) + 100),
);
// How the in-round controls look: a backing behind them (0 = none) and their overall visibility.
const hudLook = {
  fill: Math.max(0, Math.min(100, Number(read("hud-fill", "0")) || 0)),
  opacity: Math.max(20, Math.min(100, Number(read("hud-opacity", "100")) || 100)),
};
function applyHudLook() {
  document.documentElement.style.setProperty("--hud-fill", String(hudLook.fill / 100));
  document.documentElement.style.setProperty("--hud-opacity", String(hudLook.opacity / 100));
}
applyHudLook();
let quality = read("quality", "auto"),
  sound = false,
  currentDialog = "",
  session = null,
  world = null;
let autoFollowed = "", overview = false;
let worldFactory, offshoreDirection, following = false,
  worldSeed,
  cameraRound = "";
let state = null,
  frame = 0,
  previous = 0,
  lastHud = 0,
  renderToken = "",
  connection = 0,
  previousPhase = "";
let toastTimer = 0,
  didTrySound = false, arrivalTime = 0, guidedCamera = null, guidedRound = "";
let touchLayout = loadTouchLayout(read("touch-layout-v1", "{}"));
let releaseTouchEditor, touchReturn;
applyTouchLayout(touchLayout);
mountGlass();
mountGlassTabs();
$("#use-item").addEventListener("click", (e) => {
  if (e.currentTarget.classList.contains("empty")) toggleItemBar(true);
});
window.addEventListener("keydown", (e) => {
  if (e.repeat || modal.open || !session || document.querySelector("#game").hidden) return;
  if (e.target.closest?.("input, textarea, select")) return;
  if (e.code === "KeyB") toggleItemBar();
  else if (e.code === "Escape" && itemBarOpen) toggleItemBar(false);
});
const drawMap = radar($("#map"));
const input = controls(
  canvas,
  () =>
    Boolean(
      session &&
        world &&
        !modal.open &&
        state &&
        state.phase !== "result" &&
        // On the lookout tower a spectator walks about; chasing a player only looks.
        (!following || overview),
    ),
  // On a phone the warden's fingers pan, pinch and twist the castle map instead (see below).
  (e) => Boolean(world && session && !modal.open && state?.phase !== "result") && !(e?.pointerType === "touch" && wardenLocal()),
  () => touchLayout.sensitivity / 100,
);
input.view.firstPerson = read("camera", "third") === "first";
input.view.hideBotLabels = read("bot-labels", "hide") === "hide";
const sceneModule = () => import("./world.js");
function notice(text) {
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").hidden = true), 3400);
}
function setProfile(value) {
  callSign =
    Array.from(value.trim().replace(/[<>\p{C}]/gu, ""))
      .slice(0, 12)
      .join("") || "生存者";
  save("name", callSign);
  $("#profile-name").textContent = callSign;
}
setProfile(callSign);
function updateSoundButton() {
  document.querySelectorAll(".audio-toggle").forEach((b) => {
    b.innerHTML = icon(sound ? "sound" : "mute");
    b.setAttribute("aria-label", sound ? "关闭音效" : "开启音效");
    b.title = sound ? "关闭音效" : "开启音效";
  });
}
async function toggleSound(enable = !sound) {
  try {
    await setAudio(enable);
    sound = enable;
    save("sound", sound ? "on" : "off");
    updateSoundButton();
    if (currentDialog === "settings") settings();
  } catch (e) {
    notice(e.message);
  }
}
document.addEventListener(
  "pointerdown",
  () => {
    if (!didTrySound && read("sound", "off") === "on") {
      didTrySound = true;
      toggleSound(true);
    }
  },
  { once: true },
);
// How many bots join a solo game (0–11). Older saves only had an on/off "3 bots" switch.
const BOT_MAX = 11;
function savedBots() {
  const n = Number(read("botCount", read("bots", "off") === "on" ? "3" : "0"));
  return Math.max(0, Math.min(BOT_MAX, Number.isFinite(n) ? n : 0));
}
const stepperHtml = (n, scope = "", label = "电脑队友") =>
  '<span class="bot-label">' + label + '</span><button type="button" data-action="bots-less" data-scope="' + scope + '" aria-label="少一个电脑队友">−</button><b>' + n +
  '</b><button type="button" data-action="bots-more" data-scope="' + scope + '" aria-label="多一个电脑队友">+</button>';
function renderSteppers() {
  for (const el of document.querySelectorAll("[data-bot-stepper]:not([data-bot-stepper=room])")) el.innerHTML = stepperHtml(savedBots(), "", el.dataset.botLabel);
}
const botOption = () => '<span class="bot-stepper bot-option" data-bot-stepper>' + stepperHtml(savedBots()) + "</span>";
renderSteppers();
const collapseEntry = {id:FAULT_COLLAPSE,title:"地块塌陷",english:"FAULT COLLAPSE",icon:"quake",action:"脚下变虚就跳到相邻的实地",tip:"脚下变虚或小地图闪烁时，跳到相邻的实地。最后留下的位置逐步揭晓。"};
let selectedGame = CABIN_ID;
function showPlaylists(selection=selectedGame) {
  selectedGame=selection;
  const item=scenarioById[selection] || collapseEntry;
  const flight=isFlightChallenge(selection)||isCourse(selection), art=selection===SUBWAY_ID ? CABIN_ID : flight ? selection : selection===FAULT_COLLAPSE ? "quake" : selection;
  const choiceGroup=(label,items)=>'<fieldset class="mission-group"><legend>'+label+'</legend>'+items.map(s=>
    '<button type="button" class="mission-choice" data-action="select-mission" data-id="'+s.id+'" aria-pressed="'+(s.id===selection)+'">'+s.title+'</button>').join("")+'</fieldset>';
  const html='<div class="mission-browser"><div class="mission-poster" style="background-image:url(/art/'+art+'.webp)"><span>'+item.english+'</span><strong>'+item.title+'</strong></div>'+
    '<div class="mission-list">'+choiceGroup("闯关玩法",Object.values(COURSE_INFO))+choiceGroup("车厢生存",[CABIN_CHALLENGE,scenarioById[SUBWAY_ID]])+choiceGroup("飞行甲板",FLIGHT_CHALLENGES)+choiceGroup("自然灾害",scenarios)+choiceGroup("地形挑战",[collapseEntry])+'</div>'+
    '<div class="mission-brief"><p>'+item.tip+'</p>'+botOption()+'<div class="modal-actions"><button class="button primary" data-action="launch-mission">开始单人</button><button class="button secondary" data-action="host-mission">与好友联机</button></div></div></div>';
  const scroll=body.querySelector(".mission-list")?.scrollTop || 0;
  show("选择玩法","行动大厅",html,"missions");
  body.querySelector(".mission-list").scrollTop=scroll;
}
function showCollapseEntry() {
  show("地块塌陷挑战", "赤岩矿镇", `<img class="manual-art" src="/art/quake.webp" alt="">
    <p>地基即将失效时，脚下的土层会变虚，小地图上相应位置会亮起。你有 4 秒越到邻地。最后两块地会暂时并存，直到其中一块出现预警。</p>
    ${botOption()}<div class="modal-actions"><button class="button primary" data-action="practice" data-field="quake" data-form="collapse">进入塌陷挑战</button></div>`, "guide");
}
function showDisasterEntry(id, preferredForm = "variant") {
  const item = scenarioById[id];
  if (!item) return;
  const field = practiceFields[id];
  const variant = HAZARD_VARIANTS[field.variant];
  const forms = preferredForm === "standard" ? ["standard", "variant"] : ["variant", "standard"];
  const buttons = forms.map((form, index) =>
    `<button class="button ${index ? "secondary" : "primary"}" data-action="practice" data-field="${id}" data-form="${form}">${form === "standard" ? "常规 · " + item.title : "演练" + variant.name}</button>`
  ).join("");
  show(
    item.title,
    "FIELD GUIDE  /  " + item.english,
    '<img class="manual-art" src="/art/' +
      item.id +
      '.webp" alt=""><p>' +
      item.tip +
      `</p><div class="practice-guide">
        <div class="practice-place"><strong>${field.mapName}</strong><span>单人演练</span></div>
        <p>${variant.name}：${variant.tip}</p>
        ${botOption()}
        <div class="modal-actions">
          ${buttons}
        </div>
        ${id === "quake" ? '<button class="solo-link" data-action="collapse-guide">地块塌陷挑战</button>' : ""}
        </div>`,
    "guide",
  );
}
// Room setup, the second step after picking solo practice or a friends' room: like opening
// a room in an online game, choose a random cycle or one map, then start.
const entry = (s, art = s.id) => ({ id: s.id, title: s.title, icon: s.icon, art, line: s.action, tip: s.tip });
const mapGroups = [
  { title: "闯关玩法", items: Object.values(COURSE_INFO).map((s) => entry(s)) },
  { title: "自然灾害", items: scenarios.map((s) => entry(s)) },
  { title: "机翼机关", items: FLIGHT_CHALLENGES.map((s) => entry(s)) },
  { title: "解体与塌陷", items: [entry(CABIN_CHALLENGE), entry(scenarioById[SUBWAY_ID], CABIN_ID), entry(collapseEntry, "quake")] },
];
const mapById = Object.fromEntries(mapGroups.flatMap((g) => g.items).map((m) => [m.id, m]));
// Second level: the random cycle by default. Choosing one map is a third level of its own.
const setup = { mode: "solo", pick: null, tab: 0, form: "standard", view: "main" };
// Each visit starts from the default, the random cycle; nothing carries over from the last one.
function openSetup(mode) {
  Object.assign(setup, { mode, pick: null, tab: 0, form: "standard", view: "main" });
  renderSetup();
}
function renderSetup() {
  if (setup.view === "maps") return renderMapPicker();
  const solo = setup.mode === "solo", pick = mapById[setup.pick] || null;
  const variant = pick && practiceFields[pick.id] ? HAZARD_VARIANTS[practiceFields[pick.id].variant] : null;
  const note = !pick
    ? "每回合随机抽一张地图，越往后越难。"
    : solo ? "只练这一张地图，出局后可以马上重来。" : "第一回合固定这张地图，之后每回合随机。";
  const html =
    '<div class="room-setup">' +
    '<div class="setup-map"><div class="setup-poster" style="background-image:url(/art/' + (pick ? pick.art : "archipelago") + '.webp)"><span>' +
    (pick ? "指定地图" : "默认") + "</span><strong>" + (pick ? pick.title : "随机轮回") + "</strong></div>" +
    '<p class="setup-tip">' + (pick ? pick.tip : "海啸、龙卷、山火、机翼机关、客舱失压……每回合抽一张，撑到倒计时归零或成为最后站着的人。") + "</p>" +
    '<div class="setup-map-actions"><button type="button" class="button secondary" data-action="setup-maps">' + icon("grid") + (pick ? "换一张地图" : "指定地图") + "</button>" +
    (pick ? '<button type="button" class="button ghost" data-action="setup-random">改回随机轮回</button>' : "") + "</div></div>" +
    (variant ? '<div class="setup-forms" role="group" aria-label="灾害形式">' +
      [["standard", "常规"], ["variant", "演练 · " + variant.name]].map(([form, label]) =>
        '<button type="button" data-action="setup-form" data-form="' + form + '" aria-pressed="' + (setup.form === form) + '">' + label + "</button>").join("") +
      "</div>" + (setup.form === "variant" ? '<p class="setup-note">' + variant.tip + "</p>" : "") : "") +
    '<p class="setup-note">' + note + "</p>" +
    (solo ? '<span class="bot-stepper home-bots" data-bot-stepper data-bot-label="电脑队友">' + stepperHtml(savedBots(), "", "电脑队友") + "</span>"
      : '<p class="setup-note">进房后可以加电脑队友，把房间码发给朋友。</p>') +
    '<button class="button primary" data-action="setup-start">' + icon(solo ? "play" : "users") + (solo ? "开始练习" : "创建房间") + "</button>" +
    "</div>";
  show(solo ? "单人练习" : "创建房间", solo ? "单人设置" : "房间设置", html, "setup");
}
function renderMapPicker() {
  const card = (m) =>
    '<button type="button" class="map-card" data-action="setup-pick" data-id="' + m.id + '" aria-pressed="' + (m.id === setup.pick) + '">' +
    '<span class="map-photo" style="background-image:url(/art/' + m.art + '.webp)"></span>' +
    '<span class="map-name">' + icon(m.icon) + m.title + "</span>" +
    '<span class="map-line">' + m.line + "</span></button>";
  const html =
    '<div class="map-picker"><button type="button" class="solo-link setup-back" data-action="setup-back">‹ 返回' +
    (setup.mode === "solo" ? "单人练习" : "创建房间") + "</button>" +
    '<div class="map-tabs" role="tablist">' + mapGroups.map((g, i) =>
      '<button type="button" role="tab" data-action="setup-tab" data-tab="' + i + '" aria-selected="' + (i === setup.tab) + '">' +
      g.title + "<small>" + g.items.length + "</small></button>").join("") + "</div>" +
    '<div class="map-grid">' + mapGroups[setup.tab].items.map(card).join("") + "</div></div>";
  show("指定地图", setup.mode === "solo" ? "单人练习 / 选择地图" : "创建房间 / 选择地图", html, "setup");
}
function startSetup() {
  const pick = setup.pick, solo = setup.mode === "solo";
  if (!pick) connect(solo ? "solo" : "create");
  else if (pick === FAULT_COLLAPSE) solo ? connect("solo", "", "quake", "collapse") : connect("create", "", pick);
  else if (isFlightChallenge(pick) || isCourse(pick)) solo ? connect("solo", "", pick, "standard") : connect("create", "", pick);
  else solo ? connect("solo", "", pick, setup.form) : connect("create", "", setup.form === "standard" ? "standard:" + pick : pick);
}
drawIcons();
updateSoundButton();
updatePointsBadge();

let releasePortrait, drawAtlas;
function clearPortrait() {
  releasePortrait?.();
  releasePortrait = null;
}
function stopReplay() {
  const video = body.querySelector("video[src]");
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
}
function show(title, kicker, html, type, lock = false) {
  releaseTouchEditor?.();
  releaseTouchEditor = null;
  clearPortrait();
  stopReplay();
  currentDialog = type;
  modal.classList.toggle("editing-touch", type === "touch-layout");
  $("#modal-kicker").textContent = kicker;
  $("#modal-close").hidden = lock;
  body.innerHTML = "<h2>" + title + "</h2>" + html;
  if (!modal.open) modal.showModal();
  input.reset();
}
function hide() {
  releaseTouchEditor?.();
  releaseTouchEditor = null;
  modal.classList.remove("editing-touch");
  drawAtlas = null;
  stopReplay();
  clearPortrait();
  currentDialog = "";
  if (modal.open) modal.close();
  input.reset();
}
function closeModal() {
  if (currentDialog === "touch-layout") {
    returnFromTouchEditor();
    return;
  }
  if (currentDialog === "invite") {
    hide();
    return;
  }
  if (
    currentDialog === "lobby" ||
    currentDialog === "result" ||
    currentDialog === "loading"
  )
    return;
  hide();
}
$("#modal-close").onclick = closeModal;
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  closeModal();
});
modal.addEventListener("click", (e) => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    closeModal();
});
function guide() {
  show(
    "生存手册",
    "FIELD MANUAL",
    [...scenarios,CABIN_CHALLENGE,...FLIGHT_CHALLENGES]
      .map(
        (s) =>
          '<div class="guide-line"><i>' +
          icon(s.icon) +
          "</i><div><strong>" +
          s.title +
          "</strong><small>" +
          s.tip +
          "</small></div></div>",
      )
      .join("") +
      "<p>电脑使用 WASD 或方向键移动，Shift 奔跑，空格跳跃，拖动画面环顾，靠近门按 E 开关。手机用摇杆移动，滑动画面转向，在设置里可移动按键、调整大小。</p><p>每回合从 18 种灾害和机关里随机抽一种。自然灾害登岛后有 15 秒观察地形，再给几秒预警，回合越往后预警越短（8 秒起，最少 4 秒）。</p><p>冲击阶段每一秒都比上一秒难：海水只涨不退、风柱越转越快、落雷越来越密，中段会叠加雷暴或冰雹，最后 10 秒是「绝境」。撑到倒计时归零就赢下本回合；全员出局或只剩一人时提前结算。出局后在安全岛观战，下一回合重新上场。</p>",
    "guide",
  );
}
function returnFromTouchEditor() {
  const origin = touchReturn;
  hide();
  if (origin === "menu") gameMenu();
  else settings();
}
function editTouchLayout() {
  touchReturn = currentDialog;
  show("自定义触控布局", "TOUCH CONTROLS", touchEditorMarkup, "touch-layout");
  session?.input({ x: 0, z: 0, jump: false, sprint: false });
  releaseTouchEditor = mountTouchEditor(body, touchLayout, (draft) => {
    touchLayout = draft;
    save("touch-layout-v1", JSON.stringify(touchLayout));
    applyTouchLayout(touchLayout);
    returnFromTouchEditor();
  }, returnFromTouchEditor);
}
// One segmented control per setting: every choice is visible and one tap away.
function choice(id, label, options, value) {
  return '<div class="setting-row"><span>' + label + '</span><div class="segmented" role="radiogroup" aria-label="' + label + '" data-setting="' + id + '">' +
    options.map(([v, text]) => '<button type="button" role="radio" data-value="' + v + '" aria-checked="' + (v === value) + '">' + text + "</button>").join("") +
    "</div></div>";
}
function slider(id, label, value, min = 0) {
  return '<label class="setting-row setting-slider"><span>' + label + '</span><input type="range" id="' + id + '" min="' + min + '" max="100" step="5" value="' + value + '"><output for="' + id + '">' + value + "%</output></label>";
}
function settings() {
  show(
    "设置",
    "SETTINGS",
    '<div class="settings-grid"><section class="setting-group"><h3>' + icon("crosshair") + '画面</h3>' +
      choice("quality", "画质", [["low", "流畅"], ["auto", "自适应"], ["high", "高画质"]], quality) +
      choice("camera", "视角", [["third", "第三人称"], ["first", "第一人称"]], input.view.firstPerson ? "first" : "third") +
      choice("bot-labels", "电脑队员名牌", [["show", "显示"], ["hide", "隐藏"]], input.view.hideBotLabels ? "hide" : "show") +
      '</section><section class="setting-group"><h3>' + icon(sound ? "sound" : "mute") + '声音与操作</h3>' +
      choice("sound", "环境与提示音", [["on", "开"], ["off", "关"]], sound ? "on" : "off") +
      '<div class="setting-row"><span>手机触控按键</span><button class="button secondary" data-action="touch-layout">' + icon("grid") + '自定义布局</button></div>' +
      '</section><section class="setting-group hud-looks"><h3>' + icon("target") + '局内按键</h3>' +
      slider("hud-fill", "按键底色", hudLook.fill) + slider("hud-opacity", "按键可见度", hudLook.opacity, 20) +
      '<div class="hud-preview" aria-hidden="true"><span class="hud-sample">' + icon("jump") + '</span><span class="hud-sample">' + icon("enter") + '</span><span class="hud-sample item">◎<small>护盾</small></span></div>' +
      '<p class="setting-note">0% 底色就是完全透明。设置自动保存在这台设备上。</p></section></div>',
    "settings",
  );
  const apply = {
    quality: (v) => { quality = v; save("quality", v); world?.setQuality(v); },
    camera: (v) => { input.view.firstPerson = v === "first"; save("camera", v); },
    "bot-labels": (v) => { input.view.hideBotLabels = v === "hide"; save("bot-labels", v); },
    sound: (v) => { if ((v === "on") !== sound) toggleSound(v === "on"); },
  };
  for (const [id, key] of [["hud-fill", "fill"], ["hud-opacity", "opacity"]]) {
    $("#" + id).oninput = (e) => {
      hudLook[key] = Number(e.target.value);
      e.target.nextElementSibling.textContent = hudLook[key] + "%";
      applyHudLook();
      save("hud-" + key, String(hudLook[key]));
    };
  }
  for (const group of body.querySelectorAll(".segmented")) {
    group.onclick = (e) => {
      const b = e.target.closest("button[data-value]");
      if (!b) return;
      for (const o of group.children) o.setAttribute("aria-checked", String(o === b));
      apply[group.dataset.setting](b.dataset.value);
    };
  }
}
function profile() {
  show(
    "生存者代号",
    "PLAYER PROFILE",
    '<div class="portrait"><canvas id="portrait" aria-label="队员实时三维外观，拖动旋转"></canvas><small>拖动旋转</small></div><form id="profile-form"><label class="field">队友看到的名字<input id="nickname" maxlength="12" required autocomplete="nickname"></label><button class="button primary">保存代号</button></form>',
    "profile",
  );
  const portrait = $("#portrait");
  import("./portrait.js")
    .then(({ showPortrait }) => {
      if (portrait.isConnected) releasePortrait = showPortrait(portrait);
    })
    .catch(() => {
      if (portrait.isConnected) portrait.parentElement.hidden = true;
    });
  $("#nickname").value = callSign;
  $("#profile-form").onsubmit = (e) => {
    e.preventDefault();
    setProfile($("#nickname").value);
    hide();
  };
}
function joinForm(code = "", error = "") {
  show(
    "加入房间",
    "JOIN SQUAD",
    '<form id="join-form"><label class="field">输入好友的 6 位房间码<input class="code" id="room-input" required maxlength="6" minlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="房间码"></label><p class="form-error" role="alert"></p><button class="button primary">' +
      icon("enter") +
      "加入房间</button></form>",
    "join",
  );
  $("#room-input").value = code;
  $(".form-error").textContent = error;
  $("#join-form").onsubmit = (e) => {
    e.preventDefault();
    connect("join", $("#room-input").value.trim().toUpperCase());
  };
}
function clearInvitation() {
  const url = new URL(location.href);
  if (url.searchParams.has("room")) {
    url.searchParams.delete("room");
    history.replaceState(null, "", url);
  }
}
async function clipboard(value, done) {
  try {
    if (!navigator.clipboard) throw Error();
    await navigator.clipboard.writeText(value);
    notice(done);
  } catch {
    const holder = document.createElement("textarea");
    holder.value = value;
    holder.style.cssText = "position:fixed;left:-10000px";
    (modal.open ? modal : document.body).append(holder);
    holder.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    holder.remove();
    if (ok) notice(done);
    else window.prompt("请复制以下内容", value);
  }
}
let localAddress = "";
const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(
  location.hostname,
);
if (isLoopback) {
  fetch("/api/lan")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      localAddress = data?.address || "";
    })
    .catch(() => {});
}
function inviteUrl() {
  const link = new URL(
    location.hostname.endsWith(".chatgpt.site")
      ? "https://tideline-coastal-survival.45q6mmm655.workers.dev/"
      : location.href,
  );
  if (isLoopback && localAddress) link.hostname = localAddress;
  link.searchParams.set("room", session.code);
  link.hash = "";
  return link.href;
}
async function showInvite() {
  if (!session) return;
  const code = escapeText(session.code),
    canShare = !isLoopback || localAddress;
  show(
    "邀请队友",
    "SQUAD INVITE",
    '<div id="invitation-code"></div><p>' +
      (canShare
        ? "手机扫描二维码即可带入房间码，再点「加入房间」。"
        : "在同一 Wi-Fi 的手机打开电脑的局域网游戏地址，输入房间码。") +
      '</p><div class="room-code"><small>房间码</small><strong>' +
      code +
      '</strong></div><div class="modal-actions">' +
      (canShare
        ? '<button class="button primary" data-action="copy-invite">' +
          icon("link") +
          "复制邀请链接</button>"
        : "") +
      '<button class="button secondary" data-action="back-room">返回房间</button></div>',
    "invite",
    true,
  );
  if (!canShare) return;
  const link = inviteUrl();
  try {
    const { default: makeQR } = await import("qrcode-generator");
    if (currentDialog !== "invite") return;
    const qr = makeQR(0, "M");
    qr.addData(link);
    qr.make();
    $("#invitation-code").innerHTML = qr.createSvgTag({
      cellSize: 4,
      margin: 16,
      scalable: true,
    });
  } catch {
    notice("可复制邀请链接或发送房间码");
  }
}
// Classic rooms always cycle; a classic game that does not is one map practised on repeat.
const singleMapPractice = (s) => s?.mode === "classic" && s.cycle === false;
function stageIcons(history = [], stage = 0, completed = 0) {
  return Array.from({ length: 7 }, (_, i) => {
    const s = scenarioById[history[i]];
    const description = "第 " + (i + 1) + " 站 · " + (s?.title || "尚未揭晓");
    const css = i < completed ? "done" : i === stage - 1 ? "active" : "";
    return (
      '<span class="' +
      css +
      '" title="' +
      description +
      '" aria-label="' +
      description +
      '">' +
      (s ? icon(s.icon) : "·") +
      "</span>"
    );
  }).join("");
}
// Round pressure for the HUD: a bar that fills toward the final ten seconds.
function pressureMeter(next) {
  const p = Number.isFinite(next.pressure) ? next.pressure : 0;
  const label = next.phase === "impact" ? pressureLabel(p, next.remaining) : next.phase === "warning" ? "预警" : "观察";
  const final = label === "绝境";
  return (
    '<b class="pressure-label' + (final ? " final" : "") + '">' + label + "</b>" +
    '<span class="pressure-bar" role="meter" aria-label="灾害压力" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    Math.round(p * 100) + '"><i style="width:' + (p * 100).toFixed(1) + "%" + '"></i></span>'
  );
}
function cameraPlayer(snapshot = state) {
  const own = snapshot.players.find((p) => p.id === session?.id);
  return (following && own?.spectating && spectator(snapshot)) || own;
}
// Knocked out in a field round, a player stands on the lookout tower beside the field: the
// scene stays the field even when nobody is left on it to follow.
function onTower(snapshot = state) {
  const own = snapshot?.players.find((p) => p.id === session?.id);
  return Boolean(following && overview && own?.spectating && snapshot.mapKind === "field");
}
function localScene(snapshot, player) {
  const space = onTower(snapshot) ? "field" : player?.space || snapshot.mapKind;
  const inHarbor = space === "safe" && snapshot.mapKind === "field";
  const local = inHarbor ? {
    ...snapshot, ...snapshot.safeWorld, seed: snapshot.safeSeed,
    mapKind: "safe", flight:null, cabin:null, hazard: {}, disaster: null, objective: null, collapse: null,
    secondaryDisaster: null, secondaryHazard: null, strain: {}, fractures: [], rubble: [],
  } : snapshot;
  return {
    ...local,
    players: snapshot.players.filter((p) => (p.space || snapshot.mapKind) === space),
    signals: (snapshot.signals || []).filter((s) => s.space === space && s.seed === local.seed),
  };
}
function currentMap(snapshot = state) {
  const player = cameraPlayer(snapshot);
  return player?.space === "safe" && snapshot.mapKind === "field" && !onTower(snapshot)
    ? getMap(snapshot.safeSeed, "safe") : getMap(snapshot.seed, snapshot.flight ? airKind(snapshot.flight) : snapshot.mapKind);
}
function mapSummary() {
  return (
    '<div class="map-key"><strong>' +
    escapeText(currentMap().name) +
    '</strong><span class="map-code">群岛航程 ' +
    state.round +
    "</span></div>"
  );
}
function lobby() {
  hide();
}
function result() {
  const me = state.players.find((p) => p.id === session.id),
    host = session.id === state.hostId;
  show(
    state.completed === 7
      ? me?.alive
        ? "七灾生还"
        : "小队完成轮回"
      : "行动结束",
    "AFTER ACTION REPORT",
    mapSummary(state.seed) +
      '<p><span class="result-stages">' +
      (state.completed || 0) +
      ' / 7</span>　已度过灾害</p><div class="cycle-stage-list">' +
      stageIcons(state.history, state.stage, state.completed) +
      "</div>" +
      (Number.isFinite(state.nextCycleIn)
        ? '<p id="restart-countdown">小队将在 ' +
          Math.ceil(state.nextCycleIn) +
          " 秒后转移至新地图</p>"
        : "") +
      "<p>" +
      state.players.filter((p) => p.alive).length +
      " / " +
      state.players.length +
      " 人生还 · 共登陆 " +
      state.round +
      " 座岛屿</p>" +
      state.players
        .map(
          (p) =>
            '<div class="result-row"><span>' +
            escapeText(p.name) +
            "</span><small>" +
            (p.alive ? "生还" : p.lost ? "已出局" : "倒地") +
            " · 救援 " +
            p.rescues +
            " 次</small></div>",
        )
        .join("") +
      '<div class="modal-actions">' +
      (host
        ? '<button class="button primary" data-action="start">再来一局</button>'
        : "") +
      '<button class="button secondary" data-action="leave">返回大厅</button></div>',
    "result",
    true,
  );
}
function leave() {
  toggleItemBar(false);
  connection++;
  const active = session;
  session = null;
  state = null;
  active?.close();
  cancelAnimationFrame(frame);
  world?.dispose();
  world = null;
  worldSeed = undefined;
  cameraRound = "";
  worldFactory = null;
  following = false;
  spectatorTarget = "";
  frame = 0;
  previous = lastHud = 0;
  $("#game").hidden = true;
  $("#home").hidden = false;
  document.body.classList.remove("playing", "observing");
  hide();
  clearInvitation();
  weatherSound(0);
  previousPhase = renderToken = "";
  lastRevealed = "";
  clearFieldDisplay();
}
function processState(next) {
  if (!session || !next) return;
  state = next;
  const own = next.players.find((p) => p.id === session.id);
  settleItemUse(next, own);
  // Once a knocked-out responder reaches the outpost gallery, cut to the live field.
  const outKey = own?.spectating && own.elimination && next.mapKind === "field" ? next.round + "/" + own.elimination.elapsed : "";
  // Knocked out, everyone starts on the lookout tower; following a player is a choice.
  const towerRound = true;
  if (outKey && outKey !== autoFollowed && (towerRound || spectator(next))) {
    autoFollowed = outKey;
    following = true;
    overview = true;
  }
  // A knocked-out player never sits on the far safe island during a round: they keep watching live.
  if (own?.spectating && next.mapKind === "field" && !following && (towerRound || spectator(next))) {
    following = true;
    overview = towerRound;
  }
  // With the last runner down there is nobody to chase, but the tower still looks on.
  if (next.mapKind !== "field" || !own?.spectating || !(spectator(next) || (overview && towerRound))) following = overview = false;
  const subject = cameraPlayer(next);
  const map = currentMap(next);
  const fractured = map.mapKind === "field" && Boolean(next.collapse);
  const areaKey = map.id + "/" + map.seed;
  const key = areaKey + "/" + fractured;
  const token =
    next.phase +
    "-" +
    next.round +
    "-" +
    next.seed +
    "-" +
    next.stage +
    "-" +
    next.mode +
    "-" +
    next.doubleHazards + "/" + (next.openingField || "") +
    "-" +
    next.hostId +
    "-" +
    next.players.map((p) => p.id).join(",") + "/" + key + "/" + subject?.id + "/" + following;
  if (previousPhase !== next.phase) {
    if (next.phase === "impact" || next.phase === "warning") cue(next.phase);
    previousPhase = next.phase;
  }
  const countdown = $("#restart-countdown");
  if (countdown && next.phase === "result" && Number.isFinite(next.nextCycleIn))
    countdown.textContent =
      "小队将在 " + Math.ceil(next.nextCycleIn) + " 秒后转移至新地图";
  if (token === renderToken) return;
  renderToken = token;
  if (next.phase === "result") {
    result();
    return;
  }
  if (
    currentDialog === "result" ||
    currentDialog === "loading" ||
    (currentDialog === "invite" && next.phase !== "lobby")
  )
    hide();
  if (!world) return;
  if (worldSeed !== key && worldFactory) {
    if (currentDialog === "atlas") hide();
    world.dispose();
    world = worldFactory(canvas, {
      quality,
      seed: map.seed,
      mapKind: map.mapKind,
      flight: map.mapKind==="field" ? next.flight : null,
      fractured,
    });
    worldSeed = key;
    clearFieldDisplay();
  }
  // On the tower the view belongs to the spectator, not to whichever runner is being followed.
  const poseKey = areaKey + "/" + (following && overview ? "tower:" + session?.id : subject?.id);
  if (cameraRound !== poseKey) {
    const me = subject;
    const goal = map.lookAt || map.LIGHTHOUSE || { x: 0, z: 0 };
    if (me) input.view.yaw = Math.atan2(me.x - goal.x, me.z - goal.z);
    input.view.pitch = -0.06;
    if (me && map.mapKind === "safe" && next.mapKind === "field") {
      Object.assign(input.view, offshoreDirection(map.seed, map.mapKind, me.x, me.z, me.y));
    }
    if (following && me) input.view.yaw = (me.yaw || 0) + Math.PI;
    // On the lookout tower the view turns in the safe island's frame: start it facing the field.
    if (following && overview) {
      input.view.yaw = getMap(next.safeSeed ?? next.seed, "safe").lookout?.yaw ?? input.view.yaw;
      input.view.pitch = -0.2;
    }
    input.view.overview = following && overview;
    arrivalTime = performance.now();
    guidedCamera = null;
    cameraRound = poseKey;
    input.reset();
    if (!input.view.reducedMotion)
      canvas.animate([{ opacity: 0.38 }, { opacity: 1 }], {
        duration: 650,
        easing: "ease-out",
      });
  }
  if (map.mapKind === "field" && next.phase === "warning" && next.disaster && lastRevealed !== next.seed) {
    lastRevealed = next.seed;
    announceDisaster(next);
  }
  // A single-map practice repeats one island: no seven-station track.
  $("#cycle-track").hidden = map.mapKind === "safe" || singleMapPractice(next);
  $("#cycle-track").classList.toggle("pressure-track", Boolean(next.cycle));
  $("#cycle-track").innerHTML = next.cycle ? pressureMeter(next) : stageIcons(
    next.history,
    next.stage,
    next.completed,
  );
  $("#map-caption").textContent = (map.mapKind === "field" && !next.flight ? moodFor(map.seed).name + " · " : "") + (next.flight === "subway-car" ? "地铁车厢" : map.name);
  $(".radar").setAttribute("aria-label", "展开" + map.name + "地图");
  $("#map").setAttribute("aria-label", map.name + "小地图");
  $("#interaction-hint").textContent = map.id === "cabin" ? "抓住／松开扶手" : "开关门";
  // Courses have no doors: drop the E hint there.
  for (const el of [$("#interaction-hint"), $("#interaction-hint").previousElementSibling]) el.hidden = Boolean(map.course);
  $("#dock-panel").hidden = next.phase !== "lobby";
  if (next.phase === "lobby") {
    const host = session.id === next.hostId;
    // A host who picked a map in the room setup sees it named here.
    const first = next.openingField ? String(next.openingField).replace(/^standard:/, "") : null;
    const firstName = first && (mapById[first]?.title || first) +
      (Object.hasOwn(practiceFields, first) && !String(next.openingField).startsWith("standard:") ? "（演练）" : "");
    $("#dock-mode-description").textContent =
      next.mode !== "classic"
        ? "连续穿越七岛，可以靠近队友救援。"
        : firstName ? "第一回合：" + firstName + "，之后每回合随机。" : "每回合随机一种灾害，越到最后越凶。";

    $("#dock-roster").textContent = !session.code
      ? (session.botCount ? "1 名玩家 · " + session.botCount + " 名电脑队友" : "单人练习")
      : (host ? "房主" : "等待房主出发") +
        " · 小队 " +
        next.players.length +
        "/" + (next.capacity || (next.mode === "classic" ? 12 : 4));
    $("#dock-start").hidden = !host || Boolean(next.publicMatch);
    // The host (solo or a private room) picks how many bots come along.
    const botCount = next.players.filter((p) => p.isBot).length;
    $("#dock-bots").hidden = !host || Boolean(next.publicMatch);
    if (!$("#dock-bots").hidden && $("#dock-bots").dataset.count !== String(botCount)) {
      $("#dock-bots").dataset.count = String(botCount);
      $("#dock-bots").innerHTML = stepperHtml(botCount, "room");
    }
    $("#dock-invite").hidden = !session.code;
    $("#dock-code").hidden = !session.code;
    $("#dock-code").textContent = session.code
      ? "房间码  " + session.code + "  ⧉"
      : "";
  }
  $("#island-outcome").hidden = next.phase !== "intermission";
  if (next.phase === "intermission" && next.lastOutcome)
    showIslandOutcome(next);
  $("#game").hidden = false;
  $("#home").hidden = true;
  document.body.classList.add("playing");
  world.resize();
  if (!frame) {
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }
}
async function connect(mode, code = "", practice = null, practiceForm = "variant") {
  if (read("sound", "on") === "on" && !sound) void toggleSound(true);
  hide();
  const ticket = ++connection;
  show(
    mode === "solo" ? "准备演练" : "正在连接房间",
    "CONNECTING",
    '<p>正在准备海岛场景…</p><div class="modal-actions"><button class="button secondary" data-action="leave">取消</button></div>',
    "loading",
    true,
  );
  let opened;
  try {
    const modulePromise = sceneModule();
    const [active, module] = await Promise.all([
      openSession({
        mode,
        code,
        name: callSign,
        practice,
        practiceForm,
        botCount: mode==="solo" ? savedBots() : 0,
        loadout: currentLoadout(),

        onState: (next) => {
          if (ticket === connection) processState(next);
        },
        onClose: (message) => {
          if (ticket === connection) {
            leave();
            joinForm(code || opened?.code || "", message);
          }
        },
      }).then((a) => {
        opened = a;
        if (ticket !== connection) a.close();
        return a;
      }),
      modulePromise,
    ]);
    if (ticket !== connection) {
      active.close();
      return;
    }
    session = active;
    itemUsesSeen = null;
    toggleItemBar(false);
    state = active.state;
    if (mode==="create" && practice) active.setOpeningField(practice);
    input.view.selfId = active.id;
    input.view.yaw = 0.22;
    input.view.pitch = -0.08;
    $("#game").hidden = false;
    worldFactory = module.createWorld;
    offshoreDirection = module.lookToOtherIsland;
    const initial = currentMap(state);
    const fractured = initial.mapKind === "field" && Boolean(state.collapse);
    worldSeed = initial.id + "/" + initial.seed + "/" + fractured;
    world = worldFactory(canvas, {
      quality,
      seed: initial.seed,
      mapKind: initial.mapKind,
      flight: initial.mapKind==="field" ? state.flight : null,
      fractured,
    });
    $("#game").hidden = true;
    frame = 0;
    renderToken = previousPhase = "";

    processState(active.state);
    clearInvitation();
  } catch (e) {
    opened?.close();
    if (ticket !== connection) return;
    const reason = /webgl|context|renderer/i.test(e.message)
      ? "设备未能启动 WebGL 2，请开启浏览器硬件加速，或换用支持 WebGL 2 的浏览器。"
      : e.message;
    leave();
    if (mode === "join") joinForm(code, reason);
    else
      show(
        "未能开始行动",
        "CONNECTION STATUS",
        "<p>" +
          escapeText(reason) +
          '</p><button class="button primary" data-action="dismiss">返回大厅</button>',
        "error",
      );
  }
}
let currentThreat = null,
  spectatorTarget = "";
let lastRevealed = "",
  activeDoor = null,
  lastHp = null,
  revealTimer = 0,
  damageTimer = 0,
  lastScanSound = null;
function clearFieldDisplay() {
  clearTimeout(revealTimer);
  clearTimeout(damageTimer);
  $("#arrival-panel").hidden =
    $("#reveal-banner").hidden =
    $("#damage-readout").hidden =
      true;
  $("#door-action").hidden = $("#dock-panel").hidden = true;
  $("#damage-vignette").style.opacity = "0";
  activeDoor = lastHp = lastScanSound = null;
  $("#island-outcome").hidden = $("#spectate-panel").hidden = true;
  currentThreat = null;
  $("#threat-bearing").hidden = true;
  $("#crew-signal").hidden = true;
  $("#hazard-lens").style.opacity = "0";
}
// Once per round and stage: a banner and a tone for the deck's closing crosswind.
let crosswindShown = "";
function crosswindNotice(local, stage, title, kicker) {
  const key = [local.seed, local.round, local.flight, stage].join("/");
  if (crosswindShown === key) return;
  crosswindShown = key;
  showReveal(title, icon("tornado"), kicker);
  cue(stage === "gale" ? "impact" : "scan");
}
function showReveal(title, iconHtml, kicker = "灾情确认") {
  $("#reveal-title").textContent = title;
  $("#reveal-icon").innerHTML = iconHtml;
  $("#reveal-banner small").textContent = kicker;
  const banner = $("#reveal-banner");
  banner.hidden = false;
  if (!input.view.reducedMotion)
    banner.animate(
      [
        { opacity: 0, translate: "0 8px" },
        { opacity: 1, translate: "0 0" },
      ],
      { duration: 280 },
    );
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => (banner.hidden = true), 3400);
}
function announceDisaster(scene) {
  const s = scenarioById[scene.disaster];
  if (!s) return;
  showReveal(
    [hazardTitle(scene.disaster, scene.hazard, scene.collapse), hazardTitle(scene.secondaryDisaster, scene.secondaryHazard)].filter(Boolean).join(" ＋ "),
    icon(s.icon),
  );
}
function updateInteraction(map, me, local) {
  const button = $("#door-action");
  if (isCabinRide(local.flight)) {
    activeDoor=null;
    const held=me.holdPanel!=null;
    button.hidden=!me.alive || (!held && cabinHandleAt(local.cabin,me,local.players)==null);
    const label=held ? "松开扶手" : "抓住扶手";
    button.querySelector("span").textContent=label;
    button.setAttribute("aria-label",label);
    button.dataset.shortLabel=label;
    const glyph=button.querySelector("i");
    if (glyph.dataset.icon!=="grip") {glyph.dataset.icon="grip";glyph.innerHTML=icon("grip");}
    return;
  }
  const glyph=button.querySelector("i");
  if (glyph.dataset.icon!=="enter") {glyph.dataset.icon="enter";glyph.innerHTML=icon("enter");}
  const door = me.alive
    ? map.nearestDoor(me.x, me.z, 2.7, local.destroyed)
    : null;
  activeDoor =
    door && !local.destroyed?.[door.buildingId] && !local.destroyed?.[door.id]
      ? door
      : null;
  button.hidden = !activeDoor;
  if (activeDoor) {
    const label =
      (local.doors?.[door.id] ? "关门" : "开门") +
      (door.label ? " · " + door.label : "");
    button.querySelector("span").textContent = label;
    button.setAttribute("aria-label", label);
    button.dataset.shortLabel = local.doors?.[door.id] ? "关门" : "开门";
  }
}
function interactDoor() {
  if (!following && !modal.open && session && isCabinRide(state?.flight) && !$("#door-action").hidden) {
    const player=cameraPlayer();
    if(player?.space==="field" && player.alive) {
      session.cabinHold(player.holdPanel==null);
      return;
    }
  }
  if (activeDoor && (!following || onTower()) && !modal.open && session && state?.phase !== "result") {
    const doors = onTower() ? state.safeWorld?.doors : localScene(state, cameraPlayer()).doors;
    session.door(activeDoor.id, !doors?.[activeDoor.id]);
  }
}
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyE" && !e.repeat && !$("#door-action").hidden && !modal.open) {
    e.preventDefault();
    interactDoor();
  }
});
function updateDamage(me) {
  if (lastHp !== null && me.hp < lastHp - 0.08) {
    const hurt = lastHp - me.hp;
    $("#damage-vignette").style.opacity = String(
      Math.min(0.76, 0.25 + hurt * 0.025),
    );
    $("#damage-readout").textContent =
      me.hp < 1 ? "队员倒地" : "受伤　" + Math.ceil(me.hp) + " HP";
    $("#damage-readout").hidden = false;
    clearTimeout(damageTimer);
    damageTimer = setTimeout(() => {
      $("#damage-vignette").style.opacity = "0";
      $("#damage-readout").hidden = true;
    }, 780);
  }
  lastHp = me.hp;
}
// Everyone still on the field, live: health, height and status. Click to follow, or view all.
let watchListKey = "", rosterOpen = false;
function renderWatchList(snapshot, current) {
  const field = snapshot.players.filter((p) => p.space === "field" && !p.spectating);
  const rows = field.map((p) => {
    const hp = Math.max(0, Math.round(p.hp));
    const status = !p.alive ? "倒地" : p.grounded === false ? "腾空" : hp < 35 ? "危险" : "坚持中";
    return [p.id, p.name, hp, status, Math.round(p.y)];
  });
  const key = JSON.stringify([rows, current?.id, overview]);
  if (key === watchListKey) return;
  watchListKey = key;
  $("#watch-list").innerHTML = rows.length
    ? rows.map(([id, name, hp, status, y]) =>
        '<button data-action="watch" data-id="' + escapeText(id) + '" aria-pressed="' + (!overview && current?.id === id) + '"><b>' +
        escapeText(name) + '</b><span class="watch-hp"><i style="width:' + hp + '%"></i></span><small>' + status + " · " + y + " m</small></button>").join("")
    : "<small>场上已经没有人了</small>";
}
function spectator(state, direction = 0) {
  const survivors = state.players.filter((p) => p.alive && !p.spectating && p.space !== "safe");
  if (!survivors.length) {
    spectatorTarget = "";
    return null;
  }
  const i = survivors.findIndex((p) => p.id === spectatorTarget);
  const chosen =
    survivors[
      ((i < 0 ? 0 : i) + direction + survivors.length) % survivors.length
    ];
  spectatorTarget = chosen.id;
  return chosen;
}
function showCourseOutcome(next, report) {
  const c = report.course, info = COURSE_INFO[c.id], castle = c.id === CASTLE_ID;
  const mine = report.survivors.includes(session.id), first = report.survivorNames[0];
  $("#outcome-place").textContent = report.sceneName + " · " + info.title + " · 第 " + report.round + " 回合";
  const arena = isArena(c.id), many = report.survivors.length > 1, kind = arenaKind(c.id);
  const lastWords = { [WALL_ID]: ["你穿过了最后的墙！", " 穿墙到最后"], [PLANK_ID]: ["你是最后留在石台上的人！", " 留在了石台上"],
    [COLOR_ID]: ["你是最后站对颜色的人！", " 站到了最后"], [HEX_ID]: ["你是最后一个还在冰上的人！", " 留在了冰上"] }[c.id] ?? ["你坚持到了最后！", " 坚持到了最后"];
  $("#outcome-title").textContent = kind === "score"
    ? (mine ? (many ? "你和对手并列第一！" : "你占领了山头！") : first ? first + (many ? " 等人并列第一" : " 占领了山头") : "这回合没人得分")
    : kind === "tag"
    ? (c.verdict === "sharks" ? (mine ? "你是鲨鱼，所有人都被你们抓到了！" : "所有人都被抓到了，鲨鱼获胜")
      : mine ? "你躲过了鲨鱼！" : first + (many ? " 等 " + report.survivors.length + " 人" : "") + " 躲过了鲨鱼")
    : arena
    ? (mine ? (many ? "你和 " + (report.survivors.length - 1) + " 名队友坚持到了最后！" : lastWords[0])
      : first ? first + (many ? " 等 " + report.survivors.length + " 人" : "") + lastWords[1] : "没人坚持到最后")
    : castle
    ? (c.verdict === "runners"
      ? (mine ? "你闯过了古堡！下回合由你操控" : first + " 闯到了王座")
      : (c.wardenId === session.id ? "你守住了古堡！" : (c.wardenName || "古堡机关") + " 守住了古堡"))
    : (first ? (mine ? "冲线第一！" : first + " 夺得第一") : "这回合没人冲线");
  const time = (r) => kind === "score" ? r.progress + " 分"
    : kind === "tag" ? (r.shark ? "最初的鲨鱼" : r.progress == null ? "没被抓到" : "第 " + r.progress + " 秒被抓")
    : arena
    ? (c.id === WALL_ID ? (r.out ? "穿过 " + r.progress + " 面墙后落水" : "穿过 " + r.progress + " 面墙 · 站到最后") : (r.out ? "坚持 " + r.progress + " s" : c.id === PLANK_ID ? "留在台上" : "坚持到最后"))
    : r.time != null ? r.time.toFixed(1) + " s" : r.out ? "出局 · " + r.progress + " m" : "检查点 " + r.cp + " · " + r.progress + " m";
  const members = $("#outcome-members");
  members.classList.add("course-ranking");
  // The top three and your own line: the board stays small and out of the way.
  const shown = c.ranking.filter((r, i) => i < 3 || r.id === session.id);
  members.textContent = shown.map((r) => r.place + ". " + r.name + "　" + time(r) + (r.falls && !arena ? "　落水/倒下 " + r.falls : "")).join("\n") +
    (castle ? "\n操控者 · " + (c.wardenName || "古堡机关") + "　布下 " + c.traps + " 个机关" : "");
  const outcomeKey = [session.id, next.safeSeed ?? next.seed, report.round, c.id].join("/");
  const entered = c.ranking.some((r) => r.id === session.id) || c.wardenId === session.id;
  const points = entered ? (mine ? 25 : 8) : 0;
  const wallet = loadWallet();
  creditRound(wallet, outcomeKey, points);
  saveWallet(wallet);
  $("#outcome-points").textContent = points ? "+" + points + " 积分　·　共 " + wallet.points : "";
}
function showIslandOutcome(next) {
  const report = next.lastOutcome;
  $("#outcome-members").classList.remove("course-ranking");
  if (report.course) return showCourseOutcome(next, report);
  $("#outcome-place").textContent =
    report.sceneName +
    " · " +
    (report.challenge === FAULT_COLLAPSE ? "地块塌陷挑战" : scenarioById[report.disaster]?.title || "行动结束") +
    (report.secondaryDisaster
      ? " ＋ " + scenarioById[report.secondaryDisaster].title
      : "");
  const names = report.survivorNames || [],
    mine = report.survivors.includes(session.id);
  const lastOne = names.length === 1 && report.total > 1;
  $("#outcome-title").textContent = mine
    ? (lastOne ? "最后一人生还" : isFlightChallenge(report.disaster) ? "飞行挑战生还" : "本回合生还")
    : names.length
      ? (lastOne ? names[0] + " 撑到了最后" : "小队已撤离")
      : "本回合没有赢家";
  $("#outcome-members").textContent = names.length
    ? "生还者　" + (names.length > 4 ? names.slice(0, 4).join("、") + " 等 " + names.length + " 人" : names.join("、"))
    : "全员出局，下一回合会更难";
  const outcomeKey = [session.id, next.safeSeed ?? next.seed, report.round].join("/");
  if (mine && read("last-win", "") !== outcomeKey) {
    save("last-win", outcomeKey);
    save("career-wins", String((Number(read("career-wins", "0")) || 0) + 1));
  }
  // Points for this round, paid once per round and shown with the outcome.
  if (next.cycle !== false && report.round != null) {
    const out = (report.knockouts || []).find((k) => k.id === session.id);
    const entered = mine || Boolean(out);
    const points = entered ? pointsForRound({ survived: mine, stage: report.stage, survivors: names.length, total: report.total, elapsed: out?.elapsed }) : 0;
    const wallet = loadWallet();
    creditRound(wallet, outcomeKey, points);
    saveWallet(wallet);
    $("#outcome-points").textContent = points ? "+" + points + " 积分　·　共 " + wallet.points : "";
  }
}
function causeText(cause) {
  return (
    {
      collapse: "地块塌陷",
      debris: "碎片撞击",
      fall: "高处坠落",
      collision: "撞击",
      tsunami: "海啸",
      quake: "地震",
      tornado: "龙卷风",
      lightning: "雷击",
      hail: "冰雹",
      landslide: "滚石",
      wildfire: "山火",
      overboard:"跌出机翼",
      flood:"涨潮淹没",
      "cabin-fall":"坠出客舱",
      "course-splash":"落水",
      "course-spikes":"踩中地刺",
      "course-anvil":"被落锤砸中",
      "course-hit":"被机关击倒",
    }[cause] || scenarioById[cause]?.title || "受伤"
  );
}
let rosterSignature = "";
function openRoster() {
  if (!session || !state) return;
  show("房间生还榜", "SURVIVORS", '<div class="crew-summary" id="crew-summary"></div><ol id="crew-roster"></ol><div class="crew-personal" id="crew-personal"></div>', "roster");
  rosterSignature = "";
  paintRoster();
}
function paintRoster() {
  const players = [...state.players].sort((a, b) => (b.wins || 0) - (a.wins || 0) || a.slot - b.slot);
  const summary = state.mapKind === "field"
    ? players.filter((p) => p.alive && !p.spectating).length + " 人在岛上"
    : players.length + " 人已集合";
  const signature = summary + JSON.stringify(players.map((p) => [p.id, p.wins, p.space, p.spectating, p.alive]));
  if (signature === rosterSignature) return;
  rosterSignature = signature;
  $("#crew-summary").textContent = summary + "　/　房间 " + players.length + " 人";
  $("#crew-roster").innerHTML = players.map((p) => {
    const tag =
      p.spectating || p.space === "safe" || state.mapKind === "safe"
        ? "安全岛"
        : p.alive
          ? "灾害岛"
          : p.lost
            ? "已出局"
            : "待救援";
    return '<li><span>' + escapeText(p.name) + (p.id === session.id ? ' <em>你</em>' : '') + '</span><small>' + tag + '</small><b>' + (p.wins || 0) + ' 次生还</b></li>';
  }).join("");
  $("#crew-personal").textContent = "本机累计生还　" + read("career-wins", "0") + " 次";
}
function openSignals() {
  if (!session?.code || following) return;
  show("队伍呼叫", "RADIO", '<div class="signal-choices">' + Object.entries(SIGNALS).map(([kind, label]) =>
    '<button class="button secondary" data-action="send-signal" data-kind="' + kind + '">' + icon(kind === "danger" ? "crosshair" : "flag") + label + '</button>'
  ).join("") + '</div>', "signals");
}
let activeSignal = null;
function updateSignal(local, me) {
  activeSignal = local.signals.at(-1);
  $("#crew-signal").hidden = !activeSignal;
  if (!activeSignal) return;
  const who = local.players.find((p) => p.id === activeSignal.id);
  const distance = Math.round(Math.hypot(me.x-activeSignal.x, me.z-activeSignal.z));
  $("#crew-signal span").textContent = (who?.id === session.id ? "你" : who?.name || "队友") +
    " · " + SIGNALS[activeSignal.kind] + (distance > 2 ? "　" + distance + " m" : "");
}
function updateHUD() {
  const own = state?.players.find((p) => p.id === session?.id);
  if (!own) return;
  // The item key: always there in a round (an empty one opens the quick bar), lit while the
  // carried item can fire, dimmed through its cooldown or outside the impact.
  const inRound = !document.body.classList.contains("warden");
  const stock = own.item ? own.itemStock || 0 : 0;
  const itemDef = stock ? itemById[own.item] : null;
  const live = own.alive && own.space === "field" && (state.phase === "impact" || state.phase === "warning");
  const usable = Boolean(itemDef) && live && !(own.itemCd > 0);
  // On the last stand Q (or the button) shoves instead.
  const shove = shoves(state.course?.id) && state.course.runners?.[own.id] && !state.course.runners[own.id].out &&
    own.space === "field" && state.phase === "impact";
  const key = $("#use-item");
  key.hidden = !inRound;
  $("#item-swap").hidden = !inRound || shove;
  key.classList.toggle("empty", !itemDef && !shove);
  key.classList.toggle("idle", !shove && Boolean(itemDef) && !usable);
  key.dataset.cooldown = !shove && itemDef && own.itemCd > 0 ? Math.ceil(own.itemCd) : "";
  key.style.setProperty("--cd", !shove && own.itemCd > 0 ? own.itemCd / ITEM_COOLDOWN : 0);
  $("#use-item .use-icon").textContent = shove ? "✋" : itemDef?.icon || "＋";
  $("#use-item .use-name").textContent = shove ? "推人" : itemDef?.name || "道具";
  $("#use-item .use-count").textContent = !shove && stock ? "×" + stock : "";
  key.setAttribute("aria-label", shove ? "推人" : itemDef ? "使用道具：" + itemDef.name + "，剩 " + stock + " 个" : "选道具");
  $("#item-hint").hidden = !usable && !shove;
  $("#item-hint > span").textContent = shove ? "推人" : itemDef ? "使用" + itemDef.name : "";
  const waiting = own.spectating && state.mapKind === "field";
  const watching = waiting && following;
  // Knocked out, there is nothing to use an item on.
  if (waiting) { key.hidden = true; $("#item-swap").hidden = true; $("#item-hint").hidden = true; }
  const me = cameraPlayer();
  const local = localScene(state, me);
  const fromTower = local.mapKind === "safe" && state.mapKind === "field";
  $("#spectate-panel").hidden = !waiting;
  document.body.classList.toggle("observing", watching);
  // On the tower the stick and jump stay: a spectator walks it.
  document.body.classList.toggle("on-tower", watching && overview);
  if (waiting) {
    $("#observer-label").textContent = watching ? (overview ? "瞭望塔" : "跟随") : "安全岛";
    $("#spectate-call").textContent = watching ? (overview ? "" : me.name) : (own.elimination ? causeText(own.elimination.cause) + " · " + own.elimination.elapsed.toFixed(1) + " 秒出局" : "等待下次登岛");
    const field = state.players.filter((p) => p.space === "field" && !p.spectating && p.alive).length;
    $('[data-action="watch-roster"]').textContent = "队友 " + field + (rosterOpen ? " ▴" : " ▾");
    $('[data-action="watch-roster"]').setAttribute("aria-expanded", String(rosterOpen));
    $("#spectate-panel").classList.toggle("roster-open", rosterOpen);
    $('#spectate-panel [data-action="watch-overview"]').hidden = !(watching && !overview);
    $('[data-action="retry-practice"]').hidden = Boolean(session.code) || !own.elimination || Boolean(state.cycle);
    for (const action of ["watch-in", "watch-out"]) document.querySelector('[data-action="' + action + '"]').hidden = !(watching && overview);
    for (const action of ["spectate-prev","spectate-next"]) {
      document.querySelector('[data-action="' + action + '"]').hidden = !watching || overview;
    }
    $('[data-action="look-offshore"]').hidden = watching || Boolean(state.flight);
    $('[data-action="spectate-toggle"]').textContent = watching ? "回安全岛" : isCabinRide(state.flight) ? "跟随舱内队员" : state.flight ? "跟随甲板队员" : "跟随队员";
    $('[data-action="spectate-toggle"]').disabled = !state.players.some((p) => !p.spectating && p.alive);
    $('[data-action="spectate-toggle"]').hidden = true;
    renderWatchList(state, watching ? me : null);
  }
  const map = currentMap(),
    scenario = scenarioById[state.disaster];
  const plan = local.collapse ? visibleGround(map, local) : null;
  const timeToFall = plan ? failureAt(plan, me.x, me.z) - local.collapse.t : Infinity;
  const time = Math.max(0, Math.ceil(state.remaining || 0));
  const phase = state.phase,
    unknown = phase === "unknown",
    ready = phase === "ready",
    dock = phase === "lobby";
  const stopover = phase === "intermission";
  if (stopover) $("#outcome-next").textContent = "下次出发　" + time + " s";
  const labels = {
    unknown: "观察",
    warning: "预警",
    impact: "冲击",
    recovery: "撤离",
    result: "结算",
  };
  $("#hud-phase").textContent =
    fromTower ? "安全岛观景台　/　等待登岛" : dock || ready || stopover
      ? "群岛救援队　/　集合点"
      : (singleMapPractice(state) ? "单图练习　" : "第 " +
        state.stage +
        (state.cycle ? " 回合　" : " / 7 站　")) +
        (labels[phase] || "") +
        "　" +
        Math.floor(time / 60) +
        ":" +
        String(time % 60).padStart(2, "0");
  const titles = [hazardTitle(state.disaster, state.hazard, state.collapse), hazardTitle(state.secondaryDisaster, state.secondaryHazard)].filter(Boolean).join(" ＋ ");
  $("#hud-name").textContent =
    fromTower ? (state.flight ? titles : unknown ? "对岸灾情待确认" : (titles || "对岸灾情")) : dock || ready || stopover
      ? "安全岛"
      : unknown
        ? "灾情待确认"
        : titles || "行动结束";
  const arrival = $("#arrival-panel");
  arrival.hidden = fromTower || !(ready || unknown);
  if (!arrival.hidden) {
    $("#arrival-label").textContent = ready
      ? "小队即将传送"
      : "已登陆 · " + (map.mapKind === "field" && !state.flight ? moodFor(map.seed).name + " · " : "") + map.name;
    $("#arrival-title").textContent = ready ? "准备离港" : "距灾情揭晓";
    $("#arrival-count").textContent = String(time).padStart(2, "0");
    arrival.querySelector(".arrival-track i").style.transform =
      "scaleX(" +
      Math.max(0, Math.min(1, state.remaining / (unknown ? 15 : 4))) +
      ")";
    if (unknown && time <= 3 && time > 0 && time !== lastScanSound) cue("scan");
    lastScanSound = time;
  }
  let objective = "",
    distance = "",
    detail = "",
    urgent = false,
    objectiveIcon = "flag";
  if (fromTower) {
    objective = isCabinRide(state.flight) ? (state.flight==="subway-car" ? "地铁车厢" : "高空客舱") + " · 等待下场" : state.flight ? "飞行甲板 · 等待下场" : "对岸 · " + getMap(state.seed,"field").name;
    detail = (isCabinRide(state.flight) ? "舱内 " : state.flight ? "甲板上 " : "岛上 ") + state.players.filter((p) => p.space === "field" && p.alive).length + " 人　·　本阶段剩余 " + time + " 秒";
  } else if (stopover) {
    objective = "安全岛 · 等待下一次传送";
    detail = "个人累计生还 " + (own.wins || 0) + " 次";
  } else if (dock) {
    if (state.publicMatch) {
      const left = Math.ceil(state.departureIn ?? 9);
      $("#dock-mode-description").textContent =
        "公开小队 · " + left + " 秒后自动出发";
    }
    objective = "可自由探索安全岛";
    detail = "靠近房门可以进入室内";
  } else if (ready) {
    objective = "全队即将前往第一座岛";
  } else if (unknown) {
    objective = "观察附近的道路，留意撤离方向";
  } else if (phase === "recovery") {
    objective = "撤离窗口已开启";
    detail = "等待小队前往下一岛";
  } else if (isCourse(local.flight) && local.course && (phase === "impact" || phase === "warning")) {
    ({ objective, distance, detail, urgent } = courseHud(local, me, time));
    objectiveIcon = COURSE_INFO[local.flight].icon;
  } else if (isCabinRide(local.flight) && local.cabin && (phase==="impact" || phase==="warning")) {
    const cabin=local.cabin;
    const section=cabinSection(me.z);
    const warning=cabin.warnings.find(w=>cabinSection(CABIN_DOORS[w.id].z)===section);
    const opened=(cabin.open||[]).filter(e=>cabin.t>=e.at).length;
    const draught=cabinAirflow(cabin,me.x,me.y,me.z).strength;
    const held=me.holdPanel!=null;
    objectiveIcon="cabin";
    // Every ride: a grip lasts five seconds, then a three-second rest.
    const gripLeft = held ? Math.max(0, GRIP_SECONDS - (me.gripTime || 0)) : null;
    const wind=draught<2 ? "无风" : draught<6 ? "微风" : draught<14 ? "强风" : "狂风";
    // The subway shares the mechanic; only the words change.
    const sub=cabin.kind==="subway", door=sub ? "车门" : "舱门", part=sub ? "车厢段" : "舱段", wall=sub ? "隔断" : "隔板";
    detail=door + " " + opened + "/" + CABIN_DOORS.length + " 已开　脚下" + wind + (held ? (gripLeft != null ? "　握力 " + Math.round(gripLeft/GRIP_SECONDS*100) + "%" : "　已抓稳") : (me.gripRest > 0 ? "　手滑了，" + me.gripRest.toFixed(1) + " s 后再抓" : me.gripTime > 0.05 ? "　握力恢复中 " + Math.round((1 - me.gripTime/GRIP_SECONDS)*100) + "%" : "　双手自由"));
    if (phase==="impact" && local.remaining<=RUSH_SECONDS && local.remaining>0) {
      objective="最后冲刺！地板在一块块掉空，闪红的那块别站；行李柜和餐车乱飞，会把人撞向"+door+"——紧贴"+wall+"，看准再躲";
      distance=local.remaining.toFixed(1)+" s";
      urgent=true;
    } else if (warning) {
      objective="这一段的"+door+"即将爆开，穿过"+wall+"中间的过道到别的"+part;
      distance=Math.max(0,warning.fall-cabin.t).toFixed(1)+" s";
      urgent=true;
    } else if (draught>=6 && !held) {
      objective="气流在把你吸向"+door+"！抓住黄色扶手，或躲到"+wall+"背后的靠窗位置";
      urgent=true;
    } else if (phase==="warning") {
      objective=door+"会依次爆开：记住"+wall+"背后靠窗的黄色扶手，那里没有气流";
    } else {
      objective=cabin.warnings.length ? "红灯"+door+"正在告警，远离那一段" : opened ? "留在没有气流的地方，抓稳黄色扶手" : "迎着颠簸稳住，留意滚动行李";
    }
  } else if (local.flight && scenario && (phase==="impact" || phase==="warning")) {
    const deck = flightFrame(local.flight,local.seed,phase==="impact"?flightTime(local,local.elapsed):-1);
    objective=deck.cue || scenario.action;
    detail=phase==="warning" ? "甲板启动倒计时　"+time+" s" : scenario.action;
    // The rotation's closing crosswind, on any deck without its own wind: warn ahead, then steer.
    const gale = !deck.wind && deckCrosswind(local, local.elapsed, local.remaining);
    const galeAhead = !deck.wind && crosswindAhead(local, local.elapsed, local.remaining);
    if (gale) {
      detail = objective;
      objective = gale.turnIn < 1.2
        ? "风向马上转往" + windSide(gale.next.dx, gale.next.dz) + "，提前往" + windSide(-gale.next.dx, -gale.next.dz) + "一侧压"
        : "横风正把人吹向" + windSide(gale.dx, gale.dz) + "！往" + windSide(-gale.dx, -gale.dz) + "顶风走，别靠近边缘";
      distance = gale.turnIn.toFixed(1) + " s";
      urgent = true;
      crosswindNotice(local, "gale", "全甲板横风", "横风来袭");
    } else if (galeAhead) {
      detail = objective;
      objective = "横风即将吹向" + windSide(galeAhead.dx, galeAhead.dz) + "：先回机身中线，往" + windSide(-galeAhead.dx, -galeAhead.dz) + "一侧靠";
      distance = galeAhead.in.toFixed(1) + " s";
      urgent = true;
      crosswindNotice(local, "ahead", "最后 10 秒起横风", "横风预警");
    }
    if(detail===objective) detail="";
    if (phase==="impact" && me.hitAt!=null && local.elapsed-me.hitAt<.7) {
      objective="被击飞！空中转向，寻找机翼落点"; distance=""; urgent=true;
    }
    objectiveIcon=scenario.icon;
  } else if (scenario && (phase === "impact" || phase === "warning")) {
    const primary = hazardAdvice(local.disaster, local.hazard, me, map, local, timeToFall);
    const secondary = local.secondaryDisaster && hazardAdvice(local.secondaryDisaster, local.secondaryHazard, me, map, local);
    const showSecondary = secondary?.urgent && !primary.urgent;
    const advice = showSecondary ? secondary : primary;
    objective = advice.text;
    distance = advice.countdown;
    urgent = advice.urgent;
    objectiveIcon = showSecondary ? scenarioById[local.secondaryDisaster].icon : scenario.icon;
    detail = [primary.reading, secondary?.reading].filter(Boolean).join("　/　");
    // The island itself giving way outranks the storm's advice.
    const hole = (local.sinkholes ?? []).find((s) => Math.hypot(me.x - s.x, me.z - s.z) < s.r + 1.2);
    const rise = phase === "impact" ? local.hazard?.seaRise || 0 : 0;
    if (hole) {
      objective = local.elapsed < hole.at ? "脚下正在开裂，马上离开发光的圈" : "前方是塌坑，绕开它";
      distance = local.elapsed < hole.at ? Math.max(0, hole.at - local.elapsed).toFixed(1) + " s" : "";
      urgent = true;
    } else if (rise > 0 && me.y < rise + 1.2) {
      objective = me.y < rise - 0.6 ? "你在深水里，会被耗尽体力，快上高处" : "海水正在上涨，往高处或楼上走";
      distance = "水位 " + rise.toFixed(1) + " m";
      urgent = me.y < rise - 0.6;
    }
  }
  const marker = $("#objective-icon");
  if (marker.dataset.icon !== objectiveIcon) {
    marker.dataset.icon = objectiveIcon;
    marker.innerHTML = icon(objectiveIcon);
  }
  $(".objective").classList.toggle("urgent", urgent);
  $("#objective-text").textContent = objective;
  $(".objective").hidden = !objective;
  $("#objective-distance").textContent = distance;
  $("#telemetry").textContent = detail;
  $("#telemetry").hidden = !detail;
  if (watching && overview) {
    // On the tower a spectator walks the safe island's landmark: its doors open as anywhere else.
    const safe = { ...state.safeWorld, mapKind: "safe", flight: null };
    updateInteraction(getMap(state.safeSeed, "safe"), own, safe);
    lastHp = null;
  } else if (watching) {
    activeDoor = null;
    $("#door-action").hidden = true;
    lastHp = null;
  } else {
    updateInteraction(map, me, local);
    updateDamage(me);
  }
  currentThreat = !fromTower && me.alive ? nearbyThreat(state, me) : null;
  if (!fromTower && !currentThreat && me.alive && state.secondaryDisaster)
    currentThreat = nearbyThreat(
      {
        ...state,
        disaster: state.secondaryDisaster,
        hazard: state.secondaryHazard,
      },
      me,
    );
  const threat = $("#threat-bearing");
  threat.hidden = !currentThreat;
  if (currentThreat) {
    threat.querySelector("span").textContent =
      currentThreat.label +
      " · " +
      relativeBearing(me, currentThreat, input.view.yaw) +
      (Number.isFinite(currentThreat.distance)
        ? " " + currentThreat.distance + " m"
        : "");
    threat.setAttribute("aria-label", "转向" + currentThreat.label);
  }
  const deg =
    ((Math.round((-input.view.yaw * 180) / Math.PI) % 360) + 360) % 360;
  $("#compass-degrees").textContent = String(deg).padStart(3, "0") + "°";
  $("#compass-cardinal").textContent = [
    "N",
    "NE",
    "E",
    "SE",
    "S",
    "SW",
    "W",
    "NW",
  ][Math.round(deg / 45) % 8];
    // On the tower the box shows yourself; only a followed player's health is borrowed.
  const tagged = watching && !overview ? me : own;
  $("#player-call").textContent = tagged === me && watching ? "观战 · " + me.name : own.name;
  $("#hp-number").textContent = Math.round(tagged.hp);
  $("#hp-bar").style.width = tagged.hp + "%";
  const nearby = local.players.find(
    (p) =>
      p.id !== me.id &&
      !p.alive &&
      !p.lost &&
      Math.hypot(p.x - me.x, p.z - me.z) < 3,
  );
  $("#down-msg").hidden = state.mode === "classic" || (me.alive && !nearby);
  $("#down-msg").textContent = me.lost
    ? "已出局 · 等待下一岛"
    : me.revive
      ? "队友救援中 " + Math.round(me.revive * 100) + "%"
      : "已倒地 · 等待队友靠近救援";
  if (me.alive && nearby)
    $("#down-msg").textContent =
      "留在 " +
      nearby.name +
      " 身边救援 " +
      Math.round(nearby.revive * 100) +
      "%";
  $("#crew-count").textContent = state.players.length;
  $("#signal-open").hidden = !session.code || watching || !own.alive;
  $("#squad-list").textContent =
    state.players.length > 1
      ? (state.mapKind === "field" ? "岛上 " : "集合 ") +
        state.players.filter((p) => p.alive && !p.spectating).length +
        "/" +
        state.players.length +
        "　" +
        (session.rtt || 0) +
        " ms"
      : "";
  updateSignal(local, me);
  if (isCourse(local.flight)) courseEvents(local);
  courseToolPanel(local, me);
  if (currentDialog === "roster") paintRoster();
  drawMap(local, me.id, input.view.yaw);
  if (currentDialog === "atlas" && drawAtlas) {
    drawAtlas(local, me.id, input.view.yaw);
    updateMapLegend(local, watching);
  }
  if(isCabinRide(local.flight)) cabinSound(local,me,input.view.yaw,!watching && !input.view.reducedMotion);
  if(local.flight) deckSound(local,me,!watching && !input.view.reducedMotion);
  weatherSound(isCabinRide(local.flight) && local.cabin ? Math.min(1,Math.abs(cabinPose(local.seed,local.cabin.t,local.cabin.kind).ax)/12 + (local.cabin.open||[]).length*.08) : local.flight && phase==="impact" ? ((flightFrame(local.flight,local.seed,flightTime(local,local.elapsed)).wind ?? deckCrosswind(local,local.elapsed,local.remaining))?.acceleration || 0)/16 : fromTower ? 0 : state.hazard.intensity);
  coastalSound(local, me, map, input.view.yaw, $("#hazard-lens"), !input.view.reducedMotion);
  if (plan)
    groundSound(
      local,
      me,
      plan,
      input.view.yaw,
      !following && !input.view.reducedMotion,
    );
  if (!fromTower) structuralSound(state, me, input.view.yaw, !following && !input.view.reducedMotion);
  if (!fromTower) impactSound(state, me, map, input.view.yaw);
  if (!fromTower && state.secondaryDisaster)
    impactSound(
      {
        ...state,
        disaster: state.secondaryDisaster,
        hazard: state.secondaryHazard,
      },
      me,
      map,
      input.view.yaw,
    );
}
// ---- Obstacle courses: HUD lines, event banners and the warden's tools ----
function courseRank(c, id, players) {
  const key = (p) => { const r = c.runners[p.id]; return r.finishedAt != null ? -1e6 + r.finishedAt : r.out ? 1e6 - (5 - r.best) : r.best; };
  const field = players.filter((p) => c.runners?.[p.id]);
  const mine = field.find((p) => p.id === id);
  return mine ? 1 + field.filter((p) => key(p) < key(mine)).length : 0;
}
function courseHud(local, me, time) {
  const c = local.course, L = courseLayout(c.id), rec = c.runners?.[me.id], castle = c.id === CASTLE_ID;
  const wardenName = c.warden ? local.players.find((p) => p.id === c.warden)?.name || "操控者" : "古堡机关";
  let objective = "", distance = "", detail = "", urgent = false;
  if (c.warden === me.id) {
    const kind = trapById[courseTools.kind];
    objective = local.phase === "warning"
      ? "布置阶段：选好机关，点击地面放置。挑战者还被关在城门后"
      : "看准挑战者的位置，点击机关触发（每次 " + FIRE_COST + " 能量，龙焰 " + trapById.dragon.fire + "）";
    distance = local.phase === "warning" ? time + " s" : "";
    detail = "当前：" + (kind ? kind.name + "（" + kind.cost + " 能量）" : "未选机关") + "　机关 " + c.traps.length + "/" + MAX_TRAPS + (matchMedia("(pointer:coarse)").matches ? "" : "　WASD 平移视角 · 拖动旋转 · 滚轮缩放");
    if (c.notice && c.t - c.notice.t < 1.6) { objective = c.notice.text; urgent = true; }
    return { objective, distance, detail, urgent };
  }
  if (!rec) return { objective: "", distance: "", detail: "", urgent: false };
  if (isArena(c.id)) return arenaHud(local, me, rec, time);
  const rank = courseRank(c, me.id, local.players), total = Object.keys(c.runners).length;
  const lives = castle ? "　生命 " + "♥".repeat(Math.max(0, rec.lives)) + "♡".repeat(Math.max(0, 3 - rec.lives)) : "";
  detail = "检查点 " + rec.cp + "/" + L.checkpoints.length + "　第 " + rank + "/" + total + " 名" + lives + (castle ? "　操控者 · " + wardenName : "");
  if (local.phase === "warning") {
    objective = castle ? wardenName + " 正在布置机关，城门打开后冲向王座" : "准备起跑！第一个冲过终点线获胜";
    distance = time + " s";
    urgent = time <= 3;
  } else if (rec.finishedAt != null) {
    objective = "已冲线！第 " + rec.place + " 名 · 用时 " + rec.finishedAt.toFixed(1) + " 秒";
  } else {
    objective = courseHint(L, me.z);
    distance = Math.max(0, Math.round(me.z - L.finishZ)) + " m";
    const frame = courseFrame(c.id, c, c.t);
    const flash = frame?.warnings?.some((w) => w.style !== "mint" && w.level > 0.9 && w.z < me.z + 2 && w.z > me.z - 9 && Math.abs(w.x - me.x) < w.w / 2 + 2);
    if (castle && flash) { objective = "前方机关在闪光！马上要触发，停一下或冲过去"; urgent = true; }
    if (me.hitAt != null && local.elapsed - me.hitAt < 0.7) { objective = "被机关击中！稳住落点"; urgent = true; }
    if (!castle && c.firstFinish != null) {
      const left = Math.max(0, 25 - (local.elapsed - c.firstFinish));
      objective = "已经有人冲线！" + Math.ceil(left) + " 秒内冲过终点";
      urgent = true;
    }
  }
  return { objective, distance, detail, urgent };
}
// The wall coming at a player (or the next to rise), with its distance in seconds.
function comingWall(c, me) {
  for (const w of c.plan?.waves ?? []) {
    const z = wallAt(w, c.t);
    if (z == null ? w.at > c.t : z + WALL_DEPTH / 2 < me.z + 0.3)
      return { w, eta: z == null ? (w.at - c.t) + (me.z + 36) / w.speed : (me.z - 0.36 - z - WALL_DEPTH / 2) / w.speed };
  }
  return null;
}
function arenaHud(local, me, rec, time) {
  const c = local.course;
  if (c.id === COLOR_ID || c.id === HEX_ID || c.id === HILL_ID || c.id === TAG_ID) return moreHud(local, me, rec, time);
  const wall = c.id === WALL_ID;
  const recs = Object.values(c.runners), standing = recs.filter((r) => !r.out).length;
  let objective = "", distance = "", urgent = false;
  let detail = (wall ? "已穿过 " + (c.wave || 0) + "/" + WAVES + " 面墙　" : "") + "存活 " + standing + "/" + recs.length;
  if (rec.out) return { objective: "你掉进海里出局了，观战中", distance: "", detail, urgent: false };
  if (local.phase === "warning") {
    objective = wall ? "墙马上就来：绿框是门洞，站进去；橙框是窗洞，墙到面前时起跳" : "闪红的石台会沉，闪黄的木桥会缩回：过桥换台，桥上往桥根跑";
    return { objective, distance: time + " s", detail, urgent: time <= 3 };
  }
  if (wall) {
    const next = comingWall(c, me);
    if (next) {
      const doors = next.w.holes.filter((h) => h.kind === "door").length, windows = next.w.holes.length - doors;
      const fit = next.w.holes.find((h) => Math.abs(me.x - h.x) < h.w / 2 - 0.36);
      objective = "第 " + next.w.n + " 面墙：" + [doors ? doors + " 个门洞" : "", windows ? windows + " 个窗洞（要跳）" : ""].filter(Boolean).join("、");
      distance = Math.max(0, next.eta).toFixed(1) + " s";
      if (next.eta < 2.2) {
        urgent = true;
        objective = !fit ? "快！对准一个洞" : fit.kind === "window" ? (next.eta < 0.6 ? "跳！" : "窗洞：墙到面前时起跳") : "站在门洞里别动，别跳";
      }
    } else objective = "最后一面墙已经过去了，坚持住！";
    if (me.wallAt != null && local.elapsed - me.wallAt < 0.4) { objective = "被墙推着走！快找洞"; urgent = true; }
  } else {
    // Plank bridges: what is under me, and what it is about to do.
    const L = courseLayout(PLANK_ID), H = PAD_SIZE / 2, t = c.t;
    const pad = L.pads.find((q) => Math.abs(me.x - q.x) <= H && Math.abs(me.z - q.z) <= H);
    const plank = pad ? null : L.planks.find((k) => k.axis === "x"
      ? Math.abs(me.z - k.at) <= 0.6 && me.x >= k.from && me.x <= k.to : Math.abs(me.x - k.at) <= 0.6 && me.z >= k.from && me.z <= k.to);
    const alive = L.pads.filter((q) => !padState(c.plan, q.i, t).gone).length;
    detail += "　石台 " + alive + "/9";
    const sh = c.plan?.shrink;
    objective = "站在石台上，看到闪红就过桥换台";
    if (pad) {
      const st = padState(c.plan, pad.i, t);
      if (st.warn > 0) { objective = "脚下的石台要沉了！快过桥"; distance = Math.max(0, st.at - t).toFixed(1) + " s"; urgent = true; }
      else if (pad.i === 4 && sh && t > sh.from) { objective = "中央石台在缩小，站稳别被挤下去！"; distance = (padHalf(c.plan, 4, t) * 2).toFixed(1) + " m"; urgent = true; }
    } else if (plank) {
      const st = plankState(c.plan, plank.i, t), home = L.pads[c.plan?.anchor?.[plank.i] ?? plank.a];
      if (st.warn > 0 || st.extent < 1) {
        objective = "木桥在缩回！往桥根那座石台跑（桥是往那边收的）";
        distance = Math.round(Math.hypot(home.x - me.x, home.z - me.z)) + " m";
        urgent = true;
      }
      else objective = "走稳，别从桥边掉下去";
    }
    if (sh && t > sh.from - 3 && t < sh.from && !urgent) objective = "决赛：只剩中央石台，它会越缩越小";
  }
  return { objective, distance, detail, urgent };
}
// Color rush, ice layers, king of the hill and shark tag.
function moreHud(local, me, rec, time) {
  const c = local.course, recs = Object.values(c.runners), standing = recs.filter((r) => !r.out).length;
  let objective = "", distance = "", urgent = false, detail = "";
  const warn = local.phase === "warning";
  if (c.id === COLOR_ID || c.id === HEX_ID) {
    detail = "存活 " + standing + "/" + recs.length;
    if (rec.out) return { objective: "你掉下去出局了，观战中", distance: "", detail, urgent: false };
    if (warn) return { objective: c.id === COLOR_ID ? "大屏会喊出一种颜色：倒数结束前站到那种颜色的地块上" : "冰块被踩过不到一秒就碎，开始后要一直移动", distance: time + " s", detail, urgent: time <= 3 };
  }
  if (c.id === COLOR_ID) {
    const b = colorBoard(c.plan, c.t), cell = colorCell(me.x, me.z), on = cell >= 0 ? Number(b?.cells[cell]) : -1;
    detail = (b?.round ? "第 " + b.round + " 轮　" : "") + detail;
    if (!b || b.safe == null) objective = "准备，下一种颜色马上出现";
    else if (b.phase === "show") {
      const color = COLORS[b.safe].name;
      objective = on === b.safe ? "站在" + color + "上，别离开！" : "快！站到" + color + "的地块上";
      distance = b.left.toFixed(1) + " s";
      urgent = on !== b.safe || b.left < 1.2;
    } else if (b.phase === "drop") { objective = "地块正在落下，站稳别动"; urgent = true; }
    else objective = "地块回来了，准备下一轮";
  } else if (c.id === HEX_ID) {
    const L = courseLayout(HEX_ID), layer = L.layers.findIndex((top) => Math.abs(me.y - top) < 0.6);
    const key = hexKey(L, me.x, me.z, me.y), cracking = key && c.cracked?.[key] != null;
    objective = cracking ? "脚下的冰在碎，快走！" : "一直移动，踩没人踩过的冰";
    urgent = Boolean(cracking);
    distance = layer >= 0 ? "第 " + (layer + 1) + " 层" : "";
    detail += "　共 " + L.layers.length + " 层";
  } else if (c.id === HILL_ID) {
    const L = courseLayout(HILL_ID), zone = hillZone(L, c.plan, c.t);
    const ranked = Object.entries(c.runners).sort((a, b) => b[1].score - a[1].score);
    const place = ranked.findIndex(([id]) => id === me.id) + 1;
    detail = "得分 " + Math.floor(rec.score || 0) + "　第 " + place + "/" + ranked.length + " 名　Q 推人" + ((me.shoveReadyAt ?? 0) > local.elapsed ? "（冷却）" : "");
    if (warn) return { objective: "光圈出现后站进去得分；几个人一起站就平分，用 Q 把人推出去", distance: time + " s", detail, urgent: time <= 3 };
    if (!zone) objective = "光圈马上出现";
    else if (inZone(zone, me)) {
      objective = c.hold === me.id ? "你独占光圈，每秒 +1 分！" : "圈里还有别人，分数被平分：用 Q 推出去";
      urgent = c.hold !== me.id;
    } else {
      objective = "去光圈！" + (zone.next ? "（光圈马上要移到虚线圈）" : "");
      distance = Math.round(Math.hypot(zone.x - me.x, zone.z - me.z)) + " m";
    }
    if (zone?.next && zone.left < ZONE_NOTICE_HUD) { distance = zone.left.toFixed(1) + " s 后移动"; }
  } else if (c.id === TAG_ID) {
    const sharks = c.sharks ?? {}, shark = sharks[me.id] != null;
    const free = recs.filter((r) => r.caughtAt == null).length;
    detail = "未被抓 " + free + "/" + recs.length + "　鲨鱼 " + Object.keys(sharks).length;
    if (warn) return { objective: "开局会随机选出一条鲨鱼：被它碰到就变成鲨鱼。坚持到时间结束", distance: time + " s", detail, urgent: time <= 3 };
    const pen = (c.release ?? 0) - c.t;
    if (shark) {
      const prey = local.players.filter((q) => c.runners[q.id] && sharks[q.id] == null && q.space === "field")
        .reduce((m, q) => Math.min(m, Math.hypot(q.x - me.x, q.z - me.z)), Infinity);
      objective = pen > 0 ? "你是鲨鱼！" + Math.ceil(pen) + " 秒后出发" : "你是鲨鱼：去碰其他人，把他们也变成鲨鱼";
      distance = Number.isFinite(prey) ? "最近 " + Math.round(prey) + " m" : "";
      urgent = pen > 0;
    } else {
      const near = local.players.filter((q) => sharks[q.id] != null && q.space === "field")
        .reduce((m, q) => Math.min(m, Math.hypot(q.x - me.x, q.z - me.z)), Infinity);
      objective = near < 5 ? "鲨鱼就在附近，快跑！" : pen > 0 ? "鲨鱼 " + Math.ceil(pen) + " 秒后出发，快散开" : "躲开鲨鱼，坚持到时间结束";
      distance = Number.isFinite(near) ? "鲨鱼 " + Math.round(near) + " m" : "";
      urgent = near < 5;
    }
  }
  return { objective, distance, detail, urgent };
}
const ZONE_NOTICE_HUD = 3.5;
let courseEventSeen = { key: "", n: 0 };
function courseEvents(local) {
  const c = local.course;
  if (!c) return;
  const key = local.seed + "/" + local.round;
  if (courseEventSeen.key !== key) courseEventSeen = { key, n: 0 };
  for (const e of c.events || []) {
    if (e.n <= courseEventSeen.n) continue;
    courseEventSeen.n = e.n;
    const mine = e.id === session.id;
    if (e.kind === "checkpoint" && mine) { showReveal("检查点 " + e.detail, icon("flag"), "进度已保存"); cue("scan"); }
    else if (e.kind === "finish") { showReveal(mine ? "冲线！第 " + e.detail + " 名" : e.name + " 冲线", icon(c.id === CASTLE_ID ? "castle" : "flag"), c.id === CASTLE_ID ? "抵达王座" : "第 " + e.detail + " 名"); cue("scan"); }
    else if (mine && e.kind === "splash") { showReveal("落水", icon("wave"), c.id === CASTLE_ID ? "失去一条命" : "从检查点重来"); cue("impact"); }
    else if (mine && e.kind === "hit") { showReveal(e.detail === "spikes" ? "踩中地刺" : e.detail === "anvil" ? "被落锤砸中" : "被机关击倒", icon("quake"), "失去一条命"); cue("impact"); }
    else if (e.kind === "pusher") { showReveal("大推板来了！", icon("castle"), c.warden === session.id ? "从王座一路推回城门" : "王座那头的巨板会把所有人推回起点"); cue("impact"); }
    else if (e.kind === "pushed" && mine) { showReveal("被大推板推回起点", icon("castle"), "检查点清零，重新冲"); cue("impact"); }
    else if (e.kind === "out") { showReveal(mine ? (isArena(c.id) ? "落水出局" : "生命耗尽") : e.name + " 出局", icon("close"), mine ? "上瞭望塔观战" : isArena(c.id) ? "还剩 " + Object.values(c.runners).filter((r) => !r.out).length + " 人" : "挑战者出局"); if (mine) cue("impact"); }
    else if (e.kind === "wave") { const r = c.runners?.[session.id]; if (r && !r.out) { showReveal("穿过第 " + e.detail + " 面墙", icon("wall"), e.detail >= WAVES ? "全部穿过！" : "下一面更快"); cue("scan"); } }
    else if (e.kind === "shark") { showReveal(mine ? "你是鲨鱼！" : e.name + " 是鲨鱼", icon("fin"), mine ? "3 秒后出发，去碰其他人" : "快散开，3 秒后它就出发"); cue(mine ? "scan" : "impact"); }
    else if (e.kind === "caught") { showReveal(mine ? "你被抓到了，现在你也是鲨鱼" : e.name + " 被 " + e.detail + " 抓到", icon("fin"), mine ? "去抓剩下的人" : "还剩 " + Object.values(c.runners).filter((r) => r.caughtAt == null).length + " 人"); cue(mine ? "impact" : "scan"); }
    else if (e.kind === "shove" && e.detail === session.id) { showReveal("被 " + e.name + " 推了一把", icon("target"), "稳住，别掉下去"); cue("impact"); }
  }
}
const courseTools = { kind: "boulder", panel: null, roundKey: "", down: null, auto: read("trap-auto", "manual") === "auto" };
function courseToolPanel(local, me) {
  const c = local.course, warden = c && c.warden === me.id && (local.phase === "warning" || local.phase === "impact");
  if (!courseTools.panel) {
    const el = document.createElement("div");
    el.id = "course-tools";
    el.className = "course-tools";
    el.innerHTML = '<div class="course-energy"><b>能量</b><span><i></i></span><em></em></div><div class="course-traps">' +
      TRAPS.map((t, i) => '<button type="button" data-trap="' + t.id + '"' + (t.cost >= ENERGY_MAX ? ' class="heavy"' : "") + '><kbd>' + ((i + 1) % 10) + '</kbd><span class="trap-icon">' + t.icon + '</span><b>' + t.name + '</b><small>' + t.cost + '</small></button>').join("") + "</div>" +
      '<div class="course-modes"><button type="button" data-auto aria-pressed="false"></button>' +
      '<button type="button" data-push class="heavy"><span class="trap-icon">⇶</span><b>大推板</b><small>' + PUSHER.cost + '</small></button></div>' +
      '<p class="course-help">点击地面放置所选机关 · 点击已放置的机关触发</p>';
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-trap]");
      if (b) courseTools.kind = b.dataset.trap;
      if (e.target.closest("[data-auto]")) { courseTools.auto = !courseTools.auto; save("trap-auto", courseTools.auto ? "auto" : "manual"); }
      if (e.target.closest("[data-push]")) session?.firePusher?.();
    });
    $("#game").append(el);
    courseTools.panel = el;
    // Phones: a pad that slides the view and held buttons that turn and zoom it, so a tap on
    // the castle only ever places or fires.
    const pad = document.createElement("div");
    pad.id = "warden-view";
    pad.className = "warden-view";
    pad.innerHTML = '<div class="warden-pad" aria-label="移动视角"><i></i><span>移动</span></div>' +
      '<div class="warden-buttons"><button type="button" data-view="left" aria-label="向左转">⟲</button><button type="button" data-view="right" aria-label="向右转">⟳</button>' +
      '<button type="button" data-view="in" aria-label="拉近">＋</button><button type="button" data-view="out" aria-label="拉远">－</button></div>';
    const stick = pad.querySelector(".warden-pad"), knob = stick.querySelector("i");
    const aim = (e) => {
      const box = stick.getBoundingClientRect(), r = box.width / 2;
      let dx = (e.clientX - box.left - r) / r, dy = (e.clientY - box.top - r) / r;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      courseTools.pad = { x: dx, y: dy };
      knob.style.transform = "translate(" + dx * r * 0.55 + "px," + dy * r * 0.55 + "px)";
    };
    const release = () => { courseTools.pad = null; knob.style.transform = ""; };
    stick.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); stick.setPointerCapture(e.pointerId); aim(e); });
    stick.addEventListener("pointermove", (e) => { if (courseTools.pad) aim(e); });
    stick.addEventListener("pointerup", release);
    stick.addEventListener("pointercancel", release);
    for (const b of pad.querySelectorAll("[data-view]")) {
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); courseTools.hold = b.dataset.view; });
      for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(end, () => { if (courseTools.hold === b.dataset.view) courseTools.hold = null; });
    }
    pad.addEventListener("pointerdown", (e) => e.stopPropagation());
    $("#game").append(pad);
    courseTools.view = pad;
  }
  courseTools.view.hidden = !warden;
  if (warden) courseTools.view.style.setProperty("--tray", courseTools.panel.offsetHeight + "px");
  const el = courseTools.panel;
  el.hidden = !warden;
  document.body.classList.toggle("warden", Boolean(warden));
  if (!warden) return;
  const key = local.seed + "/" + local.round;
  if (courseTools.roundKey !== key) {
    courseTools.roundKey = key;
    input.view.pan = { x: 0, z: courseLayout(c.id).gateZ - 22 };
    input.view.zoom = 1;
    input.view.yaw = 0;
  }
  el.querySelector(".course-energy i").style.transform = "scaleX(" + Math.max(0, Math.min(1, c.energy / ENERGY_MAX)) + ")";
  el.querySelector(".course-energy em").textContent = Math.floor(c.energy) + " / " + ENERGY_MAX;
  for (const b of el.querySelectorAll("[data-trap]")) {
    b.setAttribute("aria-pressed", String(b.dataset.trap === courseTools.kind));
    b.disabled = c.energy < trapById[b.dataset.trap].cost;
  }
  const autoButton = el.querySelector("[data-auto]");
  autoButton.setAttribute("aria-pressed", String(courseTools.auto));
  autoButton.innerHTML = "<b>" + (courseTools.auto ? "自动触发" : "手动触发") + "</b><small>" + (courseTools.auto ? "有人走近就自己发动" : "点机关才发动") + "</small>";
  const push = el.querySelector("[data-push]"), plate = pusherAt(c, courseLayout(c.id), c.t), rest = (c.pushReady ?? 0) - c.t;
  push.disabled = local.phase !== "impact" || Boolean(plate) || rest > 0 || c.energy < PUSHER.cost;
  push.querySelector("small").textContent = plate ? "推进中" : rest > 0 ? "冷却 " + Math.ceil(rest) + " s" : PUSHER.cost;
  const touch = matchMedia("(pointer:coarse)").matches;
  el.querySelector(".course-help").textContent = (local.phase === "warning"
    ? "布置阶段 · 点击地面放置「" + trapById[courseTools.kind].name + "」"
    : "点击闪着白光的机关触发 · 灰色的在冷却 · 也可以继续放置") +
    (touch ? " · 左下摇杆移动视角，右下按钮转向和缩放" : " · WASD 移动视角，拖动旋转，滚轮缩放");
}
function wardenLocal() {
  const c = state?.course;
  return c && session && c.warden === session.id && (state.phase === "warning" || state.phase === "impact") ? c : null;
}
// The warden's fingers: one drags the map, two pinch to zoom and twist to turn it. A tap places.
const wardenTouches = new Map();
let wardenPinch = null;
function pinchOf() {
  const [a, b] = [...wardenTouches.values()];
  return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
}
canvas.addEventListener("pointerdown", (e) => {
  if (!wardenLocal()) return;
  courseTools.down = { x: e.clientX, y: e.clientY, at: performance.now() };
  if (e.pointerType !== "touch") return;
  wardenTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture?.(e.pointerId);
  if (wardenTouches.size >= 2) { courseTools.down = null; wardenPinch = pinchOf(); }
});
canvas.addEventListener("pointermove", (e) => {
  const t = wardenTouches.get(e.pointerId);
  if (!t || !wardenLocal()) return;
  const dx = e.clientX - t.x, dy = e.clientY - t.y;
  t.x = e.clientX;
  t.y = e.clientY;
  const view = input.view;
  view.lastInputAt = performance.now();
  if (wardenTouches.size >= 2) {
    const now = pinchOf();
    if (wardenPinch && now.d > 10) {
      view.zoom = Math.max(0.5, Math.min(2.3, (view.zoom || 1) * wardenPinch.d / now.d));
      view.yaw += Math.atan2(Math.sin(now.a - wardenPinch.a), Math.cos(now.a - wardenPinch.a));
    }
    wardenPinch = now;
    return;
  }
  // Drag the ground with the finger: screen right and up, turned by the view's yaw.
  const L = courseLayout(wardenLocal().id), pan = view.pan || (view.pan = { x: 0, z: L.gateZ - 22 });
  const k = 30 * (view.zoom || 1) * 2.2 / Math.max(300, canvas.clientHeight), yaw = view.yaw || 0;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  pan.x = Math.max(-24, Math.min(24, pan.x - (rx * dx - fx * dy) * k));
  pan.z = Math.max(L.finishZ - 12, Math.min(8, pan.z - (rz * dx - fz * dy) * k));
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  canvas.addEventListener(type, (e) => {
    wardenTouches.delete(e.pointerId);
    wardenPinch = wardenTouches.size >= 2 ? pinchOf() : null;
  });
canvas.addEventListener("pointerup", (e) => {
  const c = wardenLocal(), down = courseTools.down;
  courseTools.down = null;
  if (!c || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.at > 450) return;
  const spot = world?.pick?.(e.clientX, e.clientY);
  if (!spot) return;
  const near = c.traps.map((t) => [t, Math.hypot(t.x - spot.x, t.z - spot.z)]).filter(([, d]) => d < 2.2).sort((a, b) => a[1] - b[1])[0];
  if (near && state.phase === "impact") session.fireTrap?.(near[0].id);
  else if (!near) session.placeTrap?.(courseTools.kind, spot.x, spot.z, courseTools.auto);
});
canvas.addEventListener("wheel", (e) => {
  if (input.view.overview) {
    // The far watch point: the wheel brings it in or out.
    e.preventDefault();
    input.view.watchZoom = Math.max(0.35, Math.min(1.5, (input.view.watchZoom || 1) * Math.exp(e.deltaY * 0.0012)));
    return;
  }
  if (!wardenLocal()) return;
  e.preventDefault();
  input.view.zoom = Math.max(0.5, Math.min(2.3, (input.view.zoom || 1) * Math.exp(e.deltaY * 0.0012)));
}, { passive: false });
window.addEventListener("keydown", (e) => {
  if (!wardenLocal() || modal.open) return;
  const n = e.key === "0" ? 10 : Number(e.key);
  if (n >= 1 && n <= TRAPS.length) courseTools.kind = TRAPS[n - 1].id;
});

// Screenshot builds only (vite --mode shots): a handle on the live game for scripted views.
if (import.meta.env.MODE === "shots") window.__tideline = { get state() { return state; }, get session() { return session; }, get view() { return input.view; }, get following() { return following; }, get overview() { return overview; }, get world() { return world; } };

function tick(now) {
  if (!world || !session) return;
  const dt = Math.min(0.07, Math.max(0, (now - previous) / 1000));
  previous = now;
  const move = input.input();
  const warden = wardenLocal();
  if (warden) {
    // The warden's keys move the view over the castle; the character stays on the tower.
    const L = courseLayout(warden.id), pan = input.view.pan || (input.view.pan = { x: 0, z: L.gateZ - 22 });
    const speed = (move.sprint ? 46 : 26) * (input.view.zoom || 1);
    // The phone pad slides the view the way it is pushed on screen; the held buttons turn and zoom it.
    const v = input.view, pad = courseTools.pad, c = Math.cos(v.yaw || 0), s = Math.sin(v.yaw || 0);
    const mx = move.x + (pad ? pad.x * c + pad.y * s : 0), mz = move.z + (pad ? pad.y * c - pad.x * s : 0);
    pan.x = Math.max(-24, Math.min(24, pan.x + mx * speed * dt));
    pan.z = Math.max(L.finishZ - 12, Math.min(8, pan.z + mz * speed * dt));
    if (courseTools.hold === "left") v.yaw = (v.yaw || 0) + 1.6 * dt;
    else if (courseTools.hold === "right") v.yaw = (v.yaw || 0) - 1.6 * dt;
    else if (courseTools.hold === "in") v.zoom = Math.max(0.5, (v.zoom || 1) * Math.exp(-1.2 * dt));
    else if (courseTools.hold === "out") v.zoom = Math.min(2.3, (v.zoom || 1) * Math.exp(1.2 * dt));
    session.input({ x: 0, z: 0, jump: false, sprint: false });
  } else session.input(move);
  const own = state.players.find((p) => p.id === session.id);
  const watching = following && own?.spectating && state.mapKind === "field";
  const target = watching && spectator(state);
  if (own && !watching && !own.spectating && !modal.open && !input.view.reducedMotion &&
      state.mapKind === "field" && state.phase === "warning" && guidedRound !== state.seed &&
      input.view.lastInputAt < arrivalTime && Math.hypot(own.vx || 0,own.vz || 0)<.5) {
    const h=state.hazard;
    const point=nearbyThreat(state,own) || (state.disaster === "quake" ? h.quake : state.disaster === "landslide" ? h.slide : null);
    if (point && Number.isFinite(point.x + point.z)) {
      guidedRound=state.seed;
      guidedCamera={yaw:Math.atan2(own.x-point.x,own.z-point.z),until:now+1300,start:now};
    }
  }
  if (guidedCamera) {
    if (now>guidedCamera.until || input.view.lastInputAt>=guidedCamera.start || modal.open || following) guidedCamera=null;
    else {
      const angle = guidedCamera.yaw-input.view.yaw;
      input.view.yaw += Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-3.8*dt));
    }
  }
  input.view.overview = following && overview;
  // Online, your own character moves with your keys right away (see predict.js).
  let shown = state;
  if (session.code) {
    try {
      shown = predictor.apply(state, session.id, {
        sent: session.sent,
        now: performance.now(),
        rtt: session.rtt || 0,
        map: currentMap(state),
        plan: world.faultPlan?.() ?? null,
      }, dt);
    } catch (error) {
      // A fault in the prediction must never stop the frame loop: show the room's word instead.
      predictor.reset();
      if (!predictionFault) console.error("prediction", error);
      predictionFault = true;
    }
  }
  world.update(
    dt,
    shown,
    target
      ? { ...input.view, selfId: target.id, viewerId: session?.id, firstPerson: false }
      : input.view,
  );
  if (now - lastHud > 100) {
    updateHUD();
    lastHud = now;
  }
  frame = requestAnimationFrame(tick);
}
function updateMapLegend(scene, watching) {
  const legend = $(".map-legend");
  if (!legend) return;
  const entries = mapHazardKeys(scene);
  const key = [watching,scene.flight || scene.mapKind, ...entries.map(([, label]) => label)].join("/");
  if (legend.dataset.scene === key) return;
  legend.dataset.scene = key;
  const keys = entries.map(([color, label]) =>
    '<span class="hazard-map-key" style="--swatch:' + color + '">' + label + '</span>');
  legend.innerHTML = '<span>▲ ' + (watching ? '跟随队员' : '自己') + '</span><span>● 队友</span>' + (isCabinRide(scene.flight) ? "<span>红色 · 气流</span><span>闪红门 · 将打开</span><span>黄线 · 扶手</span>" : scene.flight ? "<span>橙色 · 机关预警</span>" : "<span>▧ 建筑</span>") + keys.join("");
}
function atlas() {
  if (!session || !world || state.phase === "result") return;
  if (currentDialog === "atlas") {
    hide();
    return;
  }
  if (modal.open) return;
  const map = currentMap();
  show(
    escapeText(map.name),
    "FIELD MAP",
    '<canvas id="island-atlas" width="480" height="480" aria-label="' + escapeText(map.name) + '实时地图"></canvas><div class="map-legend"></div>',
    "atlas",
  );
  drawAtlas = radar($("#island-atlas"));
  const subject = cameraPlayer();
  const local = localScene(state, subject);
  drawAtlas(local, subject.id, input.view.yaw);
  updateMapLegend(local, subject.id !== session.id);
}
let shopTab = "skins";
function openShop(tab = shopTab) {
  shopTab = tab;
  const scroll = body.querySelector(".shop-grid")?.closest(".modal-body, dialog")?.scrollTop;
  show("积分商店", "SHOP", shopHtml(tab), "shop");
  updatePointsBadge();
}
function updatePointsBadge() {
  const badge = $("#points-badge");
  if (badge) badge.textContent = loadWallet().points + " 积分";
}
// Each use the room reports takes one out of the inventory; when the carried kind runs out,
// carry another owned item (same kind of item first) so the key never goes dead.
let itemUsesSeen = null;
function settleItemUse(next, own) {
  if (!own) return;
  const uses = own.itemUses || 0;
  if (itemUsesSeen == null || uses < itemUsesSeen) { itemUsesSeen = uses; return; }
  if (uses === itemUsesSeen) return;
  const spent = uses - itemUsesSeen;
  itemUsesSeen = uses;
  const wallet = loadWallet();
  const id = own.item || wallet.item;
  for (let i = 0; i < spent; i++) spendItem(wallet, id);
  if (!wallet.item) {
    const cat = itemById[id]?.cat;
    const next = ITEMS.find((i) => i.cat === cat && wallet.items[i.id] > 0) || ITEMS.find((i) => wallet.items[i.id] > 0);
    if (next) {
      wallet.item = next.id;
      notice((itemById[id]?.name || "道具") + "用完了，换上" + next.name);
    }
  }
  saveWallet(wallet);
  if (wallet.item !== own.item) session?.setLoadout?.(loadoutOf(wallet));
  if (itemBarOpen) renderItemBar();
  if (currentDialog === "shop") openShop(shopTab);
  updatePointsBadge();
}
// The quick bar: swap or buy an item without leaving the round.
let itemBarOpen = false;
function renderItemBar() {
  const bar = $("#item-bar");
  bar.hidden = !itemBarOpen;
  $("#item-swap").setAttribute("aria-expanded", String(itemBarOpen));
  if (itemBarOpen) bar.innerHTML = quickBarHtml();
}
function toggleItemBar(open = !itemBarOpen) {
  itemBarOpen = open && Boolean(session) && !document.querySelector("#game").hidden;
  renderItemBar();
}
function gameMenu() {
  if (!session || !world || document.querySelector("#game").hidden) return;
  if (modal.open) {
    closeModal();
    return;
  }
  const player = cameraPlayer();
  const local = localScene(state, player);
  const tips = local.mapKind === "field" && ["warning", "impact"].includes(local.phase)
    ? [hazardTip(local.disaster, local.hazard, false, local.collapse), hazardTip(local.secondaryDisaster, local.secondaryHazard, true)].filter(Boolean)
    : [];
  show(
    "游戏菜单",
    "FIELD MENU",
    (session.code
      ? "<p>房间码　<strong>" + escapeText(session.code) + "</strong></p>"
      : "") +
      "<p>" + (tips.length ? tips.join("</p><p>") : local.mapKind === "safe"
        ? "安全岛可以自由活动。" : "先观察周围的入口、高地和空地。") +
      '</p><div class="modal-actions"><button class="button primary" data-action="dismiss">继续行动</button><button class="button secondary" data-action="shop">积分商店</button><button class="button secondary" data-action="touch-layout">自定义触控布局</button><button class="button secondary" data-action="settings">设置</button><button class="button secondary" data-action="leave">返回大厅</button></div>',
    "menu",
  );
}
document.addEventListener("keydown", (e) => {
  if (
    e.code === "KeyM" &&
    !e.repeat &&
    session &&
    (!modal.open || currentDialog === "atlas")
  ) {
    e.preventDefault();
    atlas();
    return;
  }
  if (e.key === "Escape" && !modal.open && session) {
    e.preventDefault();
    gameMenu();
  }
});
document.addEventListener("click", (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  switch (action) {
    case "replay":
    case "flood-replay":
    case "city-replay":
    case "quake-replay": {
      const replays = [
        {action:"replay", clip:"rockfall-escape", title:"山体滑坡 · 两种走法"},
        {action:"flood-replay", clip:"storm-field", title:"山火蔓延与海啸进街"},
        {action:"city-replay", clip:"city-storms", title:"卫星龙卷与双沟岩崩"},
        {action:"quake-replay", clip:"last-tile", title:"地块塌陷挑战"},
      ];
      const {clip, title} = replays.find(replay => replay.action === action);
      const muted = !sound && read("sound", "off") !== "on";
      const links = replays.filter(replay => replay.action !== action).map(replay =>
        `<button class="solo-link" data-action="${replay.action}">观看${replay.title}</button>`
      ).join("");
      show(
        title, "实机破坏回放",
        `<video class="field-replay" controls playsinline ${muted ? "muted" : ""}
          src="/media/${clip}.mp4?v=9" poster="/media/${clip}.webp?v=9" aria-label="${title}实机回放"></video>${links}`,
        "replay",
      );
      // Start within the tap handler so mobile browsers can grant media playback.
      body.querySelector("video").play().catch(() => {});
      break;
    }
    case "playlists": showPlaylists(); break;
    case "setup-solo": openSetup("solo"); break;
    case "setup-room": openSetup("room"); break;
    case "setup-maps": {
      // Open on the tab that holds the current map.
      const tab = mapGroups.findIndex((g) => g.items.some((m) => m.id === setup.pick));
      Object.assign(setup, { view: "maps", tab: tab < 0 ? setup.tab : tab });
      renderSetup();
      break;
    }
    case "setup-back": setup.view = "main"; renderSetup(); break;
    case "setup-random": setup.pick = null; renderSetup(); break;
    case "setup-pick":
      Object.assign(setup, { pick: e.target.closest("[data-id]").dataset.id, form: "standard", view: "main" });
      renderSetup();
      break;
    case "setup-tab": setup.tab = Number(e.target.closest("[data-tab]").dataset.tab); renderSetup(); break;
    case "setup-form": setup.form = e.target.closest("[data-form]").dataset.form; renderSetup(); break;
    case "setup-start": startSetup(); break;
    case "bots-less":
    case "bots-more": {
      const delta = action === "bots-more" ? 1 : -1;
      if (e.target.closest("[data-scope]")?.dataset.scope === "room" && session?.setBots) {
        const current = state?.players.filter((p) => p.isBot).length || 0;
        session.setBots(Math.max(0, Math.min(BOT_MAX, current + delta)));
        if (!session.code) save("botCount", String(Math.max(0, Math.min(BOT_MAX, current + delta))));
      } else {
        save("botCount", String(Math.max(0, Math.min(BOT_MAX, savedBots() + delta))));
        renderSteppers();
      }
      break;
    }
    case "shop": toggleItemBar(false); openShop(e.target.closest("[data-id]")?.dataset.id || shopTab); break;
    case "item-bar": toggleItemBar(); break;
    case "quick-item": {
      const r = quickItem(e.target.closest("[data-id]").dataset.id);
      if (r.message) notice(r.message);
      if (r.ok) { session?.setLoadout?.(r.loadout); toggleItemBar(false); updatePointsBadge(); updateHUD(); }
      break;
    }
    case "shop-tab": openShop(e.target.closest("[data-id]").dataset.id); break;
    case "shop-buy-skin":
    case "shop-wear":
    case "shop-buy-item":
    case "shop-carry": {
      const changed = shopAction(action, e.target.closest("[data-id]")?.dataset.id || "");
      if (changed) session?.setLoadout?.(changed);
      openShop(shopTab);
      updatePointsBadge();
      break;
    }
    case "select-mission": showPlaylists(e.target.closest("[data-id]").dataset.id); break;
    case "launch-mission":
      connect("solo","",selectedGame===FAULT_COLLAPSE?"quake":selectedGame,selectedGame===FAULT_COLLAPSE?"collapse":"standard");
      break;
    case "host-mission":
      connect("create","",isFlightChallenge(selectedGame)||isCourse(selectedGame)||selectedGame===FAULT_COLLAPSE?selectedGame:"standard:"+selectedGame);
      break;
    case "collapse-guide":
      showCollapseEntry();
      break;
    case "retry-practice": {
      if (session?.code || !state?.players.find(p => p.id === session.id)?.elimination) break;
      const practice = session.practice || state.flight || state.disaster;
      const practiceForm = session.practiceForm || (state.collapse ? "collapse" : state.hazard?.variant ? "variant" : "standard");
      leave();
      connect("solo", "", practice, practiceForm);
      break;
    }
    case "practice": {
      const button = e.target.closest("[data-field]");
      connect("solo", "", button.dataset.field, button.dataset.form);
      break;
    }
    case "match":
    case "create":
    case "solo":
      connect(action);
      break;
    case "join":
      joinForm();
      break;
    case "sound":
      toggleSound();
      break;
    case "touch-layout":
      editTouchLayout();
      break;
    case "settings":
      settings();
      break;
    case "guide":
      guide();
      break;
    case "profile":
      profile();
      break;
    case "home":
      hide();
      window.scrollTo({ top: 0, behavior: "smooth" });
      break;
    case "copy-code":
      if (session) clipboard(session.code, "房间码已复制");
      break;
    case "share":
      if (session) showInvite();
      break;
    case "back-room":
      lobby();
      break;
    case "copy-invite":
      if (session) clipboard(inviteUrl(), "邀请链接已复制");
      break;
    case "choose-mode":
      session?.setMode(e.target.closest("[data-mode]").dataset.mode);
      break;
    case "spectate-prev":
    case "spectate-next":
      if (state && following) { overview = false; spectator(state, action === "spectate-next" ? 1 : -1); processState(state); }
      break;
    case "watch": {
      const id = e.target.closest("[data-id]")?.dataset.id;
      if (state && id) { spectatorTarget = id; overview = false; following = Boolean(spectator(state)); rosterOpen = false; processState(state); updateHUD(); }
      break;
    }
    case "watch-roster":
      rosterOpen = !rosterOpen;
      updateHUD();
      break;
    case "watch-in":
    case "watch-out":
      input.view.watchZoom = Math.max(0.35, Math.min(1.5, (input.view.watchZoom || 1) * (action === "watch-in" ? 0.75 : 1.33)));
      break;
    case "watch-overview":
      if (state) { following = true; overview = true; rosterOpen = false; processState(state); updateHUD(); }
      break;
    case "spectate-toggle":
      if (state && state.players.find(p => p.id === session?.id)?.spectating) {
        following = !following && Boolean(spectator(state));
        if (!following) overview = false;
        processState(state);
        updateHUD();
      }
      break;
    case "look-offshore": {
      guidedCamera = null;
      const me = cameraPlayer();
      if (me && offshoreDirection) Object.assign(input.view, offshoreDirection(state.safeSeed, "safe", me.x, me.z, me.y));
      break;
    }
    case "roster": openRoster(); break;
    case "signals": openSignals(); break;
    case "send-signal":
      session?.signal(e.target.closest("[data-kind]").dataset.kind);
      hide();
      break;
    case "face-signal": {
      guidedCamera = null;
      const me = cameraPlayer();
      if (me && activeSignal) {
        input.view.yaw = Math.atan2(me.x-activeSignal.x, me.z-activeSignal.z);
        input.view.pitch = -0.04;
      }
      break;
    }
    case "start":
      session?.start();
      break;
    case "face-threat": {
      guidedCamera = null;
      const own = state?.players.find((p) => p.id === session?.id),
        me = following && own?.spectating ? spectator(state) : own;
      if (me && currentThreat) {
        input.view.yaw = Math.atan2(
          me.x - currentThreat.x,
          me.z - currentThreat.z,
        );
        input.view.pitch = 0;
      }
      break;
    }
    case "door":
      interactDoor();
      break;
    case "atlas":
      atlas();
      break;
    case "game-menu":
      gameMenu();
      break;
    case "leave":
      leave();
      break;
    case "dismiss":
      hide();
      break;
  }
});
let inputOrientation = innerWidth > innerHeight;
window.addEventListener("resize", () => {
  applyTouchLayout(touchLayout);
  const landscape = innerWidth > innerHeight;
  if (inputOrientation !== landscape) input.reset();
  inputOrientation = landscape;
  world?.resize();
});
window.addEventListener("pagehide", () => {
  if (session) leave();
});
const invited = new URLSearchParams(location.search).get("room");
if (invited) joinForm(invited.toUpperCase().slice(0, 6));

else {
  const practice = new URLSearchParams(location.search).get("practice");
  if (isFlightChallenge(practice) || isCourse(practice)) showPlaylists(practice);
  else if (practice === FAULT_COLLAPSE) showCollapseEntry();
  else if (Object.hasOwn(practiceFields, practice)) showDisasterEntry(practice, new URLSearchParams(location.search).get("form"));
}
