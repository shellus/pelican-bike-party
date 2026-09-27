import * as THREE from 'three';
import { groundHeight } from '../../shared/world.js';
import { PALETTE as C, mesh, box, sphere, cylinder, beam, label } from './geometry.js';

const ANIMAL_COLORS = { pelican: '#fff4d9', croc: '#75b482', duck: '#f7d56b', frog: '#92c766', rabbit: '#f7e9d8', cat: '#dfac83', penguin: '#3e596c', turtle: '#9bbc76' };

export function createRider(scene, player, mat, { preview = false } = {}) {
  const root = new THREE.Group(); scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const color = player.color || C.coral, species = player.species || 'pelican';
  const animal = mat(ANIMAL_COLORS[species] || ANIMAL_COLORS.pelican), cream = mat(C.cream), dark = mat(C.dark), frame = mat(color);
  const wheels = [];
  for (const z of [-1.07, 1.07]) {
    const wheel = new THREE.Group(); wheel.position.set(0, 0.66, z); body.add(wheel); wheels.push(wheel);
    const tire = mesh(wheel, new THREE.TorusGeometry(0.55, 0.1, 7, 20), dark); tire.rotation.y = Math.PI / 2;
    const rim = mesh(wheel, new THREE.TorusGeometry(0.46, 0.045, 5, 20), cream); rim.rotation.y = Math.PI / 2;
    cylinder(wheel, dark, 0, 0, 0, 0.09, 0.09, 0.28, 8).rotation.z = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const a = i * Math.PI / 5; beam(wheel, cream, [0, Math.cos(a) * 0.44, Math.sin(a) * 0.44], [0, -Math.cos(a) * 0.44, -Math.sin(a) * 0.44], 0.022, 4); }
  }
  const rear = [0, 0.66, -1.07], front = [0, 0.66, 1.07], pedal = [0, 0.72, -0.04], seat = [0, 1.5, -0.45], handle = [0, 1.6, 0.64];
  for (const [a, b] of [[rear, seat], [seat, pedal], [pedal, rear], [seat, handle], [handle, pedal], [handle, front]]) beam(body, frame, a, b, 0.065);
  beam(body, dark, [0, 1.4, -0.43], [0, 1.72, -0.48], 0.05);
  box(body, dark, 0, 1.75, -0.48, 0.65, 0.14, 0.42);
  beam(body, frame, handle, [0, 1.96, 0.75], 0.06);
  beam(body, dark, [-0.5, 1.96, 0.75], [0.5, 1.96, 0.75], 0.06);
  sphere(body, mat(C.yellow), 0.43, 2.04, 0.73, 0.12);

  const character = new THREE.Group(); body.add(character);
  sphere(character, animal, 0, 2.2, -0.22, 0.7, [0.86, 1.03, 0.76]);
  sphere(character, frame, 0, 1.96, -0.19, 0.6, [0.87, 0.72, 0.85]);
  sphere(character, animal, 0, 2.96, 0.05, 0.77, [1, 0.93, 0.86]);
  // Eyes sit forward on every species so their expressions remain legible in motion.
  for (const side of [-1, 1]) {
    sphere(character, cream, side * 0.31, 3.08, 0.6, 0.19, [0.86, 1.05, 0.65]);
    sphere(character, dark, side * 0.31, 3.09, 0.713, 0.085, [0.82, 1.1, 0.55]);
    sphere(character, mat('#ffffff'), side * 0.31 - 0.025, 3.125, 0.755, 0.025);
    beam(character, animal, [side * 0.5, 2.27, 0], [side * 0.47, 1.98, 0.75], 0.12);
  }
  if (species === 'pelican') {
    sphere(character, mat('#efbb59'), 0, 2.77, 1.07, 0.5, [0.55, 0.44, 1.35]);
    sphere(character, mat('#e7a44d'), 0, 2.55, 0.98, 0.43, [0.5, 0.76, 1.05]);
    beam(character, animal, [0, 3.53, -0.05], [0.05, 3.87, -0.18], 0.11);
    for (const side of [-1, 1]) sphere(character, mat('#e7e3c5'), side * 0.5, 2.3, -0.35, 0.35, [0.33, 1, 1]);
  } else if (species === 'duck') {
    sphere(character, mat('#ed944d'), 0, 2.83, 0.85, 0.4, [0.96, 0.3, 0.95]);
    sphere(character, animal, 0, 3.54, -0.04, 0.19, [0.6, 1.3, 0.8]);
  } else if (species === 'rabbit') {
    for (const side of [-1, 1]) {
      const ear = sphere(character, animal, side * 0.33, 3.9, -0.03, 0.4, [0.49, 1.9, 0.5]); ear.rotation.z = side * -0.13;
      const inner = sphere(character, mat('#e8b4ad'), side * 0.33, 3.94, 0.13, 0.28, [0.38, 2.05, 0.2]); inner.rotation.z = side * -0.13;
    }
    sphere(character, mat('#e6a9a4'), 0, 2.9, 0.72, 0.1);
    sphere(character, cream, 0, 1.97, -0.88, 0.22);
  } else if (species === 'cat') {
    for (const side of [-1, 1]) {
      const ear = cylinder(character, animal, side * 0.49, 3.59, 0.02, 0, 0.32, 0.65, 3); ear.rotation.y = side * 0.45;
      sphere(character, cream, side * 0.16, 2.78, 0.64, 0.23, [1, 0.6, 0.6]);
      for (let i = 0; i < 2; i++) beam(character, dark, [side * 0.3, 2.84, 0.69], [side * 0.68, 2.84 + (i - 0.5) * 0.17, 0.66], 0.014, 4);
    }
    sphere(character, mat('#b57d73'), 0, 2.84, 0.8, 0.09);
    mesh(character, new THREE.TorusGeometry(0.44, 0.12, 7, 12, Math.PI * 1.1), animal, 0, 2.08, -0.78).rotation.y = Math.PI / 2;
  } else if (species === 'croc') {
    sphere(character, animal, 0, 2.76, 0.84, 0.52, [0.88, 0.5, 1.38]);
    for (const side of [-1, 1]) sphere(character, dark, side * 0.22, 2.98, 1.3, 0.055);
    for (let i = 0; i < 4; i++) cylinder(character, mat('#4b946c'), 0, 3.43 - i * 0.26, -0.22 - i * 0.23, 0, 0.16, 0.32, 4);
    const tail = cylinder(character, animal, 0, 1.93, -1.12, 0.12, 0.32, 1.1, 7); tail.rotation.x = Math.PI / 2;
  } else if (species === 'frog') {
    for (const side of [-1, 1]) sphere(character, animal, side * 0.43, 3.42, 0.16, 0.27);
    sphere(character, mat('#d5dc83'), 0, 2.55, 0.53, 0.4, [1, 0.58, 0.4]);
    beam(character, dark, [-0.3, 2.86, 0.67], [0.3, 2.86, 0.67], 0.02, 4);
  } else if (species === 'penguin') {
    sphere(character, cream, 0, 2.58, 0.44, 0.54, [0.88, 1.24, 0.34]);
    const beak = cylinder(character, mat('#f0bb57'), 0, 2.86, 0.77, 0, 0.18, 0.4, 5); beak.rotation.x = Math.PI / 2;
  } else if (species === 'turtle') {
    sphere(character, mat('#68936d'), 0, 2.13, -0.64, 0.76, [0.91, 1.06, 0.56]);
    sphere(character, mat('#d0be78'), 0, 2.15, -0.91, 0.5, [0.9, 1.1, 0.25]);
    sphere(character, animal, 0, 2.72, 0.68, 0.3, [1, 0.6, 0.65]);
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * 0.38, 1.72, -0.28); body.add(leg); legs.push(leg);
    beam(leg, animal, [0, 0, 0], [0, -0.57, 0.22], 0.13);
    sphere(leg, mat(C.cream), 0, -0.64, 0.31, 0.19, [0.75, 0.56, 1.3]);
  }
  const displayedName = `${player.name || '海岛骑手'}${player.connected === false ? ' · 暂离' : ''}`;
  const nameTag = label(displayedName, {
    width: Math.min(8, 4.6 + [...displayedName].length * 0.3), height: 1.15, fontSize: 62,
    color: player.connected === false ? '#607b7e' : C.dark,
    background: preview ? '#ffffff00' : player.connected === false ? '#e8ece8' : '#fffaf0',
  });
  nameTag.position.y = species === 'rabbit' ? 5.1 : 4.5; root.add(nameTag); nameTag.visible = !preview;
  const shadow = mesh(scene, new THREE.CircleGeometry(1.12, 24), new THREE.MeshBasicMaterial({ color: '#315568', transparent: true, opacity: 0.16, depthWrite: false }), 0, 0.04, 0);
  shadow.rotation.x = -Math.PI / 2; shadow.castShadow = false; shadow.receiveShadow = false; shadow.scale.set(0.8, 1.55, 1);
  let phase = 0, lastAir = false, displayedAngle = player.angle || 0;
  return {
    root, player, nameTag,
    update(p, dt, time, reducedMotion, emit) {
      const speed = Math.hypot(p.vx || 0, p.vz || 0);
      root.position.set(p.x, p.y, p.z);
      let angleDiff = (p.angle || 0) - displayedAngle;
      angleDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
      displayedAngle += angleDiff * Math.min(1, dt * 12); body.rotation.y = displayedAngle;
      body.rotation.z = reducedMotion ? 0 : -Math.min(0.15, Math.max(-0.15, angleDiff * speed * 0.035));
      body.rotation.x = p.airborne && !reducedMotion ? Math.max(-0.22, Math.min(0.22, -(p.vy || 0) * 0.025)) : 0;
      for (const wheel of wheels) wheel.rotation.x += speed * dt / 0.55;
      phase += dt * speed * 1.9;
      legs.forEach((leg, i) => leg.rotation.x = Math.sin(phase + i * Math.PI) * 0.52);
      character.position.y = reducedMotion ? 0 : Math.sin(time * 3 + phase * 0.5) * (speed > 1 ? 0.035 : 0.018);
      shadow.position.set(p.x, groundHeight(p.x, p.z) + 0.08, p.z);
      shadow.material.opacity = Math.max(0.04, 0.2 - (p.y - groundHeight(p.x, p.z)) * 0.03);
      if (lastAir && !p.airborne) emit?.(p.x, p.y + 0.1, p.z, C.sand, 9);
      lastAir = p.airborne;
    },
    setVisible(visible) { root.visible = visible; shadow.visible = visible; },
    setLabelVisible(visible) { nameTag.visible = visible; },
    dispose() { scene.remove(root, shadow); shadow.geometry.dispose(); shadow.material.dispose(); nameTag.material.map.dispose(); nameTag.material.dispose(); root.traverse(o => o.geometry?.dispose()); },
  };
}
