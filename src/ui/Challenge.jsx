import { useEffect, useState } from 'react';
import { Flag, Timer, Trophy, X } from 'lucide-react';

export function formatTime(ms) {
  if (!Number.isFinite(ms)) return '—';
  const centiseconds = Math.max(0, Math.round(ms / 10));
  return `${Math.floor(centiseconds / 6000)}:${((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')}`;
}

export function Challenge({ challenge, myId, onJoin, onLeave, connected, checkpointCount = 8 }) {
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState(false);
  const phase = challenge?.phase || 'idle';
  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing') return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [phase]);
  const participant = challenge?.participants?.find(item => item.id === myId);
  const joined = Boolean(participant && participant.status !== 'left');
  const countdown = Math.max(0, Math.ceil(((challenge?.endsAt || now) - now) / 1000));
  const result = challenge?.results?.find(item => item.id === myId);
  return <div className={`challenge ${phase !== 'idle' ? 'is-active' : ''}`}>
    <div className="challenge-main">
      {phase === 'idle' ? <><Flag size={17} /><span>环岛一圈？</span><button type="button" onClick={onJoin} disabled={!connected}>加入挑战</button></> : phase === 'countdown' ? <><Timer size={18} /><div><strong>{countdown} 秒后出发</strong><span>{challenge.participants.length} 位骑手已加入</span></div>{joined ? <button type="button" className="challenge-quiet" onClick={onLeave}>退出</button> : <button type="button" onClick={onJoin} disabled={!connected}>一起骑</button>}</> : phase === 'racing' ? <><Flag size={18} /><div><strong>{participant?.finished ? '完赛，漂亮！' : joined ? '沿着旗门，环岛一圈' : '朋友们正在环岛'}</strong><span>{joined ? `${Math.min(checkpointCount, Math.max(0, (participant.nextCheckpoint || 1) - 1))} / ${checkpointCount} 个检查点` : `${challenge.participants.length} 位骑手参与`}<b>{participant?.finished ? formatTime(participant.timeMs) : formatTime(Math.max(0, now - (challenge.startedAt || now)))}</b></span></div>{joined && !participant.finished && <button type="button" className="challenge-quiet" onClick={onLeave} aria-label="退出当前挑战"><X size={16} /></button>}</> : <><Trophy size={18} /><div><strong>{result?.status === 'finished' || result?.timeMs ? `这一圈 ${formatTime(result.timeMs)}` : '这一圈，收工！'}</strong><span>只记这一场，下次再一起</span></div><button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? '收起' : '看看结果'}</button></>}
    </div>
    {phase === 'results' && expanded && <div className="challenge-results">{challenge.results?.length ? challenge.results.map(item => <div key={item.id} className={item.id === myId ? 'is-mine' : ''}><span>{item.rank || '—'}</span><strong>{item.name}{item.id === myId && ' · 你'}</strong><span>{item.timeMs ? formatTime(item.timeMs) : '未完成'}</span></div>) : <p>这一圈没有骑手完赛。下次继续。</p>}</div>}
  </div>;
}
