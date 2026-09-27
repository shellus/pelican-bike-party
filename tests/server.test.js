import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/index.js';
import { CHECKPOINTS, COLORS, SPECIES } from '../shared/world.js';

async function fixture(t, options = {}) {
  const errors = [];
  const game = createGameServer({ onError: (error) => errors.push(error), ...options });
  const address = await game.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const peers = [];
  t.after(async () => {
    for (const peer of peers) peer.socket.terminate();
    await game.close();
    assert.deepEqual(errors, []);
  });
  async function peer(token, hello = true) {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/ws');
    const messages = [];
    const pending = new Set();
    socket.on('error', () => {});
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      let handled = false;
      for (const waiter of pending) {
        if (waiter.predicate(message)) {
          pending.delete(waiter); clearTimeout(waiter.timer); waiter.resolve(message);
          handled = true; break;
        }
      }
      if (!handled) messages.push(message);
    });
    const result = {
      socket,
      send(message) { socket.send(JSON.stringify(message)); },
      wait(predicate, timeout = 2500) {
        const index = messages.findIndex(predicate);
        if (index >= 0) return Promise.resolve(messages.splice(index, 1)[0]);
        return new Promise((resolve, reject) => {
          const waiter = { predicate, resolve, timer: null };
          waiter.timer = setTimeout(() => { pending.delete(waiter); reject(new Error('Timed out waiting for game message')); }, timeout);
          pending.add(waiter);
        });
      },
    };
    peers.push(result);
    await once(socket, 'open');
    if (hello) result.send({ t: 'hello', ...(token ? { token } : {}) });
    return result;
  }
  return { game, base, peer };
}

const type = (value) => (message) => message.t === value;
const errorCode = (value) => (message) => message.t === 'error' && message.code === value;

test('health, world and method boundaries reflect real connected visitors', async (t) => {
  const { base, peer } = await fixture(t);
  const initial = await fetch(`${base}/api/health`).then((response) => response.json());
  assert.equal(initial.status, 'ok');
  assert.equal(initial.online, 0);
  assert.equal(initial.maxPlayers, 10);
  const a = await peer();
  const welcome = await a.wait(type('welcome'));
  assert.equal(welcome.world.players.length, 1);
  assert.equal(welcome.id, welcome.profile.id);
  assert.equal(welcome.token.length, 43);
  assert.equal('token' in welcome.world.players[0], false);
  const summary = await fetch(`${base}/api/world`).then((response) => response.json());
  assert.equal(summary.online, 1);
  assert.equal(summary.challenge.phase, 'idle');
  assert.equal((await fetch(`${base}/api/world`, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${base}/api/laptimes`, { method: 'POST' })).status, 404);
  const invalid = await new Promise((resolve, reject) => {
    const request = http.get(`${base}/%broken`, (response) => { response.resume(); resolve(response.statusCode); });
    request.on('error', reject);
  });
  assert.equal(invalid, 400);
  a.socket.close();
  await once(a.socket, 'close');
  await delay(30);
  assert.equal((await fetch(`${base}/api/health`).then((response) => response.json())).online, 0);
});

test('two visitors share authoritative movement and profile changes', async (t) => {
  const { game, peer } = await fixture(t);
  const a = await peer();
  const first = await a.wait(type('welcome'));
  const b = await peer();
  const second = await b.wait(type('welcome'));
  assert.notEqual(first.id, second.id);
  const initialX = game.sessions.get(first.id).player.x;
  a.send({ t: 'input', seq: 1, x: 1, z: 0, boost: false, jump: false });
  const snapshot = await b.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.id === first.id && p.ackSeq === 1 && p.x > initialX));
  assert.equal(snapshot.players.length, 2);
  assert.equal(snapshot.players.every((player) => player.connected), true);
  a.send({ t: 'profile', name: ' 骑行测试 ', species: SPECIES[7].id, color: COLORS[0] });
  const profile = await a.wait(type('profile'));
  assert.equal(profile.profile.name, '骑行测试');
  assert.equal(profile.profile.species, SPECIES[7].id);
  await b.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.id === first.id && p.species === SPECIES[7].id));
});

test('reconnect retains score and a replaced socket cannot evict its successor', async (t) => {
  const { game, peer } = await fixture(t);
  const a = await peer();
  const original = await a.wait(type('welcome'));
  game.sessions.get(original.id).player.score = 7;
  const oldClosed = once(a.socket, 'close');
  const b = await peer(original.token);
  const resumed = await b.wait(type('welcome'));
  assert.equal(resumed.id, original.id);
  assert.equal(resumed.profile.score, 7);
  await oldClosed;
  await delay(50);
  assert.equal(game.health().online, 1);
  b.send({ t: 'input', seq: 2, x: 0, z: 1, boost: false, jump: false });
  await b.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.id === original.id && p.ackSeq === 2));
  b.send({ t: 'hello' });
  await b.wait(errorCode('ALREADY_CONNECTED'));
  assert.equal(game.sessions.size, 1);
  b.socket.close();
  await once(b.socket, 'close');
  const scoreBeforeReconnect = game.sessions.get(original.id).player.score;
  const c = await peer(original.token);
  assert.equal((await c.wait(type('welcome'))).profile.score, scoreBeforeReconnect);
});

test('ten-player limit reserves disconnected seats, expires them and never invents users', async (t) => {
  const { game, peer } = await fixture(t, { reconnectGraceMs: 120 });
  const visitors = [];
  for (let index = 0; index < 10; index += 1) {
    const visitor = await peer();
    visitors.push({ visitor, welcome: await visitor.wait(type('welcome')) });
  }
  assert.equal(game.health().online, 10);
  const excess = await peer();
  await excess.wait(errorCode('WORLD_FULL'));
  const first = visitors[0];
  first.visitor.socket.close();
  await once(first.visitor.socket, 'close');
  const reserved = await peer();
  await reserved.wait(errorCode('WORLD_FULL'));
  await delay(180);
  const replacement = await peer();
  const welcome = await replacement.wait(type('welcome'));
  assert.notEqual(welcome.id, first.welcome.id);
  assert.equal(game.health().online, 10);
  assert.equal(game.sessions.size, 10);
});

test('bad input, missing handshake, oversized frames and stale sequences cannot control the island', async (t) => {
  const { game, peer } = await fixture(t);
  const unauthenticated = await peer(undefined, false);
  unauthenticated.send({ t: 'input', seq: 1, x: 1, z: 0, boost: false, jump: false });
  await unauthenticated.wait(errorCode('HELLO_REQUIRED'));
  const a = await peer();
  const welcome = await a.wait(type('welcome'));
  const session = game.sessions.get(welcome.id);
  a.socket.send('{broken json');
  await a.wait(errorCode('INVALID_MESSAGE'));
  a.send({ t: 'input', seq: 1, x: 999, z: 0, boost: false, jump: false });
  await a.wait(errorCode('INVALID_INPUT'));
  assert.equal(session.input.seq, 0);
  a.send({ t: 'input', seq: 3, x: 0, z: 0, boost: false, jump: false });
  await a.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.ackSeq === 3));
  a.send({ t: 'input', seq: 2, x: 1, z: 0, boost: false, jump: false });
  await delay(50);
  assert.equal(session.input.x, 0);
  a.send({ t: 'profile', name: '外挂', species: 'unknown', color: COLORS[0] });
  await a.wait(errorCode('INVALID_PROFILE'));
  const closed = once(a.socket, 'close');
  a.socket.send('x'.repeat(5000));
  assert.equal((await closed)[0], 1009);
  assert.equal(Number.isFinite(session.player.x), true);
});

test('chat is bounded and rate limits survive reconnect; emotes and bell reach peers', async (t) => {
  const { peer } = await fixture(t);
  const a = await peer();
  const identity = await a.wait(type('welcome'));
  const b = await peer();
  await b.wait(type('welcome'));
  a.send({ t: 'chat', text: '一起去海边！' });
  const chat = await b.wait((m) => m.t === 'event' && m.type === 'chat');
  assert.equal(chat.text, '一起去海边！');
  assert.equal(chat.id, identity.id);
  a.send({ t: 'chat', text: '刷屏' });
  await a.wait(errorCode('RATE_LIMITED'));
  a.send({ t: 'chat', text: '字'.repeat(81) });
  await a.wait(errorCode('INVALID_CHAT'));
  const resumed = await peer(identity.token);
  const welcome = await resumed.wait(type('welcome'));
  assert.equal(welcome.chat.length, 1);
  resumed.send({ t: 'chat', text: '重连刷屏' });
  await resumed.wait(errorCode('RATE_LIMITED'));
  resumed.send({ t: 'emote', emote: 'wave' });
  const emote = await b.wait((m) => m.t === 'event' && m.type === 'emote');
  assert.equal(emote.emote, 'wave');
  resumed.send({ t: 'bell' });
  assert.equal((await b.wait((m) => m.t === 'event' && m.type === 'bell')).playerId, identity.id);
});

test('voluntary challenge requires ordered checkpoints and restores results on reconnect', async (t) => {
  const { game, peer } = await fixture(t, { challengeCountdownMs: 90, challengeDurationMs: 2000, challengeResultsMs: 500 });
  const a = await peer();
  const identity = await a.wait(type('welcome'));
  const spectator = await peer();
  const observer = await spectator.wait(type('welcome'));
  a.send({ t: 'challenge.join' });
  const countdown = await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'countdown');
  assert.equal(countdown.challenge.participants.length, 1);
  assert.equal(countdown.challenge.participants.some((p) => p.id === observer.id), false);
  await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'racing');
  const player = game.sessions.get(identity.id).player;
  Object.assign(player, { x: CHECKPOINTS[0].x, z: CHECKPOINTS[0].z, vx: 0, vz: 0 });
  await delay(60);
  assert.equal(game.challenge.publicState().participants[0].finished, false);
  // Simulate server-owned positions to isolate checkpoint adjudication from
  // steering skill; there is deliberately no network teleport/test command.
  for (let index = 1; index <= CHECKPOINTS.length; index += 1) {
    const checkpoint = CHECKPOINTS[index % CHECKPOINTS.length];
    Object.assign(player, { x: checkpoint.x, z: checkpoint.z, vx: 0, vz: 0 });
    await delay(45);
  }
  const result = await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'results');
  assert.equal(result.challenge.results[0].rank, 1);
  assert.equal(result.challenge.results[0].status, 'finished');
  assert.ok(result.challenge.results[0].timeMs > 0);
  assert.equal(result.challenge.results[0].timeMs < 2000, true);
  const resumed = await peer(identity.token);
  const welcome = await resumed.wait(type('welcome'));
  assert.deepEqual(welcome.challenge.results, result.challenge.results);
  await resumed.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'idle');
});

test('challenge timeout records DNF without stopping free roam, and idle connections time out', async (t) => {
  const { peer, game } = await fixture(t, { challengeCountdownMs: 40, challengeDurationMs: 120, handshakeTimeoutMs: 100 });
  const idle = await peer(undefined, false);
  const idleClosed = once(idle.socket, 'close');
  const a = await peer();
  const welcome = await a.wait(type('welcome'));
  a.send({ t: 'challenge.join' });
  const result = await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'results');
  assert.equal(result.challenge.results[0].status, 'dnf');
  assert.equal(result.challenge.results[0].rank, null);
  assert.equal(result.challenge.results[0].timeMs, null);
  assert.equal((await idleClosed)[0], 4000);
  a.send({ t: 'input', seq: 1, x: 1, z: 0, boost: false, jump: false });
  await a.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.id === welcome.id && p.ackSeq === 1));
  assert.equal(game.health().online, 1);
});

test('leaving a countdown cancels only participation and immediately restores movement', async (t) => {
  const { game, peer } = await fixture(t, { challengeCountdownMs: 500 });
  const a = await peer();
  const identity = await a.wait(type('welcome'));
  a.send({ t: 'challenge.join' });
  await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'countdown');
  const start = game.sessions.get(identity.id).player.x;
  a.send({ t: 'challenge.leave' });
  const cancelled = await a.wait((m) => m.t === 'snapshot' && m.challenge.phase === 'idle');
  assert.equal(cancelled.challenge.participants.length, 0);
  a.send({ t: 'input', seq: 1, x: -1, z: 0, boost: false, jump: false });
  await a.wait((m) => m.t === 'snapshot' && m.players.some((p) => p.id === identity.id && p.x < start));
});
