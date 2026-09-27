// 鹈鹕骑行派对 - 静态服务 + WebSocket 多人同步 + 开发热更新版本
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const PHASER_DIST = path.join(ROOT, 'node_modules', 'phaser', 'dist');

// ---- 热更新版本：public 下任何文件变动即 bump，客户端轮询后自动重载 ----
let buildVersion = Date.now().toString();
function watchRecursive(dir) {
  try {
    fs.watch(dir, () => { buildVersion = Date.now().toString(); });
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) watchRecursive(path.join(dir, e.name));
    }
  } catch (err) { /* 忽略 */ }
}
watchRecursive(PUBLIC);

// ---- 玩家存档（pid -> 记录），持久化到 data/players.json ----
const storeFile = path.join(DATA, 'players.json');
const players = new Map();
(function load() {
  try {
    const d = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    for (const [k, v] of Object.entries(d)) players.set(k, v);
  } catch (e) { /* 首次运行 */ }
})();
let saveTimer = null;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA, { recursive: true });
      fs.writeFileSync(storeFile, JSON.stringify(Object.fromEntries(players), null, 1));
    } catch (e) {}
  }, 2000);
}

// ---- 单圈成绩（赛道中央记分牌），持久化到 data/laptimes.json ----
const lapFile = path.join(DATA, 'laptimes.json');
let lapRec = { allTime: null, today: null }; // {ms, name, date}
try { lapRec = JSON.parse(fs.readFileSync(lapFile, 'utf8')); } catch (e) { /* 首次运行 */ }
function saveLaps() {
  try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(lapFile, JSON.stringify(lapRec, null, 1)); } catch (e) {}
}
const todayKey = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const pubLaps = () => ({
  allTime: lapRec.allTime || null,
  today: (lapRec.today && lapRec.today.date === todayKey()) ? lapRec.today : null,
});

// ---- HTTP 静态服务 ----
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};
function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    let body = data;
    if (file.endsWith('index.html')) body = Buffer.from(data.toString().replaceAll('__BUILD_VERSION__', buildVersion));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
}
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = new URL(req.url, 'http://x').pathname; } catch (e) { res.writeHead(400); res.end(); return; }
  if (pathname === '/api/version') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    res.end(buildVersion); return;
  }
  if (pathname === '/api/laptimes') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(pubLaps())); return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 2048) req.destroy(); });
      req.on('end', () => {
        let m; try { m = JSON.parse(body); } catch (e) { res.writeHead(400); res.end(); return; }
        const ms = Math.round(Number(m.ms));
        const name = String(m.name || '').slice(0, 12);
        if (!Number.isFinite(ms) || ms < 5000 || ms > 600000 || !name) { res.writeHead(400); res.end(); return; }
        const tk = todayKey();
        let isRecord = false;
        if (!lapRec.allTime || ms < lapRec.allTime.ms) { lapRec.allTime = { ms, name, date: tk }; isRecord = true; }
        if (!lapRec.today || lapRec.today.date !== tk || ms < lapRec.today.ms) { lapRec.today = { ms, name, date: tk }; isRecord = true; }
        saveLaps();
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ...pubLaps(), isRecord }));
      });
      return;
    }
    res.writeHead(405); res.end(); return;
  }
  if (pathname.startsWith('/phaser/')) { serveFile(res, path.join(PHASER_DIST, pathname.slice('/phaser/'.length))); return; }
  let p = path.normalize(path.join(PUBLIC, pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1)));
  if (!p.startsWith(PUBLIC)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(p, (err, st) => {
    if (!err && st.isDirectory()) p = path.join(p, 'index.html');
    serveFile(res, p);
  });
});

// ---- WebSocket 多人同步 ----
const wss = new WebSocketServer({ server, path: '/ws' });
const sockets = new Map(); // pid -> ws

const pub = (p) => ({
  pid: p.pid, name: p.name, species: p.species, color: p.color,
  x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0, angle: p.angle || 0,
  falling: !!p.falling, scene: p.scene || 'lobby',
  online: !!p.online, lastSeen: p.lastSeen || 0
});
const snapshot = () => [...players.values()].map(pub);
function broadcast(obj, exceptPid) {
  const s = JSON.stringify(obj);
  for (const [pid, ws] of sockets) {
    if (pid !== exceptPid && ws.readyState === 1) { try { ws.send(s); } catch (e) {} }
  }
}

wss.on('connection', (ws) => {
  let pid = null;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }

    if (m.t === 'hello') {
      let rec = (typeof m.pid === 'string' && players.get(m.pid)) || null;
      if (rec && rec.token === m.token) {
        pid = m.pid;
      } else {
        pid = (typeof m.pid === 'string' && m.pid && !players.has(m.pid))
          ? m.pid : 'p' + Math.random().toString(36).slice(2, 10);
        const token = (typeof m.token === 'string' && m.token) ||
          (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
        rec = {
          pid, token, name: '', species: 'pelican', color: '#ff6b6b',
          x: 420, y: 560, vx: 0, vy: 0, angle: 0, falling: false,
          scene: 'lobby', online: false, lastSeen: 0
        };
        players.set(pid, rec);
      }
      rec.online = true; rec.lastSeen = Date.now();
      sockets.set(pid, ws);
      ws.send(JSON.stringify({
        t: 'welcome',
        you: { pid, token: rec.token, name: rec.name, species: rec.species, color: rec.color },
        players: snapshot(), version: buildVersion
      }));
      broadcast({ t: 'players', players: snapshot() }, pid);
      saveSoon();
      return;
    }

    if (!pid) return;
    const me = players.get(pid); if (!me) return;

    if (m.t === 'profile') {
      if (typeof m.name === 'string') me.name = m.name.slice(0, 12);
      if (m.species === 'pelican' || m.species === 'croc') me.species = m.species;
      if (typeof m.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.color)) me.color = m.color;
      broadcast({ t: 'players', players: snapshot() });
      saveSoon();
    } else if (m.t === 'update') {
      me.x = +m.x || 0; me.y = +m.y || 0; me.vx = +m.vx || 0; me.vy = +m.vy || 0;
      me.angle = +m.angle || 0; me.falling = !!m.falling;
      if (m.scene === 'lobby' || m.scene === 'track') me.scene = m.scene;
    } else if (m.t === 'scene') {
      if (m.scene === 'lobby' || m.scene === 'track') {
        me.scene = m.scene;
        broadcast({ t: 'players', players: snapshot() });
        saveSoon();
      }
    } else if (m.t === 'crash') {
      broadcast({ t: 'event', e: 'crash', from: pid, target: m.target });
    }
  });

  ws.on('close', () => {
    if (!pid) return;
    sockets.delete(pid);
    const me = players.get(pid);
    if (me) {
      me.online = false; me.lastSeen = Date.now();
      me.scene = 'lobby'; me.falling = false; me.vx = 0; me.vy = 0;
    }
    broadcast({ t: 'players', players: snapshot() });
    saveSoon();
  });
});

// 15Hz 全量快照广播
setInterval(() => { if (sockets.size) broadcast({ t: 'players', players: snapshot() }); }, 1000 / 15);

server.listen(PORT, () => console.log('[pelican-game] listening on ' + PORT));
