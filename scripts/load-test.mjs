import assert from 'node:assert/strict';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/index.js';
import { WORLD } from '../shared/world.js';

function durationSeconds(args) {
  assert.ok(args.length <= 1 && args.every((arg) => /^--seconds=/.test(arg)),
    '用法：node scripts/load-test.mjs [--seconds=30]');
  const value = args.length ? Number(args[0].slice('--seconds='.length)) : 30;
  assert.ok(Number.isFinite(value) && value >= 10, '--seconds 必须是至少 10 秒的有限数值');
  return value;
}

const rounded = (value, digits = 2) => Number(value.toFixed(digits));
const percentile = (values, quantile) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * quantile) - 1)] : 0;
};

async function run(seconds) {
  const game = createGameServer();
  const clients = [];
  const timers = [];
  const durationAbort = new AbortController();
  let closing = false;
  let measuring = false;
  let maxOnline = 0;
  let rejectedEleventh = false;
  let failRun;
  const failure = new Promise((_, reject) => { failRun = reject; });
  // Handlers may detect failure while the connection setup is still awaiting.
  failure.catch(() => {});

  function checkSnapshot(message) {
    const online = message.players.filter((player) => player.connected !== false).length;
    maxOnline = Math.max(maxOnline, online);
    assert.ok(online <= WORLD.maxPlayers, `在线人数超上限：${online}`);
    for (const player of message.players) {
      for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'angle', 'energy', 'score']) {
        assert.ok(Number.isFinite(player[key]), `${player.id} 的 ${key} 不是有限数值`);
      }
      const edge = Math.hypot(player.x / (WORLD.radiusX - 2), player.z / (WORLD.radiusZ - 2));
      assert.ok(edge <= 1.001, `${player.id} 越过海岛边界：${edge}`);
    }
  }

  async function connect(url, expectFull = false) {
    const socket = new WebSocket(url);
    const client = { socket, id: null, seq: 0, inputs: 0, snapshots: 0, snapshotBytes: 0, totalBytes: 0, rtts: [] };
    clients.push(client);
    let settle;
    let rejectHandshake;
    const handshake = new Promise((resolve, reject) => { settle = resolve; rejectHandshake = reject; });
    const handshakeTimeout = setTimeout(() => rejectHandshake(new Error('访客连接在 5 秒内未完成')), 5000);
    socket.on('error', (error) => { rejectHandshake(error); if (!closing) failRun(error); });
    socket.on('close', (code) => {
      if (!closing && !expectFull) failRun(new Error(`访客 ${client.id ?? '未登录'} 意外断线：${code}`));
    });
    socket.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (measuring && !expectFull) client.totalBytes += raw.length;
        if (message.t === 'welcome') {
          assert.equal(expectFull, false, '第 11 位访客意外进入世界');
          client.id = message.id;
          checkSnapshot(message.world);
          settle(client);
        } else if (message.t === 'snapshot') {
          checkSnapshot(message);
          if (measuring) { client.snapshots += 1; client.snapshotBytes += raw.length; }
        } else if (message.t === 'pong' && measuring) {
          client.rtts.push(performance.now() - message.at);
        } else if (message.t === 'error') {
          if (expectFull && message.code === 'WORLD_FULL') {
            rejectedEleventh = true; settle(client);
          } else throw new Error(`服务器拒绝访客消息：${message.code} ${message.message}`);
        }
      } catch (error) { rejectHandshake(error); failRun(error); }
    });
    try {
      await once(socket, 'open');
      socket.send(JSON.stringify({ t: 'hello' }));
      return await handshake;
    } finally { clearTimeout(handshakeTimeout); }
  }

  try {
    const address = await game.listen();
    const url = `ws://127.0.0.1:${address.port}/ws`;
    for (let index = 0; index < WORLD.maxPlayers; index += 1) await connect(url);
    await connect(url, true);
    assert.equal(game.health().online, WORLD.maxPlayers);
    assert.equal(rejectedEleventh, true);
    const visitors = clients.filter((client) => client.id);
    const started = performance.now();
    const startedTick = game.world.tick;
    const cpuStarted = process.cpuUsage();
    let peakRssBytes = process.memoryUsage().rss;
    let inputFrames = 0;
    measuring = true;
    console.log(`开始本机独立实例验证：${visitors.length} 个真实 WebSocket 访客，每人 20Hz 输入，持续 ${seconds} 秒。`);

    function pingAll() {
      for (const client of visitors) client.socket.send(JSON.stringify({ t: 'ping', at: performance.now() }));
    }
    pingAll();
    timers.push(setInterval(pingAll, 5000));
    timers.push(setInterval(() => {
      const elapsed = (performance.now() - started) / 1000;
      // Windows timer granularity can turn setInterval(50) into 16Hz. Count
      // frames against a monotonic clock so this actually exercises 20Hz.
      const dueFrames = Math.floor(elapsed * 20);
      while (inputFrames < dueFrames) {
        inputFrames += 1;
        for (const [index, client] of visitors.entries()) {
          if (client.socket.readyState !== WebSocket.OPEN) continue;
          const angle = index * Math.PI * 2 / visitors.length + elapsed * 0.19;
          client.socket.send(JSON.stringify({
            t: 'input', seq: ++client.seq,
            x: Math.cos(angle), z: Math.sin(angle),
            boost: (elapsed + index) % 6 < 2,
            jump: Math.floor(elapsed * 2 + index) % 12 === 0,
          }));
          client.inputs += 1;
        }
      }
    }, 10));
    timers.push(setInterval(() => {
      maxOnline = Math.max(maxOnline, game.health().online);
      peakRssBytes = Math.max(peakRssBytes, process.memoryUsage().rss);
    }, 250));

    await Promise.race([delay(seconds * 1000, undefined, { signal: durationAbort.signal }), failure]);
    const elapsedSeconds = (performance.now() - started) / 1000;
    const elapsedTicks = game.world.tick - startedTick;
    measuring = false;
    for (const timer of timers) clearInterval(timer);
    const tickHz = elapsedTicks / elapsedSeconds;
    assert.ok(tickHz >= WORLD.tickRate * 0.9 && tickHz <= WORLD.tickRate * 1.1,
      `服务端模拟频率 ${rounded(tickHz)}Hz 偏离 ${WORLD.tickRate}Hz 超过 10%`);
    assert.equal(maxOnline, WORLD.maxPlayers);
    assert.equal(game.health().online, WORLD.maxPlayers);
    const reports = visitors.map((client, index) => {
      const snapshotHz = client.snapshots / elapsedSeconds;
      const inputHz = client.inputs / elapsedSeconds;
      assert.ok(inputHz >= 19.5 && inputHz <= 20.5, `访客 ${index + 1} 实际输入频率为 ${rounded(inputHz)}Hz，应为 20Hz`);
      assert.ok(snapshotHz >= 10, `访客 ${index + 1} 快照频率仅 ${rounded(snapshotHz)}Hz`);
      assert.ok(client.rtts.length >= Math.floor(seconds / 5), `访客 ${index + 1} 缺少心跳响应`);
      return {
        visitor: index + 1,
        inputs: client.inputs,
        inputHz: rounded(inputHz),
        snapshots: client.snapshots,
        snapshotHz: rounded(snapshotHz),
        snapshotBytes: client.snapshotBytes,
        totalReceivedBytes: client.totalBytes,
        rttSamples: client.rtts.length,
        rttMeanMs: rounded(client.rtts.reduce((sum, value) => sum + value, 0) / client.rtts.length),
        rttP95Ms: rounded(percentile(client.rtts, 0.95)),
        rttMaxMs: rounded(Math.max(...client.rtts)),
      };
    });
    const cpu = process.cpuUsage(cpuStarted);
    const report = {
      result: 'PASS', scope: 'loopback, server and 10 real WebSocket visitors in one process; not a public-network capacity claim',
      elapsedSeconds: rounded(elapsedSeconds), maxOnline, rejectedEleventh,
      serverTicks: elapsedTicks, serverTickHz: rounded(tickHz),
      totalReceivedBytes: reports.reduce((sum, client) => sum + client.totalReceivedBytes, 0),
      cpuUserMs: rounded(cpu.user / 1000), cpuSystemMs: rounded(cpu.system / 1000),
      sampledPeakRssMiB: rounded(peakRssBytes / 1024 / 1024),
      clients: reports,
    };
    console.log(JSON.stringify(report, null, 2));
    return report;
  } finally {
    closing = true;
    measuring = false;
    durationAbort.abort();
    for (const timer of timers) clearInterval(timer);
    for (const client of clients) client.socket.terminate();
    await game.close();
  }
}

try { await run(durationSeconds(process.argv.slice(2))); }
catch (error) { console.error('十人容量验证失败：', error); process.exitCode = 1; }
