import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, Bike, Check, CircleHelp, Coffee, Compass, Feather, Hand, Heart, Home, Laugh, LoaderCircle, Map, RefreshCw, Settings2, Share2, Smile, Sparkles, Trophy, Users, WifiOff, X, Zap } from 'lucide-react';
import { CHECKPOINTS, LANDMARKS, WORLD } from '../shared/world.js';
import { createClient } from './net.js';
import { createWorld } from './game/World.js';
import { Avatar, IconButton, Key, PanelDialog } from './ui/primitives.jsx';
import { HelpDialog, ProfileDialog, SettingsDialog } from './ui/dialogs.jsx';
import { SocialPanel } from './ui/SocialPanel.jsx';
import { TouchControls } from './ui/TouchControls.jsx';
import { Challenge } from './ui/Challenge.jsx';
import './styles.css';

const STORAGE_KEY = 'pelican-party:settings:v1';
const INITIAL = { status: 'idle', id: null, profile: { name: '', species: 'pelican', color: '#f47745' }, world: null, online: 0, challenge: { phase: 'idle', participants: [], results: [] }, chat: [], ping: 0, error: null };
const EMOTES = [
  { id: 'wave', name: '嗨，朋友', icon: Hand }, { id: 'heart', name: '比个心', icon: Heart },
  { id: 'laugh', name: '哈哈哈', icon: Laugh }, { id: 'gg', name: '骑得漂亮', icon: Trophy },
  { id: 'wow', name: '哇哦', icon: Sparkles }, { id: 'coffee', name: '歇一会儿', icon: Coffee },
];

function readSettings() {
  const defaults = { sound: true, theme: 'light', quality: 'high', reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (stored && typeof stored === 'object') return {
      sound: typeof stored.sound === 'boolean' ? stored.sound : defaults.sound,
      theme: stored.theme === 'dark' ? 'dark' : 'light',
      quality: stored.quality === 'low' ? 'low' : 'high',
      reducedMotion: typeof stored.reducedMotion === 'boolean' ? stored.reducedMotion : defaults.reducedMotion,
    };
  } catch { /* Device storage is optional. */ }
  return defaults;
}

function Brand({ compact = false }) {
  return <div className={`brand ${compact ? 'brand-compact' : ''}`}><span className="brand-mark"><Bike size={compact ? 22 : 26} strokeWidth={2} /></span><div><span className="brand-name">鹈鹕骑行派对</span>{!compact && <span className="brand-caption">一座小岛，一群好朋友</span>}</div></div>;
}

function OnlineStatus({ state }) {
  const disconnected = ['reconnecting', 'disconnected', 'full'].includes(state.status);
  return <div className={`online-status ${disconnected ? 'is-offline' : ''}`} title={state.ping ? `连接延迟 ${Math.round(state.ping)} ms` : '小岛实时在线人数'}>
    {disconnected ? <WifiOff size={14} /> : <i className="presence-dot" />}
    <span>{state.status === 'reconnecting' ? '正在重连' : state.status === 'disconnected' ? '连接断开' : state.status === 'full' ? '小岛暂时满员' : <><strong>{state.online}</strong> / {WORLD.maxPlayers}<span className="online-label"> 位在岛上</span></>}</span>
  </div>;
}

export default function App() {
  const container = useRef(null);
  const world = useRef(null);
  const client = useRef(null);
  const entered = useRef(false);
  const interfaceState = useRef({ dialog: null, chat: false, emotes: false });
  const actions = useRef({});
  const toastTimer = useRef(null);
  const [state, setState] = useState(INITIAL);
  const [settings, setSettings] = useState(readSettings);
  const settingsRef = useRef(settings);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [worldError, setWorldError] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [socialOpen, setSocialOpen] = useState(false);
  const [socialTab, setSocialTab] = useState('chat');
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [overview, setOverview] = useState(false);
  const connected = state.status === 'connected';
  const players = (state.world?.players || []).filter(player => player.connected !== false);
  const me = players.find(player => player.id === state.id);
  const nearestLandmark = me ? LANDMARKS.reduce((nearest, place) => Math.hypot(me.x - place.x, me.z - place.z) < Math.hypot(me.x - nearest.x, me.z - nearest.z) ? place : nearest, LANDMARKS[0]) : LANDMARKS[0];
  const speed = me ? Math.round(Math.hypot(me.vx || 0, me.vz || 0) * 3.6) : 0;
  const energy = Math.max(0, Math.min(100, me?.energy ?? 100));
  const notify = useCallback((message, kind = 'success') => {
    clearTimeout(toastTimer.current); setToast({ message, kind });
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);
  const send = useCallback((type, payload = {}) => { world.current?.unlockAudio?.(); return client.current?.send(type, payload); }, []);
  const onTouchInput = useCallback(input => world.current?.setTouchInput(input), []);
  const openChat = useCallback(() => { setSocialTab('chat'); setSocialOpen(true); }, []);
  actions.current = {
    bell: () => send('bell'), respawn: () => { send('respawn'); notify('回到海风广场，继续出发。'); },
    chat: openChat, emote: () => setEmotesOpen(value => !value), overview: value => setOverview(value),
  };
  interfaceState.current = { dialog, chat: socialOpen, emotes: emotesOpen };

  useEffect(() => {
    let disposed = false;
    const connection = createClient({
      onState(next) {
        if (disposed) return;
        setState(next);
        if (next.world) world.current?.setSnapshot({ ...next.world, challenge: next.challenge }, next.id);
        if (next.profile) world.current?.setProfile(next.profile);
        if (next.status === 'connected' && !entered.current) {
          entered.current = true; setPlaying(true); world.current?.setMode('play');
        }
      },
      onEvent(event) {
        if (disposed) return;
        world.current?.playEvent(event);
        if (event.type === 'error') notify(event.message || '刚才没有成功，请再试一次。', 'error');
        if (event.type === 'goal') notify('好球！再来一个。');
      },
    });
    client.current = connection;
    setState(connection.getState());
    try {
      world.current = createWorld(container.current, {
        onInput(input) {
          const overlay = interfaceState.current;
          if (!overlay.dialog && !overlay.chat && !overlay.emotes) connection.input(input);
        },
        onReady() { if (!disposed) setReady(true); },
        onError(error) { if (!disposed) setWorldError(error?.message || String(error || '浏览器没有成功打开 3D 画面。')); },
        onAction(action, value) { actions.current[action]?.(value); },
      });
      world.current.setMode('preview');
      world.current.setProfile(connection.getState().profile);
      world.current.setSettings(settingsRef.current);
    } catch (error) { setWorldError(error.message || '浏览器没有成功打开 3D 画面。'); }
    connection.refreshStatus();
    const poll = setInterval(() => { if (!entered.current) connection.refreshStatus(); }, 15000);
    return () => { disposed = true; clearInterval(poll); clearTimeout(toastTimer.current); connection.disconnect(); world.current?.dispose(); world.current = null; client.current = null; };
  }, [notify]);

  useEffect(() => {
    settingsRef.current = settings;
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);
    world.current?.setSettings(settings);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* Settings still apply without device storage. */ }
  }, [settings]);

  useEffect(() => {
    world.current?.setInputEnabled(connected && !dialog && !socialOpen && !emotesOpen);
    if (dialog || socialOpen || emotesOpen) {
      client.current?.input({ x: 0, z: 0, boost: false, jump: false });
      world.current?.setTouchInput({ x: 0, z: 0, boost: false, jump: false });
    }
  }, [connected, dialog, socialOpen, emotesOpen]);

  useEffect(() => {
    function keyboard(event) {
      if (event.isComposing || event.defaultPrevented || !entered.current) return;
      if (event.key === 'Escape') { setSocialOpen(false); setEmotesOpen(false); return; }
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]') || interfaceState.current.dialog) return;
      if (event.key === 'Enter') { event.preventDefault(); openChat(); }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [openChat]);

  async function invite() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(window.location.href);
      notify('邀请链接已复制，发给朋友就能一起骑。');
    } catch { setDialog('invite'); }
  }

  function updateProfile(profile) {
    const next = { ...profile, name: profile.name || state.profile.name };
    send('profile', next);
    notify('新造型，出发！');
  }
  function toggleOverview() { setOverview(Boolean(world.current?.toggleOverview())); }
  const blocked = ['full', 'disconnected', 'reconnecting'].includes(state.status);

  return <main className={`game-shell ${playing ? 'is-playing' : 'is-preview'}`}>
    <div className="world-container" ref={container} aria-label="可以自由骑行的海岛世界" />
    <div className="interface-layer">
      {!playing ? <>
        <header className="landing-header"><Brand /><div className="header-right"><OnlineStatus state={state} /><IconButton icon={CircleHelp} label="怎么玩" onClick={() => setDialog('help')} /><IconButton icon={Settings2} label="游戏设置" onClick={() => setDialog('settings')} /></div></header>
        <section className="welcome"><h1>海风正好，<br />一起兜风。</h1><p>拐个弯，就能碰见朋友。<br />在这座小岛上，想怎么骑都行。</p><div className="start-group"><button type="button" className="primary-button start-button" onClick={() => client.current?.connect(state.profile)} disabled={!ready || state.status === 'connecting' || state.status === 'reconnecting' || Boolean(worldError)}>{!ready || state.status === 'connecting' ? <LoaderCircle className="spinning" size={24} /> : <Bike size={25} />}<span>{!ready ? '小岛准备中' : state.status === 'connecting' ? '正在靠岸' : '开始骑行'}</span>{ready && state.status !== 'connecting' && <ArrowRight size={22} />}</button><span className="no-registration">无需注册 · 点击即玩</span></div><button type="button" className="profile-preview" onClick={() => setDialog('profile')}><Avatar rider={state.profile.species} /><span><strong>{state.profile.name || '今天，你来骑'}</strong><span>换个骑手和名字 <ArrowRight size={12} /></span></span></button></section>
        <footer className="landing-footer"><span><Compass size={17} />随便逛逛，随时比一圈。</span><span className="landing-controls"><Key>W A S D</Key> 骑行 <span className="key-separator" /><Key>Space</Key> 跳跃 <span className="key-separator" /><Key>Shift</Key> 冲刺</span><span className="landing-touch-hint">触屏也能玩</span></footer>
      </> : <>
        <header className="game-header"><div className="game-brand"><Brand compact /><OnlineStatus state={state} /></div><div className="game-toolbar"><button className="avatar-button" type="button" onClick={() => setDialog('profile')} aria-label="更换骑手与名字" title="更换骑手与名字"><Avatar rider={state.profile.species} /></button><IconButton icon={Share2} label="邀请朋友" onClick={invite} /><IconButton icon={Settings2} label="游戏设置" onClick={() => setDialog('settings')} /></div></header>
        <Challenge challenge={state.challenge || state.world?.challenge} myId={state.id} onJoin={() => send('challenge.join')} onLeave={() => send('challenge.leave')} connected={connected} checkpointCount={CHECKPOINTS.length} />
        <div className="island-context"><span><Compass size={14} />{nearestLandmark.name}</span><span title="羽毛只记录本次游玩"><Feather size={14} /><strong>{me?.score || 0}</strong> 片羽毛<small>本次</small></span></div>
        <SocialPanel open={socialOpen} onOpenChange={setSocialOpen} tab={socialTab} onTabChange={setSocialTab} messages={state.chat || []} players={players} myId={state.id} onSend={text => send('chat', { text })} connected={connected} />
        <div className="ride-console"><div className="ride-actions"><IconButton icon={Bell} label="按车铃 (E)" onClick={() => send('bell')} disabled={!connected} /><div className="emotes-anchor"><IconButton icon={Smile} label="给朋友发个表情" aria-expanded={emotesOpen} onClick={() => setEmotesOpen(!emotesOpen)} disabled={!connected} />{emotesOpen && <div className="emotes-popover" aria-label="选择表情">{EMOTES.map(({ id, name, icon: Icon }) => <button type="button" key={id} onClick={() => { send('emote', { emote: id }); setEmotesOpen(false); }}><Icon size={22} /><span>{name}</span></button>)}</div>}</div><IconButton icon={Map} label="俯瞰小岛 (M)" aria-pressed={overview} onClick={toggleOverview} /><IconButton icon={Home} label="回到海风广场 (R)" onClick={actions.current.respawn} disabled={!connected} /></div><div className="ride-meter"><div className="speed"><strong>{speed}</strong><span>km/h</span></div><div className="energy"><div><Zap size={13} /><span>冲刺体力</span><Key>Shift</Key></div><div className="energy-track" role="meter" aria-label="冲刺体力" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(energy)}><span style={{ transform: `scaleX(${energy / 100})` }} /></div></div></div><div className="desktop-key-hints"><Key>W A S D</Key> 骑行 <Key>Space</Key> 跳跃</div></div>
        <TouchControls onInput={onTouchInput} onBell={() => send('bell')} disabled={!connected || Boolean(dialog) || socialOpen || emotesOpen} />
      </>}
      {!ready && !worldError && <div className="world-loading" role="status"><LoaderCircle size={17} className="spinning" /><span>正在把小岛搬过来…</span></div>}
      {blocked && <div className="connection-notice" role="alert"><div className="connection-icon">{state.status === 'reconnecting' ? <LoaderCircle className="spinning" size={23} /> : state.status === 'full' ? <Users size={23} /> : <WifiOff size={23} />}</div><div><strong>{state.status === 'full' ? '小岛暂时坐满了' : state.status === 'reconnecting' ? '海风把信号吹远了' : '和小岛的连接断开了'}</strong><p>{state.status === 'full' ? '最多 10 位骑手同时在岛上。稍等一下再试。' : state.status === 'reconnecting' ? '正在重新连接，回来后继续骑。' : state.error || '检查网络，然后重新加入小岛。'}</p><button type="button" className="secondary-button" onClick={() => client.current?.retry()}><RefreshCw size={15} />{state.status === 'full' ? '再看看空位' : '重新连接'}</button></div></div>}
      {worldError && <div className="connection-notice world-error" role="alert"><div className="connection-icon"><Compass size={25} /></div><div><strong>小岛画面没能打开</strong><p>{worldError}</p><p>试试更新浏览器，或打开浏览器的图形加速。</p><button type="button" className="secondary-button" onClick={() => window.location.reload()}><RefreshCw size={15} />重新加载</button></div></div>}
      {toast && <div className={`toast ${toast.kind === 'error' ? 'is-error' : ''}`} role="status">{toast.kind === 'error' ? <CircleHelp size={17} /> : <Check size={17} />}<span>{toast.message}</span><button type="button" aria-label="关闭提示" onClick={() => setToast(null)}><X size={15} /></button></div>}
    </div>
    <ProfileDialog open={dialog === 'profile'} onOpenChange={open => setDialog(open ? 'profile' : null)} profile={state.profile} onSave={updateProfile} />
    <SettingsDialog open={dialog === 'settings'} onOpenChange={open => setDialog(open ? 'settings' : null)} settings={settings} onChange={setSettings} onHelp={() => setDialog('help')} />
    <HelpDialog open={dialog === 'help'} onOpenChange={open => setDialog(open ? 'help' : null)} />
    <PanelDialog open={dialog === 'invite'} onOpenChange={open => setDialog(open ? 'invite' : null)} title="喊朋友一起兜风" description="浏览器暂时不能自动复制，选中下面的链接发给朋友。"><label className="field-label" htmlFor="invite-link">小岛邀请链接</label><input id="invite-link" className="text-input" value={window.location.href} readOnly onFocus={event => event.target.select()} /><p className="dialog-footnote">朋友打开后，点「开始骑行」就能加入。</p></PanelDialog>
  </main>;
}
