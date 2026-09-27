import * as THREE from 'three';
import { WORLD, CHECKPOINTS, FEATHERS, OBSTACLES, groundHeight, isOnRoad } from '../../shared/world.js';
import { PALETTE as C, mesh, box, sphere, cylinder, beam, label, seededRandom } from './geometry.js';

function terrainGeometry(rx, rz, heightOffset = 0) {
  const verts = [], colors = [], indices = [], rings = 64, sides = 256;
  const a = new THREE.Color(C.grass), b = new THREE.Color('#b7d88a');
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= sides; s++) {
    const angle = s / sides * Math.PI * 2, t = r / rings;
    const x = Math.cos(angle) * rx * t, z = Math.sin(angle) * rz * t;
    // The jump ramp is rendered as an exact wedge below; keep the grass under it flat.
    const terrainY = x > 20 && x < 36 && z > -10 && z < 7 ? 0 : groundHeight(x, z);
    verts.push(x, terrainY + heightOffset, z);
    const mix = (Math.sin(x * 0.11) * Math.cos(z * 0.18) + 1) * 0.23;
    const color = a.clone().lerp(b, mix); colors.push(color.r, color.g, color.b);
    if (r < rings && s < sides) {
      const i = r * (sides + 1) + s;
      indices.push(i, i + 1, i + sides + 1, i + 1, i + sides + 2, i + sides + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

export function roadRibbon(rx, rz, width, offset = 0.095, segments = 320) {
  const p = [], indices = [];
  const across = 24, stride = across + 1;
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2;
    // Sample across the carriageway as well as around it. A two-vertex strip
    // bridges over the hill's curvature and lets the wider shoulder pierce it.
    for (let j = 0; j <= across; j++) {
      const edge = j / across - 0.5;
      const x = (rx + edge * width) * Math.cos(a), z = (rz + edge * width) * Math.sin(a);
      p.push(x, groundHeight(x, z) + offset, z);
      if (i < segments && j < across) {
        const n = i * stride + j;
        indices.push(n, n + stride, n + 1, n + 1, n + stride, n + stride + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}

function treeBatches(scene, mat, random) {
  const positions = OBSTACLES.filter(o => o.kind === 'tree').map(o => ({ ...o, s: 1.05 + random() * 0.6, kind: random() }));
  const excluded = [[0, 0, 16], [-19, -7, 8], [23, 21, 16], [28, -2, 10], [48, -25, 6], [0, -31, 5]];
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.35, 3.2, 6), mat(C.bark), positions.length);
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2, 1), mat('#ffffff'), positions.length * 2);
  const matrix = new THREE.Object3D();
  positions.forEach(({ x, z, s, kind }, i) => {
    const y = groundHeight(x, z);
    matrix.position.set(x, y + 1.55 * s, z); matrix.scale.setScalar(s); matrix.rotation.set(0, kind * 6, 0); matrix.updateMatrix(); trunk.setMatrixAt(i, matrix.matrix);
    for (let j = 0; j < 2; j++) {
      matrix.position.set(x + (j ? 0.65 : -0.25) * s, y + (3.4 + j * 1.2) * s, z);
      matrix.scale.set(1.1 * s, (j ? 1.25 : 1) * s, s); matrix.updateMatrix(); canopy.setMatrixAt(i * 2 + j, matrix.matrix);
      canopy.setColorAt(i * 2 + j, new THREE.Color(['#6da982', '#7bb886', '#629e7e', '#91bf85'][i % 4]));
    }
  });
  for (const item of [trunk, canopy]) { item.castShadow = true; item.receiveShadow = true; item.instanceMatrix.needsUpdate = true; scene.add(item); }

  const blooms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 0), mat('#ffffff'), 200);
  let used = 0;
  for (let i = 0; i < 1000 && used < 200; i++) {
    const x = (random() - 0.5) * 111, z = (random() - 0.5) * 87;
    if (x * x / 3050 + z * z / 1850 > 1 || isOnRoad(x, z) || excluded.some(([a, b, r]) => Math.hypot(x - a, z - b) < r * 0.85)) continue;
    matrix.position.set(x, groundHeight(x, z) + 0.2, z); matrix.scale.setScalar(0.6 + random() * 1.6); matrix.updateMatrix();
    blooms.setMatrixAt(used, matrix.matrix); blooms.setColorAt(used++, new THREE.Color(['#fff4cd', '#f39b89', '#e3afdc', '#ffd36f'][i % 4]));
  }
  blooms.count = used; blooms.instanceMatrix.needsUpdate = true; scene.add(blooms);
}

function addBunting(parent, mat, x, z, width = 16, y = 5) {
  for (const sign of [-1, 1]) cylinder(parent, mat(C.cream), x + sign * width / 2, y / 2, z, 0.1, 0.15, y);
  const points = [];
  for (let i = 0; i <= 16; i++) points.push(new THREE.Vector3(x - width / 2 + width * i / 16, y - Math.sin(i / 16 * Math.PI) * 1.2, z));
  mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.035, 4, false), mat(C.dark));
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13, px = x - width / 2 + width * t, py = y - Math.sin(t * Math.PI) * 1.2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([px - 0.38, py, z, px + 0.38, py, z, px, py - 0.85, z], 3)); g.computeVertexNormals();
    mesh(parent, g, mat([C.coral, C.yellow, C.mint, C.cream][i % 4], { side: THREE.DoubleSide }));
  }
}

function addFountain(parent, mat) {
  const plaza = cylinder(parent, mat('#e5cfa4'), 0, 0.035, 0, 12.8, 12.8, 0.06, 64);
  plaza.receiveShadow = true;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const tile = box(parent, mat(i % 2 ? '#f4e3bc' : '#e8d3a9'), Math.cos(a) * 10.7, 0.081, Math.sin(a) * 10.7, 2.2, 0.04, 0.2); tile.rotation.y = -a + Math.PI / 2;
  }
  cylinder(parent, mat('#efeee1'), 0, 0.45, 0, 4.2, 4.6, 0.9, 32);
  cylinder(parent, mat('#94d3d4', { roughness: 0.2 }), 0, 0.94, 0, 3.7, 3.7, 0.07, 32);
  cylinder(parent, mat('#e7e4d5'), 0, 1.8, 0, 0.6, 0.9, 2, 12);
  cylinder(parent, mat('#fff6dd'), 0, 2.8, 0, 2.1, 1.6, 0.4, 24);
  cylinder(parent, mat('#83cdd6'), 0, 3.01, 0, 1.85, 1.85, 0.03, 24);
  sphere(parent, mat(C.yellow), 0, 3.35, 0, 0.42);
  const drops = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const points = [];
    for (let j = 0; j <= 12; j++) {
      const t = j / 12, d = 2.9 * t;
      points.push(new THREE.Vector3(Math.cos(a) * d, 3.5 + Math.sin(t * Math.PI) * 1.3 - t * 2.6, Math.sin(a) * d));
    }
    mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.055, 5, false), mat('#c7f4ef', { transparent: true, opacity: 0.75 }));
    const drop = sphere(parent, mat('#e4ffed'), 0, 0, 0, 0.12); drops.push({ mesh: drop, a, phase: i / 10 });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.45, x = Math.cos(a) * 9.8, z = Math.sin(a) * 9.8;
    const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = -a; parent.add(group);
    for (const p of [-1, 1]) box(group, mat(C.dark), 0, 0.4, p * 1.1, 0.18, 0.8, 0.2);
    box(group, mat(C.bark), 0, 0.85, 0, 1, 0.18, 3.3); box(group, mat(C.bark), -0.48, 1.35, 0, 0.14, 0.65, 3.3);
  }
  return drops;
}

function addCafe(parent, mat) {
  const cafe = new THREE.Group(); cafe.position.set(-19, groundHeight(-19, -7), -7); parent.add(cafe);
  box(cafe, mat('#f4eee0'), 0, 2.1, 0, 9, 4.2, 6);
  const roofGeometry = new THREE.BufferGeometry();
  roofGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -5, 4.15, -3.6, 5, 4.15, -3.6, -5, 5.85, 0, 5, 5.85, 0, -5, 4.15, 3.6, 5, 4.15, 3.6,
  ], 3));
  roofGeometry.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 0, 4, 2, 1, 3, 5]); roofGeometry.computeVertexNormals();
  mesh(cafe, roofGeometry, mat(C.coral, { side: THREE.DoubleSide }));
  box(cafe, mat(C.dark), -1.7, 2, 3.02, 3.3, 2.1, 0.08); box(cafe, mat('#aad9db'), -1.7, 2.1, 3.1, 2.9, 1.7, 0.06);
  box(cafe, mat('#be835d'), 2, 1.4, 3.1, 1.6, 2.8, 0.12);
  for (let i = 0; i < 8; i++) {
    const awning = box(cafe, mat(i % 2 ? C.cream : C.mint), -4 + i, 3.45, 4.0, 1, 0.15, 2.2); awning.rotation.x = 0.1;
  }
  const sign = label('PELICAN CAFÉ', { width: 7, height: 1.35 }); sign.position.set(0, 5.9, 0); cafe.add(sign);
  for (const [x, z] of [[-6.5, 4], [6.2, 4], [-4, 8]]) {
    cylinder(cafe, mat(C.cream), x, 1.5, z, 1.1, 1.1, 0.16, 16); cylinder(cafe, mat(C.dark), x, 0.75, z, 0.1, 0.15, 1.5);
    for (const side of [-1, 1]) { cylinder(cafe, mat(C.coral), x + side * 1.6, 0.65, z, 0.45, 0.4, 0.3); cylinder(cafe, mat(C.dark), x + side * 1.6, 0.28, z, 0.1, 0.1, 0.55); }
  }
  addBunting(parent, mat, -19, 4, 16, 5.5);
}

function addLighthouse(parent, mat) {
  const tower = new THREE.Group(); tower.position.set(48, groundHeight(48, -25), -25); parent.add(tower);
  cylinder(tower, mat('#efe5ca'), 0, 0.3, 0, 3.7, 3.7, 0.6, 12);
  for (let i = 0; i < 5; i++) cylinder(tower, mat(i % 2 ? C.coral : C.cream), 0, 1.3 + i * 1.75, 0, 1.75 - i * 0.1, 1.85 - i * 0.1, 1.75, 12);
  cylinder(tower, mat(C.dark), 0, 9.4, 0, 2.15, 2.15, 0.22, 12);
  cylinder(tower, mat('#99dcda', { emissive: '#e8d48b', emissiveIntensity: 0.18 }), 0, 10.3, 0, 1.25, 1.25, 1.7, 8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; cylinder(tower, mat(C.dark), Math.cos(a) * 1.3, 10.3, Math.sin(a) * 1.3, 0.07, 0.07, 1.8, 6); }
  cylinder(tower, mat(C.coral), 0, 11.65, 0, 0, 2.2, 1.3, 12);
  const window = box(tower, mat(C.dark), 0, 2.1, 1.78, 0.7, 1.3, 0.1); window.rotation.z = 0.05;
}

function addCourt(parent, mat) {
  box(parent, mat('#ead4a6'), 23, 0.07, 21, 19, 0.12, 25);
  for (const x of [13.5, 32.5]) box(parent, mat(C.cream), x, 0.15, 21, 0.12, 0.035, 25);
  for (const z of [8.5, 21, 33.5]) box(parent, mat(C.cream), 23, 0.15, z, 19, 0.035, 0.12);
  const ring = mesh(parent, new THREE.RingGeometry(2.9, 3.03, 48), mat(C.cream, { side: THREE.DoubleSide }), 23, 0.16, 21); ring.rotation.x = -Math.PI / 2;
  for (const z of [8.5, 33.5]) {
    for (const x of [19.7, 26.3]) cylinder(parent, mat(C.cream), x, 1.6, z, 0.13, 0.13, 3.2);
    beam(parent, mat(C.cream), [19.7, 3.2, z], [26.3, 3.2, z], 0.14);
    const dir = z < 21 ? -1 : 1;
    for (let i = 0; i <= 8; i++) beam(parent, mat('#b0b7a2'), [19.7 + i * 0.825, 0.15, z + dir * 1.7], [19.7 + i * 0.825, 3.15, z], 0.022, 4);
    for (let i = 1; i <= 4; i++) beam(parent, mat('#b0b7a2'), [19.7, i * 0.63, z + dir * (1 - i / 5) * 1.7], [26.3, i * 0.63, z + dir * (1 - i / 5) * 1.7], 0.022, 4);
  }
  const sign = label('沙滩球场', { width: 7 }); sign.position.set(39, 3.1, 25); parent.add(sign);
}

function addRamp(parent, mat) {
  const points = [], indices = [];
  for (let i = 0; i <= 20; i++) {
    const z = -7 + i / 20 * 10;
    for (const x of [24.5, 31.5]) points.push(x, groundHeight(x, z) + 0.055, z);
    if (i < 20) { const n = i * 2; indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(indices); g.computeVertexNormals(); mesh(parent, g, mat(C.coral, { side: THREE.DoubleSide }));
  for (const x of [24.5, 31.5]) {
    const side = new THREE.BufferGeometry();
    side.setAttribute('position', new THREE.Float32BufferAttribute([x, 0, -7, x, 3, -7, x, 0, 3], 3)); side.computeVertexNormals();
    mesh(parent, side, mat('#cf6e51', { side: THREE.DoubleSide }));
  }
  box(parent, mat('#cf6e51'), 28, 1.5, -7, 7, 3, 0.08);
  for (const x of [24.5, 31.5]) {
    const strip = [];
    for (let i = 0; i <= 20; i++) { const z = -7 + i / 20 * 10; strip.push(new THREE.Vector3(x, groundHeight(x, z) + 0.1, z)); }
    mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strip), 24, 0.08, 5, false), mat(C.cream));
  }
  for (let i = 0; i < 3; i++) {
    const z = 0.7 - i * 1.8, y = groundHeight(28, z) + 0.08;
    beam(parent, mat(C.cream), [26.8, y, z + 0.4], [28, y, z - 0.5], 0.06);
    beam(parent, mat(C.cream), [28, y, z - 0.5], [29.2, y, z + 0.4], 0.06);
  }
  const sign = label('起飞坡道 ↗', { width: 7 }); sign.position.set(34, 3, -6); parent.add(sign);
}

function addSailboat(parent, mat, x, z, color, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, -0.28, z); g.rotation.y = -0.5; g.scale.setScalar(scale); parent.add(g);
  sphere(g, mat(C.cream), 0, 0, 0, 2, [0.7, 0.35, 1.75]);
  cylinder(g, mat(C.bark), 0, 3, 0, 0.09, 0.12, 6);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0.04, 5.8, 0, 0.04, 1.15, 0, 0.04, 1.15, 3.4], 3)); geo.computeVertexNormals(); mesh(g, geo, mat(color, { side: THREE.DoubleSide }));
  return g;
}

export function createIsland(scene, mat) {
  const root = new THREE.Group(); scene.add(root); const random = seededRandom();
  const sea = mesh(root, new THREE.PlaneGeometry(1800, 1800), mat(C.sea, { roughness: 0.42 }), 0, -0.55, 0); sea.rotation.x = -Math.PI / 2; sea.castShadow = false;
  const sand = cylinder(root, mat(C.sand), 0, -0.28, 0, 1, 1.02, 0.56, 128); sand.scale.set(WORLD.radiusX, 1, WORLD.radiusZ); sand.castShadow = false;
  const ground = mesh(root, terrainGeometry(WORLD.radiusX - 4, WORLD.radiusZ - 4, 0.018), mat('#ffffff', { vertexColors: true })); ground.castShadow = false;
  mesh(root, roadRibbon(48, 35, 9.5, 0.06), mat(C.cream, { side: THREE.DoubleSide })).castShadow = false;
  mesh(root, roadRibbon(48, 35, 8.8, 0.095), mat(C.road, { side: THREE.DoubleSide })).castShadow = false;
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 0.035, 0.17), mat(C.cream), 90), dummy = new THREE.Object3D();
  const tangent = new THREE.Vector3(), normal = new THREE.Vector3(), acrossRoad = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dashRotation = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2, x = Math.cos(a) * 48, z = Math.sin(a) * 35;
    tangent.set(-48 * Math.sin(a), 0, 35 * Math.cos(a)).normalize();
    tangent.y = groundHeight(x + tangent.x * 0.5, z + tangent.z * 0.5) - groundHeight(x - tangent.x * 0.5, z - tangent.z * 0.5);
    tangent.normalize(); acrossRoad.crossVectors(tangent, up).normalize(); normal.crossVectors(acrossRoad, tangent).normalize();
    dummy.quaternion.setFromRotationMatrix(dashRotation.makeBasis(tangent, normal, acrossRoad));
    dummy.position.set(x, groundHeight(x, z) + 0.125, z); dummy.updateMatrix(); dashes.setMatrixAt(i, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true; root.add(dashes);
  // Short paths make the gathering point visibly connected to the ring road.
  for (const [x, z, w, d] of [[0, 23, 5, 26], [0, -23, 5, 26], [28, 0, 40, 4], [-28, 0, 40, 4]]) box(root, mat('#dbcba5'), x, 0.022, z, w, 0.025, d).castShadow = false;
  const drops = addFountain(root, mat); addCafe(root, mat); addLighthouse(root, mat); addCourt(root, mat); addRamp(root, mat);
  addBunting(root, mat, 0, -12, 19, 6);
  const plazaSign = label('PELICAN ISLAND', { width: 11, height: 1.8, background: '#fff4d6' }); plazaSign.position.set(0, 8, -12); root.add(plazaSign);
  treeBatches(root, mat, random);
  // A hilltop lookout is visible from every part of the small island.
  const hillY = groundHeight(-33, -19);
  cylinder(root, mat(C.cream), -35, hillY + 1.8, -21, 1.1, 1.7, 3.6, 8);
  cylinder(root, mat(C.coral), -35, hillY + 4.3, -21, 0, 1.7, 1.5, 8);
  const windmill = new THREE.Group(); windmill.position.set(-35, hillY + 3.6, -19.7); root.add(windmill);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group(); blade.rotation.z = i * Math.PI / 2; windmill.add(blade);
    box(blade, mat(C.bark), 0, 1.45, 0, 0.12, 2.9, 0.12);
    box(blade, mat(C.cream), 0.3, 2, 0.02, 0.75, 1.8, 0.09);
  }
  sphere(windmill, mat(C.yellow), 0, 0, 0.12, 0.26);
  const hillSign = label('风车小丘', { width: 7 }); hillSign.position.set(-33, hillY + 7.7, -19); root.add(hillSign);
  // Small beach props and mooring jetty establish the coast as a place.
  for (const [x, z, color] of [[8, 44, C.coral], [-10, 43, C.yellow], [43, 30, C.mint]]) {
    cylinder(root, mat(C.bark), x, 1.6, z, 0.07, 0.1, 3.2);
    cylinder(root, mat(color), x, 3.3, z, 0, 2.8, 1, 10);
    box(root, mat(C.cream), x + 0.7, 0.25, z + 0.8, 1.2, 0.35, 2.8);
  }
  for (let i = 0; i < 12; i++) box(root, mat(i % 2 ? '#b8936d' : '#c5a179'), 0, -0.03, 48 + i * 0.6, 5.5, 0.35, 0.52);
  for (const x of [-2.6, 2.6]) for (const z of [48, 54.5]) cylinder(root, mat(C.bark), x, 0.25, z, 0.15, 0.15, 1.5);
  const boats = [addSailboat(root, mat, 10, 60, C.coral, 1.4), addSailboat(root, mat, -70, -14, C.yellow, 1.3), addSailboat(root, mat, 62, -40, C.cream, 1.9)];
  const waterLines = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.02, 0.09), mat('#a2e2dd', { transparent: true, opacity: 0.55 }), 120);
  for (let i = 0; i < 120; i++) {
    const a = random() * Math.PI * 2, r = 1.2 + random() * 1.0;
    dummy.position.set(Math.cos(a) * 68 * r, -0.49, Math.sin(a) * 55 * r); dummy.rotation.set(0, -0.1, 0); dummy.scale.set(0.5 + random(), 1, 1); dummy.updateMatrix(); waterLines.setMatrixAt(i, dummy.matrix);
  }
  root.add(waterLines);

  const feathers = new Map();
  for (const f of FEATHERS) {
    const group = new THREE.Group(); group.position.set(f.x, groundHeight(f.x, f.z) + 1.1, f.z); root.add(group);
    const plume = sphere(group, mat(C.yellow, { emissive: '#ecb64d', emissiveIntensity: 0.18 }), 0, 0, 0, 0.45, [0.48, 1.8, 0.23]); plume.rotation.z = -0.45;
    beam(group, mat(C.cream), [-0.23, -0.6, 0.02], [0.2, 0.65, 0.02], 0.045);
    const ring = mesh(group, new THREE.TorusGeometry(0.63, 0.026, 5, 24), mat(C.cream)); ring.rotation.x = Math.PI / 2; ring.position.y = -0.7;
    feathers.set(f.id, group);
  }
  const gates = CHECKPOINTS.map((point, i) => {
    const group = new THREE.Group(); group.position.set(point.x, groundHeight(point.x, point.z), point.z); group.rotation.y = -Math.atan2(point.z / 35, point.x / 48); root.add(group);
    for (const x of [-3.6, 3.6]) cylinder(group, mat(i ? C.mint : C.coral), x, 2.4, 0, 0.19, 0.19, 4.8);
    const arch = box(group, mat(i ? C.mint : C.coral), 0, 4.5, 0, 7.6, 0.8, 0.45);
    const text = label(i === 0 ? '环岛挑战 · 出发' : `${i + 1}`, { width: i === 0 ? 7 : 2.1, height: 1.2 }); text.position.y = 5.4; group.add(text);
    return { group, arch, text };
  });
  const nextGateLabel = label('下一站 ↓', { width: 6, height: 1.45, background: '#ffe1a0', color: '#694927' });
  nextGateLabel.visible = false; root.add(nextGateLabel);
  let nextGateIndex = -1;
  const ball = new THREE.Group(); root.add(ball);
  sphere(ball, mat('#fff9dd'), 0, 0, 0, 0.9);
  const ballBand = mesh(ball, new THREE.TorusGeometry(0.87, 0.045, 6, 20), mat(C.coral)); ballBand.rotation.x = 0.8;
  const band2 = mesh(ball, new THREE.TorusGeometry(0.87, 0.045, 6, 20), mat(C.mint)); band2.rotation.y = Math.PI / 2;
  ball.position.set(23, 0.85, 21);
  let latest = null;
  return {
    root,
    setSnapshot(snapshot, myId) {
      latest = snapshot;
      for (const f of snapshot.feathers || []) if (feathers.has(f.id)) feathers.get(f.id).visible = f.active !== false;
      const participant = snapshot.challenge?.participants?.find(p => p.id === myId);
      nextGateIndex = snapshot.challenge?.phase === 'racing' && participant && !participant.finishedAt && Number.isInteger(participant.nextCheckpoint)
        ? participant.nextCheckpoint % CHECKPOINTS.length : -1;
      gates.forEach((gate, i) => { gate.arch.material = mat(i === nextGateIndex ? C.yellow : i === 0 ? C.coral : C.mint); });
      nextGateLabel.visible = nextGateIndex >= 0;
      if (nextGateIndex >= 0) {
        const p = CHECKPOINTS[nextGateIndex];
        nextGateLabel.position.set(p.x, groundHeight(p.x, p.z) + 7.05, p.z);
      }
    },
    update(t, dt, reducedMotion) {
      for (const [i, boat] of boats.entries()) { boat.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.8 + i) * 0.04; boat.position.y = -0.25 + Math.sin(t + i) * 0.07; }
      for (const [i, f] of [...feathers.values()].entries()) { f.rotation.y = t * 0.8 + i; f.children[0].position.y = reducedMotion ? 0 : Math.sin(t * 2.2 + i) * 0.12; }
      for (const drop of drops) {
        const phase = (t * 0.55 + drop.phase) % 1, d = 2.9 * phase;
        drop.mesh.position.set(Math.cos(drop.a) * d, 3.5 + Math.sin(phase * Math.PI) * 1.3 - phase * 2.6, Math.sin(drop.a) * d);
      }
      if (!reducedMotion) windmill.rotation.z = -t * 0.25;
      if (nextGateIndex >= 0) {
        const p = CHECKPOINTS[nextGateIndex];
        nextGateLabel.position.y = groundHeight(p.x, p.z) + 7.05 + (reducedMotion ? 0 : Math.sin(t * 3) * 0.14);
      }
      if (latest?.ball) {
        const b = latest.ball, blend = 1 - Math.exp(-12 * dt);
        ball.position.lerp(new THREE.Vector3(b.x, b.y ?? 0.85, b.z), blend);
        ball.rotation.x += (b.vz || 0) * dt; ball.rotation.z -= (b.vx || 0) * dt;
      }
    },
  };
}
