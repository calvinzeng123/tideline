import {CABIN_Y, CABIN_WIDTH, CABIN_LENGTH, CABIN_CEILING} from "./cabin.js";
import { flightDeckHeight, FLIGHT_SPAWN } from "./flight.js";

const empty = Object.freeze([]);
const noStructure = () => null;
export function createFlightMap(seed) {
  return {
    seed, id: "flight", name: "云上模型机", radius: 31, mapKind: "field",
    SPAWN: FLIGHT_SPAWN, lookAt: {x:0, z:-19}, spawnYaw: 0,
    groundHeight: flightDeckHeight, walkHeight: flightDeckHeight,
    nearbyObstacles: () => empty, obstacles: empty, buildings: empty, doors: empty,
    roofHeight: noStructure, ceilingHeight: noStructure, nearestDoor: noStructure,
    buildingAt: noStructure, protectedAt: () => false,
  };
}

export function createCabinMap(seed) {
  const within = (x,z) => Math.abs(x) <= CABIN_WIDTH / 2 && Math.abs(z) <= CABIN_LENGTH / 2;
  const ground = (x,z) => within(x,z) ? CABIN_Y : -Infinity;
  const roof = (x,z) => within(x,z) ? CABIN_CEILING : null;
  return {
    ...createFlightMap(seed), id:"cabin", name:"高空客舱", radius:CABIN_LENGTH / 2,
    SPAWN:{x:0,z:.86}, lookAt:{x:0,z:-10.5},
    groundHeight:ground, walkHeight:ground, roofHeight:roof, ceilingHeight:roof,
  };
}
