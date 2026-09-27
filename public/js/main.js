import { BootScene } from './scenes/BootScene.js';
import { LobbyScene } from './scenes/LobbyScene.js';
import { TrackScene } from './scenes/TrackScene.js';
import { createNet } from './net.js';
import { store } from './state.js';
import { startLocalFall } from './ride.js';
import { PALETTE, SPECIES } from './sprites.js';
import { randomName, loadIdentity, newIdentity, saveIdentity, loadProfile, saveProfile } from './util.js';
import { sfx, unlockAudio } from './sfx.js';

// ---- 全局错误捕获：页面左下角显示红条，方便真机/远程调试 ----
function showErr(msg) {
  let el = document.getElementById('err-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'err-toast';
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:70vw;background:#b91c1c;color:#fff;font:12px/1.5 monospace;padding:8px 10px;border-radius:8px;white-space:pre-wrap;word-break:break-all;';
    document.body.appendChild(el);
  }
  el.textContent = '⚠ ' + msg;
}
window.addEventListener('error', (e) => showErr((e.message || 'error') + '\n' + (e.filename || '') + ':' + (e.lineno || '')));
window.addEventListener('unhandledrejection', (e) => showErr('promise: ' + (e.reason && e.reason.message || e.reason)));

// ---- 热更新：轮询 /api/version，变化即重载页面 ----
const v0 = document.querySelector('meta[name=build]').content;
document.getElementById('build-ver').textContent = '#' + v0.slice(-6);
setInterval(async () => {
  try {
    const v = await (await fetch('/api/version', { cache: 'no-store' })).text();
    if (v && v !== v0) location.reload();
  } catch (e) { /* 服务器重启中，稍后重试 */ }
}, 2000);

// ---- 右侧开发进度悬浮面板 ----
async function loadProgress() {
  try {
    const p = await (await fetch('/progress.json', { cache: 'no-store' })).json();
    const ul = document.getElementById('task-list');
    ul.innerHTML = '';
    for (const t of p.tasks) {
      const li = document.createElement('li');
      li.className = 'task ' + t.status;
      const icon = t.status === 'done' ? '✅' : t.status === 'doing' ? '🔨' : '⏳';
      const name = document.createElement('span'); name.className = 't-name'; name.textContent = t.name;
      const eta = document.createElement('span'); eta.className = 't-eta'; eta.textContent = t.eta;
      const ic = document.createElement('span'); ic.textContent = icon;
      li.append(ic, name, eta);
      ul.appendChild(li);
    }
  } catch (e) { /* 忽略 */ }
}
loadProgress();
setInterval(loadProgress, 3000);

// ---- 顶部提示条：8 秒后自动淡出，不再遮挡角色 ----
setTimeout(() => {
  const b = document.getElementById('banner');
  if (b) b.classList.add('fade');
}, 8000);

// ---- 开发进度面板可折叠（状态记到 localStorage）----
(function () {
  const panel = document.getElementById('progress-panel');
  const fab = document.getElementById('progress-fab');
  const toggle = document.getElementById('progress-toggle');
  const apply = (collapsed) => {
    panel.classList.toggle('hidden', collapsed);
    fab.classList.toggle('hidden', !collapsed);
    try { localStorage.setItem('pp-collapsed', collapsed ? '1' : '0'); } catch (e) {}
  };
  toggle.addEventListener('click', () => apply(true));
  fab.addEventListener('click', () => apply(false));
  let init = false;
  try { init = localStorage.getItem('pp-collapsed') === '1'; } catch (e) {}
  apply(init);
})();

// ================= 进入界面 =================
const overlay = document.getElementById('entry-overlay');
const loadingEl = document.getElementById('loading');
const nameInput = document.getElementById('entry-name');
const diceBtn = document.getElementById('entry-dice');
const goBtn = document.getElementById('entry-go');
const colorsEl = document.getElementById('entry-colors');
const speciesEl = document.getElementById('entry-species');

const savedProfile = loadProfile();
let selSpecies = (savedProfile && savedProfile.species) || (Math.random() < 0.5 ? 'pelican' : 'croc');
let selColor = (savedProfile && savedProfile.color) || PALETTE[Math.floor(Math.random() * PALETTE.length)];
nameInput.value = (savedProfile && savedProfile.name) || randomName();

// 物种卡片从 SPECIES 动态渲染（8 物种）
const speciesCards = [];
function refreshSpecies() {
  speciesEl.innerHTML = '';
  speciesCards.length = 0;
  for (const sp of SPECIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'species-card' + (sp.id === selSpecies ? ' selected' : '');
    b.dataset.species = sp.id;
    const em = document.createElement('img');
    em.className = 'sp-emoji';
    em.src = `assets/riders/rider-${sp.id}.png`;
    em.alt = sp.name;
    em.draggable = false;
    const nm = document.createElement('span'); nm.textContent = sp.name;
    b.append(em, nm);
    b.addEventListener('click', () => { selSpecies = sp.id; sfx.click(); refreshSpecies(); });
    speciesEl.appendChild(b);
    speciesCards.push(b);
  }
}
function refreshColors() {
  colorsEl.innerHTML = '';
  for (const c of PALETTE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'color-dot' + (c === selColor ? ' selected' : '');
    b.style.background = c;
    b.title = c;
    b.addEventListener('click', () => { selColor = c; sfx.click(); refreshColors(); });
    colorsEl.appendChild(b);
  }
}
diceBtn.addEventListener('click', () => { nameInput.value = randomName(); sfx.dice(); });
refreshSpecies();
refreshColors();

let game = null;

function startGame() {
  if (game) return;
  const net = store.net;
  // 摔倒事件路由：目标是自己 -> 本机摔倒动画；否则 -> 对应远端玩家摔倒动画
  net.onEvent((ev) => {
    if (!ev || ev.e !== 'crash' || !ev.target) return;
    for (const s of game.scene.getScenes(true)) {
      if (!s.ride) continue;
      if (ev.target === store.me.pid) startLocalFall(s.ride);
      else if (s.pm) s.pm.setFalling(ev.target);
    }
  });
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    width: 1280,
    height: 720,
    backgroundColor: '#7ec8f7',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { debug: false } },
    scene: [BootScene, LobbyScene, TrackScene],
  });
  window.__game = game; // TODO-DEBUG: 真机排障用，修完删除
}

async function loginAs(identity, profile) {
  const net = createNet();
  store.net = net;
  net.onPlayers((list) => { store.players = list; });
  const welcome = await net.connect(identity);
  saveIdentity({ pid: welcome.you.pid, token: welcome.you.token });
  // 本机完整档案以浏览器本地 profile 为准（服务端只存兼容物种），老用户自动恢复
  const local = profile || loadProfile();
  saveProfile(local);
  store.me = {
    pid: welcome.you.pid,
    token: welcome.you.token,
    name: local.name,
    species: local.species,
    color: local.color,
  };
  net.sendProfile(local);
  store.players = welcome.players || [];
  return net;
}

// 新用户：点"进入大厅"
goBtn.addEventListener('click', async () => {
  unlockAudio();
  sfx.click();
  const name = (nameInput.value.trim() || randomName()).slice(0, 12);
  const profile = { name, species: selSpecies, color: selColor };
  goBtn.disabled = true;
  goBtn.textContent = '进入中…';
  try {
    let id = loadIdentity();
    if (!id) { id = newIdentity(); saveIdentity(id); }
    await loginAs(id, profile);
    sfx.join();
    overlay.classList.add('hidden');
    loadingEl.classList.add('hidden');
    startGame();
  } catch (e) {
    goBtn.disabled = false;
    goBtn.textContent = '进入大厅 →';
  }
});

// 老用户：有存档则自动登录，直接进大厅
(async () => {
  const id = loadIdentity();
  if (!id) {
    overlay.classList.remove('hidden');
    return;
  }
  loadingEl.classList.remove('hidden');
  try {
    await loginAs(id, null);
    loadingEl.classList.add('hidden');
    startGame();
  } catch (e) {
    // 连接失败则回退到进入界面
    loadingEl.classList.add('hidden');
    overlay.classList.remove('hidden');
  }
})();
