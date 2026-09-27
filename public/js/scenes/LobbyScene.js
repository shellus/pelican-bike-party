import { ensureRiderTextures } from '../sprites.js';
import { createRide } from '../ride.js';
import { PlayerManager } from '../players.js';
import { store } from '../state.js';
import { initFx, fx } from '../fx.js';
import { sfx } from '../sfx.js';

// 大厅场景：参考 pelican_bicycle_20260905_xx.html 的纸纹杂志风
// 纸底 #f8f1df / 墨线 #304941 / 天空 #e7eddf / 远山 #91afa0 / 草甸 #a9c19a / 沙地 #e5d4ac
// 相机 zoom 0.78：角色更小，视野更大；世界 1640x920
const W = 1640, H = 920;
const INK = 0x304941, INK_DK = 0x253f3d;
const PAPER = 0xf8f1df, SKY = 0xe7eddf, SUN = 0xe7ad62;
const HILLS = 0x91afa0, MEADOW = 0xa9c19a, MEADOW_DK = 0x98ad88;
const PLAZA = 0xe5d4ac, SAND_DK = 0xc8bb95, WATER = 0xabc9ba;
const WOOD = 0xa98a5f, WOOD_DK = 0x8a6c48, RED = 0xc96f5a;
const GRASS = 0x778978;

export class LobbyScene extends Phaser.Scene {
  constructor() { super('lobby'); }

  create() {
    store.scene = 'lobby';
    initFx(this);
    ensureRiderTextures(this);
    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setZoom(0.78).centerOn(W / 2, H / 2);
    this.cameras.main.fadeIn(250, 12, 10, 28);

    this.skyLayers();
    this.meadow();
    this.plaza(820, 700);

    // 参考风格纸剪云（采样 SVG cloud 路径）
    this.makeCloudTexture();
    this.clouds = [];
    const cloudDefs = [
      { n: 3, yMin: 60, yMax: 150, scale: [1.4, 2.0], speed: [6, 12], alpha: 0.95 },
      { n: 2, yMin: 140, yMax: 230, scale: [2.0, 2.8], speed: [12, 20], alpha: 0.9 },
      { n: 2, yMin: 210, yMax: 300, scale: [2.8, 3.6], speed: [20, 32], alpha: 0.85 },
    ];
    for (const def of cloudDefs) {
      for (let i = 0; i < def.n; i++) {
        const c = this.add.image(
          Phaser.Math.Between(-150, W + 150),
          Phaser.Math.Between(def.yMin, def.yMax),
          'cloud-paper'
        );
        c.setScale(Phaser.Math.FloatBetween(def.scale[0], def.scale[1]));
        c.setAlpha(def.alpha);
        this.clouds.push({ g: c, speed: Phaser.Math.FloatBetween(def.speed[0], def.speed[1]) });
      }
    }

    this.bunting(80, 170, 1560, 150);
    this.pond(260, 400);
    this.fountain(820, 700);
    this.bench(420, 660);
    this.bench(1220, 660);
    this.lampPost(600, 560);
    this.lampPost(1040, 560);
    this.flowerBed(240, 800);
    this.flowerBed(1400, 800);
    this.flowerBed(820, 560);
    this.bar(200, 570);
    this.signPost(1400, 640, '赛道入口 →');
    this.grassTufts();
    this.skyBirds();

    this.add.text(W / 2, 40, '鹈鹕骑行派对 · 大厅', {
      fontFamily: 'Georgia, "STSong", serif', fontSize: '34px', color: '#253f3d',
    }).setOrigin(0.5);
    this.add.text(W / 2, 76, '海 风 ， 慢 慢 骑', {
      fontFamily: 'Georgia, serif', fontSize: '15px', color: '#596e65',
    }).setOrigin(0.5);

    this.hintText = this.add.text(W / 2, H - 24, 'WASD / 方向键骑行 · 右侧发光门可进入赛道', {
      fontSize: '14px', color: '#253f3d',
      backgroundColor: 'rgba(248,241,223,.75)', padding: { x: 10, y: 5 }
    }).setOrigin(0.5);
    this.time.delayedCall(8000, () => this.hintText && this.hintText.setAlpha(0));

    // ---- 本机骑手 + 远端玩家同步 ----
    const sp = store.spawn || { x: 820, y: 780 };
    store.spawn = null;
    this.ride = createRide(this, { ...store.me, x: sp.x, y: sp.y });
    this.pm = new PlayerManager(this);
    this.pm.wireLocalCollision(this.ride.img, (pid, vx, vy, ox, oy) => {
      this.ride.onHit(pid, vx, vy, ox, oy);
      if (store.net) store.net.sendCrash(pid);
    });

    // 装饰物静态碰撞
    this.statics = this.physics.add.staticGroup();
    this.addSolid(240, 800, 170, 70);
    this.addSolid(1400, 800, 170, 70);
    this.addSolid(820, 560, 170, 70);
    this.addSolid(200, 560, 190, 70);
    this.addSolid(820, 690, 200, 80);
    this.addSolid(420, 645, 120, 60);
    this.addSolid(1220, 645, 120, 60);
    this.addSolid(600, 510, 26, 110);
    this.addSolid(1040, 510, 26, 110);
    this.physics.add.collider(this.ride.img, this.statics);

    this.cursors = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT');

    // 右侧发光传送门 -> 赛道
    this.portal = { x: 1540, y: 700, tx: 320, ty: 1300, cool: 0 };
    const pg = this.add.graphics();
    pg.lineStyle(5, INK, 1); pg.strokeEllipse(1540, 700, 100, 130);
    pg.fillStyle(PAPER, 0.9); pg.fillEllipse(1540, 700, 84, 114);
    pg.fillStyle(0x91afa0, 0.35); pg.fillEllipse(1540, 700, 84, 114);
    this.portalGfx = pg;
    this.add.text(1540, 612, '赛道', {
      fontFamily: 'Georgia, serif', fontSize: '18px', color: '#253f3d',
      backgroundColor: 'rgba(248,241,223,.85)', padding: { x: 10, y: 5 }
    }).setOrigin(0.5);

    this.fountainT = 0;
  }

  addSolid(x, y, w, h) {
    const z = this.add.zone(x, y, w, h);
    this.physics.add.existing(z, true);
    this.statics.add(z);
  }

  // ---- 天空层：纸天 + 太阳 + 远山波浪 ----
  skyLayers() {
    this.add.rectangle(0, 0, W, 470, SKY).setOrigin(0, 0);
    const g = this.add.graphics();
    // 太阳 + 光晕
    g.fillStyle(SUN, 0.22); g.fillCircle(1180, 150, 86);
    g.fillStyle(SUN, 1); g.fillCircle(1180, 150, 58);
    // 远山：两层波浪
    g.fillStyle(HILLS, 0.55);
    g.beginPath(); g.moveTo(0, 430);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, 400 + Math.sin(x * 0.006) * 26 + Math.sin(x * 0.017) * 8);
    g.lineTo(W, 470); g.lineTo(0, 470); g.closePath(); g.fillPath();
    g.fillStyle(HILLS, 1);
    g.beginPath(); g.moveTo(0, 452);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, 428 + Math.sin(x * 0.008 + 2) * 20);
    g.lineTo(W, 480); g.lineTo(0, 480); g.closePath(); g.fillPath();
  }

  // ---- 草甸 ----
  meadow() {
    this.add.rectangle(0, 440, W, H - 440, MEADOW).setOrigin(0, 0);
    const g = this.add.graphics();
    g.fillStyle(MEADOW_DK, 0.5);
    const spots = [[350, 620, 150, 50], [1290, 640, 170, 55], [820, 480, 220, 60], [120, 480, 130, 45], [1520, 480, 120, 45]];
    for (const [x, y, w, h] of spots) g.fillEllipse(x, y, w, h);
  }

  // ---- 中央沙地小广场 ----
  plaza(x, y) {
    const g = this.add.graphics();
    g.fillStyle(PLAZA, 1); g.fillEllipse(x, y, 1100, 230);
    g.lineStyle(3, SAND_DK, 1); g.strokeEllipse(x, y, 1100, 230);
    g.lineStyle(3, SAND_DK, 0.8);
    for (let dx = -440; dx <= 440; dx += 88) {
      g.lineBetween(x + dx, y - 8, x + dx + 44, y - 8);
      g.lineBetween(x + dx, y + 8, x + dx + 44, y + 8);
    }
  }

  // ---- 参考 cloud 路径采样成纸纹理 ----
  makeCloudTexture() {
    if (this.textures.exists('cloud-paper')) return;
    // M0 26 C2 10 19 5 32 12 C40 -9 74 -6 80 14 C98 6 114 15 116 26 Z
    const segs = [
      [[0, 26], [2, 10], [19, 5], [32, 12]],
      [[32, 12], [40, -9], [74, -6], [80, 14]],
      [[80, 14], [98, 6], [114, 15], [116, 26]],
    ];
    const pts = [];
    for (const [p0, p1, p2, p3] of segs) {
      for (let t = 0; t <= 1.0001; t += 0.06) {
        const u = 1 - t;
        pts.push(new Phaser.Geom.Point(
          3 * (u * u * u * p0[0] + u * u * t * p1[0] + u * t * t * p2[0] + t * t * t * p3[0]),
          3 * (u * u * u * p0[1] + u * u * t * p1[1] + u * t * t * p2[1] + t * t * t * p3[1]) + 40
        ));
      }
    }
    const g = this.add.graphics();
    g.fillStyle(PAPER, 1);
    g.fillPoints(pts, true);
    g.generateTexture('cloud-paper', 360, 130);
    g.destroy();
  }

  // ---- 彩旗：墨线绳 + 低饱和三角旗 ----
  bunting(x0, y0, x1, y1) {
    const g = this.add.graphics();
    const mx = (x0 + x1) / 2;
    const sag = Math.max(y0, y1) + 60;
    const cx = mx, cy = 2 * sag - (y0 + y1) / 2;
    const pos = (t) => {
      const u = 1 - t;
      return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1];
    };
    g.lineStyle(4, INK, 1);
    g.beginPath();
    const [sx, sy] = pos(0); g.moveTo(sx, sy);
    for (let t = 0.05; t <= 1.001; t += 0.05) { const [px, py] = pos(t); g.lineTo(px, py); }
    g.strokePath();
    g.fillStyle(WOOD_DK, 1);
    g.fillRect(x0 - 5, y0, 10, 500 - y0);
    g.fillRect(x1 - 5, y1, 10, 500 - y1);
    const cols = [0xc96f5a, 0xe7ad62, 0x91afa0, 0x7fa3b8, 0xb08ab8];
    const n = 26;
    for (let i = 0; i < n; i++) {
      const [px, py] = pos((i + 0.5) / n);
      g.fillStyle(cols[i % cols.length], 1);
      g.fillTriangle(px - 13, py + 3, px + 13, py + 3, px, py + 30);
      g.lineStyle(2, INK, 0.6);
      g.strokeTriangle(px - 13, py + 3, px + 13, py + 3, px, py + 30);
    }
  }

  // ---- 池塘：鼠尾草水面 + 荷叶 ----
  pond(x, y) {
    const g = this.add.graphics();
    g.lineStyle(4, INK, 1); g.fillStyle(WATER, 1); g.fillEllipse(x, y, 260, 130);
    g.strokeEllipse(x, y, 260, 130);
    g.lineStyle(2.5, PAPER, 0.7);
    g.strokeEllipse(x + 45, y + 10, 95, 30);
    g.strokeEllipse(x - 60, y - 5, 65, 22);
    for (const [lx, ly] of [[x - 55, y + 14], [x + 45, y - 18], [x + 80, y + 24]]) {
      g.fillStyle(0x7fa382, 1); g.fillCircle(lx, ly, 17);
      g.lineStyle(2.5, INK, 1); g.strokeCircle(lx, ly, 17);
    }
    g.fillStyle(0xd8a7a0, 1);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      g.fillEllipse(x + 45 + Math.cos(a) * 11, y - 18 + Math.sin(a) * 11, 13, 21);
    }
    g.fillStyle(0xe7ad62, 1); g.fillCircle(x + 45, y - 18, 6.5);
    g.lineStyle(2.5, INK, 1); g.strokeCircle(x + 45, y - 18, 6.5);
  }

  // ---- 喷泉：石色 + 墨线 ----
  fountain(x, y) {
    const g = this.add.graphics();
    g.fillStyle(0xd9d2bd, 1); g.fillEllipse(x, y, 210, 76);
    g.lineStyle(4, INK, 1); g.strokeEllipse(x, y, 210, 76);
    g.fillStyle(WATER, 1); g.fillEllipse(x, y - 4, 150, 48);
    g.lineStyle(3, INK, 1); g.strokeEllipse(x, y - 4, 150, 48);
    g.fillStyle(0xcfc7ae, 1); g.fillRoundedRect(x - 15, y - 120, 30, 120, 9);
    g.lineStyle(4, INK, 1); g.strokeRoundedRect(x - 15, y - 120, 30, 120, 9);
    g.fillStyle(0xd9d2bd, 1); g.fillEllipse(x, y - 122, 96, 32);
    g.lineStyle(4, INK, 1); g.strokeEllipse(x, y - 122, 96, 32);
    g.fillStyle(WATER, 1); g.fillEllipse(x, y - 124, 74, 22);
    g.lineStyle(3, INK, 0.8);
    for (const dx of [-30, -15, 0, 15, 30]) {
      const x0 = x, y0 = y - 138;
      const cx = x + dx * 1.7, cy = y - 106;
      const x1 = x + dx * 2.3, y1 = y - 62;
      g.beginPath(); g.moveTo(x0, y0);
      for (let t = 0.1; t <= 1.001; t += 0.1) {
        const u = 1 - t;
        g.lineTo(u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1);
      }
      g.strokePath();
    }
  }

  // ---- 长椅 ----
  bench(x, y) {
    const g = this.add.graphics();
    g.fillStyle(INK, 1);
    g.fillRect(x - 52, y - 26, 11, 32); g.fillRect(x + 41, y - 26, 11, 32);
    g.fillRect(x - 52, y - 62, 11, 24); g.fillRect(x + 41, y - 62, 11, 24);
    g.fillStyle(WOOD, 1);
    g.fillRoundedRect(x - 60, y - 64, 120, 15, 5);
    g.fillRoundedRect(x - 60, y - 42, 120, 15, 5);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(x - 60, y - 64, 120, 15, 5);
    g.strokeRoundedRect(x - 60, y - 42, 120, 15, 5);
  }

  // ---- 路灯 ----
  lampPost(x, y) {
    const g = this.add.graphics();
    g.fillStyle(SUN, 0.14); g.fillCircle(x, y - 132, 52);
    g.fillStyle(INK, 1); g.fillRect(x - 5, y - 128, 10, 128);
    g.fillStyle(INK, 1); g.fillEllipse(x, y, 32, 11);
    g.fillStyle(INK, 1); g.fillRoundedRect(x - 17, y - 152, 34, 26, 7);
    g.fillStyle(0xf2d38a, 1); g.fillRoundedRect(x - 11, y - 146, 22, 14, 4);
  }

  // ---- 花坛 ----
  flowerBed(x, y) {
    const g = this.add.graphics();
    g.fillStyle(WOOD_DK, 1); g.fillEllipse(x, y, 170, 70);
    g.lineStyle(4, INK, 1); g.strokeEllipse(x, y, 170, 70);
    g.fillStyle(0x6f5b3f, 1); g.fillEllipse(x, y - 4, 150, 56);
    const cols = [0xc96f5a, 0xe7ad62, 0xb08ab8, 0xd88a4e, 0xc25e4e];
    for (let i = 0; i < 10; i++) {
      const fx = x - 62 + (i % 5) * 31 + Phaser.Math.Between(-6, 6);
      const fy = y - 24 + Math.floor(i / 5) * 26 + Phaser.Math.Between(-5, 5);
      g.lineStyle(3, GRASS, 1); g.lineBetween(fx, fy + 12, fx, fy);
      g.fillStyle(cols[i % 5], 1);
      for (let p = 0; p < 5; p++) {
        const a = p * Math.PI * 2 / 5;
        g.fillCircle(fx + Math.cos(a) * 7, fy + Math.sin(a) * 7, 5);
      }
      g.lineStyle(2, INK, 0.7); g.strokeCircle(fx, fy, 9);
      g.fillStyle(0xf2d38a, 1); g.fillCircle(fx, fy, 4);
    }
  }

  // ---- 吧台 ----
  bar(x, y) {
    const g = this.add.graphics();
    g.fillStyle(WOOD_DK, 1);
    g.fillRect(x - 100, y - 126, 9, 126); g.fillRect(x + 91, y - 126, 9, 126);
    for (let i = 0; i < 10; i++) {
      g.fillStyle(i % 2 ? RED : PAPER, 1);
      g.fillTriangle(x - 110 + i * 22, y - 126, x - 110 + (i + 1) * 22, y - 126, x - 110 + i * 22 + 11, y - 100);
    }
    g.lineStyle(3, INK, 1);
    g.beginPath(); g.moveTo(x - 110, y - 126);
    for (let i = 0; i <= 10; i++) g.lineTo(x - 110 + i * 22 + (i % 2 ? 11 : 0), y - 126 + (i % 2 ? 26 : 0));
    g.strokePath();
    g.fillStyle(INK, 1); g.fillRect(x - 114, y - 132, 228, 9);
    g.fillStyle(WOOD, 1); g.fillRoundedRect(x - 95, y - 50, 190, 50, 6);
    g.lineStyle(4, INK, 1); g.strokeRoundedRect(x - 95, y - 50, 190, 50, 6);
    for (const dx of [-52, -18, 18, 52]) {
      g.fillStyle(0xf2d38a, 1); g.fillRect(x + dx, y - 68, 11, 18);
      g.lineStyle(2.5, INK, 1); g.strokeRect(x + dx, y - 68, 11, 18);
    }
    this.add.text(x, y - 88, '吧台', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#253f3d',
    }).setOrigin(0.5);
  }

  signPost(x, y, label) {
    const g = this.add.graphics();
    g.fillStyle(WOOD_DK, 1); g.fillRect(x - 5, y - 76, 10, 76);
    g.fillStyle(PAPER, 1); g.fillRoundedRect(x - 86, y - 118, 172, 46, 9);
    g.lineStyle(4, INK, 1); g.strokeRoundedRect(x - 86, y - 118, 172, 46, 9);
    this.add.text(x, y - 95, label, {
      fontFamily: 'Georgia, serif', fontSize: '19px', color: '#253f3d',
    }).setOrigin(0.5);
  }

  // ---- 参考式三笔草叶 ----
  grassTufts() {
    const g = this.add.graphics();
    g.lineStyle(3.5, GRASS, 1);
    const spots = [[330, 760], [560, 830], [1090, 830], [1330, 740], [960, 470], [700, 470], [150, 700], [1490, 700], [480, 470]];
    for (const [x, y] of spots) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y - 20); g.strokePath();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y - 26); g.strokePath();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 11, y - 17); g.strokePath();
    }
  }

  // ---- 天空小鸟剪影（参考式 "m" 曲线，手动采样二次贝塞尔） ----
  skyBirds() {
    const g = this.add.graphics();
    g.lineStyle(2.5, 0x819d8c, 1);
    const bird = (x, y, s) => {
      for (const dir of [-1, 1]) {
        const x0 = x, y0 = y, cx = x + dir * 7 * s, cy = y - 10 * s, x1 = x + dir * 14 * s, y1 = y;
        g.beginPath(); g.moveTo(x0, y0);
        for (let t = 0.1; t <= 1.001; t += 0.1) {
          const u = 1 - t;
          g.lineTo(u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1);
        }
        g.strokePath();
      }
    };
    bird(420, 250, 1); bird(470, 268, 0.8); bird(1050, 300, 1.1); bird(1100, 282, 0.7);
  }

  update(time, delta) {
    const dt = Math.min(Math.max(delta / 1000, 0), 0.05);
    for (const c of this.clouds) {
      c.g.x += c.speed * dt;
      if (c.g.x > W + 200) c.g.x = -200;
    }
    if (this.portalGfx) this.portalGfx.setAlpha(0.72 + 0.28 * Math.sin(time * 0.005));
    if (time - this.fountainT > 420) {
      this.fountainT = time;
      fx.splash(820 + Phaser.Math.Between(-45, 45), 636 + Phaser.Math.Between(-10, 10));
    }
    if (!this.ride) return;
    this.portal.cool = Math.max(0, this.portal.cool - dt);
    const k = this.cursors;
    const keys = {
      w: k.W.isDown || k.UP.isDown,
      a: k.A.isDown || k.LEFT.isDown,
      s: k.S.isDown || k.DOWN.isDown,
      d: k.D.isDown || k.RIGHT.isDown,
    };
    const out = this.ride.update(keys, delta, this.portal);
    if (out.portalEvent) {
      sfx.portal();
      store.spawn = { x: out.portalEvent.x, y: out.portalEvent.y };
      if (store.net) store.net.sendScene('track');
      this.scene.start('track');
      return;
    }
    const v = this.ride.img.body.velocity;
    if (store.net) store.net.sendUpdate({
      x: out.x, y: out.y,
      vx: Math.round(v.x), vy: Math.round(v.y),
      angle: this.ride.getNetAngle(),
      falling: this.ride.falling, scene: 'lobby',
    });
    this.pm.sync(store.players || [], store.me.pid, 'lobby');
    this.pm.update(time, delta);
  }
}
