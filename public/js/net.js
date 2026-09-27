// WebSocket 联机层：自动重连（指数退避）+ 20Hz 发送节流
export function createNet() {
  let ws = null;
  let identity = null;
  let playersCb = null, eventCb = null;
  let retryTimer = null, retryCount = 0, closed = true;
  let welcomeResolve = null;
  let lastSend = 0;

  const url = () => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';

  function open() {
    closed = false;
    try {
      ws = new WebSocket(url());
    } catch (e) { schedule(); return; }
    ws.onopen = () => {
      retryCount = 0;
      ws.send(JSON.stringify({ t: 'hello', pid: identity.pid, token: identity.token }));
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'welcome') {
        if (welcomeResolve) { const r = welcomeResolve; welcomeResolve = null; r(m); }
      } else if (m.t === 'players') {
        if (playersCb) playersCb(m.players || []);
      } else if (m.t === 'event') {
        if (eventCb) eventCb(m);
      }
    };
    ws.onclose = () => { if (!closed) schedule(); };
    ws.onerror = () => { try { ws.close(); } catch (e) {} };
  }

  function schedule() {
    if (closed) return;
    retryCount++;
    const delay = Math.min(1000 * Math.pow(2, retryCount - 1), 15000);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(open, delay);
  }

  function send(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try { ws.send(JSON.stringify(obj)); } catch (e) {}
    }
  }

  return {
    // connect(identity) -> Promise<welcome>，只 resolve 一次（重连不重复 resolve）
    connect(id) {
      identity = id;
      closed = true;
      clearTimeout(retryTimer);
      if (ws) { try { ws.onclose = null; ws.close(); } catch (e) {} ws = null; }
      return new Promise((resolve) => { welcomeResolve = resolve; open(); });
    },
    disconnect() {
      closed = true;
      clearTimeout(retryTimer);
      if (ws) { try { ws.close(); } catch (e) {} ws = null; }
    },
    sendProfile(p) {
      // 服务端白名单只认 pelican/croc：未知物种映射为 pelican 发送，
      // 真实物种走 angle 字段透传（见 sprites.js 头部兼容说明）
      const sp = (p.species === 'croc') ? 'croc' : 'pelican';
      send({ t: 'profile', name: p.name, species: sp, color: p.color });
    },
    sendScene(scene) { send({ t: 'scene', scene }); },
    // 调用方 20Hz 节流；内部再加 45ms 兜底
    sendUpdate(s) {
      const now = performance.now();
      if (now - lastSend < 45) return;
      lastSend = now;
      send({
        t: 'update',
        x: Math.round(s.x), y: Math.round(s.y),
        vx: Math.round(s.vx), vy: Math.round(s.vy),
        angle: Math.round(s.angle || 0),
        falling: !!s.falling, scene: s.scene,
      });
    },
    sendCrash(target) { send({ t: 'crash', target }); },
    onPlayers(cb) { playersCb = cb; },
    onEvent(cb) { eventCb = cb; },
  };
}
