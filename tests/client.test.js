import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/index.js';
import { createClient } from '../src/net.js';

const waitFor = async (predicate, timeout = 5000) => {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error('Client condition timed out');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
};

test('browser network contract joins, confirms profile changes, resumes, and stops duplicate-tab reconnects', async () => {
  const game = createGameServer();
  const address = await game.listen();
  const previous = { WebSocket: globalThis.WebSocket, location: globalThis.location, localStorage: globalThis.localStorage };
  const values = new Map();
  globalThis.WebSocket = WebSocket;
  globalThis.location = { protocol: 'http:', host: `127.0.0.1:${address.port}` };
  globalThis.localStorage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const errors = [];
  const client = createClient({ onEvent: event => { if (event.type === 'error') errors.push(event); } });
  let successor;
  try {
    client.connect({ name: '网络测试员', species: 'rabbit', color: '#f47745' });
    await waitFor(() => client.getState().status === 'connected' && client.getState().profile.name === '网络测试员');
    const id = client.getState().id;
    assert.equal(game.sessions.get(id).player.species, 'rabbit');
    client.send('profile', { name: '第一稿', species: 'frog', color: '#f2c94c' });
    client.send('profile', { name: '最后一稿', species: 'cat', color: '#6bb5e0' });
    await waitFor(() => client.getState().profile.name === '最后一稿');
    assert.equal(game.sessions.get(id).player.species, 'cat');
    assert.equal(JSON.parse(values.get('pelican.island.profile.v1')).name, '最后一稿');
    client.input({ x: 1, z: 0, boost: false, jump: false });
    await waitFor(() => game.sessions.get(id).input.seq > 0);
    game.sessions.get(id).socket.terminate();
    await waitFor(() => client.getState().status === 'reconnecting');
    await waitFor(() => client.getState().status === 'connected');
    assert.equal(client.getState().id, id);
    successor = createClient(); successor.connect();
    await waitFor(() => successor.getState().status === 'connected' && client.getState().status === 'disconnected');
    assert.equal(successor.getState().id, id);
    assert.equal(game.health().online, 1);
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.equal(client.getState().status, 'disconnected');
    assert.equal(successor.getState().status, 'connected');
    assert.deepEqual(errors, []);
  } finally {
    client.disconnect(); successor?.disconnect(); await game.close();
    Object.assign(globalThis, previous);
  }
});
