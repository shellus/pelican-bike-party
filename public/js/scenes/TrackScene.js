import { ensureRiderTextures } from '../sprites.js';
import { createRide } from '../ride.js';
import { PlayerManager } from '../players.js';
import { store } from '../state.js';
import { TUNE } from '../tuning.js';
import { initFx } from '../fx.js';
import { sfx } from '../sfx.js';

// 赛道场景：自由形态大世界（不再是椭圆）
// 参考 pelican_bicycle 风格：纸天 / 墨线 / 沙土路 #e5d4ac + 路面虚线 #a59673
// 世界 2560x1600，相机 zoom 0.78 跟随玩家
const W = 2560, H = 1600;
const INK = 0x304941;
const SKY = 0xe7eddf, SUN = 0xe7ad62, PAPER = 0xf8f1df;
const HILLS = 0x91afa0, MEADOW = 0xa9c19a, MEADOW_DK = 0x98ad88;
const PLAZA = 0xe5d4ac, SAND_DK = 0xc8bb95, DASH = 0xa59673;
const GRASS = 0x778978, WOOD_DK = 0x8a6c48, RED = 0xc96f5a;

// 蜿蜒闭环赛道（世界坐标）
const PATH = [
  [400, 1200], [800, 1290], [1200, 1190], [1600, 1270], [2000, 1130],
  [2260, 860], [2160, 600], [1860, 480], [1510, 560], [1210, 440],
  [860, 520], [600, 430], [380, 610], [450, 890],
];
const ROAD_HALF = 78;

function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// 单圈成绩格式化 m:ss.d
function fmtMs(ms) {
  const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000), d = Math.floor(ms % 1000 / 100);
  return m + ':' + String(s).padStart(2, '0') + '.' + d;
}

export class TrackScene extends Phaser.Scene {
  constructor() { super('track'); }

  create() {
    store.scene = 'track';
    initFx(this);
    ensureRiderTextures(this);
    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setBounds(0, 0, W, H);
    this.cameras.main.fadeIn(250, 12, 10, 28);

    this.skyLayers();
    this.meadow();
    this.drawRoad();
    this.startArch();
    this.scoreboard(); // 赛道中央记分牌：历史最快 / 今日最快 / 本圈
    this.tireStack(1930, 830);
    this.tireStack(1330, 700);
    this.tireStack(700, 640);
    this.trees();
    this.crowd();
    this.grassTufts();

    this.add.text(400, 1330, '海 岸 骑 行 赛', {
      fontFamily: 'Georgia, "STSong", serif', fontSize: '34px', color: '#253f3d',
    }).setOrigin(0.5);

    // ---- 本机骑手 + 远端玩家同步 ----
    const sp = store.spawn || { x: PATH[0][0], y: PATH[0][1] };
    store.spawn = null;
    this.ride = createRide(this, { ...store.me, x: sp.x, y: sp.y });
    this.cameras.main.setZoom(0.78).startFollow(this.ride.img, false, 0.08, 0.08);
    this.pm = new PlayerManager(this);
    this.pm.wireLocalCollision(this.ride.img, (pid, vx, vy, ox, oy) => {
      this.ride.onHit(pid, vx, vy, ox, oy);
      if (store.net) store.net.sendCrash(pid);
    });

    // 单圈计时：展开式路径进度（正骑累加 / 反骑扣减），绕起点一圈即计一圈
    this.lapPrev = 0;
    this.lapProg = 0;
    this.lapStart = performance.now();
    this.lapUiT = 0;

    this.cursors = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT');

    // 传送门 -> 大厅（赛道东南角）
    this.portal = { x: 2360, y: 1330, tx: 1450, ty: 700, cool: 0 };
    const pg = this.add.graphics();
    pg.lineStyle(5, INK, 1); pg.strokeEllipse(2360, 1330, 100, 130);
    pg.fillStyle(PAPER, 0.9); pg.fillEllipse(2360, 1330, 84, 114);
    pg.fillStyle(0x91afa0, 0.35); pg.fillEllipse(2360, 1330, 84, 114);
    this.portalGfx = pg;
    this.add.text(2360, 1242, '大厅', {
      fontFamily: 'Georgia, serif', fontSize: '18px', color: '#253f3d',
      backgroundColor: 'rgba(248,241,223,.85)', padding: { x: 10, y: 5 }
    }).setOrigin(0.5);
    // 指向传送门的小路
    const sg = this.add.graphics();
    sg.lineStyle(44, PLAZA, 1);
    sg.beginPath(); sg.moveTo(2130, 1150); sg.lineTo(2360, 1330); sg.strokePath();
  }

  skyLayers() {
    this.add.rectangle(0, 0, W, 420, SKY).setOrigin(0, 0);
    const g = this.add.graphics();
    g.fillStyle(SUN, 0.22); g.fillCircle(340, 140, 90);
    g.fillStyle(SUN, 1); g.fillCircle(340, 140, 60);
    g.fillStyle(HILLS, 0.55);
    g.beginPath(); g.moveTo(0, 380);
    for (let x = 0; x <= W; x += 60) g.lineTo(x, 350 + Math.sin(x * 0.004) * 28 + Math.sin(x * 0.011) * 9);
    g.lineTo(W, 420); g.lineTo(0, 420); g.closePath(); g.fillPath();
    g.fillStyle(HILLS, 1);
    g.beginPath(); g.moveTo(0, 402);
    for (let x = 0; x <= W; x += 60) g.lineTo(x, 378 + Math.sin(x * 0.005 + 2) * 22);
    g.lineTo(W, 430); g.lineTo(0, 430); g.closePath(); g.fillPath();
  }

  meadow() {
    this.add.rectangle(0, 400, W, H - 400, MEADOW).setOrigin(0, 0);
    const g = this.add.graphics();
    g.fillStyle(MEADOW_DK, 0.45);
    const spots = [[700, 900, 220, 80], [1900, 900, 240, 85], [1300, 1450, 260, 90], [300, 1450, 200, 70], [2250, 1450, 200, 70], [1000, 300, 200, 60]];
    for (const [x, y, w, h] of spots) g.fillEllipse(x, y, w, h);
  }

  // ---- 蜿蜒沙土路：宽底边 + 沙面 + 中央虚线 ----
  drawRoad() {
    const pts = PATH.map(([x, y]) => new Phaser.Geom.Point(x, y));
    const g = this.add.graphics();
    g.lineStyle(ROAD_HALF * 2 + 16, SAND_DK, 1);
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath(); g.strokePath();
    g.lineStyle(ROAD_HALF * 2, PLAZA, 1);
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath(); g.strokePath();
    // 中央虚线（参考式 #a59673）
    const dg = this.add.graphics();
    dg.fillStyle(DASH, 1);
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.floor(len / 76);
      const tang = Math.atan2(b.y - a.y, b.x - a.x);
      const ca = Math.cos(tang), sa = Math.sin(tang);
      for (let s = 0; s < steps; s += 2) {
        const t = (s + 0.5) / Math.max(steps, 1);
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        // 手动画旋转矩形虚线
        const hw = 20, hh = 3;
        dg.fillPoints([
          new Phaser.Geom.Point(x - hw * ca - hh * -sa, y - hw * sa - hh * ca),
          new Phaser.Geom.Point(x + hw * ca - hh * -sa, y + hw * sa - hh * ca),
          new Phaser.Geom.Point(x + hw * ca + hh * -sa, y + hw * sa + hh * ca),
          new Phaser.Geom.Point(x - hw * ca + hh * -sa, y - hw * sa + hh * ca),
        ], true);
      }
    }
  }

  // ---- 起点拱门（横跨路面，格旗 + 墨线） ----
  startArch() {
    const [x0, y0] = PATH[0], [x1, y1] = PATH[1];
    const tang = Math.atan2(y1 - y0, x1 - x0);
    const nx = -Math.sin(tang), ny = Math.cos(tang);
    const g = this.add.graphics();
    // 两根立柱（路面两侧）
    for (const s of [-1, 1]) {
      const px = x0 + nx * s * (ROAD_HALF + 26), py = y0 + ny * s * (ROAD_HALF + 26);
      g.fillStyle(RED, 1); g.fillRoundedRect(px - 11, py - 76, 22, 76, 5);
      g.lineStyle(3.5, INK, 1); g.strokeRoundedRect(px - 11, py - 76, 22, 76, 5);
    }
    // 横梁格旗（沿法线方向铺）
    const cols = 10, rows = 2, cw = 20, ch = 20;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const t = (i + 0.5) / cols;
        const px = (x0 + nx * -(ROAD_HALF + 26)) + (nx * 2 * (ROAD_HALF + 26)) * t;
        const py = (y0 + ny * -(ROAD_HALF + 26)) + (ny * 2 * (ROAD_HALF + 26)) * t - 96 + j * ch;
        g.fillStyle((i + j) % 2 ? 0x2b3532 : PAPER, 1);
        g.fillRect(px - cw / 2, py, cw, ch);
      }
    }
    g.lineStyle(3.5, INK, 1);
    const ax = x0 + nx * -(ROAD_HALF + 26), ay = y0 + ny * -(ROAD_HALF + 26) - 96;
    const bx = x0 + nx * (ROAD_HALF + 26), by = y0 + ny * (ROAD_HALF + 26) - 96;
    g.strokeRect(Math.min(ax, bx) - 10, Math.min(ay, by) - 4, Math.hypot(bx - ax, by - ay) + 20, rows * ch + 8);
    this.add.text(x0, y0 - 150, '起点 START', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#253f3d',
      backgroundColor: 'rgba(248,241,223,.85)', padding: { x: 10, y: 5 }
    }).setOrigin(0.5);
  }

  // ---- 赛道中央记分牌：历史最快 / 今日最快 / 本圈 ----
  scoreboard() {
    const x = 1300, y = 800;
    const g = this.add.graphics();
    for (const dx of [-170, 170]) {
      g.fillStyle(WOOD_DK, 1); g.fillRect(x + dx - 7, y - 40, 14, 190);
      g.lineStyle(3.5, INK, 1); g.strokeRect(x + dx - 7, y - 40, 14, 190);
    }
    g.fillStyle(PAPER, 1); g.fillRoundedRect(x - 220, y - 120, 440, 230, 10);
    g.lineStyle(5, INK, 1); g.strokeRoundedRect(x - 220, y - 120, 440, 230, 10);
    g.fillStyle(RED, 1); g.fillTriangle(x - 16, y - 120, x + 16, y - 120, x, y - 158);
    g.lineStyle(3, INK, 1); g.strokeTriangle(x - 16, y - 120, x + 16, y - 120, x, y - 158);
    this.add.text(x, y - 86, '记 分 牌', {
      fontFamily: 'Georgia, serif', fontSize: '28px', color: '#253f3d',
    }).setOrigin(0.5);
    const sty = { fontFamily: 'Georgia, serif', fontSize: '21px', color: '#253f3d' };
    this.lapTexts = {
      all: this.add.text(x, y - 38, '历史最快　――', sty).setOrigin(0.5),
      today: this.add.text(x, y, '今日最快　――', sty).setOrigin(0.5),
      cur: this.add.text(x, y + 40, '本圈　0:00.0', { ...sty, color: '#596e65' }).setOrigin(0.5),
    };
    fetch('/api/laptimes').then((r) => r.json()).then((d) => this.renderLaps(d)).catch(() => {});
  }

  renderLaps(d) {
    if (!this.lapTexts) return;
    const f = (r) => (r ? fmtMs(r.ms) + '　' + r.name : '――');
    this.lapTexts.all.setText('历史最快　' + f(d.allTime));
    this.lapTexts.today.setText('今日最快　' + f(d.today));
  }

  finishLap(ms) {
    fetch('/api/laptimes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ms, name: store.me.name }),
    }).then((r) => r.json()).then((d) => {
      this.renderLaps(d);
      if (d.isRecord) {
        this.ride.setBubble('新纪录！' + fmtMs(ms), 3000);
        fx.burst(1300, 700, 'portal');
        sfx.portal();
      } else {
        this.ride.setBubble('本圈 ' + fmtMs(ms), 2500);
      }
    }).catch(() => {});
  }

  // ---- 轮胎堆 ----
  tireStack(x, y) {
    const g = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const ty = y - i * 17;
      g.fillStyle(0x8a8474, 1); g.fillEllipse(x, ty, 66, 27);
      g.lineStyle(3, INK, 1); g.strokeEllipse(x, ty, 66, 27);
      g.fillStyle(0x5a5648, 1); g.fillEllipse(x, ty, 26, 11);
    }
  }

  // ---- 树木（散布，避开路面） ----
  trees() {
    const g = this.add.graphics();
    const spots = [
      [200, 900], [240, 1450], [700, 200], [1100, 200], [1500, 200], [1900, 200],
      [2300, 500], [2450, 1000], [2350, 1450], [1500, 1450], [1000, 1450],
      [180, 500], [1050, 850], [1750, 850], [1300, 1050],
    ];
    for (const [x, y] of spots) {
      if (this.roadDist(x, y) < ROAD_HALF + 120) continue;
      g.fillStyle(WOOD_DK, 1); g.fillRoundedRect(x - 9, y - 12, 18, 54, 7);
      g.lineStyle(3.5, INK, 1); g.strokeRoundedRect(x - 9, y - 12, 18, 54, 7);
      g.fillStyle(0x7fa382, 1);
      g.fillCircle(x, y - 54, 32); g.fillCircle(x - 24, y - 36, 24); g.fillCircle(x + 24, y - 36, 24);
      g.lineStyle(3.5, INK, 1);
      g.strokeCircle(x, y - 54, 32);
    }
  }

  // ---- 观众：沿一段直道外侧 ----
  crowd() {
    const g = this.add.graphics();
    const a = PATH[3], b = PATH[4];
    const cols = [0xc96f5a, 0xe7ad62, 0x91afa0, 0x7fa3b8, 0xb08ab8, 0xf8f1df];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const tang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const ox = -Math.sin(tang) * (ROAD_HALF + 60), oy = Math.cos(tang) * (ROAD_HALF + 60);
      const jx = x + ox + Phaser.Math.Between(-8, 8), jy = y + oy + Phaser.Math.Between(-10, 10);
      g.fillStyle(cols[i % cols.length], 1);
      g.fillCircle(jx, jy, 8);
      g.lineStyle(2, INK, 0.8);
      g.strokeCircle(jx, jy, 8);
    }
  }

  grassTufts() {
    const g = this.add.graphics();
    g.lineStyle(3.5, GRASS, 1);
    let placed = 0, guard = 0;
    while (placed < 40 && guard++ < 400) {
      const x = Phaser.Math.Between(80, W - 80), y = Phaser.Math.Between(460, H - 60);
      if (this.roadDist(x, y) < ROAD_HALF + 60) continue;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y - 20); g.strokePath();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y - 26); g.strokePath();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 11, y - 17); g.strokePath();
      placed++;
    }
  }

  roadDist(px, py) {
    let m = Infinity;
    for (let i = 0; i < PATH.length; i++) {
      const a = PATH[i], b = PATH[(i + 1) % PATH.length];
      m = Math.min(m, distToSeg(px, py, a[0], a[1], b[0], b[1]));
    }
    return m;
  }

  // 路面判定：到赛道折线距离 < 路宽 -> 路面，否则草地
  surface(x, y) {
    const onRoad = this.roadDist(x, y) < ROAD_HALF;
    return onRoad
      ? { drag: TUNE.move.surfaces.road.drag, maxVel: TUNE.move.surfaces.road.max, onGrass: false }
      : { drag: TUNE.move.surfaces.grass.drag, maxVel: TUNE.move.surfaces.grass.max, onGrass: true };
  }

  update(time, delta) {
    if (!this.ride) return;
    this.portal.cool = Math.max(0, this.portal.cool - Math.min(Math.max(delta / 1000, 0), 0.05));
    if (this.portalGfx) this.portalGfx.setAlpha(0.72 + 0.28 * Math.sin(time * 0.005));
    const s = this.surface(this.ride.img.x, this.ride.img.y);
    this.ride.setTerrain(s.drag, s.maxVel, s.onGrass);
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
      this.scene.start('lobby');
      return;
    }
    // ---- 单圈检测：最近路径点序号展开为连续进度，正骑满一圈即计 ----
    {
      const px = this.ride.img.x, py = this.ride.img.y;
      let ni = 0, nd = Infinity;
      for (let i = 0; i < PATH.length; i++) {
        const d = Math.hypot(px - PATH[i][0], py - PATH[i][1]);
        if (d < nd) { nd = d; ni = i; }
      }
      let dl = ni - this.lapPrev;
      if (dl < -PATH.length / 2) dl += PATH.length;
      else if (dl > PATH.length / 2) dl -= PATH.length;
      this.lapProg += dl;
      this.lapPrev = ni;
      const nowMs = performance.now();
      if (this.lapProg >= PATH.length && nowMs - this.lapStart > 8000) {
        const ms = Math.round(nowMs - this.lapStart);
        this.finishLap(ms);
        this.lapProg -= PATH.length;
        this.lapStart = nowMs;
      } else if (this.lapProg <= -PATH.length) {
        this.lapProg = 0; this.lapStart = nowMs; // 反骑一圈：重新计时
      }
      if (nowMs - this.lapUiT > 250 && this.lapTexts) {
        this.lapUiT = nowMs;
        this.lapTexts.cur.setText('本圈　' + fmtMs(nowMs - this.lapStart));
      }
    }
    const v = this.ride.img.body.velocity;
    if (store.net) store.net.sendUpdate({
      x: out.x, y: out.y,
      vx: Math.round(v.x), vy: Math.round(v.y),
      angle: this.ride.getNetAngle(),
      falling: this.ride.falling, scene: 'track',
    });
    this.pm.sync(store.players || [], store.me.pid, 'track');
    this.pm.update(time, delta);
  }
}
