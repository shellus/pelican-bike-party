import { WORLD, OBSTACLES, FEATHERS, COLORS, SPECIES, groundHeight, isOnRoad, randomName } from './world.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
export function createPlayer(id, profile = {}, spawnIndex = 0) {
  const p = {
    id, name: String(profile.name || randomName()).slice(0, 12),
    species: SPECIES.some(s => s.id === profile.species) ? profile.species : 'pelican',
    color: COLORS.includes(profile.color) ? profile.color : COLORS[0],
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0,
    energy: 100, score: 0, airborne: false, boosting: false, ackSeq: 0,
    _jumpDown: false, _bumpAt: -Infinity, _jumpCooldown: 0,
  };
  resetPlayer(p, spawnIndex);
  return p;
}
export function resetPlayer(p, index = 0) {
  const a = index * Math.PI * 0.38;
  p.x = -9 + Math.cos(a) * (index ? 3 : 0);
  p.z = 9 + Math.sin(a) * (index ? 3 : 0);
  p.y = groundHeight(p.x, p.z);
  p.vx = p.vy = p.vz = 0;
  p.airborne = p.boosting = p._jumpDown = false;
  p._jumpCooldown = 0;
  return p;
}
export function createWorldState() {
  return {
    tick: 0, players: [],
    feathers: FEATHERS.map(f => ({ ...f, active: true, respawnAt: 0 })),
    ball: { x: 23, y: 0.85, z: 21, vx: 0, vy: 0, vz: 0, lastTouch: null },
    goals: { north: 0, south: 0 },
  };
}
export function publicPlayer(p) {
  return Object.fromEntries(['id', 'name', 'species', 'color', 'x', 'y', 'z', 'vx', 'vy', 'vz',
    'angle', 'energy', 'score', 'airborne', 'boosting', 'ackSeq'].map(key => [key, p[key]]));
}

// The same bounded time step is used by the server and the client's local prediction.
export function stepPlayer(p, input = {}, dt = 1 / WORLD.tickRate) {
  dt = clamp(finite(dt), 0, 0.05);
  let ix = clamp(finite(input.x), -1, 1), iz = clamp(finite(input.z), -1, 1);
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const moving = mag > 0.05;
  p._jumpCooldown = Math.max(0, (p._jumpCooldown || 0) - dt);
  if (input.jump && !p._jumpDown && !p.airborne && !p._jumpCooldown) {
    p.vy = 8.8; p.airborne = true; p._jumpCooldown = 0.5;
  }
  p._jumpDown = !!input.jump;
  p.boosting = !!input.boost && p.energy > 2 && moving;
  p.energy = clamp(p.energy + (p.boosting ? -31 : 19) * dt, 0, 100);
  const speed = (p.boosting ? 22 : 13) * (isOnRoad(p.x, p.z) ? 1 : 0.84);
  const blend = 1 - Math.exp(-(p.airborne ? 3.2 : (moving ? 6.5 : 7.5)) * dt);
  p.vx += (ix * speed - p.vx) * blend;
  p.vz += (iz * speed - p.vz) * blend;
  if (Math.hypot(p.vx, p.vz) > 0.25) p.angle = Math.atan2(p.vx, p.vz);
  const oldGround = groundHeight(p.x, p.z);
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  constrainPlayer(p);
  const ground = groundHeight(p.x, p.z);
  if (!p.airborne && oldGround - ground > 0.35) { p.airborne = true; p.vy = 2.8; }
  if (p.airborne) {
    p.vy -= 21 * dt;
    p.y += p.vy * dt;
    if (p.y <= ground) { p.y = ground; p.vy = 0; p.airborne = false; }
  } else { p.y = ground; p.vy = 0; }
  if (Number.isSafeInteger(input.seq) && input.seq >= p.ackSeq) p.ackSeq = input.seq;
  return p;
}
function constrainPlayer(p) {
  const rx = WORLD.radiusX - 2, rz = WORLD.radiusZ - 2;
  const edge = Math.hypot(p.x / rx, p.z / rz);
  if (edge > 1) {
    p.x /= edge; p.z /= edge;
    const nx = p.x / (rx * rx), nz = p.z / (rz * rz), nl = Math.hypot(nx, nz);
    const outward = (p.vx * nx + p.vz * nz) / nl;
    if (outward > 0) { p.vx -= outward * nx / nl * 1.3; p.vz -= outward * nz / nl * 1.3; }
  }
  for (const o of OBSTACLES) {
    if (p.y > groundHeight(o.x, o.z) + (o.kind === 'tree' ? 3.5 : 4)) continue;
    let dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    const radius = o.radius + 0.9;
    if (d >= radius) continue;
    if (d < 0.001) { dx = 1; dz = 0; d = 1; }
    const nx = dx / d, nz = dz / d;
    p.x = o.x + nx * radius; p.z = o.z + nz * radius;
    const into = p.vx * nx + p.vz * nz;
    if (into < 0) { p.vx -= into * nx * 1.25; p.vz -= into * nz * 1.25; }
  }
}
export function stepWorld(world, inputs, dt = 1 / WORLD.tickRate, now = 0) {
  dt = clamp(finite(dt), 0, 0.05);
  const events = [];
  for (const p of world.players) stepPlayer(p, inputs.get(p.id) || {}, dt);
  for (let i = 0; i < world.players.length; i++) {
    const a = world.players[i];
    for (let j = i + 1; j < world.players.length; j++) {
      const b = world.players[j];
      if (Math.abs(a.y - b.y) > 2.1) continue;
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 2.1) continue;
      if (d < 0.001) { dx = 1; dz = 0; d = 1; }
      const nx = dx / d, nz = dz / d, overlap = (2.1 - d) / 2;
      a.x -= nx * overlap; a.z -= nz * overlap;
      b.x += nx * overlap; b.z += nz * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel > 0) {
        a.vx -= nx * rel * 0.66; a.vz -= nz * rel * 0.66;
        b.vx += nx * rel * 0.66; b.vz += nz * rel * 0.66;
        if (rel > 4 && now - a._bumpAt > 550 && now - b._bumpAt > 550) {
          a._bumpAt = b._bumpAt = now;
          events.push({ type: 'bump', playerId: a.id, otherId: b.id, x: a.x, z: a.z });
        }
      }
    }
    constrainPlayer(a);
  }
  for (const feather of world.feathers) {
    if (!feather.active && now >= feather.respawnAt) feather.active = true;
    if (!feather.active) continue;
    const p = world.players.find(p => p.connected !== false && Math.abs(p.y - groundHeight(feather.x, feather.z)) < 3
      && Math.hypot(p.x - feather.x, p.z - feather.z) < 1.9);
    if (p) {
      feather.active = false; feather.respawnAt = now + 8500;
      p.score++; p.energy = Math.min(100, p.energy + 12);
      events.push({ type: 'pickup', playerId: p.id, id: feather.id, x: feather.x, z: feather.z, score: p.score });
    }
  }
  stepBall(world, dt, now, events);
  world.tick++;
  return events;
}
function stepBall(world, dt, now, events) {
  const b = world.ball;
  for (const p of world.players) {
    if (p.connected === false || p.y > 2.5) continue;
    let dx = b.x - p.x, dz = b.z - p.z, dist = Math.hypot(dx, dz);
    if (dist >= 1.8) continue;
    if (dist < 0.001) { dx = Math.sin(p.angle); dz = Math.cos(p.angle); dist = 1; }
    const nx = dx / dist, nz = dz / dist;
    b.x = p.x + nx * 1.8; b.z = p.z + nz * 1.8;
    const impact = Math.max(4, p.vx * nx + p.vz * nz + 2);
    b.vx = nx * impact * 1.25; b.vz = nz * impact * 1.25; b.vy = Math.min(3, impact / 7);
    b.lastTouch = p.id;
  }
  b.x += b.vx * dt; b.z += b.vz * dt;
  b.vy -= 12 * dt; b.y = Math.max(0.85, b.y + b.vy * dt);
  if (b.y <= 0.85) b.vy = 0;
  const drag = Math.exp(-1.25 * dt); b.vx *= drag; b.vz *= drag;
  if ((b.z < 8.5 || b.z > 33.5) && Math.abs(b.x - 23) < 3.3) {
    const goal = b.z < 8.5 ? 'north' : 'south';
    world.goals[goal]++;
    events.push({ type: 'goal', goal, playerId: b.lastTouch, at: now, goals: { ...world.goals } });
    Object.assign(b, { x: 23, y: 0.85, z: 21, vx: 0, vy: 0, vz: 0, lastTouch: null });
    return;
  }
  if (b.x < 13.5 || b.x > 32.5) { b.x = clamp(b.x, 13.5, 32.5); b.vx *= -0.7; }
  if (b.z < 8.5 || b.z > 33.5) { b.z = clamp(b.z, 8.5, 33.5); b.vz *= -0.7; }
}
