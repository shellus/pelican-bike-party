// 特效系统：粒子池 + 震屏 + 白闪 + hit-stop（果汁按事件重要性分级）
import { TUNE } from './tuning.js';

export function ensureFxTextures(scene) {
  const tex = scene.textures;
  const mk = (key, draw, w, h) => {
    if (tex.exists(key)) return;
    const g = scene.add.graphics();
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  mk('fx-dot', (g) => { g.fillStyle(0xffffff, 1); g.fillCircle(6, 6, 5); }, 12, 12);
  mk('fx-star', (g) => {
    g.fillStyle(0xffffff, 1);
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 9 : 4, a = -Math.PI / 2 + i * Math.PI / 5;
      pts.push(new Phaser.Geom.Point(10 + Math.cos(a) * r, 10 + Math.sin(a) * r));
    }
    g.fillPoints(pts, true);
  }, 20, 20);
  mk('fx-drop', (g) => {
    g.fillStyle(0xabc9ba, 1);
    g.fillTriangle(6, 0, 1, 10, 11, 10);
    g.fillCircle(6, 10, 5);
  }, 12, 16);
}

// 模块级特效单例：initFx(scene) 填充实现；场景 create 之前调用则为空操作，保证不报错
export const fx = {
  burst() {}, dust() {}, splash() {},
  shakeSmall() {}, shakeMedium() {}, whiteFlash() {}, hitStop() {},
};

export function initFx(scene) {
  ensureFxTextures(scene);
  // 爆发粒子池（复用，不频繁创建销毁）
  const burstE = scene.add.particles(0, 0, 'fx-star', {
    speed: { min: 60, max: 280 },
    lifespan: { min: 250, max: 650 },
    scale: { start: 1, end: 0 },
    rotate: { min: 0, max: 360 },
    quantity: 0, emitting: false,
  });
  burstE.setDepth(900);
  // 尘土粒子池
  const dustE = scene.add.particles(0, 0, 'fx-dot', {
    speed: { min: 20, max: 100 },
    lifespan: { min: 300, max: 700 },
    scale: { start: 0.9, end: 0 },
    alpha: { start: 0.65, end: 0 },
    quantity: 0, emitting: false,
  });
  dustE.setDepth(850);
  // 水花粒子池
  const splashE = scene.add.particles(0, 0, 'fx-drop', {
    speed: { min: 40, max: 160 },
    lifespan: { min: 350, max: 800 },
    scale: { start: 1, end: 0.4 },
    gravityY: 300,
    quantity: 0, emitting: false,
  });
  splashE.setDepth(860);
  // 白闪全屏矩形
  const flash = scene.add.rectangle(0, 0, 1280, 720, 0xffffff)
    .setOrigin(0).setAlpha(0).setDepth(950).setScrollFactor(0);

  const S = TUNE.feel;
  // 填充模块级 fx 单例：各模块 import { fx } 后直接调用，无需传 scene
  Object.assign(fx, {
    burst(x, y, kind = 'crash') {
      const P = TUNE.particles;
      const cfg = {
        crash: { n: P.crash, color: 0xffd166 },
        bump: { n: P.bump, color: 0xffffff },
        portal: { n: P.portal, color: 0x91afa0 },
      }[kind] || { n: 12, color: 0xffffff };
      burstE.setParticleTint(cfg.color);
      burstE.explode(cfg.n, x, y);
    },
    dust(x, y, n = 3) {
      dustE.setParticleTint(0xd8cfae);
      dustE.explode(n, x, y);
    },
    // 草地减速：草绿色草屑
    grass(x, y, n = 4) {
      dustE.setParticleTint(0x778978);
      dustE.explode(n, x, y);
    },
    splash(x, y, n = 8) {
      splashE.explode(n, x, y);
    },
    shakeSmall() { scene.cameras.main.shake(S.shakeSmall.dur, S.shakeSmall.int); },
    shakeMedium() { scene.cameras.main.shake(S.shakeMedium.dur, S.shakeMedium.int); },
    whiteFlash(a = S.flashAlpha) {
      flash.setAlpha(0);
      scene.tweens.add({
        targets: flash, alpha: a, duration: 45, yoyo: true,
        onComplete: () => flash.setAlpha(0),
      });
    },
    // 撞击定格：暂停物理世界 ms 毫秒（真实时间恢复）
    hitStop(ms) {
      try {
        scene.physics.world.pause();
        setTimeout(() => { try { scene.physics.world.resume(); } catch (e) {} }, ms);
      } catch (e) {}
    },
  });
  return fx;
}
