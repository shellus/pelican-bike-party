// 全场景共享状态：网络实例、本机身份、玩家快照
export const store = {
  net: null,        // createNet() 实例（main.js 注入）
  me: null,         // { pid, token, name, species, color }
  players: [],      // 最新 players 快照（net.onPlayers 更新）
  scene: 'lobby',   // 本机当前场景 key
  spawn: null,      // 场景切换时的出生点 {x,y}，消费一次
};
