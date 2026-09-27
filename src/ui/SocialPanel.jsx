import { useEffect, useRef, useState } from 'react';
import { ChevronDown, MessageCircle, Send, Users } from 'lucide-react';
import { Avatar, IconButton, Key } from './primitives.jsx';

export function SocialPanel({ open, onOpenChange, tab, onTabChange, messages, players, myId, onSend, connected }) {
  const [text, setText] = useState('');
  const input = useRef(null);
  const list = useRef(null);
  const lastMessage = messages.at(-1);
  useEffect(() => {
    if (open && tab === 'chat') input.current?.focus();
  }, [open, tab]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages.length, lastMessage?.at, open, tab]);
  function submit(event) {
    event.preventDefault();
    if (!text.trim() || !connected) return;
    onSend(text.trim().slice(0, 80)); setText('');
  }
  return <section className={`social-panel ${open ? 'is-open' : ''}`} aria-label="小岛聊天与骑手">
    {open ? <>
      <div className="social-heading"><div className="social-tabs"><button type="button" aria-pressed={tab === 'chat'} onClick={() => onTabChange('chat')}><MessageCircle size={16} />聊两句</button><button type="button" aria-pressed={tab === 'players'} onClick={() => onTabChange('players')}><Users size={16} />骑手 {players.length}</button></div><IconButton icon={ChevronDown} label="收起聊天与骑手" onClick={() => onOpenChange(false)} /></div>
      {tab === 'chat' ? <>
        <div className="chat-messages" ref={list} role="log" aria-label="聊天消息" aria-live="polite" aria-relevant="additions">
          {messages.length === 0 ? <p className="social-empty">海风正在听。<br />和岛上的朋友打个招呼吧。</p> : messages.map((message, i) => <p className={`chat-message ${message.id === myId ? 'is-mine' : ''}`} key={`${message.at}-${message.id}-${i}`}><strong>{message.name}</strong><span>{message.text}</span></p>)}
        </div>
        <form className="chat-form" onSubmit={submit}><input ref={input} value={text} onChange={event => setText(event.target.value)} maxLength={80} aria-label="聊天消息，最多 80 个字" placeholder={connected ? '说点什么…' : '重连后就能继续聊天'} disabled={!connected} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onOpenChange(false); } }} /><button type="submit" aria-label="发送消息" disabled={!text.trim() || !connected}><Send size={17} /></button></form>
      </> : <div className="player-list">{players.length === 0 ? <p className="social-empty">正在等骑手靠岸…</p> : players.map(player => <div className="player-row" key={player.id}><Avatar rider={player.species} /><span>{player.name}{player.id === myId && <small>你</small>}</span><i className="presence-dot" title="在线" /></div>)}</div>}
    </> : <>
      {lastMessage && <button className="chat-preview" type="button" onClick={() => { onTabChange('chat'); onOpenChange(true); }}><strong>{lastMessage.name}</strong><span>{lastMessage.text}</span></button>}
      <div className="social-launchers"><button type="button" className="hud-button" onClick={() => { onTabChange('chat'); onOpenChange(true); }}><MessageCircle size={17} />聊两句<Key>Enter</Key></button><button type="button" className="hud-button players-launcher" aria-label={`查看 ${players.length} 位骑手`} onClick={() => { onTabChange('players'); onOpenChange(true); }}><Users size={17} /><span>{players.length}</span></button></div>
    </>}
  </section>;
}
