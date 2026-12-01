// A room may carry a second independently timed hazard. The safe island never shares its weather.
export function hazardFor(state, kind) {
  if (state.mapKind === "safe" || (state.phase !== "impact" && state.phase !== "warning")) return null;
  if (state.disaster === kind) return state.hazard || null;
  return state.secondaryDisaster === kind ? state.secondaryHazard || null : null;
}
