import {localThreatAt, localWeather, eventAdvice} from "./evolving-hazards.js";
import {nearestVortex,quakeMotionAt} from "./storm-variants.js";
import { scenarioById } from "./catalog.js";
import {
  HAZARD_VARIANTS,
  hailCoverageAt,
  smokeDensityAt,
  waterHeightAt,
  wildfireExposureAt,
} from "./disasters.js";
import { CRACK_LEAD } from "./ground-collapse.js";

export function hazardTitle(kind, hazard, collapse) {
  if (kind === "quake" && collapse) return "地块塌陷挑战";
  const variant = HAZARD_VARIANTS[hazard?.variant];
  return (variant && variant.kind === kind && variant.name) || scenarioById[kind]?.title || "";
}

export function hazardTip(kind, hazard, secondary = false, collapse = null) {
  if (kind === "quake" && collapse && !secondary) return "地块变虚时有 4 秒撤离。小地图会标出正在塌落的位置。";
  if (secondary && kind === "quake") return scenarioById.quake.action;
  const variant = HAZARD_VARIANTS[hazard?.variant];
  return (variant && variant.kind === kind && variant.tip) || scenarioById[kind]?.tip || "";
}

const mapKeys = {
  tsunami: [
    ["#4893b7", "受淹陆地"],
    ["#aef6ff", "浪脊"],
  ],
  wildfire: [
    ["#e96a3c", "燃烧区"],
    ["#ffda77", "火线"],
  ],
  tornado: [["#ffb77c", "风柱"]],
  lightning: [["#dfc9ff", "落雷点"]],
  landslide: [["#c89565", "滚石与轨迹"]],
  hail: [["#b6dfff", "露天降雹区"]],
  quake: [["#e4c6a2", "震源"]],
};
const earthquakeTiles = [
  ["#ffaf44", "即将塌落"],
  ["#123039", "地面缺口"],
];

export function mapHazardKeys(scene) {
  if (scene.mapKind !== "field" || !["warning", "impact"].includes(scene.phase)) return [];
  const keys = [
    ...(mapKeys[scene.disaster] || []),
    ...(mapKeys[scene.secondaryDisaster] || []),
  ];
  for (const h of [scene.hazard,scene.secondaryHazard]) {
    if(h?.localEvents?.length) {
      const def=localWeather[h.localEvents[0].kind];
      if(def) keys.push([def.color,def.label]);
    }
    if(h?.fire?.smokeReach > 0) keys.push(["#948980","下风烟带"]);
    if(h?.quake?.runout) keys.push(["#c99565","岩坡落石路线"]);
    if(h?.satellite) keys.push(["#f8ddb9","卫星风柱"]);
    if(h?.slide?.branch) keys.push(["#ffb268","活跃沟口"],["#af9885","另一条坡沟"]);
    if(h?.quake?.aftershock && scene.phase==="impact" && scene.elapsed>=h.quake.aftershock.onset && scene.elapsed<h.quake.aftershock.onset+4.4)
      keys.push(["#ff925c","余震来向"]);
  }
  if (scene.disaster === "quake" && scene.collapse) keys.push(...earthquakeTiles);
  return keys;
}

function covered(map, player, destroyed) {
  const ceiling = map.ceilingHeight(player.x, player.z, player.y, destroyed);
  return ceiling != null && player.y < ceiling - 0.18;
}

export function hazardAdvice(kind, h, p, map, scene, timeToFall = Infinity) {
  const { x, y, z } = p,
    active = scene.phase === "impact";
  const variant = HAZARD_VARIANTS[h?.variant];
  let text =
    (variant && variant.kind === kind && (variant.action || variant.tip)) || scenarioById[kind]?.action || "";
  let reading = "",
    countdown = "",
    urgent = false;
  if (!h || !["impact", "warning"].includes(scene.phase))
    return { text: "", reading, countdown, urgent };
  switch (kind) {
    case "tsunami": {
      const surface = waterHeightAt(h, x, z);
      reading = "海拔 " + y.toFixed(1) + " m　/　当地水面 " + surface.toFixed(1) + " m";
      if (active && surface > y + 0.1) {
        urgent = true;
        text =
          surface > y + 1.5 ? "已没入水下，尽快向高处撤离" : "急流已漫过脚下，继续上坡或上楼";
      }
      break;
    }
    case "wildfire": {
      const exposure = wildfireExposureAt(map, h.fire, x, z, y, scene.destroyed, scene.doors);
      reading = "烟火暴露 " + Math.round(100 * exposure) + "%";
      if (active && exposure > 0.14) {
        urgent = true;
        text = smokeDensityAt(h.fire, x, z) > .20 ? "身处下风浓烟，横穿烟带撤到碎石地" : "火势逼近，横向撤离火线";
      } else if (map.protectedAt("wildfire", x, z, scene.destroyed)) {
        text = "已到防火带，留意两侧火势";
      }
      break;
    }
    case "tornado":
      if (Number.isFinite(h.twisterX)) {
        const core=nearestVortex(h,x,z);
        reading=(h.satellite?core.label:"风柱")+"距离 "+Math.round(Math.hypot(x-core.x,z-core.z))+" m";
      }
      break;
    case "quake":
      if (h.quake?.aftershock && active) {
        const a=h.quake.aftershock;
        const left=a.onset+Math.hypot(x-a.x,z-a.z)/h.quake.speed-scene.elapsed;
        if(scene.elapsed>=a.onset && left>0) reading="余震逼近 · "+left.toFixed(1)+" 秒";
        else if(quakeMotionAt(h.quake,scene.elapsed,x,z).after>.12) reading="当地余震正在通过";
      }
      if (scene.disaster === "quake" && scene.collapse) {
        if (timeToFall <= CRACK_LEAD) {
          urgent = true;
          text = timeToFall <= 0 ? "脚下地块已塌落" : "脚下地块变虚，立刻移到邻地";
          if (timeToFall > 0) countdown = Math.ceil(timeToFall) + " 秒";
        } else text = "地震中留意地面，撤离变虚的地块";
      }
      break;
    case "hail": {
      const shelter = covered(map, p, scene.destroyed);
      if (shelter) text = "头顶有遮蔽，留意屋面是否开裂";
      else if (active && hailCoverageAt(h, x, z) > 0.35) {
        text = "正在露天降雹区，进入完好屋顶下";
        urgent = true;
      }
      if (h.hailRadius) reading = "冰雹直径 " + Math.round(h.hailRadius * 2000) + " mm";
      break;
    }
    case "lightning":
      if (h.strike) {
        const d = Math.hypot(h.strike.x - x, h.strike.z - z);
        reading = "放电点距离 " + Math.round(d) + " m";
        if (map.protectedAt(kind, x, z, scene.destroyed) && covered(map, p, scene.destroyed))
          text = "站房能遮挡直击雷，留意墙边侧闪";
        else if (h.strike.time < 0 && d < h.strike.radius) {
          text = "即将落雷，离开电光标记处";
          urgent = true;
        }
      }
      break;
    case "landslide":
      if (h.slide) {
        const lane=h.slide.activeLane?h.slide.branch:h.slide;
        const name=h.slide.branch?(h.slide.activeLane?"二号沟口":"一号沟口"):"滑坡源";
        reading=name+"距离 "+Math.round(Math.hypot(x-lane.x,z-lane.z))+" m";
      }
      break;
  }
  const local=localThreatAt(scene,p,h);
  if (local) {
    const name=localWeather[local.event.kind].label;
    return {text:eventAdvice(local.event), reading:name+(local.timeToImpact>0?"正在逼近":"正在通过"),
      urgent:true,countdown:local.timeToImpact>0? Math.ceil(local.timeToImpact)+" 秒":""};
  }
  return { text, reading, urgent, countdown };
}
