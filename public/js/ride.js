// 本机骑手：显式状态机 cruise | skid | falling | stunned
// 状态 enter/exit 集中管理，全部移动使用 dt（clamp），数值全部走 tuning.js
import { store } from './state.js';
import { TUNE } from './tuning.js';
import { fx } from './fx.js';
import { sfx } from './sfx.js';
import { createRiderView, updateRiderView, encodeAngle, speciesIndex } from './sprites.js';

export function createRide(scene, me) {
  const view = createRiderView(scene, me.species, me.color);
  const img = scene.physics.add.image(me.x, me.y, '__blank');
  img.setVisible(false);
  img.setDrag(TUNE.move.surfaces.lobby.drag, TUNE.move.surfaces.lobby.drag);
  img.setMaxVelocity(TUNE.move.surfaces.lobby.max, TUNE.move.surfaces.lobby.max);
  img.setCollideWorldBounds(true);
  const name = scene.add.text(me.x, me.y - 92, me.name, {
    fontSize: '15px', color: '#ffffff',
    backgroundColor: 'rgba(0,0,0,0.45)', padding: { x: 6, y: 3 },
  }).setOrigin(0.5).setDepth(20);
  const bubble = scene.add.text(me.x, me.y - 142, '', {
    fontSize: '16px', color: '#1a1a1a',
    backgroundColor: 'rgba(255,255,255,0.95)', padding: { x: 8, y: 5 },
  }).setOrigin(0.5).setDepth(20).setVisible(false);
  // 草地减速状态标签（名牌上方，避免遮挡）
  const slowTag = scene.add.text(me.x, me.y - 118, '🌱 减速中', {
    fontFamily: 'Georgia, serif', fontSize: '14px', color: '#253f3d',
    backgroundColor: 'rgba(248,241,223,.92)', padding: { x: 8, y: 4 },
  }).setOrigin(0.5).setDepth(20).setVisible(false);

  const r = {
    view, img, name, bubble,
    state: 'cruise', stateT: 0,
    falling: false, // 兼容远端协议读取（旧字段，真实逻辑以 state 为准）
    facing: 1, lean: 0,
    invincibleUntil: 0, hitCooldownUntil: 0,
    // 接触追踪（卡死检测用）
    _contactPid: null, _contactT: 0, _contactSince: 0,
    _contactX: 0, _contactY: 0, _contactOX: 0, _contactOY: 0,
    skidDustT: 0, isSkidding: false,
    lastHitSpeed: 0, steerAngle: 0,
    terrainDrag: TUNE.move.surfaces.lobby.drag, // 赛道场景按路面/草地覆盖
    terrainMax: TUNE.move.surfaces.lobby.max,
    onGrass: false, // 是否在草地上（减速状态显示用）
    forceFall() { setState('falling'); },
    // 赛道地形：路面/草地切换 drag 与 max
    setTerrain(drag, max, onGrass) { r.terrainDrag = drag; r.terrainMax = max; r.onGrass = !!onGrass; },
  };

  // ---- 状态机 ----
  function setState(next) {
    if (r.state === next) return;
    const prev = r.state;
    // exit
    if (prev === 'skid') { r.isSkidding = false; sfx.skidStop(); }
    if (prev === 'falling' || prev === 'stunned') {
      view.inner.setRotation(0); view.inner.setAlpha(1);
      r.falling = false;
    }
    r.state = next; r.stateT = 0;
    // enter
    if (next === 'falling') {
      r.falling = true;
      view.inner.setRotation(r.facing * 0.9);
      view.inner.setAlpha(0.85);
      fx.burst(img.x, img.y - 10, 'crash');
      fx.whiteFlash(TUNE.feel.flashAlpha);
      fx.shakeMedium();
      fx.hitStop(TUNE.crash.hitStopMs);
      sfx.crash();
    }
    if (next === 'stunned') {
      r.falling = true;
      view.inner.setRotation(r.facing * 0.35);
      fx.shakeSmall();
      sfx.bump();
    }
  }

  // 碰撞入口（由 Scene 的 physics collider 调用）
  // pid/otherX/otherY：对方身份与位置，用于接触追踪、位置分离与卡死逃脱
  r.onHit = (pid, otherVx, otherVy, otherX, otherY) => {
    const now = performance.now();
    // ---- 接触追踪（冷却/硬直中也记录，用于卡死检测）----
    if (r._contactPid !== pid || now - r._contactT > 600) {
      r._contactPid = pid; r._contactSince = now;
      r._contactX = img.x; r._contactY = img.y;
    }
    r._contactT = now; r._contactOX = otherX; r._contactOY = otherY;

    // ---- 位置分离（无条件解除机制）：沿两中心连线把本机推出重叠区 ----
    separateFrom(otherX, otherY, TUNE.crash.separateDist);

    if (r.state === 'falling' || r.state === 'stunned') return;
    if (now < r.hitCooldownUntil || now < r.invincibleUntil) return;
    const rx = otherVx - img.body.velocity.x;
    const ry = otherVy - img.body.velocity.y;
    const rel = Math.hypot(rx, ry);
    r.lastHitSpeed = rel;
    if (rel >= TUNE.crash.relSpeed) {
      // 大撞击：击退 + 摔倒
      const len = Math.max(rel, 1);
      img.setVelocity(img.body.velocity.x - rx / len * TUNE.crash.knockback,
        img.body.velocity.y - ry / len * TUNE.crash.knockback);
      r.hitCooldownUntil = now + TUNE.crash.hitCooldownMs;
      r.invincibleUntil = now + TUNE.crash.invincibleMs;
      setState('falling');
    } else if (rel >= TUNE.crash.bumpMin) {
      // 小撞击：击退 + 硬直，不摔倒
      const len = Math.max(rel, 1);
      img.setVelocity(img.body.velocity.x - rx / len * TUNE.crash.knockback * 0.45,
        img.body.velocity.y - ry / len * TUNE.crash.knockback * 0.45);
      fx.burst(img.x, img.y - 10, 'bump');
      r.hitCooldownUntil = now + 400;
      setState('stunned');
    } else {
      // 轻触：只分离 + 短冷却，避免无意义的高频回调
      r.hitCooldownUntil = now + TUNE.crash.contactMs;
    }
  };

  // 把本机从 (ox,oy) 推出到至少 minDist 距离，并同步物理体
  function separateFrom(ox, oy, minDist) {
    let dx = img.x - ox, dy = img.y - oy;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy) || 1; }
    if (d < minDist) {
      const push = minDist - d + 6;
      img.x += dx / d * push; img.y += dy / d * push;
      if (img.body) img.body.reset(img.x, img.y);
    }
  }

  r.update = (keys, dtMs, portal = null) => {
    const dt = Math.min(Math.max(dtMs, 0), TUNE.dtMax);
    const now = performance.now();
    r.stateT += dt * 1000;
    // 状态退出
    if (r.state === 'falling' && r.stateT >= TUNE.crash.fallMs) setState('cruise');
    if (r.state === 'stunned' && r.stateT >= TUNE.crash.stunMs) setState('cruise');

    const body = img.body;
    const vx = keys.d ? 1 : keys.a ? -1 : 0;
    const vy = keys.s ? 1 : keys.w ? -1 : 0;
    const moving = vx !== 0 || vy !== 0;

    if (r.state === 'cruise' || r.state === 'skid') {
      const sk = r.state === 'skid';
      const accel = TUNE.move.accel * (sk ? TUNE.skid.accelScale : 1);
      body.acceleration.set(vx * accel, vy * accel);
      body.drag.set(r.terrainDrag, r.terrainDrag);
      if (sk) body.drag.set(TUNE.skid.drag, TUNE.skid.drag);
      const mv = sk ? TUNE.skid.max : r.terrainMax;
      body.maxVelocity.set(mv, mv);
    } else {
      body.acceleration.set(0, 0);
      body.drag.set(1500, 1500);
    }

    if (moving && (r.state === 'cruise' || r.state === 'skid')) {
      const ang = Math.atan2(vy, vx);
      r.steerAngle = ang;
      if (vx !== 0) r.facing = vx > 0 ? 1 : -1;
      // 打滑判定：速度够快且转向夹角大
      const spd = body.speed;
      let dAng = Math.abs(angDiff(ang, Math.atan2(body.velocity.y, body.velocity.x)));
      if (r.state === 'cruise' && spd > TUNE.skid.minSpeed && dAng > TUNE.skid.minAngle) {
        setState('skid'); sfx.skid();
      } else if (r.state === 'skid' && (dAng < TUNE.skid.exitAngle || spd < TUNE.skid.minSpeed * 0.5)) {
        setState('cruise');
      }
    } else if (r.state === 'skid' && body.speed < TUNE.skid.minSpeed * 0.4) {
      setState('cruise');
    }

    // 打滑尘土
    if (r.state === 'skid' && now - r.skidDustT > TUNE.skid.dustEveryMs) {
      r.skidDustT = now;
      fx.dust(img.x - r.facing * 20, img.y + 14);
    }

    // 草地减速状态：草屑 + 头顶标签，让玩家明确知道自己被减速了
    const slowed = r.onGrass && body.speed > 60 && (r.state === 'cruise' || r.state === 'skid');
    if (slowed && now - (r.grassT || 0) > 150) {
      r.grassT = now;
      fx.grass(img.x - r.facing * 26, img.y + 16);
    }
    slowTag.setVisible(slowed);

    // 摔倒后无敌帧闪烁
    const inv = now < r.invincibleUntil;
    view.outer.setAlpha(inv && Math.floor(now / 90) % 2 === 0 ? 0.45 : 1);

    // 位置/朝向同步
    const px = img.x, py = img.y;
    view.outer.setPosition(px, py);
    const targetLean = r.state === 'falling' ? 0
      : Math.max(-TUNE.feel.leanMax, Math.min(TUNE.feel.leanMax, r.lean));
    r.lean += (targetLean - r.lean) * Math.min(1, dt * 8);
    updateRiderView(view, {
      facing: r.facing, lean: r.lean, speed: body.speed, dt,
      time: now, state: r.state,
    });
    name.setPosition(px, py - 92);
    slowTag.setPosition(px, py - 118);
    if (bubble.visible) bubble.setPosition(px, py - 142);

    // 传送门
    let portalEvent = null;
    // 卡死检测：同一目标持续接触超过 stuckMs 且位移极小 → 强制逃脱
    const touching = r._contactPid && (now - r._contactT < 600);
    if (!touching) {
      r._contactPid = null;
    } else if (now - r._contactSince > TUNE.crash.stuckMs) {
      const moved = Math.hypot(img.x - r._contactX, img.y - r._contactY);
      if (moved < TUNE.crash.stuckMovePx) {
        separateFrom(r._contactOX, r._contactOY, TUNE.crash.separateDist + 70);
        let dx = img.x - r._contactOX, dy = img.y - r._contactOY;
        const d = Math.hypot(dx, dy) || 1;
        img.setVelocity(dx / d * TUNE.crash.escapeKick, dy / d * TUNE.crash.escapeKick);
        r.invincibleUntil = now + 1000;
        r.hitCooldownUntil = now + 800;
        fx.burst(img.x, img.y - 10, 'bump');
        r.setBubble('挤出来了！', 1500);
        r._contactSince = now; r._contactX = img.x; r._contactY = img.y;
      }
    }
    if (portal && Math.abs(px - portal.x) < 70 && Math.abs(py - portal.y) < 70) {
      if (portal.cool <= 0) {
        portal.cool = 1.6;
        portalEvent = { x: portal.tx, y: portal.ty };
        fx.burst(portal.x, portal.y, 'portal');
      }
    }
    return { x: Math.round(px), y: Math.round(py), v: Math.round(body.speed), portalEvent };
  };

  // 网络发送姿态：angle 字段编码物种索引 + 倾斜角（兼容服务端白名单）
  r.getNetAngle = () => encodeAngle(speciesIndex(me.species), r.lean * 180 / Math.PI);

  r.applyProfile = (p) => {
    view.setSpeciesColor(p.species, p.color);
    name.setText(p.name);
  };
  r.setBubble = (text, ms) => {
    if (!text) { bubble.setVisible(false); return; }
    bubble.setText(text).setVisible(true);
    clearTimeout(r._bt); r._bt = setTimeout(() => bubble.setVisible(false), ms || 4000);
  };
  return r;
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

// 兼容旧调用：服务端 crash 事件广播 -> 本机强制摔倒
export function startLocalFall(ride) {
  if (ride && ride.forceFall) ride.forceFall();
}
