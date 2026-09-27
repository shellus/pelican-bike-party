import * as THREE from 'three';

export const INK = '#26465b';
export const PALETTE = {
  grass: '#a5cd78', grassDark: '#80b879', sand: '#f4d7a0', sea: '#50bbca',
  road: '#648090', cream: '#fff5db', coral: '#ee815b', mint: '#60b5a1',
  yellow: '#f8c56a', bark: '#a07b5c', dark: '#294b5a', white: '#fffaf0',
};

export function createMaterials() {
  const cache = new Map();
  const get = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra }));
    return cache.get(key);
  };
  get.dispose = () => { for (const material of cache.values()) material.dispose(); cache.clear(); };
  return get;
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, scale) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function box(parent, mat, x, y, z, w, h, d) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

export function sphere(parent, mat, x, y, z, r, scale = [1, 1, 1]) {
  return mesh(parent, new THREE.IcosahedronGeometry(r, 1), mat, x, y, z, scale);
}

export function cylinder(parent, mat, x, y, z, rt, rb, h, n = 12) {
  return mesh(parent, new THREE.CylinderGeometry(rt, rb, h, n), mat, x, y, z);
}

export function beam(parent, mat, from, to, radius = 0.09, segments = 8) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const m = mesh(parent, new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), segments), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}

export function seededRandom(seed = 1482) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function label(text, { color = '#294b5a', background = '#fffaf0', fontSize = 35, width = 7, height = 1.55 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.beginPath(); ctx.roundRect(4, 4, 504, 104, 38); ctx.fill();
  ctx.font = `700 ${fontSize}px "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(text, 256, 58, 466);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  return sprite;
}

export function disposeTree(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) for (const m of [].concat(obj.material)) materials.add(m);
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    m.dispose();
  }
  for (const g of geometries) g.dispose();
  for (const t of textures) t.dispose();
}
