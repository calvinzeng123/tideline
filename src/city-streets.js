import { dockFixtures, terraceFixtures } from "./dock-and-terrace.js";
// Fixture ownership is shared by the visible model, shelter, collision and walkable deck.
export function cityStreet(id, tools) {
  if (id === "shipyard") {
    dockFixtures(tools);
    return true;
  }
  if (id === "hillside") {
    terraceFixtures(tools);
    return true;
  }
  const { add, solid, deck, cover, ramp, lamp } = tools;
  if (id === "downtown") {
    add("footbridge", 0, 4.8, 16, 3, 3.35);
    deck(0, 4.8, 16, 3, 3.35);
    cover(0, 4.8, 16, 3, 3.16);
    for (const side of [-1, 1]) {
      for (const v of [3.58, 6.02]) solid(side * 5.2, v, 0.31, 0.31, 3.16);
      solid(side * 7.91, 4.8, 0.12, 3, 1.05, 3.35);
    }
    solid(0, 6.24, 15.88, 0.12, 1.05, 3.35);
    solid(0, 3.36, 10.62, 0.12, 1.05, 3.35);
    for (const side of [-1, 1]) {
      ramp(side * 6.65, -1.5, 2.35, 9.6, 0, 3.35, 3);
      add("trafficlight", side * 8.77, -8.6, 0.26, 0.26, 4.7, side);
      solid(side * 8.77, -8.6, 0.32, 0.32, 4.7);
      lamp(side * 9.05, 9.55);
    }
    return true;
  }
  if (id === "oldtown") {
    for (const side of [-1, 1]) {
      for (const v of [-7, 0, 7]) {
        const u = side * 6.65;
        add("streetarcade", u, v, 3.48, 6.96, 3.56, side);
        cover(u, v, 3.48, 6.96, 3.38);
        deck(u, v, 3.48, 6.96, 3.56);
        for (const x of [-1.48, 1.48]) solid(u + x, v - 3.17, 0.34, 0.42, 3.38);
      }
      lamp(side * 8.85, 10.9);
    }
    return true;
  }
  if (id === "tramway") {
    const u = -5.9,
      v = 0.2;
    add("streetcar", u, v, 2.85, 10.1, 3.38);
    deck(u, v, 2.85, 10.1, 0.73);
    cover(u, v, 2.85, 10.1, 3.19);
    deck(u, v, 2.85, 10.1, 3.38);
    solid(u - 1.36, v, 0.12, 10, 2.48, 0.73);
    for (const z of [-3.15, 3.15])
      solid(u + 1.36, v + z, 0.12, 3.7, 2.48, 0.73);
    for (const z of [-4.98, 4.98]) solid(u, v + z, 2.75, 0.12, 2.48, 0.73);
    for (const z of [-3.25, 3.25])
      solid(u - 0.87, v + z, 0.69, 1.85, 0.52, 0.73);
    add("islandplatform", -3.37, 0.2, 2.22, 10.1, 0.73);
    deck(-3.37, 0.2, 2.22, 10.1, 0.73);
    ramp(-3.37, -6.85, 2.22, 4, 0, 0.73, 1);
    add("tramcanopy", 5.65, 0.4, 3.1, 8.4, 3.45);
    cover(5.65, 0.4, 3.1, 8.4, 3.3);
    for (const z of [-3.6, 3.6]) solid(6.83, 0.4 + z, 0.18, 0.18, 3.3);
    add("catenary", -8.75, 0, 0.29, 20.9, 6.15);
    for (const z of [-10.45, 10.45]) {
      solid(-8.75, z, 0.29, 0.29, 6.15);
    }
    for (const z of [-10.45, 10.45]) lamp(8.9, z);
    return true;
  }
  return false;
}

// Resistance (game units) and representative installed mass (kg) of urban assemblies.
export const urbanAssemblies = {
  dockcrane: { hp: 950, mass: 35200 },
  hullframes: { hp: 420, mass: 6800 },
  weldingbooth: { hp: 150, mass: 760 },
  stonestairs: { hp: 1200, mass: 13000 },
  stonelanding: { hp: 920, mass: 10200 },
  teaterrace: { hp: 430, mass: 5600 },
  dryingframe: { hp: 35, mass: 46 },
  footbridge: { hp: 620, mass: 12500 },
  streetcar: { hp: 790, mass: 16200 },
  streetarcade: { hp: 330, mass: 3100 },
  islandplatform: { hp: 510, mass: 10800 },
  tramcanopy: { hp: 160, mass: 1650 },
  catenary: { hp: 220, mass: 1120 },
};
