// 角色美术：Kenney Animal Pack Remastered（CC0）5 物种原图 +
// 自绘 3 物种（鹈鹕/猫/乌龟，严格遵循 Kenney 圆 blob 语言），见 art-inbox/
// 纹理 key：`rider-<id>`，由 BootScene 从 assets/riders/ 预加载。
// 颜色选择保留给玩家身份标识：车座毯 + 名字条，不再给动物本体染色。
//
// ---- 物种同步兼容说明（必读）----
// server.js 的 profile 白名单写死只认 'pelican'/'croc'，且按约束不可改服务端。
// 因此 8 物种的真实 id 通过 update 包的 angle 字段透传（服务端对 angle 只做数字透传）：
//   angle = 物种索引×1000 + (倾斜角°+180)
// 远端用 decodeAngle() 还原物种与倾斜角；本地渲染一律以 store.me.species 为准。
// 若将来服务端放行白名单（如改为 /^[a-z]{1,16}$/），可直接用快照的 species 字段，此处兼容层可删.

export const PALETTE = ['#ff6b6b', '#ffa502', '#2ed573', '#1e90ff', '#a55eea', '#ff7f50'];

export const SPECIES = [
  { id: 'pelican', name: '鹈鹕', emoji: '🦤' },
  { id: 'croc',    name: '鳄鱼', emoji: '🐊' },
  { id: 'duck',    name: '鸭子', emoji: '🦆' },
  { id: 'frog',    name: '青蛙', emoji: '🐸' },
  { id: 'rabbit',  name: '兔子', emoji: '🐰' },
  { id: 'cat',     name: '猫咪', emoji: '🐱' },
  { id: 'penguin', name: '企鹅', emoji: '🐧' },
  { id: 'turtle',  name: '乌龟', emoji: '🐢' },
];

export function riderKey(species) {
  return `rider-${species}`;
}

export function speciesIndex(id) {
  const i = SPECIES.findIndex(s => s.id === id);
  return i < 0 ? 0 : i;
}

// angle 透传编码：idx*1000 + (leanDeg+180)，见文件头兼容说明
export function encodeAngle(idx, leanDeg) {
  const l = Math.max(-180, Math.min(180, Math.round(leanDeg))) + 180;
  return idx * 1000 + l;
}
export function decodeAngle(v) {
  v = Math.round(+v || 0);
  const idx = Math.floor(v / 1000);
  return {
    idx: Math.max(0, Math.min(SPECIES.length - 1, idx)),
    lean: (v - idx * 1000) - 180,
  };
}

// ---- 公共自行车（参考 pelican_bicycle 风格：砖红车架 + 墨线 + 米白胎）----
const INK = 0x304941;
function drawBike(g) {
  const F = 0xad4c37, HL = 0xe48966; // 砖红车架 + 高光
  const frame = () => {
    g.lineBetween(22, 48, 48, 22);
    g.lineBetween(48, 22, 74, 48);
    g.lineBetween(48, 22, 40, 48);
    g.lineBetween(40, 48, 22, 48);
    g.lineBetween(74, 48, 79, 28);
    g.lineBetween(74, 32, 84, 32);
    g.lineBetween(40, 48, 38, 36);
  };
  g.lineStyle(10, INK, 1); frame();   // 墨线打底
  g.lineStyle(6.5, F, 1); frame();    // 砖红车架
  g.lineStyle(2.2, HL, 1); frame();   // 高光
  g.lineStyle(2.5, INK, 1); g.strokeCircle(48, 48, 7);
  g.fillStyle(0xeadcbd, 1); g.fillCircle(48, 48, 5);
  // 车座 + 车把套
  g.fillStyle(INK, 1); g.fillRoundedRect(29, 31, 18, 7, 3);
  g.fillStyle(INK, 1); g.fillRoundedRect(76, 27, 12, 7, 3);
}

export function ensureRiderTextures(scene) {
  const tex = scene.textures;
  const mk = (key, w, h, draw) => {
    if (tex.exists(key)) return;
    const g = scene.add.graphics();
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  mk('__blank', 8, 8, () => {});
  mk('fx-shadow', 72, 20, (g) => { g.fillStyle(0x000000, 1); g.fillEllipse(36, 10, 64, 13); });
  mk('fx-wheel', 32, 32, (g) => {
    // 米白胎 + 墨线 + 鼠尾草辐条（参考风格）
    g.lineStyle(6, 0xeceddb, 1); g.strokeCircle(16, 16, 11);
    g.lineStyle(2.5, INK, 1); g.strokeCircle(16, 16, 13.5);
    g.lineStyle(2.5, INK, 1); g.strokeCircle(16, 16, 8.5);
    g.lineStyle(1.6, 0x718681, 1);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      g.lineBetween(16, 16, 16 + 7.5 * Math.cos(a), 16 + 7.5 * Math.sin(a));
    }
    g.fillStyle(INK, 1); g.fillCircle(16, 16, 3);
  });
  mk('fx-leg', 12, 24, (g) => {
    g.fillStyle(0x8a7a5f, 1); g.fillRoundedRect(1, 2, 10, 20, 5);
    g.fillStyle(0xa89880, 1); g.fillRoundedRect(3, 4, 4, 14, 2);
  });
  mk('bike-frame', 96, 64, drawBike);
  // 车座毯：白色底，运行时按玩家颜色 tint，是玩家身份标识
  mk('fx-blanket', 34, 14, (g) => {
    g.fillStyle(0xffffff, 1); g.fillRoundedRect(0, 0, 34, 14, 6);
    g.fillStyle(0x000000, 0.12); g.fillRoundedRect(0, 9, 34, 5, 3);
  });
}

// 角色贴图为 200px 墨线圆 blob，底部锚点坐在车座上；配合场景 zoom out，角色更小
const RIDER_SCALE = 0.55;
const RIDER_BASE_Y = 4;

export function createRiderView(scene, species, color) {
  ensureRiderTextures(scene);
  const outer = scene.add.container(0, 0);
  const inner = scene.add.container(0, 0);
  const shadow = scene.add.image(0, 27, 'fx-shadow').setAlpha(0.3);
  const wheelB = scene.add.image(-26, 16, 'fx-wheel');
  const frame = scene.add.image(0, 0, 'bike-frame');
  const wheelF = scene.add.image(26, 16, 'fx-wheel');
  const blanket = scene.add.image(-10, 1, 'fx-blanket');
  if (color) blanket.setTint(Phaser.Display.Color.HexStringToColor(color).color);
  const rider = scene.add.image(0, RIDER_BASE_Y, riderKey(species))
    .setOrigin(0.5, 1)
    .setScale(RIDER_SCALE);
  const legL = scene.add.image(-8, 2, 'fx-leg').setOrigin(0.5, 0.15);
  const legR = scene.add.image(8, 2, 'fx-leg').setOrigin(0.5, 0.15);
  outer.add([shadow, inner]);
  inner.add([wheelB, frame, wheelF, blanket, legL, legR, rider]);
  outer.setDepth(10);
  const parts = [wheelB, frame, wheelF, rider, legL, legR];
  return {
    outer, inner, shadow, wheelB, wheelF, frame, rider, legL, legR, blanket, parts,
    pedalPhase: Math.random() * 6, riderBaseY: RIDER_BASE_Y,
    setSpeciesColor(s, c) {
      rider.setTexture(riderKey(s));
      if (c) blanket.setTint(Phaser.Display.Color.HexStringToColor(c).color);
    },
    setTintAll(t) { for (const p of parts) p.setTint(t); blanket.setTint(t); },
    clearTintAll() { for (const p of parts) p.clearTint(); if (color) blanket.setTint(Phaser.Display.Color.HexStringToColor(color).color); else blanket.clearTint(); },
  };
}

// 每帧更新可动部件：车轮转 / 踩踏板 / 倾斜 / 拉伸 / 静止起伏
export function updateRiderView(view, o) {
  const { facing = 1, lean = 0, speed = 0, dt = 0.016, time = 0, state = 'cruise' } = o;
  const k = Math.min(speed / 330, 1) * 0.10;
  view.outer.setScale(facing * (1 + k), 1 - k * 0.55);
  if (state !== 'falling') view.inner.setRotation(lean);
  const w = speed * dt * 0.12;
  view.wheelB.rotation += w;
  view.wheelF.rotation += w;
  view.pedalPhase += dt * (1.5 + speed * 0.045);
  const s = Math.sin(view.pedalPhase);
  view.legL.setRotation(s * 0.5);
  view.legR.setRotation(-s * 0.5);
  view.rider.y = view.riderBaseY + (speed < 30 ? Math.sin(time * 0.004) * 1.6 : Math.sin(view.pedalPhase * 2) * 1.0);
}
