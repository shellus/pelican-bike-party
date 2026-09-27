import { COLORS, randomName, SPECIES } from '../shared/world.js';

const IDENTITY_KEY = 'pelican.island.identity.v1';
const PROFILE_KEY = 'pelican.island.profile.v1';
const emptyChallenge = () => ({ phase: 'idle', participants: [], results: [] });
function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function saveStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Ephemeral sessions still work. */ }
}
export function createClient({ onState = () => {}, onEvent = () => {} } = {}) {
  const saved = readStorage(PROFILE_KEY, {});
  let token = readStorage(IDENTITY_KEY, null);
  let state = {
    status: 'idle', id: null,
    profile: {
      name: typeof saved.name === 'string' ? saved.name.slice(0, 12) : randomName(),
      species: SPECIES.some(s => s.id === saved.species) ? saved.species : 'pelican',
      color: COLORS.includes(saved.color) ? saved.color : COLORS[0],
    },
    world: null, online: 0, challenge: emptyChallenge(), chat: [], ping: 0, error: null,
  };
  let ws = null, retryTimer = null, handshakeTimer = null, pingTimer = null;
  let retryCount = 0, stopped = true, seq = 0, generation = 0, lastInput = 0;
  let profileTimer = null, pendingProfile = null, lastProfileAt = 0;
  const emit = patch => { state = { ...state, ...patch }; onState(state); };
  const url = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
  function send(type, payload = {}) {
    if (type === 'profile') {
      if (state.status !== 'connected') {
        emit({ profile: { ...state.profile, ...payload } });
        saveStorage(PROFILE_KEY, state.profile);
        return true;
      }
      pendingProfile = { ...state.profile, ...pendingProfile, ...payload };
      clearTimeout(profileTimer);
      profileTimer = setTimeout(() => {
        if (ws?.readyState !== WebSocket.OPEN || !pendingProfile) return;
        const { name, species, color } = pendingProfile;
        pendingProfile = null;
        lastProfileAt = Date.now();
        ws.send(JSON.stringify({ t: 'profile', name, species, color }));
      }, Math.max(0, 1100 - (Date.now() - lastProfileAt)));
      return true;
    }
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ t: type, ...payload }));
    return true;
  }
  function clearTimers() {
    clearTimeout(retryTimer); clearTimeout(handshakeTimer); clearInterval(pingTimer); clearTimeout(profileTimer);
    retryTimer = handshakeTimer = pingTimer = null;
  }
  function open() {
    if (stopped) return;
    const myGeneration = ++generation;
    let socket;
    try { socket = new WebSocket(url()); } catch { schedule(); return; }
    ws = socket;
    const current = () => myGeneration === generation && !stopped;
    handshakeTimer = setTimeout(() => { if (current()) socket.close(); }, 9000);
    socket.onopen = () => { if (current()) socket.send(JSON.stringify({ t: 'hello', ...(token ? { token } : {}) })); };
    socket.onmessage = ({ data }) => {
      if (!current()) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message.t === 'welcome') {
        clearTimeout(handshakeTimer); retryCount = 0;
        token = message.token; saveStorage(IDENTITY_KEY, token);
        seq = Math.max(seq, message.world?.players?.find(p => p.id === message.id)?.ackSeq || 0);
        // An explicit profile edit made before entering wins over a newly generated guest profile.
        const desiredProfile = { ...state.profile, ...pendingProfile };
        const profile = { ...message.profile, id: message.id };
        emit({ status: 'connected', id: message.id, profile, world: message.world,
          online: message.world?.players?.filter(p => p.connected !== false).length || 1,
          challenge: message.challenge || emptyChallenge(), chat: message.chat || [], error: null });
        if (message.resumed) lastProfileAt = Date.now();
        if (['name', 'species', 'color'].some(key => desiredProfile[key] !== profile[key])) {
          send('profile', desiredProfile);
        }
        clearInterval(pingTimer);
        pingTimer = setInterval(() => send('ping', { at: Date.now() }), 4000);
      } else if (message.t === 'snapshot') {
        emit({ world: message, online: message.players.filter(p => p.connected !== false).length,
          challenge: message.challenge || state.challenge });
      } else if (message.t === 'profile') {
        const profile = { ...state.profile, ...message.profile };
        saveStorage(PROFILE_KEY, profile); emit({ profile });
      } else if (message.t === 'pong') {
        emit({ ping: Math.max(0, Math.round(Date.now() - message.at)) });
      } else if (message.t === 'error') {
        const full = /FULL/.test(message.code || '');
        if (full) stopped = true;
        emit({ error: message.message || '连接暂时不可用，请重试。', ...(full ? { status: 'full' } : {}) });
        onEvent({ type: 'error', ...message });
      } else if (message.t === 'event') {
        if (message.type === 'chat') emit({ chat: [...state.chat, message].slice(-60) });
        onEvent(message);
      }
    };
    socket.onerror = () => { if (socket.readyState < WebSocket.CLOSING) socket.close(); };
    socket.onclose = event => {
      if (myGeneration !== generation) return;
      clearTimeout(handshakeTimer); clearInterval(pingTimer);
      if (event.code === 4001 || /REPLACED|another|另一/i.test(event.reason || '')) {
        stopped = true;
        emit({ status: 'disconnected', error: '这个骑手已在另一个标签页上线。可以重新连接，或继续在那个标签页骑行。' });
      } else if (event.code === 4002 || event.code === 1009) {
        stopped = true;
        emit({ status: 'disconnected', error: '连接数据异常，已停止重连。请刷新页面后重试。' });
      } else if (event.code === 4003) {
        stopped = true;
        emit({ status: 'full', error: '小岛已满员，稍后再来看看吧。' });
      } else if (!stopped) schedule();
    };
  }
  function schedule() {
    if (stopped) return;
    emit({ status: 'reconnecting', error: '连接中断，正在重新回到小岛…' });
    const delay = Math.min(750 * 2 ** retryCount++, 8000);
    clearTimeout(retryTimer); retryTimer = setTimeout(open, delay);
  }
  function connect(profile) {
    stopped = true; clearTimers(); generation++;
    if (ws) { ws.onclose = null; ws.close(); }
    if (profile) { state = { ...state, profile: { ...state.profile, ...profile } }; saveStorage(PROFILE_KEY, state.profile); }
    stopped = false; retryCount = 0;
    emit({ status: 'connecting', error: null }); open();
  }
  return {
    connect, send,
    input(input) {
      if (state.status !== 'connected') return;
      const now = performance.now();
      if (now - lastInput < 35) return;
      lastInput = now;
      send('input', { seq: ++seq, x: input.x, z: input.z, boost: !!input.boost, jump: !!input.jump });
    },
    retry() { connect(); },
    disconnect() {
      stopped = true; generation++; clearTimers();
      if (ws) { ws.onclose = null; ws.close(); ws = null; }
      emit({ status: 'disconnected' });
    },
    getState() { return state; },
    async refreshStatus() {
      try {
        const response = await fetch('/api/world', { signal: AbortSignal.timeout(4000) });
        if (!response.ok) return;
        const data = await response.json();
        if (state.status === 'idle' || state.status === 'full') emit({ online: data.online });
      } catch { /* Preview remains available while the service is reconnecting. */ }
    },
  };
}
