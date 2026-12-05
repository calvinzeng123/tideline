import { isFlightChallenge } from "./flight.js";
import { isCourse } from "./course.js";
export const FAULT_COLLAPSE = "fault-collapse";

// Fixed terrain and wind allow players to compare two forms of each disaster.
export const practiceFields = Object.freeze({
  tsunami: { seed: 9, mapName: "海门电车大道", variant: "wave-train" },
  wildfire: { seed: 8, mapName: "青砖骑楼街", variant: "spot-fire" },
  hail: { seed: 7, mapName: "望潮城中心", variant: "hail-squalls" },
  lightning: { seed: 9, mapName: "海门电车大道", variant: "double-strike" },
  quake: { seed: 38, mapName: "赤岩矿镇", variant: "aftershock-sequence" },
  tornado: { seed: 22, mapName: "东岬干船坞", variant: "satellite-vortex" },
  landslide: { seed: 23, mapName: "松岭石阶街", variant: "split-chute" },
});

// Keep the original room selection values for previously shared room clients.
export function openingFieldChoice(selection) {
  if (isFlightChallenge(selection) || isCourse(selection)) return {kind:selection, form:"flight"};
  if (selection === FAULT_COLLAPSE) return {kind:"quake", form:"collapse"};
  if (typeof selection !== "string") return null;
  const standard = selection.startsWith("standard:");
  const kind = standard ? selection.slice("standard:".length) : selection;
  return Object.hasOwn(practiceFields, kind) ? {kind, form:standard ? "standard" : "variant"} : null;
}
