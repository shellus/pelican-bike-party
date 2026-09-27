export const WORLD = Object.freeze({ maxPlayers: 10, tickRate: 30, snapshotRate: 15, radiusX: 64, radiusZ: 52 });
export const SPECIES = Object.freeze([
  { id: 'pelican', name: '鹈鹕' }, { id: 'croc', name: '鳄鱼' },
  { id: 'duck', name: '鸭子' }, { id: 'frog', name: '青蛙' },
  { id: 'rabbit', name: '兔子' }, { id: 'cat', name: '猫咪' },
  { id: 'penguin', name: '企鹅' }, { id: 'turtle', name: '乌龟' },
]);
export const COLORS = Object.freeze(['#f47745', '#f2c94c', '#58b89c', '#6bb5e0', '#ab91cc', '#e48eab']);
export const LANDMARKS = Object.freeze([
  { id: 'plaza', name: '海风广场', x: 0, z: 8 },
  { id: 'hill', name: '风车小丘', x: -33, z: -19 },
  { id: 'ramp', name: '飞跃跳台', x: 28, z: -2 },
  { id: 'court', name: '沙滩球场', x: 23, z: 21 },
  { id: 'cafe', name: '慢慢咖啡', x: -19, z: -7 },
  { id: 'start', name: '环岛起点', x: 48, z: 0 },
]);
export const CHECKPOINTS = Object.freeze(Array.from({ length: 8 }, (_, i) => ({
  x: Math.cos(i * Math.PI / 4) * 48, z: Math.sin(i * Math.PI / 4) * 35, radius: 7,
})));
export const FEATHERS = Object.freeze([
  ...Array.from({ length: 14 }, (_, i) => {
    const a = i / 14 * Math.PI * 2 + 0.14;
    return { id: `ring-${i}`, x: Math.cos(a) * 48, z: Math.sin(a) * 35 };
  }),
  { id: 'plaza-1', x: 12, z: 0 }, { id: 'plaza-2', x: -10, z: 10 },
  { id: 'hill-1', x: -33, z: -14 }, { id: 'hill-2', x: -25, z: -19 },
  { id: 'ramp-1', x: 28, z: -5 }, { id: 'ramp-2', x: 28, z: -13 },
]);
export const OBSTACLES = Object.freeze([
  { id: 'fountain', x: 0, z: 0, radius: 4.2, kind: 'fountain' },
  { id: 'cafe', x: -19, z: -7, radius: 4.5, kind: 'cafe' },
  { id: 'lighthouse', x: 48, z: -25, radius: 2.5, kind: 'lighthouse' },
  ...[[-52, -4], [-49, -17], [-44, -30], [-24, -38], [-14, -41], [3, -43], [18, -40],
    [32, -35], [50, 15], [42, 29], [23, 40], [7, 43], [-12, 41], [-30, 35], [-45, 25],
    [-54, 10], [-32, 5], [-27, 14], [15, -17], [5, -23]].map(([x, z], i) => ({
    id: `tree-${i}`, x, z, radius: 0.85, kind: 'tree',
  })),
]);
export function groundHeight(x, z) {
  const d = Math.hypot(x + 33, z + 19);
  let height = d < 16 ? (1 + Math.cos(d / 16 * Math.PI)) * 2.5 : 0;
  if (x >= 24.5 && x <= 31.5 && z >= -7 && z <= 3) height = Math.max(height, (3 - z) * 0.3);
  return height;
}
export function isOnRoad(x, z) {
  const a = Math.atan2(z / 35, x / 48);
  return Math.hypot(x - 48 * Math.cos(a), z - 35 * Math.sin(a)) < 4.3
    || Math.hypot(x, z) < 13 || (Math.abs(x) < 3 && Math.abs(z) < 35)
    || (Math.abs(z) < 3 && Math.abs(x) < 48);
}
export function randomName(random = Math.random) {
  const adjectives = ['追风', '薄荷', '汽水', '海盐', '椰子', '懒懒', '日落', '咕咕'];
  const nouns = ['骑手', '小岛客', '团子', '旅行家', '路过侠', '小面包', '冲浪手', '飞行员'];
  return adjectives[Math.floor(random() * adjectives.length)] + nouns[Math.floor(random() * nouns.length)];
}
