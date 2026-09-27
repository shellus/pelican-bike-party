// 远端玩家渲染与同步：RiderView 可动部件 + 快照 lerp + 打滑/摔倒动画 + 离线灰化
// 真实物种从快照 angle 字段解码（服务端白名单兼容，见 sprites.js 头部说明）
import { createRiderView, updateRiderView, decodeAngle, SPECIES } from './sprites.js';
import { TUNE } from './tuning.js';
import { fx } from './fx.js';

const NAME_STYLE = { fontSize: '14px', color: '#1c2b4a', backgroundColor: 'rgba(255,255,255,.78)', padding: { x: 6, y: 2 } };
const SUB_STYLE = { fontSize: '11px', color: '#5a6a8a', backgroundColor: 'rgba(255,255,255,.62)', padding: { x: 5, y: 1 } };
const OFFLINE_TINT = 0x9aa0aa;

function agoText(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return '刚刚离线';
  const m = Math.floor(s / 60);
  if (m < 60) return m + ' 分钟前在线';
  return Math.floor(m / 60) + ' 小时前在线';
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

export class PlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map(); // pid -> entry
    this.group = scene.physics.add.group(); // 用于本地碰撞检测
    this._localBody = null;
    this._onCollide = null;
    // 每秒刷新离线时长文案
    scene.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshOffline() });
  }

  // 绑定本机碰撞体：每撞到一个远端玩家触发 onCollide(pid, vx, vy)
  wireLocalCollision(localBody, onCollide) {
    this._localBody = localBody;
    this._onCollide = onCollide;
    for (const e of this.map.values()) this._bind(e);
  }

  _bind(e) {
    if (!this._localBody || e.bound) return;
    e.bound = true;
    this.scene.physics.add.collider(this._localBody, e.body, () => {
      // 注意：e.body 是 Image GameObject（没有 .velocity）；远端真实速度在快照 e.tvx/e.tvy。
      // 透传对方位置给 onHit 做位置分离与卡死检测。
      if (this._onCollide) this._onCollide(e.pid, e.tvx || 0, e.tvy || 0, e.body.x, e.body.y);
    });
  }

  sync(list, myPid, sceneName) {
    const seen = new Set();
    for (const p of list) {
      if (!p || p.pid === myPid || p.scene !== sceneName) continue;
      seen.add(p.pid);
      const { idx, lean } = decodeAngle(p.angle || 0);
      const sp = SPECIES[idx] || SPECIES[0];
      let e = this.map.get(p.pid);
      if (!e) {
        e = this.create(p, sp);
        this.map.set(p.pid, e);
        this._bind(e);
      } else if (e.spId !== sp.id || e.color !== p.color) {
        e.view.setSpeciesColor(sp.id, p.color || '#ff6b6b');
        e.spId = sp.id; e.color = p.color;
      }
      const nm = p.name || '无名氏';
      if (e.nameText.text !== nm) e.nameText.setText(nm);
      e.tx = p.x; e.ty = p.y;
      e.tvx = p.vx || 0; e.tvy = p.vy || 0;
      e.leanTarget = lean * Math.PI / 180;
      e.snapFalling = !!p.falling;
      const online = !!p.online;
      if (e.online !== online) { e.online = online; this.applyOffline(e); }
      e.lastSeen = p.lastSeen || 0;
    }
    for (const pid of [...this.map.keys()]) {
      if (!seen.has(pid)) this.remove(pid);
    }
  }

  create(p, sp) {
    const view = createRiderView(this.scene, sp.id, p.color || '#ff6b6b');
    view.outer.setPosition(p.x, p.y);
    const body = this.scene.physics.add.image(p.x, p.y, '__blank').setVisible(false);
    body.setImmovable(true);
    body.body.setSize(56, 40);
    this.group.add(body);
    const nameText = this.scene.add.text(p.x, p.y - 56, p.name || '无名氏', NAME_STYLE).setOrigin(0.5).setDepth(20);
    const subText = this.scene.add.text(p.x, p.y - 38, '', SUB_STYLE).setOrigin(0.5).setDepth(20);
    const stars = this.scene.add.text(p.x, p.y - 92, '💫💫', { fontSize: '22px' }).setOrigin(0.5).setVisible(false).setDepth(20);
    const ouch = this.scene.add.text(p.x, p.y - 68, '哎哟！', {
      fontSize: '16px', color: '#d00000', fontStyle: 'bold',
      backgroundColor: 'rgba(255,255,255,.85)', padding: { x: 6, y: 2 },
    }).setOrigin(0.5).setVisible(false).setDepth(20);
    // 名牌错层槽位：多人扎堆时名牌上下错开，避免完全重叠
    const labelSlot = (this._labelSlots = (this._labelSlots || 0) + 1) % 3;
    return {
      pid: p.pid, view, body, nameText, subText, stars, ouch, bound: false, labelSlot,
      spId: sp.id, color: p.color,
      tx: p.x, ty: p.y, tvx: 0, tvy: 0,
      leanTarget: 0, lean: 0, facing: 1,
      skid: false, prevAng: 0, dustT: 0,
      snapFalling: false, fallingUntil: 0, fallShown: false,
      online: undefined, lastSeen: 0,
    };
  }

  remove(pid) {
    const e = this.map.get(pid);
    if (!e) return;
    this.group.remove(e.body);
    e.view.outer.destroy();
    e.body.destroy();
    e.nameText.destroy();
    e.subText.destroy();
    e.stars.destroy();
    e.ouch.destroy();
    this.map.delete(pid);
  }

  // 离线：灰化；上线：恢复
  applyOffline(e) {
    if (!e.online) {
      e.view.setTintAll(OFFLINE_TINT);
      e.view.outer.setAlpha(0.85);
    } else {
      e.view.clearTintAll();
      e.view.outer.setAlpha(1);
      e.subText.setText('');
    }
  }

  // 每秒刷新"X 分钟前在线"文案
  refreshOffline() {
    for (const e of this.map.values()) {
      if (!e.online) e.subText.setText(agoText(e.lastSeen));
    }
  }

  // crash 事件：让该远端玩家播放摔倒动画
  setFalling(pid) {
    const e = this.map.get(pid);
    if (e) e.fallingUntil = Date.now() + TUNE.crash.fallMs;
  }

  update(time, delta) {
    const dt = Math.min(Math.max(delta / 1000, 0), TUNE.dtMax);
    const now = Date.now();
    for (const e of this.map.values()) {
      const body = e.body;
      // 快照 lerp 插值
      body.x += (e.tx - body.x) * 0.2;
      body.y += (e.ty - body.y) * 0.2;
      if (body.body) body.body.reset(body.x, body.y);
      e.view.outer.setPosition(body.x, body.y);

      const spd = Math.hypot(e.tvx, e.tvy);
      if (e.tvx < -15) e.facing = -1;
      else if (e.tvx > 15) e.facing = 1;

      // 打滑推断：速度够快且转向夹角突变
      const ang = Math.atan2(e.tvy, e.tvx);
      const dAng = spd > 30 ? angDiff(ang, e.prevAng) : 0;
      const wasSkid = e.skid;
      e.skid = spd > TUNE.skid.minSpeed && dAng > TUNE.skid.minAngle * 0.7;
      e.prevAng = ang;
      if (e.skid && !wasSkid && now - e.dustT > 120) {
        e.dustT = now;
        fx.dust(body.x - e.facing * 20, body.y + 14);
      }

      // 倾斜角缓动到解码目标
      e.lean += (e.leanTarget - e.lean) * Math.min(1, dt * 6);

      const falling = e.snapFalling || now < e.fallingUntil;
      updateRiderView(e.view, {
        facing: e.facing, lean: e.lean, speed: spd, dt,
        time, state: falling ? 'falling' : 'cruise',
      });

      if (falling && !e.fallShown) {
        e.view.inner.setRotation(e.facing * 0.9);
        e.stars.setVisible(true);
        e.ouch.setVisible(true);
        e.fallShown = true;
      } else if (!falling && e.fallShown) {
        e.view.inner.setRotation(0);
        e.stars.setVisible(false);
        e.ouch.setVisible(false);
        e.fallShown = false;
      }

      // 新角色贴图更高（约 80px 圆 blob），名牌整体上移；扎堆时按槽位错层
      const ly = body.y - 92 - e.labelSlot * 16;
      e.nameText.setPosition(body.x, ly);
      e.subText.setPosition(body.x, ly + 18);
      e.stars.setPosition(body.x, ly - 16);
      e.ouch.setPosition(body.x, ly + 30);
    }
  }
}
