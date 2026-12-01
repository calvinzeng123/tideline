import { floodMarks } from "./flood-marks.js";
import { drawVenuePaths } from "./venue-paths.js";
import { drawVenue } from "./venue-buildings.js";
import { drawPublicSpace } from "./venue-plaza.js";
import { drawHero } from "./region-hero.js";
import { createRuins } from "./region-ruins.js";
import { createRegionBatch } from "./region-batch.js";
import { regionMaterials } from "./region-materials.js";
import { drawBuilding, drawDoor, drawRefuges } from "./region-buildings.js";
import { drawIndustrialLandmark, drawProp } from "./region-landmarks.js";

export function createRegionArchitecture(scene, T, map, maps, fault) {
  const root = new T.Group();
  root.name = "REGION / " + map.name;
  const batch = createRegionBatch(T, root, fault),
    materials = regionMaterials(T, map, maps);
  const { M } = materials;
  const flood = map.id === "safe" ? null : floodMarks(map);
  if (flood) for (const key of ["paving", "deckPlate", "cobble", "terrazzo", "asphalt", "quay",
    "concrete", "brick", "plaster", "timber", "wood", "steel", "siding", "sidingMetal", "roof", "rock"]) flood.coat(M[key]);
  for (const b of map.buildings) {
    if (b.hero) drawHero(batch, b, M, map);
    else if (b.use) drawVenue(batch, b, M, map);
    else drawBuilding(batch, b, M, map);
    drawDoor(batch, b, M);
  }
  drawRefuges(batch, map, M);
  drawPublicSpace(batch, map.district, M, fault);
  for (const p of map.props)
    if (p.type !== "building" && !p.fixture) drawProp(batch, p, M, map);
  for (const s of map.scenery)
    if (!(s.kind === "lighthouse" && map.landmark))
      drawIndustrialLandmark(batch, s, M, map);
  const paths = drawVenuePaths(T, root, map, M, fault);
  batch.commit();
  const ruins = createRuins(
    T,
    root,
    map,
    fault
      ? new Proxy(M, { get: (materials, key) => fault.coat(materials[key]) })
      : M,
  );
  scene.add(root);
  return {
    update(dt, state, camera, low = false) {
      flood?.update(state);
      batch.update(dt, state || {}, camera, low);
      ruins.update(state?.destroyed);
    },
    dispose() {
      scene.remove(root);
      batch.dispose();
      paths.dispose();
      ruins.dispose();
      flood?.dispose();
      materials.dispose();
    },
  };
}
