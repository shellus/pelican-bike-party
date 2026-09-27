import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { WebSocket, WebSocketServer } from 'ws';
import { WORLD, SPECIES, COLORS, randomName } from '../shared/world.js';
import { createPlayer, createWorldState, stepWorld, publicPlayer, resetPlayer } from '../shared/simulation.js';
import { createSessionStore } from './sessions.js';
import { createHttpHandler, requestPath } from './http.js';
import { createChallenge } from './challenge.js';

const EMOTES = new Set(['wave', 'heart', 'laugh', 'gg', 'wow', 'coffee']);
const ERROR_MESSAGES = {
  WORLD_FULL: '小岛暂时满员，稍后再来试试。',
  INVALID_MESSAGE: '消息格式不正确。',
  INVALID_INPUT: '移动输入不正确。',
  INVALID_PROFILE: '请选择有效的昵称、角色和颜色。',
  INVALID_CHAT: '聊天内容需要 1 至 80 个字。',
  INVALID_EMOTE: '这个表情暂不可用。',
  RATE_LIMITED: '操作太快了，请稍等一下。',
  HELLO_REQUIRED: '请先连接小岛。',
  ALREADY_CONNECTED: '这个连接已经进入小岛。',
  CHALLENGE_IN_PROGRESS: '这轮挑战已经开始，请等下一轮。',
  UNKNOWN_MESSAGE: '暂不支持这个操作。',
};

function validObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function displayName(value) {
  return [...value.replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, 12).join('');
}

function profileOf(player) {
  return { id: player.id, name: player.name, species: player.species, color: player.color, score: player.score };
}

/** One authoritative, ephemeral ten-player island. The caller owns static files. */
export function createGameServer({
  port = 0, host = '127.0.0.1', webHandler,
  reconnectGraceMs = 30_000, handshakeTimeoutMs = 5_000,
  heartbeatMs = 15_000, challengeCountdownMs = 8_000,
  challengeDurationMs = 60_000, challengeResultsMs = 15_000,
  onError = (error) => console.error('[island]', error),
} = {}) {
  const world = createWorldState();
  const store = createSessionStore({
    maxPlayers: WORLD.maxPlayers,
    reconnectGraceMs,
    createPlayer: (id, index) => createPlayer(id, {
      name: randomName(),
      species: SPECIES[index % SPECIES.length].id,
      color: COLORS[index % COLORS.length],
    }, index),
  });
  const challenge = createChallenge({
    countdownMs: challengeCountdownMs,
    durationMs: challengeDurationMs,
    resultsMs: challengeResultsMs,
  });
  const chat = [];
  const startedAt = Date.now();
  let closing = false;
  let running = false;
  let loopTimer;
  let heartbeatTimer;
  let closePromise;
  let accumulator = 0;
  let previousClock = performance.now();
  let ticksSinceSnapshot = 0;

  const health = () => ({ status: 'ok', online: store.online, maxPlayers: WORLD.maxPlayers, tick: world.tick, uptimeMs: Date.now() - startedAt });
  const worldSummary = () => ({ online: store.online, maxPlayers: WORLD.maxPlayers, challenge: challenge.publicState() });
  const server = http.createServer(createHttpHandler({ health, world: worldSummary, webHandler, onError }));
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

  function send(socket, message, optional = false) {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 256 * 1024) {
      if (!optional || socket.bufferedAmount > 1024 * 1024) socket.terminate();
      return;
    }
    socket.send(JSON.stringify(message), (error) => { if (error) socket.terminate(); });
  }

  function broadcast(message, optional = false) {
    for (const session of store.sessions.values()) {
      if (session.socket) send(session.socket, message, optional);
    }
  }

  function publicWorld() {
    return {
      tick: world.tick,
      players: [...store.sessions.values()].map((session) => ({ ...publicPlayer(session.player), connected: Boolean(session.socket) })),
      feathers: world.feathers.map((feather) => ({ ...feather })),
      ball: { ...world.ball },
      goals: { ...world.goals },
    };
  }

  function sendSnapshot() {
    broadcast({ t: 'snapshot', time: Date.now(), ...publicWorld(), challenge: challenge.publicState() }, true);
  }

  function fixedStep(now) {
    for (const session of store.expire(now)) challenge.leave(session.id, now);
    world.players = [...store.sessions.values()].map((session) => session.player);
    challenge.update(now, store.sessions);
    const inputs = new Map();
    for (const session of store.sessions.values()) {
      const active = session.socket && now - session.lastInputAt < 350;
      inputs.set(session.id, active ? session.input : { ...session.input, x: 0, z: 0, boost: false, jump: false });
    }
    challenge.freezeCountdown(store.sessions, inputs);
    const events = stepWorld(world, inputs, 1 / WORLD.tickRate, now);
    challenge.freezeCountdown(store.sessions);
    for (const event of events) broadcast({ ...event, t: 'event' });
    ticksSinceSnapshot += 1;
    if (ticksSinceSnapshot >= WORLD.tickRate / WORLD.snapshotRate) {
      ticksSinceSnapshot = 0;
      sendSnapshot();
    }
  }

  function loop() {
    const current = performance.now();
    accumulator += Math.min(current - previousClock, 250);
    previousClock = current;
    const step = 1000 / WORLD.tickRate;
    while (accumulator >= step) {
      fixedStep(Date.now());
      accumulator -= step;
    }
  }

  server.on('upgrade', (request, socket, head) => {
    let pathname;
    try { pathname = requestPath(request); } catch { socket.destroy(); return; }
    if (closing || pathname !== '/ws' || wss.clients.size >= WORLD.maxPlayers + 32) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(request, socket, head, (connection) => wss.emit('connection', connection, request));
  });

  wss.on('connection', (socket) => {
    let session = null;
    let violations = 0;
    let messageBudget = 120;
    let budgetAt = Date.now();
    socket.isAlive = true;
    const handshakeTimer = setTimeout(() => socket.close(4000, 'Hello timeout'), handshakeTimeoutMs);
    handshakeTimer.unref();

    function fail(code, strike = false) {
      send(socket, { t: 'error', code, message: ERROR_MESSAGES[code] || '操作失败，请重试。' });
      if (strike && ++violations >= 6) socket.close(4002, 'Invalid messages');
    }

    function throttled(action, interval) {
      const now = Date.now();
      if (now - (session.actionAt.get(action) ?? -Infinity) < interval) { fail('RATE_LIMITED'); return true; }
      session.actionAt.set(action, now);
      return false;
    }

    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('error', () => { /* ws emits protocol errors before closing the offending connection. */ });
    socket.on('message', (raw, binary) => {
      if (closing) return;
      const now = Date.now();
      messageBudget = Math.min(120, messageBudget + (now - budgetAt) * 0.09);
      budgetAt = now;
      if (--messageBudget < 0) { fail('RATE_LIMITED', true); return; }
      let message;
      try { if (binary) throw new Error('Binary message'); message = JSON.parse(raw.toString()); }
      catch { fail('INVALID_MESSAGE', true); return; }
      if (!validObject(message) || typeof message.t !== 'string') { fail('INVALID_MESSAGE', true); return; }

      if (message.t === 'hello') {
        if (session) { fail('ALREADY_CONNECTED', true); return; }
        if (message.token !== undefined && (typeof message.token !== 'string' || message.token.length > 128)) { fail('INVALID_MESSAGE', true); return; }
        const result = store.connect(message.token, socket, now);
        if (result.error) {
          fail(result.error);
          socket.close(4003, 'World full');
          return;
        }
        session = result.session;
        clearTimeout(handshakeTimer);
        send(socket, {
          t: 'welcome', id: session.id, token: session.token, resumed: result.resumed,
          profile: profileOf(session.player), world: publicWorld(),
          challenge: challenge.publicState(), chat: chat.map((entry) => ({ ...entry })),
        });
        broadcast({ t: 'event', type: result.resumed ? 'reconnect' : 'join', playerId: session.id, name: session.player.name });
        return;
      }
      if (!session) { fail('HELLO_REQUIRED', true); return; }
      if (session.socket !== socket) { socket.close(4001, 'SESSION_REPLACED'); return; }

      if (message.t === 'input') {
        if (!Number.isSafeInteger(message.seq) || message.seq < 1
          || typeof message.x !== 'number' || !Number.isFinite(message.x) || Math.abs(message.x) > 1
          || typeof message.z !== 'number' || !Number.isFinite(message.z) || Math.abs(message.z) > 1
          || typeof message.boost !== 'boolean' || typeof message.jump !== 'boolean') {
          fail('INVALID_INPUT', true); return;
        }
        if (message.seq <= session.input.seq) return;
        session.input = { seq: message.seq, x: message.x, z: message.z, boost: message.boost, jump: message.jump };
        session.lastInputAt = now;
      } else if (message.t === 'profile') {
        const name = typeof message.name === 'string' ? displayName(message.name) : '';
        if (!name || !SPECIES.some((species) => species.id === message.species) || !COLORS.includes(message.color)) {
          fail('INVALID_PROFILE', true); return;
        }
        if (throttled('profile', 1000)) return;
        Object.assign(session.player, { name, species: message.species, color: message.color });
        send(socket, { t: 'profile', profile: profileOf(session.player) });
      } else if (message.t === 'chat') {
        const text = typeof message.text === 'string' ? message.text.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
        if (!text || [...text].length > 80) { fail('INVALID_CHAT'); return; }
        if (throttled('chat', 1200)) return;
        const entry = { type: 'chat', id: session.id, name: session.player.name, text, at: now };
        chat.push(entry);
        if (chat.length > 30) chat.shift();
        broadcast({ t: 'event', ...entry });
      } else if (message.t === 'emote') {
        if (!EMOTES.has(message.emote)) { fail('INVALID_EMOTE'); return; }
        if (throttled('emote', 1200)) return;
        broadcast({ t: 'event', type: 'emote', playerId: session.id, emote: message.emote, at: now });
      } else if (message.t === 'bell') {
        if (throttled('bell', 1000)) return;
        broadcast({ t: 'event', type: 'bell', playerId: session.id, at: now });
      } else if (message.t === 'respawn') {
        if (throttled('respawn', 2000)) return;
        challenge.leave(session.id, now);
        resetPlayer(session.player, [...store.sessions.keys()].indexOf(session.id));
        session.input = { ...session.input, x: 0, z: 0, boost: false, jump: false };
      } else if (message.t === 'challenge.join') {
        if (throttled('challenge', 500)) return;
        const error = challenge.join(session, now);
        if (error) fail(error);
        else sendSnapshot();
      } else if (message.t === 'challenge.leave') {
        if (throttled('challengeLeave', 500)) return;
        if (challenge.leave(session.id, now)) sendSnapshot();
      } else if (message.t === 'ping') {
        if (!Number.isFinite(message.at)) { fail('INVALID_MESSAGE', true); return; }
        if (throttled('ping', 250)) return;
        send(socket, { t: 'pong', at: message.at });
      } else fail('UNKNOWN_MESSAGE', true);
    });

    socket.on('close', () => {
      clearTimeout(handshakeTimer);
      if (store.disconnect(session, socket, Date.now()) && !closing) {
        broadcast({ t: 'event', type: 'disconnect', playerId: session.id, name: session.player.name });
      }
    });
  });

  async function listen() {
    if (running) return server.address();
    if (closing) throw new Error('The island server is closed');
    await new Promise((resolve, reject) => {
      function failed(error) { server.off('listening', ready); reject(error); }
      function ready() { server.off('error', failed); resolve(); }
      server.once('error', failed);
      server.once('listening', ready);
      server.listen(port, host);
    });
    running = true;
    previousClock = performance.now();
    loopTimer = setInterval(loop, 1000 / WORLD.tickRate / 2);
    heartbeatTimer = setInterval(() => {
      for (const socket of wss.clients) {
        if (!socket.isAlive) { socket.terminate(); continue; }
        socket.isAlive = false;
        if (socket.readyState === WebSocket.OPEN) socket.ping();
      }
    }, heartbeatMs);
    return server.address();
  }

  function close() {
    if (closePromise) return closePromise;
    closing = true;
    clearInterval(loopTimer);
    clearInterval(heartbeatTimer);
    closePromise = (async () => {
      for (const socket of wss.clients) socket.terminate();
      await new Promise((resolve) => wss.close(resolve));
      if (server.listening) {
        await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
      }
      store.clear();
      running = false;
    })();
    return closePromise;
  }

  return { server, wss, listen, close, world, sessions: store.sessions, challenge, health };
}
