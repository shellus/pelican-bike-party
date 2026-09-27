import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bell, Navigation, Zap } from 'lucide-react';

export function TouchControls({ onInput, onBell, disabled }) {
  const joystick = useRef(null);
  const pointer = useRef(null);
  const value = useRef({ x: 0, z: 0, boost: false, jump: false });
  const [stick, setStick] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!disabled) return;
    pointer.current = null;
    value.current = { x: 0, z: 0, boost: false, jump: false };
    setStick({ x: 0, y: 0 });
    onInput(value.current);
  }, [disabled, onInput]);
  const emit = patch => { value.current = { ...value.current, ...patch }; onInput(value.current); };
  function move(event) {
    if (pointer.current !== event.pointerId || disabled) return;
    const bounds = joystick.current.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    const radius = bounds.width * .3;
    const ratio = Math.min(1, radius / Math.max(1, Math.hypot(x, y)));
    const next = { x: x * ratio, y: y * ratio };
    setStick(next); emit({ x: next.x / radius, z: next.y / radius });
  }
  function release(event) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null; setStick({ x: 0, y: 0 }); emit({ x: 0, z: 0 });
  }
  function actionEvents(key) {
    return {
      onPointerDown(event) { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); emit({ [key]: true }); },
      onPointerUp() { emit({ [key]: false }); },
      onPointerCancel() { emit({ [key]: false }); },
      onLostPointerCapture() { emit({ [key]: false }); },
    };
  }
  return <div className="touch-controls" aria-label="触屏骑行操作">
    <div className="joystick-wrap"><div className="joystick" ref={joystick} role="group" aria-label="拖动摇杆控制骑行方向" onPointerDown={event => { if (disabled) return; event.preventDefault(); pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); move(event); }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><span className="joystick-stick" style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }}><Navigation size={24} /></span></div><span>方向</span></div>
    <div className="touch-actions"><button type="button" className="touch-action touch-bell" aria-label="按车铃" onClick={onBell} disabled={disabled}><Bell size={23} /><span>车铃</span></button><button type="button" className="touch-action touch-jump" aria-label="跳跃" {...actionEvents('jump')} disabled={disabled}><ArrowUp size={25} /><span>跳跃</span></button><button type="button" className="touch-action touch-boost" aria-label="按住冲刺" {...actionEvents('boost')} disabled={disabled}><Zap size={25} /><span>冲刺</span></button></div>
  </div>;
}
