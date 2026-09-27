import * as THREE from 'three';
import { createPlayer, stepPlayer } from '../../shared/simulation.js';
import { groundHeight } from '../../shared/world.js';
import { createMaterials, disposeTree, label, PALETTE as C } from './geometry.js';
import { createIsland } from './island.js';
import { createRider } from './riders.js';

const ZERO = Object.freeze({ x: 0, z: 0, boost: false, jump: false });
const BLOCKED_TARGET = '[role="dialog"], input, textarea, select, [contenteditable="true"]';
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function createParticles(scene) {
  const count = 160;
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
  const particles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), material, count);
  particles.frustumCulled = false; particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(particles);
  const entries = Array.from({ length: count }, () => ({ life: 0 })), dummy = new THREE.Object3D();
  let cursor = 0;
  function emit(x, y, z, color = C.sand, amount = 8, trail = false) {
    for (let i = 0; i < amount; i++) {
      const e = entries[cursor], angle = Math.random() * Math.PI * 2, speed = trail ? 0.7 : 1.5 + Math.random() * 2.5;
      Object.assign(e, { x, y, z, vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed, vy: trail ? 0.3 : 1 + Math.random() * 2.5, life: trail ? 0.3 : 0.65, max: trail ? 0.3 : 0.65 });
      particles.setColorAt(cursor, new THREE.Color(color)); cursor = (cursor + 1) % count;
    }
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
  }
  return {
    emit,
    update(dt) {
      entries.forEach((e, i) => {
        if (e.life > 0) {
          e.life -= dt; e.vy -= dt * 5; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
          dummy.position.set(e.x, e.y, e.z); dummy.scale.setScalar(Math.max(0, e.life / e.max) * 1.3);
        } else dummy.scale.setScalar(0);
        dummy.updateMatrix(); particles.setMatrixAt(i, dummy.matrix);
      });
      particles.instanceMatrix.needsUpdate = true;
    },
  };
}

function createSound() {
  let context;
  let enabled = true;
  return {
    enable(value) { enabled = value; },
    unlock() {
      if (!enabled) return;
      try { context ||= new (window.AudioContext || window.webkitAudioContext)(); if (context.state === 'suspended') context.resume().catch(() => {}); } catch { /* Visual feedback remains available without audio. */ }
    },
    play(type) {
      if (!enabled || !context || context.state !== 'running') return;
      const notes = type === 'bell' ? [880, 1320] : type === 'pickup' ? [740, 1108] : type === 'goal' ? [523, 659, 784, 1046] : [170];
      notes.forEach((frequency, i) => {
        const oscillator = context.createOscillator(), gain = context.createGain(), now = context.currentTime + i * 0.09;
        oscillator.type = type === 'bump' ? 'triangle' : 'sine'; oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.055, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(now); oscillator.stop(now + 0.32);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      });
    },
    dispose() { context?.close().catch(() => {}); },
  };
}

/** Owns only the WebGL world. Network messages, menus and accessible UI live outside. */
export function createWorld(container, { onInput, onReady, onError, onAction } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    queueMicrotask(() => onError?.(new Error('无法创建 3D 画面，请开启浏览器硬件加速后刷新。', { cause: error })));
    return { setSnapshot() {}, setMode() {}, setProfile() {}, setSettings() {}, setTouchInput() {}, setInputEnabled() {}, unlockAudio() {}, playEvent() {}, toggleOverview() { return false; }, dispose() {} };
  }
  const canvas = renderer.domElement;
  canvas.className = 'world-canvas'; canvas.setAttribute('aria-label', '鹈鹕小岛 3D 游戏世界');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none;'; canvas.tabIndex = -1;
  container.appendChild(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#9bd9dc');
  scene.fog = new THREE.Fog('#9bd9dc', 200, 460);
  const mat = createMaterials();
  const hemisphere = new THREE.HemisphereLight('#fff8df', '#62828a', 1.6); scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight('#ffedcd', 2.8); sunlight.position.set(-44, 82, 35); scene.add(sunlight);
  sunlight.castShadow = true; sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -82, right: 82, top: 72, bottom: -72, near: 1, far: 220 });
  sunlight.shadow.bias = -0.00045; sunlight.shadow.normalBias = 0.04;
  const fill = new THREE.DirectionalLight('#b1e9ed', 0.45); fill.position.set(40, 25, -40); scene.add(fill);
  const island = createIsland(scene, mat), particles = createParticles(scene), sound = createSound();
  const camera = new THREE.OrthographicCamera(-100, 100, 70, -70, 0.1, 700);
  const focus = new THREE.Vector3(0, 0, 0), desiredFocus = new THREE.Vector3();
  let width = 1, height = 1, mode = 'preview', overview = false, azimuth = 0.62, viewSize = 69, zoom = 1;
  let disposed = false, ready = false, frame = 0, previousTime = 0, sendElapsed = 0, trailElapsed = 0;
  let localId = null, predicted = null, latestLocal = null, lastSnapshotTime = 0;
  let touch = { ...ZERO }, keys = new Set(), snapshot = null, reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let quality = 'high', targetTheme = 'light', drag = null, inputEnabled = true;
  const riders = new Map(), speech = new Map();
  let previewPlayer = createPlayer('__preview', { name: '你的海岛骑手', species: 'pelican', color: '#f47745' });
  let previewRider = createRider(scene, previewPlayer, mat, { preview: true });
  let previewSignature = '';

  function size() {
    width = Math.max(1, container.clientWidth); height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
  }
  const resizeObserver = new ResizeObserver(size); resizeObserver.observe(container); size();

  function clearInput() {
    keys.clear(); touch = { ...ZERO };
    if (mode === 'play') onInput?.({ ...ZERO });
  }
  function visibilityChanged() { clearInput(); previousTime = 0; }
  function inputBlocked() {
    return !inputEnabled || !!document.activeElement?.closest?.(BLOCKED_TARGET) || !!document.querySelector('[role="dialog"][data-state="open"]');
  }
  function inCountdown() {
    return snapshot?.challenge?.phase === 'countdown' && snapshot.challenge.participants?.some(p => p.id === localId);
  }
  function input() {
    if (mode !== 'play' || document.hidden || inputBlocked() || inCountdown()) return { ...ZERO };
    let x = touch.x + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let z = touch.z + (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    const length = Math.hypot(x, z); if (length > 1) { x /= length; z /= length; }
    return { x: x * Math.cos(azimuth) + z * Math.sin(azimuth), z: -x * Math.sin(azimuth) + z * Math.cos(azimuth), boost: !!touch.boost || keys.has('ShiftLeft') || keys.has('ShiftRight'), jump: !!touch.jump || keys.has('Space') };
  }
  function keyDown(event) {
    if (event.defaultPrevented || event.target.closest?.(BLOCKED_TARGET) || inputBlocked() || mode !== 'play') return;
    const action = { KeyE: 'bell', KeyR: 'respawn', Enter: 'chat', KeyF: 'emote' }[event.code];
    if (action && !event.repeat) { event.preventDefault(); if (action === 'chat') clearInput(); onAction?.(action); sound.unlock(); return; }
    if (event.code === 'KeyM' && !event.repeat) { event.preventDefault(); toggleOverview(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'].includes(event.code)) { event.preventDefault(); keys.add(event.code); sound.unlock(); }
  }
  function keyUp(event) { keys.delete(event.code); }
  function wheel(event) { event.preventDefault(); zoom = clamp(zoom * Math.exp(event.deltaY * 0.001), 0.64, 1.65); }
  function pointerDown(event) {
    sound.unlock();
    if (mode === 'preview' && event.pointerType !== 'touch') { drag = { x: event.clientX, azimuth }; canvas.setPointerCapture?.(event.pointerId); }
  }
  function pointerMove(event) { if (drag) azimuth = drag.azimuth - (event.clientX - drag.x) * 0.004; }
  function pointerUp() { drag = null; }
  function toggleOverview() { overview = !overview; onAction?.('overview', overview); return overview; }
  function contextLost(event) { event.preventDefault(); cancelAnimationFrame(frame); clearInput(); onError?.(new Error('3D 画面连接已中断，请刷新页面重新进入。')); }
  window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp); window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', visibilityChanged);
  canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove); canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('webglcontextlost', contextLost);

  function reconcile(authoritative) {
    if (!predicted) { predicted = { ...authoritative, _jumpDown: false, _jumpCooldown: 0 }; return; }
    const age = Math.min(0.035, (performance.now() - lastSnapshotTime) / 2000);
    const expectedX = authoritative.x + authoritative.vx * age, expectedZ = authoritative.z + authoritative.vz * age;
    const error = Math.hypot(expectedX - predicted.x, expectedZ - predicted.z);
    if (error > 7) Object.assign(predicted, authoritative);
    else {
      // A gentle correction retains immediate input feedback while the server wins collisions.
      const blend = error > 2.5 ? 0.6 : 0.22;
      predicted.x += (expectedX - predicted.x) * blend; predicted.z += (expectedZ - predicted.z) * blend;
      if (Math.abs(authoritative.y - predicted.y) > 1.4) { predicted.y = authoritative.y; predicted.vy = authoritative.vy; predicted.airborne = authoritative.airborne; }
      predicted.vx += (authoritative.vx - predicted.vx) * 0.12; predicted.vz += (authoritative.vz - predicted.vz) * 0.12;
    }
    predicted.energy = authoritative.energy; predicted.score = authoritative.score;
    predicted.name = authoritative.name; predicted.species = authoritative.species; predicted.color = authoritative.color;
  }
  function setSnapshot(next, myId) {
    if (disposed || !next) return;
    const now = performance.now(); localId = myId || localId; snapshot = next;
    island.setSnapshot(next, localId);
    const ids = new Set();
    for (const player of next.players || []) {
      ids.add(player.id);
      let entry = riders.get(player.id);
      const profileSignature = `${player.species}:${player.color}:${player.name}:${player.connected !== false}`;
      if (entry && entry.profile !== profileSignature) { entry.view.dispose(); riders.delete(player.id); entry = null; }
      if (!entry) {
        entry = { view: createRider(scene, player, mat), rendered: { ...player }, previous: { ...player }, target: { ...player }, stamp: now, profile: profileSignature };
        riders.set(player.id, entry);
      }
      entry.previous = { ...entry.rendered }; entry.target = { ...player }; entry.stamp = now;
      if (player.id === localId) { latestLocal = player; reconcile(player); }
    }
    for (const [id, entry] of riders) if (!ids.has(id)) { entry.view.dispose(); riders.delete(id); }
    lastSnapshotTime = now;
  }
  function setMode(nextMode) {
    if (disposed) return;
    const next = nextMode === 'play' ? 'play' : 'preview';
    if (next === mode) return;
    mode = next; overview = false; clearInput();
    previewRider.setVisible(mode === 'preview' && !snapshot?.players?.length);
    if (mode === 'play') { sound.unlock(); canvas.focus({ preventScroll: true }); }
  }
  function setProfile(profile = {}) {
    if (disposed) return;
    const signature = JSON.stringify([profile?.name, profile?.species, profile?.color]);
    if (signature === previewSignature) return;
    previewSignature = signature;
    previewRider.dispose(); previewPlayer = createPlayer('__preview', profile); previewRider = createRider(scene, previewPlayer, mat, { preview: true });
    previewRider.setVisible(mode === 'preview' && !snapshot?.players?.length);
  }
  function setSettings(settings = {}) {
    if (disposed) return;
    if (typeof settings.reducedMotion === 'boolean') reducedMotion = settings.reducedMotion;
    if (typeof settings.sound === 'boolean') sound.enable(settings.sound);
    if (settings.quality && settings.quality !== quality) {
      quality = settings.quality; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1 : 1.65));
      renderer.shadowMap.enabled = quality !== 'low'; size();
    }
    if (settings.theme && settings.theme !== targetTheme) {
      targetTheme = settings.theme;
      hemisphere.intensity = targetTheme === 'dark' ? 1.25 : 1.6;
      sunlight.intensity = targetTheme === 'dark' ? 1.9 : 2.8;
      renderer.toneMappingExposure = targetTheme === 'dark' ? 0.82 : 0.98;
    }
  }
  function playEvent(event) {
    if (disposed || !event) return;
    const authorId = event.playerId || event.id;
    const player = riders.get(authorId)?.rendered || latestLocal;
    const x = event.x ?? player?.x ?? 0, z = event.z ?? player?.z ?? 0;
    if (['pickup', 'bump', 'goal'].includes(event.type)) particles.emit(x, groundHeight(x, z) + 0.8, z, event.type === 'pickup' ? C.yellow : event.type === 'goal' ? C.coral : C.cream, event.type === 'goal' ? 32 : 12);
    if (event.type === 'bell' || event.type === 'emote' || event.type === 'chat') {
      const id = authorId || '__event';
      if (speech.has(id)) { const old = speech.get(id); scene.remove(old.sprite); old.sprite.material.map.dispose(); old.sprite.material.dispose(); }
      const emotes = { wave: '👋 你好呀', heart: '❤️ 比心', laugh: '😆 哈哈哈', wow: '✨ 好厉害', cheer: '🎉 好耶', go: '🚲 一起骑', love: '❤️ 比心', gg: '👏 漂亮', hello: '👋 你好呀', happy: '😄 开心' };
      const emoteValue = event.emoji || event.emote;
      const text = event.type === 'bell' ? '叮铃铃 ♪' : event.type === 'emote' ? emotes[emoteValue] || (/^[a-z_]+$/i.test(emoteValue || '') ? '✨ 一起玩吧' : emoteValue || '👋 你好呀') : event.text || event.message || '';
      const sprite = label(String(text).slice(0, 36), { width: Math.min(12, 4 + String(text).length * 0.24), height: 1.4, fontSize: 34, background: '#fff6d9' });
      scene.add(sprite); speech.set(id, { sprite, expires: performance.now() + 3800, x, z });
    }
    if (['bell', 'pickup', 'goal', 'bump'].includes(event.type) && (event.type === 'goal' || !player || Math.hypot((predicted?.x || 0) - x, (predicted?.z || 0) - z) < 32)) sound.play(event.type);
  }
  function animate(now) {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previousTime = 0; return; }
    // Visual smoothing follows actual elapsed time even on a slow GPU. Physics
    // consumes the same bounded interval in small steps instead of losing time.
    const dt = Math.min(0.25, Math.max(0.001, (now - (previousTime || now - 16.7)) / 1000)); previousTime = now;
    const t = now / 1000;
    const controls = input();
    if (mode === 'play' && predicted) {
      if (inCountdown() && latestLocal) Object.assign(predicted, latestLocal, { vx: 0, vy: 0, vz: 0, _jumpDown: false });
      else {
        let remaining = dt;
        while (remaining > 0.000001) {
          const step = Math.min(remaining, 1 / 30);
          stepPlayer(predicted, controls, step); remaining -= step;
        }
      }
    }
    sendElapsed += dt;
    if (mode === 'play' && sendElapsed >= 0.05) { onInput?.(controls); sendElapsed %= 0.05; }
    trailElapsed += dt;
    for (const [id, entry] of riders) {
      let p;
      if (id === localId && predicted && mode === 'play') p = predicted;
      else {
        const progress = clamp((now - entry.stamp) / 70, 0, 1);
        p = { ...entry.target };
        for (const axis of ['x', 'y', 'z']) p[axis] = THREE.MathUtils.lerp(entry.previous[axis], entry.target[axis], progress);
        const da = Math.atan2(Math.sin(entry.target.angle - entry.previous.angle), Math.cos(entry.target.angle - entry.previous.angle)); p.angle = entry.previous.angle + da * progress;
      }
      entry.rendered = { ...p }; entry.view.update(p, dt, t, reducedMotion, particles.emit);
      entry.view.setLabelVisible(mode === 'play' && !overview);
      if (p.boosting && trailElapsed > 0.038 && !reducedMotion) particles.emit(p.x - Math.sin(p.angle), p.y + 0.35, p.z - Math.cos(p.angle), '#d8ffeb', 2, true);
    }
    if (trailElapsed > 0.038) trailElapsed = 0;
    previewRider.setVisible(mode === 'preview' && !snapshot?.players?.length);
    if (previewRider.root.visible) previewRider.update(previewPlayer, dt, t, reducedMotion);
    for (const [id, bubble] of speech) {
      if (now > bubble.expires) { scene.remove(bubble.sprite); bubble.sprite.material.map.dispose(); bubble.sprite.material.dispose(); speech.delete(id); continue; }
      const rider = riders.get(id)?.rendered;
      bubble.sprite.position.set(rider?.x ?? bubble.x, (rider?.y ?? groundHeight(bubble.x, bubble.z)) + 6, rider?.z ?? bubble.z);
      bubble.sprite.material.opacity = Math.min(1, (bubble.expires - now) / 400);
    }
    const aspect = width / height;
    if (mode === 'preview' || overview || !predicted) {
      desiredFocus.set(mode === 'preview' && aspect > 1.15 ? -15 : 0, 0, mode === 'preview' && aspect > 1.15 ? 10 : 0);
    } else {
      desiredFocus.set(predicted.x + predicted.vx * 0.22, predicted.y * 0.4 + 0.5, predicted.z + predicted.vz * 0.22);
    }
    focus.lerp(desiredFocus, reducedMotion ? 1 : 1 - Math.exp(-dt * 3.7));
    const desiredSize = (mode === 'preview' || overview ? (aspect < 1 ? 82 / aspect : 67) : (aspect < 1 ? 24 : 22)) * zoom;
    viewSize += (desiredSize - viewSize) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 3.6));
    camera.left = -viewSize * aspect; camera.right = viewSize * aspect; camera.top = viewSize; camera.bottom = -viewSize; camera.updateProjectionMatrix();
    const distance = mode === 'preview' || overview ? 130 : 72;
    camera.position.set(focus.x + Math.sin(azimuth) * distance, focus.y + distance * (overview ? 1.65 : 1.22), focus.z + Math.cos(azimuth) * distance);
    camera.lookAt(focus); island.update(t, dt, reducedMotion); particles.update(dt);
    renderer.render(scene, camera);
    if (!ready) { ready = true; onReady?.(); }
  }
  frame = requestAnimationFrame(animate);
  return {
    setSnapshot, setMode, setProfile, setSettings, playEvent, toggleOverview,
    unlockAudio() { sound.unlock(); },
    setInputEnabled(value) { inputEnabled = !!value; if (!inputEnabled) clearInput(); },
    setTouchInput(value = {}) {
      touch = { x: clamp(Number(value.x) || 0, -1, 1), z: clamp(Number(value.z) || 0, -1, 1), boost: !!value.boost, jump: !!value.jump };
      if (Math.hypot(touch.x, touch.z) > 0.05 || touch.boost || touch.jump) sound.unlock();
    },
    dispose() {
      if (disposed) return;
      clearInput(); disposed = true; cancelAnimationFrame(frame); resizeObserver.disconnect(); sound.dispose();
      window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', visibilityChanged);
      canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp); canvas.removeEventListener('webglcontextlost', contextLost);
      disposeTree(scene); mat.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}

export default createWorld;
