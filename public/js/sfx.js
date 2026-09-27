// 极简 WebAudio 音效（无外部资源）
let ctx = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() { try { ac(); } catch (e) {} }

function beep(freq, dur, type, vol, when = 0) {
  try {
    const c = ac(); if (!c) return;
    const t0 = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) {}
}

export const sfx = {
  click()  { beep(520, 0.07, 'triangle', 0.10); },
  dice()   { beep(700, 0.06, 'square', 0.06); beep(940, 0.08, 'square', 0.06, 0.06); },
  portal() { beep(520, 0.12, 'sine', 0.12); beep(780, 0.16, 'sine', 0.12, 0.10); beep(1040, 0.20, 'sine', 0.10, 0.20); },
  crash()  { beep(150, 0.22, 'sawtooth', 0.20); beep(90, 0.30, 'square', 0.14, 0.07); },
  bump()   { beep(220, 0.10, 'square', 0.10); beep(160, 0.12, 'triangle', 0.08, 0.05); },
  skid()   { beep(280, 0.28, 'sawtooth', 0.045); beep(190, 0.32, 'sawtooth', 0.04, 0.06); },
  skidStop() { beep(320, 0.09, 'triangle', 0.05); },
  join()   { beep(440, 0.10, 'sine', 0.08); beep(660, 0.14, 'sine', 0.08, 0.09); },
};
