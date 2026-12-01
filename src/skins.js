// Characters players can wear. The rescuer is free; the rest are bought with points.
// Hero characters share one body rig (male/female), a skin tone, a hairstyle and a
// painted jumpsuit with trim and boots.
export const SKINS = Object.freeze([
  { id: "rescuer", name: "救援队员", price: 0, kind: "rescuer", blurb: "橙色工装的老队员" },
  { id: "swift", name: "疾风", price: 120, kind: "hero", body: "male", tone: "light", hair: "simpleparted", suit: 0x2f6fd6, trim: 0xf2f4f7, boots: 0x1c2330, blurb: "蓝白速干服，利落短发" },
  { id: "dawn", name: "晨星", price: 150, kind: "hero", body: "female", tone: "light", hair: "long", suit: 0xf4c542, trim: 0x2b2b33, boots: 0x3a2c22, blurb: "亮黄救生服，长发" },
  { id: "night", name: "夜行者", price: 150, kind: "hero", body: "male", tone: "dark", hair: "buzzed", extra: "beard", suit: 0x23262e, trim: 0x7cf0c5, boots: 0x111317, blurb: "黑色潜行服，荧光滚边" },
  { id: "blaze", name: "赤焰", price: 180, kind: "hero", body: "female", tone: "dark", hair: "buns", suit: 0xd8432f, trim: 0xffd27a, boots: 0x2a1a14, blurb: "消防红，金色条纹" },
  { id: "tide", name: "潮汐", price: 250, kind: "hero", body: "female", tone: "light", hair: "buzzedfemale", suit: 0x1fa99a, trim: 0xe8fff9, boots: 0x123b38, blurb: "海蓝潜水服" },
  { id: "steel", name: "钢铁卫士", price: 250, kind: "hero", body: "male", tone: "light", hair: "buzzed", suit: 0x8f9aa8, trim: 0x3d4652, boots: 0x22272e, blurb: "灰钢防护服" },
  { id: "lava", name: "熔岩", price: 320, kind: "hero", body: "male", tone: "dark", hair: "simpleparted", extra: "beard", suit: 0x2a1b17, trim: 0xff7a2f, boots: 0x140d0b, blurb: "焦黑外套，熔岩纹边" },
]);
export const skinById = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const validSkin = (id) => (Object.hasOwn(skinById, id) ? id : "rescuer");
