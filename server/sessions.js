import { randomBytes, randomUUID } from 'node:crypto';

/** Guest identities live only for this running island session. */
export function createSessionStore({ maxPlayers = 10, reconnectGraceMs = 30_000, createPlayer }) {
  const sessions = new Map();
  const tokens = new Map();

  function expire(now) {
    const expired = [];
    for (const [id, session] of sessions) {
      if (!session.socket && now - session.disconnectedAt >= reconnectGraceMs) {
        sessions.delete(id);
        tokens.delete(session.token);
        expired.push(session);
      }
    }
    return expired;
  }

  function connect(token, socket, now) {
    expire(now);
    let session = typeof token === 'string' ? tokens.get(token) : undefined;
    const resumed = Boolean(session);
    if (!session) {
      if (sessions.size >= maxPlayers) return { error: 'WORLD_FULL' };
      const id = randomUUID();
      session = {
        id,
        token: randomBytes(32).toString('base64url'),
        player: createPlayer(id, sessions.size),
        socket: null,
        input: { seq: 0, x: 0, z: 0, boost: false, jump: false },
        lastInputAt: 0,
        disconnectedAt: 0,
        connectedAt: now,
        actionAt: new Map(),
      };
      sessions.set(id, session);
      tokens.set(session.token, session);
    }
    const previous = session.socket;
    session.socket = socket;
    session.player.connected = true;
    session.disconnectedAt = 0;
    session.input = { ...session.input, x: 0, z: 0, boost: false, jump: false };
    session.lastInputAt = now;
    // Swap ownership before closing: the old socket's close event cannot evict us.
    if (previous && previous !== socket) previous.close(4001, 'SESSION_REPLACED');
    return { session, resumed };
  }

  function disconnect(session, socket, now) {
    if (!session || session.socket !== socket) return false;
    session.socket = null;
    session.player.connected = false;
    session.disconnectedAt = now;
    session.input = { ...session.input, x: 0, z: 0, boost: false, jump: false };
    return true;
  }

  return {
    sessions,
    connect,
    disconnect,
    expire,
    get online() { return [...sessions.values()].filter((session) => session.socket).length; },
    clear() { sessions.clear(); tokens.clear(); },
  };
}
