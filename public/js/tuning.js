// 全局数值表：一处改数，全游戏生效
export const TUNE = {
  dtMax: 0.05, // 单帧 dt 上限（秒），防切后台后穿墙
  move: {
    accel: 1050, // 加速度 px/s^2
    surfaces: {
      lobby: { drag: 650, max: 320 },  // 大厅
      road:  { drag: 550, max: 330 },  // 赛道路面
      grass: { drag: 1300, max: 180 }, // 草地
    },
  },
  skid: {
    minSpeed: 200,   // 超过此速度才可能打滑
    minAngle: 1.8,   // 速度方向与输入方向夹角(弧度)超此值进入打滑
    exitAngle: 0.6,  // 夹角回落至此退出打滑
    drag: 260,       // 打滑时阻尼（更滑）
    max: 300,
    accelScale: 0.55,
    dustEveryMs: 60,
  },
  crash: {
    bumpMin: 90,        // 相对速度超此值 = 小碰撞（stun）
    relSpeed: 260,      // 相对速度超此值 = 大碰撞（摔倒）
    fallMs: 1200,       // 摔倒时长
    stunMs: 350,        // 小碰撞硬直时长
    invincibleMs: 1000, // 摔倒后无敌帧
    knockback: 420,     // 沿法线击退冲量系数
    hitStopMs: 80,      // 大碰撞 hit-stop
    hitCooldownMs: 1200,
    contactMs: 300,     // 轻触接触冷却（无击退也触发，避免高频回调）
    separateDist: 64,   // 碰撞位置分离最小间距
    stuckMs: 2200,      // 持续接触超此时长且几乎不动 → 判定卡死
    stuckMovePx: 50,    // 卡死判定位移阈值
    escapeKick: 520,    // 卡死逃脱弹射速度
  },
  feel: {
    shakeSmall: { dur: 100, int: 0.008 },
    shakeMedium: { dur: 150, int: 0.015 },
    flashAlpha: 0.32,
    stretch: 0.10,  // 速度拉伸系数（保体积：x 拉伸则 y 收缩一半）
    leanMax: 0.20,  // 最大倾斜弧度
  },
  particles: {
    crash: 16,
    bump: 6,
    portal: 18,
  },
  net: { sendMs: 50 }, // 20Hz 上报
};
