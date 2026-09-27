import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, createWorldState, stepPlayer, stepWorld, resetPlayer, publicPlayer } from '../shared/simulation.js';
import { WORLD, groundHeight, CHECKPOINTS } from '../shared/world.js';

test('diagonal movement stays within the same speed limit', () => {
  const p = createPlayer('p'); p.x = 8; p.z = 5;
  for (let i = 0; i < 30; i++) stepPlayer(p, { x: 1, z: 1 }, 1 / 30);
  assert.ok(Math.hypot(p.vx, p.vz) <= 13.001);
  assert.ok(p.x > 8 && p.z > 5);
});
test('movement is consistent at 30Hz and 60Hz, without millisecond/second confusion', () => {
  const simulate = hz => {
    const p = createPlayer('p'); p.x = 8; p.z = 0;
    for (let i = 0; i < hz; i++) stepPlayer(p, { x: 1, z: 0 }, 1 / hz);
    return p;
  };
  const a = simulate(30), b = simulate(60);
  assert.ok(Math.abs(a.x - b.x) < 0.13);
  assert.ok(a.x > 18 && a.x < 20);
});
test('boost spends finite stamina and releases to regenerate', () => {
  const p = createPlayer('p'); p.x = 7; p.z = 0;
  for (let i = 0; i < 30; i++) stepPlayer(p, { x: 1, z: 0, boost: true }, 1 / 30);
  assert.ok(p.energy < 70 && p.energy >= 68);
  assert.ok(Math.hypot(p.vx, p.vz) > 15);
  for (let i = 0; i < 60; i++) stepPlayer(p, {}, 1 / 30);
  assert.equal(p.energy, 100);
});
test('jump is edge-triggered; holding the key cannot bounce forever', () => {
  const p = createPlayer('p');
  stepPlayer(p, { jump: true }, 1 / 30);
  assert.ok(p.airborne && p.y > 0);
  for (let i = 0; i < 60; i++) stepPlayer(p, { jump: true }, 1 / 30);
  assert.equal(p.airborne, false);
  stepPlayer(p, { jump: false }, 1 / 30);
  stepPlayer(p, { jump: true }, 1 / 30);
  assert.equal(p.airborne, true);
});
test('malformed direction and long frames cannot inject NaN or leave the island', () => {
  const p = createPlayer('p');
  stepPlayer(p, { x: NaN, z: Infinity }, Infinity);
  for (let i = 0; i < 1000; i++) stepPlayer(p, { x: 1e100, z: 1e100 }, 1000);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(Math.hypot(p.x / (WORLD.radiusX - 2), p.z / (WORLD.radiusZ - 2)) <= 1.001);
});
test('collectible can be awarded once until respawn', () => {
  const w = createWorldState(), p = createPlayer('p');
  const f = w.feathers[0]; p.x = f.x; p.z = f.z; p.y = groundHeight(p.x, p.z); w.players.push(p);
  const a = stepWorld(w, new Map(), 1 / 30, 1000);
  assert.equal(a.filter(e => e.type === 'pickup').length, 1);
  assert.equal(p.score, 1); assert.equal(f.active, false);
  stepWorld(w, new Map(), 1 / 30, 1010); assert.equal(p.score, 1);
  stepWorld(w, new Map(), 1 / 30, 9600); assert.equal(p.score, 2);
});
test('player collisions separate bodies and share impulse', () => {
  const w = createWorldState(), a = createPlayer('a'), b = createPlayer('b');
  a.x = 10; b.x = 11.5; a.z = b.z = 5; a.vx = 10;
  w.players = [a, b]; stepWorld(w, new Map(), 1 / 30, 1000);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2.09);
  assert.ok(b.vx > 0);
});
test('ball passing between goal posts scores once and resets', () => {
  const w = createWorldState(); w.ball.x = 23; w.ball.z = 8.6; w.ball.vz = -12;
  const e = stepWorld(w, new Map(), 1 / 30, 1000);
  assert.equal(w.goals.north, 1); assert.equal(w.ball.z, 21);
  assert.equal(e.filter(e => e.type === 'goal').length, 1);
  stepWorld(w, new Map(), 1 / 30, 2000); assert.equal(w.goals.north, 1);
});
test('public snapshot excludes simulation internals and reset keeps session score', () => {
  const p = createPlayer('p'); p.score = 7; resetPlayer(p);
  assert.equal(p.score, 7); assert.ok(!('_jumpDown' in publicPlayer(p)));
  assert.equal(CHECKPOINTS.length, 8);
});
