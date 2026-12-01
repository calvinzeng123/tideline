const schemes = {
  shipyard: [0xbec6ba, 0x2e4c52, 0xbb733f], hillside: [0xddd0ac, 0x4b5042, 0x9f6749],
  downtown: [0xd3dfe2,0x284458,0x378882],
  oldtown: [0xe2cda1,0x3b4c48,0x985733],
  tramway: [0xd7dac2,0x294f49,0xdaac53],
  safe: [0xefe6ce, 0x225159, 0xaf482e],
  harbor: [0xc7d1c9, 0x235763, 0xb66b3b],
  farm: [0xe4c99d, 0x6c2d21, 0xcb9e55],
  quarry: [0xcbab8a, 0x414b50, 0xca793c],
  freight: [0xd3d3bd, 0x33535d, 0xd69b36],
  research: [0xe9e5d8, 0x35586d, 0x418889],
  gorge: [0xe6bc92, 0x594939, 0x947152],
  forest: [0xb9bea3, 0x424d3f, 0xa1733d],
};
export function regionMaterials(T, map, maps) {
  const [cream, ink, accent] = schemes[map.id],
    textures = [],
    materials = [],
    labels = new Map(),
    loader = new T.TextureLoader();
  function mat(name, color, extra = {}, metric = null) {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.78, ...extra });
    m.name = name;
    materials.push(m);
    if (metric) {
      m.onBeforeCompile = (shader) => {
        let tail = "";
        for (const [flag, uv] of [
          ["MAP", "vMapUv"],
          ["NORMALMAP", "vNormalMapUv"],
          ["ROUGHNESSMAP", "vRoughnessMapUv"],
          ["METALNESSMAP", "vMetalnessMapUv"],
        ])
          tail +=
            "\n#ifdef USE_" +
            flag +
            "\n" +
            uv +
            "=uv*tileSize/" +
            metric.toFixed(2) +
            ";\n#endif";
        shader.vertexShader = shader.vertexShader.replace(
          "#include <uv_vertex>",
          "#include <uv_vertex>\n#ifdef USE_INSTANCING\nvec3 axisLen=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vec3 face=abs(normal);vec2 tileSize=face.y>.7?axisLen.xz:face.x>.7?axisLen.zy:axisLen.xy;" +
            tail +
            "\n#endif",
        );
      };
      m.customProgramCacheKey = () => "metric-surfaces-" + metric;
    }
    return m;
  }
  const M = {
    deckPlate: mat("Painted checker plate", 0xd6d3c4, {
      map: maps.deckPlate || null, normalMap: maps.deckPlateNormal || null,
      metalnessMap: maps.deckPlateMetal || null, roughnessMap: maps.deckPlateRough || null,
      roughness: .87, metalness: .72,
    }, .5),
    cobble: mat("Worn hillside setts", 0xe9e3d3, {
      map: maps.cobble || null, normalMap: maps.cobbleNormal || null,
      roughnessMap: maps.cobbleRough || null, roughness: .94,
    }, 2),
    paving: mat("Sawn street paving",0xe7dfd2,{map: maps.paving || null, normalMap: maps.pavingNormal || null, roughnessMap:maps.pavingRough || null},2.45),
    terrazzo: mat("Polished terrazzo",0xe4e0d7,{map: maps.terrazzo || null, normalMap: maps.terrazzoNormal || null, roughnessMap:maps.terrazzoRough || null},2.1),
    asphalt: mat("Weathered asphalt",0x5c6265,{map:maps.quay || null, normalMap:maps.quayNormal || null,roughness:0.98},4.6),
    court: mat(
      "Acrylic court",
      0x588982,
      { map: maps.wall, roughness: 0.92 },
      19.2,
    ),
    terracotta: mat("Canvas red", 0xba654c, {
      roughness: 0.91,
      side: T.DoubleSide,
    }),
    sand: mat(
      "Riding sand",
      0xd8b586,
      { map: maps.shingle, roughness: 1 },
      3.3,
    ),
    gravel: mat(
      "Graded ballast",
      0xaaa399,
      { map: maps.shingle, roughness: 0.98 },
      3.3,
    ),
    quay: mat(
      "Quay paving",
      0xd1b79f,
      { map: maps.quay || maps.wall, normalMap: maps.quayNormal || maps.wallNormal, roughnessMap: maps.quayRough || null, roughness: 0.92 },
      3.5,
    ),
    plaster: mat(
      "Limewash",
      cream,
      { map: maps.wall, normalMap: maps.wallNormal },
      2.6,
    ),
    brick: mat(
      "Weathered masonry",
      0xe9d1b7,
      {
        map: maps.brick || maps.wall,
        normalMap: maps.brickNormal || maps.wallNormal,
        roughnessMap: maps.brickRough || null,
      },
      2.8,
    ),
    concrete: mat(
      "Cast concrete",
      0xc5c9c4,
      { map: maps.concrete || maps.wall, normalMap: maps.concreteNormal || maps.wallNormal, roughnessMap: maps.concreteRough || null, roughness: .95, normalScale: new T.Vector2(.70,.70) },
      2.8,
    ),
    timber: mat(
      "Weathered timber",
      0xcfb391,
      { map: maps.timber, normalMap: maps.timberNormal },
      2.05,
    ),
    siding: mat(
      "Painted timber",
      map.id === "farm" ? 0x995640 : map.id === "forest" ? 0x968b70 : 0xae9780,
      { map: maps.timber, normalMap: maps.timberNormal },
      2.3,
    ),
    roof: mat(
      "Standing seam roof",
      ink,
      {
        map: maps.roof,
        normalMap: maps.roofNormal,
        roughnessMap: maps.roofRough,
      },
      2.45,
    ),
    sidingMetal: mat(
      "Profiled metal cladding",
      cream,
      {
        map: maps.roof,
        normalMap: maps.roofNormal,
        roughnessMap: maps.roofRough,
        metalness: 0.18,
      },
      3.05,
    ),
    ink: mat("Painted steel", ink, { roughness: 0.52, metalness: 0.28 }),
    accent: mat("Regional enamel", accent, {
      roughness: 0.54,
      metalness: 0.14,
    }),
    pale: mat("Ivory trim", 0xd7d4b8),
    steel: mat("Galvanised steel", 0x949d99, {
      metalness: 0.52,
      roughness: 0.44,
    }),
    dark: mat("Iron and rubber", 0x262f30, { metalness: 0.16 }),
    wood: mat(
      "Heartwood",
      0x76573e,
      { map: maps.timber, normalMap: maps.timberNormal },
      1.6,
    ),
    grain: mat("Dried grass", 0xcba964),
    rock: mat(
      "Outcrop",
      map.id === "gorge" ? 0xbc8b64 : 0x8b8d85,
      { map: maps.rock, normalMap: maps.normal },
      2.7,
    ),
    glass: mat("Insulated glass", 0x8ba7a8, {
      transparent: true,
      opacity: 0.32,
      roughness: 0.18,
      metalness: 0.32,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    blue: mat("Marine blue", 0x315e70),
    rust: mat("Iron oxide", 0x9b5540),
    yellow: mat("Signal yellow", 0xf5b948),
    instrument: mat("Instrument face", 0x294946, {
      roughness: 0.24,
      emissive: 0x213328,
      emissiveIntensity: 0.38,
    }),
    tire: mat("Rubber", 0x252722),
    red: mat("Rescue red", 0xc95537),
    leaf: mat("Needles", 0x546848),
    pv: mat("Photovoltaic glass", 0x253e5b, {
      roughness: 0.23,
      metalness: 0.42,
    }),
    light: mat("Lamp", 0xffe2a4, {
      emissive: 0xffd590,
      emissiveIntensity: 0.8,
    }),
    shade: mat("Contact shadow", 0x272c26, {
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    wire: mat("Radome ribs", 0x637b83, { wireframe: true, metalness: 0.22 }),
  };
  M.shade.userData.noShadow = true;
  M.glass.userData.noShadow = true;
  const treeMaps = maps.pines?.length
    ? maps.pines
    : [0, 1, 2].map((i) => {
        const t = loader.load("/materials/shorepine" + i + ".webp");
        t.colorSpace = T.SRGBColorSpace;
        textures.push(t);
        return t;
      });
  M.pines = treeMaps.map((map, i) =>
    mat("Shore pine " + i, 0xf1efe1, {
      map,
      alphaTest: 0.44,
      side: T.DoubleSide,
      roughness: 1,
    }),
  );
  M.sign = (label, info = "", tone = "#2a4645") => {
    const key = label + info;
    if (labels.has(key)) return labels.get(key);
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 132;
    const d = c.getContext("2d");
    d.fillStyle = tone;
    d.fillRect(0, 0, 512, 132);
    d.strokeStyle = "#d1ceac";
    d.lineWidth = 3;
    d.strokeRect(8, 8, 496, 116);
    d.fillStyle = "#f4efce";
    d.textAlign = "center";
    d.font = "bold 51px system-ui,sans-serif";
    d.fillText(label, 256, 68, 470);
    d.font = "600 20px system-ui,sans-serif";
    d.fillStyle = "#d6d9c7";
    d.fillText(info, 256, 102, 475);
    for (const x of [17, 495])
      for (const y of [18, 113]) {
        d.fillStyle = "#858d81";
        d.fillRect(x - 2, y - 2, 4, 4);
      }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    textures.push(tex);
    const m = mat("Enamel sign", 0xffffff, { map: tex, roughness: 0.65 });
    labels.set(key, m);
    return m;
  };
  return {
    M,
    dispose() {
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
