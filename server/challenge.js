import { randomUUID } from 'node:crypto';
import { CHECKPOINTS, groundHeight } from '../shared/world.js';
import { resetPlayer } from '../shared/simulation.js';

export function createChallenge({ countdownMs = 8_000, durationMs = 60_000, resultsMs = 15_000 }) {
  let phase = 'idle';
  let id = null;
  let endsAt = 0;
  let startedAt = 0;
  const participants = new Map();
  let results = [];

  function publicState() {
    return {
      phase, id, endsAt, startedAt,
      participants: [...participants.values()].map(({ spawn, gridIndex, ...participant }) => ({ ...participant })),
      results: results.map((result) => ({ ...result })),
    };
  }

  function settle(now) {
    phase = 'results';
    endsAt = now + resultsMs;
    results = [...participants.values()]
      .sort((a, b) => (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity))
      .map((participant, index) => ({
        id: participant.id, name: participant.name,
        timeMs: participant.timeMs,
        rank: participant.finished ? index + 1 : null,
        status: participant.finished ? 'finished' : participant.status === 'left' ? 'left' : 'dnf',
      }));
  }

  function join(session, now) {
    if (phase === 'racing' || phase === 'results') return 'CHALLENGE_IN_PROGRESS';
    if (participants.has(session.id)) return null;
    if (phase === 'idle') {
      phase = 'countdown'; id = randomUUID(); endsAt = now + countdownMs;
      startedAt = 0; results = [];
    }
    let index = 0;
    while ([...participants.values()].some((participant) => participant.gridIndex === index)) index += 1;
    const player = session.player;
    resetPlayer(player, index);
    const first = CHECKPOINTS[0];
    // A compact starting grid straddles the start gate; no race progress is
    // awarded until the server sees the next checkpoint in order.
    player.x = first.x + (index % 3 - 1) * 2.4;
    player.z = first.z + Math.floor(index / 3) * 2.4;
    player.y = groundHeight(player.x, player.z);
    participants.set(session.id, {
      id: session.id, name: player.name, nextCheckpoint: 1,
      finished: false, timeMs: null, status: 'racing',
      gridIndex: index,
      spawn: { x: player.x, y: player.y, z: player.z },
    });
    return null;
  }

  function leave(idToLeave, now) {
    const participant = participants.get(idToLeave);
    if (!participant) return false;
    if (phase === 'countdown') {
      participants.delete(idToLeave);
      if (!participants.size) { phase = 'idle'; id = null; endsAt = 0; }
      return true;
    } else if (phase === 'racing' && !participant.finished) {
      participant.status = 'left';
      if ([...participants.values()].every((p) => p.finished || p.status === 'left')) settle(now);
      return true;
    }
    return false;
  }

  function update(now, sessions) {
    if (phase === 'results' && now >= endsAt) {
      phase = 'idle'; id = null; endsAt = 0; startedAt = 0;
      participants.clear(); results = [];
    }
    if (phase === 'countdown' && now >= endsAt) {
      phase = 'racing'; startedAt = now; endsAt = now + durationMs;
    }
    if (phase !== 'racing') return;
    if (now >= endsAt) { settle(now); return; }
    for (const participant of participants.values()) {
      const session = sessions.get(participant.id);
      if (!session && !participant.finished) participant.status = 'left';
      if (!session || !session.socket || participant.finished || participant.status === 'left') continue;
      participant.name = session.player.name;
      const checkpoint = CHECKPOINTS[participant.nextCheckpoint % CHECKPOINTS.length];
      const distance = Math.hypot(session.player.x - checkpoint.x, session.player.z - checkpoint.z);
      if (distance <= checkpoint.radius) {
        participant.nextCheckpoint += 1;
        if (participant.nextCheckpoint > CHECKPOINTS.length) {
          participant.finished = true;
          participant.status = 'finished';
          participant.timeMs = Math.max(1, Math.round(now - startedAt));
        }
      }
    }
    if ([...participants.values()].every((p) => p.finished || p.status === 'left')) settle(now);
  }

  function freezeCountdown(sessions, inputs) {
    if (phase !== 'countdown') return;
    for (const participant of participants.values()) {
      const session = sessions.get(participant.id);
      if (!session) continue;
      Object.assign(session.player, participant.spawn, { vx: 0, vy: 0, vz: 0 });
      if (inputs) inputs.set(session.id, { ...session.input, x: 0, z: 0, boost: false, jump: false });
    }
  }

  return { publicState, join, leave, update, freezeCountdown };
}
