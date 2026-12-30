// Tidefall — the things that stand on the island, all made here: a plain wooden pawn for
// each adventurer, the four treasures, the helicopter, and the pieces
// on the cards. Used by the board and by tools/tidefall/pictures.js (the phones' pictures).
import * as THREE from '../../../settlers/js/vendor/three.module.min.js';
import { woodMaterial, grained } from '../../../settlers/js/view/grain.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6 }, o));
function add(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
function noise(seed) { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
// pushes the corners of a shape about, the same way wherever two meet
function rough(geo, by, freq = 9) {
  const p = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq + 1.3) * Math.cos(v.y * freq * 1.3 + v.z * 4) + 0.5 * Math.sin(v.z * freq * 1.9 + v.x * 5 + 2);
    v.multiplyScalar(1 + n * by);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---- the adventurers ------------------------------------------------------------------------
// a plain wooden pawn, 0.56 tall: the same shape for everybody, all in their one color
export function pawn(color) {
  const g = new THREE.Group(), wood = woodMaterial(color);
  add(g, grained(lathe([[0, 0], [0.165, 0], [0.175, 0.015], [0.175, 0.045], [0.16, 0.065], [0.125, 0.085], [0.095, 0.14], [0.072, 0.22], [0.06, 0.31], [0.058, 0.35], [0, 0.36]], 40), 1), wood);
  add(g, grained(new THREE.SphereGeometry(0.115, 32, 24), 1), wood, 0, 0.445, 0);
  return g;
}

// ---- the treasures (each about 0.9 tall, standing at 0) -------------------------------------------
// The Heart of Stone: a heart grown out of rock, split by veins of glowing moss-green crystal
function stone() {
  const g = new THREE.Group(), s = new THREE.Shape();
  s.moveTo(0, -0.42); s.bezierCurveTo(-0.12, -0.26, -0.46, -0.08, -0.44, 0.18); s.bezierCurveTo(-0.42, 0.42, -0.1, 0.44, 0, 0.2); s.bezierCurveTo(0.1, 0.44, 0.42, 0.42, 0.44, 0.18); s.bezierCurveTo(0.46, -0.08, 0.12, -0.26, 0, -0.42);
  const geo = rough(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.05, bevelSegments: 5, curveSegments: 14 }).translate(0, 0, -0.06), 0.045);
  add(g, geo, mat('#7d7f74', { flatShading: true, roughness: 0.9 }), 0, 0.52, 0);
  const vein = mat('#a8f06a', { emissive: '#6fd02e', emissiveIntensity: 0.9, roughness: 0.3 });
  for (const side of [1, -1]) {
    for (const path of [[[0, 0.2], [-0.06, 0.06], [0.04, -0.06], [-0.03, -0.2], [0.01, -0.34]], [[-0.06, 0.06], [-0.18, 0.1], [-0.28, 0.24]], [[0.04, -0.06], [0.18, 0.02], [0.3, 0.2]], [[-0.03, -0.2], [-0.16, -0.12], [-0.26, -0.02]]]) {
      const c = new THREE.CatmullRomCurve3(path.map(([x, y]) => V(x, y, side * (0.2 - Math.abs(x) * 0.12))));
      add(g, new THREE.TubeGeometry(c, 20, 0.018, 6), vein, 0, 0.52, 0);
    }
  }
  const r = noise(5);
  for (let i = 0; i < 9; i++) { const a = i * 0.7; add(g, rough(new THREE.IcosahedronGeometry(0.09 + r() * 0.06, 1), 0.12), mat(i % 3 ? '#6b6d63' : '#5f8a3c', { flatShading: true, roughness: 0.95 }), Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.13); }
  return g;
}
// The Feathered Harp: a gold frame whose pillar is a wing, with bright strings
function harp() {
  const g = new THREE.Group(), gold = mat('#e2b450', { metalness: 0.65, roughness: 0.3 });
  const tube = (pts, r, m = gold) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 40, r, 10), m);
  tube([[-0.24, 0.08, 0], [-0.3, 0.4, 0], [-0.26, 0.74, 0], [-0.33, 0.9, 0]], 0.03);
  tube([[-0.33, 0.9, 0], [-0.2, 0.97, 0], [-0.04, 0.84, 0], [0.14, 0.8, 0], [0.29, 0.86, 0]], 0.036);
  tube([[0.29, 0.86, 0], [0.24, 0.6, 0], [0.04, 0.24, 0], [-0.24, 0.08, 0]], 0.05);
  add(g, lathe([[0, 0], [0.2, 0], [0.21, 0.03], [0.15, 0.07], [0.06, 0.1], [0, 0.1]]), gold, -0.18, 0, 0);
  const string = mat('#ffffff', { emissive: '#cfe6ff', emissiveIntensity: 0.6 });
  for (let i = 0; i < 9; i++) {
    const k = i / 8, x = -0.23 + k * 0.42, top = 0.88 - Math.sin(k * 2.2) * 0.05 - k * 0.03, low = 0.14 + Math.pow(k, 1.35) * 0.48;
    add(g, new THREE.CylinderGeometry(0.005, 0.005, top - low, 5), string, x, (top + low) / 2, 0);
  }
  // the wing: rows of feathers fanning back from the pillar
  const f = new THREE.Shape();
  f.moveTo(0, 0); f.quadraticCurveTo(0.07, 0.16, 0.02, 0.4); f.quadraticCurveTo(-0.06, 0.18, 0, 0);
  const feather = new THREE.ExtrudeGeometry(f, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 10 });
  const tones = ['#f7fbff', '#cfe0f5', '#9fbde6'];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const o = add(g, feather, mat(tones[row], { roughness: 0.7 }), -0.29, 0.3 + i * 0.1 - row * 0.02, 0.02 - row * 0.02, 0, 0, 0.75 + (5 - i) * 0.16 + row * 0.08);
    o.scale.setScalar(0.5 + row * 0.24);
  }
  return g;
}
// The Nautilus Shell: chambers winding outward, striped, on a branch of coral
function shell() {
  const g = new THREE.Group(), turns = 2.6, N = 150, M = 22, pos = [], col = [], idx = [];
  const cream = new THREE.Color('#fbeedd'), rust = new THREE.Color('#c8643a'), teal = new THREE.Color('#2f9fae'), c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * turns * Math.PI * 2, R = 0.032 * Math.exp(0.158 * a), r = R * 0.62;
    const cx = Math.cos(a) * R, cy = Math.sin(a) * R;
    for (let j = 0; j <= M; j++) {
      const b = (j / M) * Math.PI * 2, o = R + Math.cos(b) * r, z = Math.sin(b) * r * 1.05;
      pos.push(Math.cos(a) * o, Math.sin(a) * o, z);
      const band = Math.sin(a * 7 + Math.cos(b) * 1.6);
      c.copy(cream).lerp(rust, band > 0.15 && Math.cos(b) > -0.35 && i < N * 0.86 ? 0.9 : 0).lerp(teal, i > N * 0.95 ? 0.35 : 0);
      col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const q = i * (M + 1) + j; idx.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
    }
    if (i === N) { // the opening
      const m = add(g, new THREE.CircleGeometry(r * 0.93, 26), mat('#12616f', { side: THREE.DoubleSide, roughness: 0.25 }), cx, cy + 0.56, 0, 0, 0, a);
      m.rotation.set(Math.PI / 2, 0, 0); m.rotation.order = 'ZYX'; m.rotation.z = a;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  add(g, geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 0.7, side: THREE.DoubleSide }), 0, 0.56, 0);
  const coral = mat('#ef7f72', { roughness: 0.8 });
  const twig = (p, a, l, r, n) => {
    const q = V(p.x + Math.sin(a) * l, p.y + Math.cos(a) * l * 0.8, p.z + Math.cos(a * 3) * l * 0.4);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, p.clone().lerp(q, 0.5).add(V(0.015, 0, 0)), q]), 8, r, 7), coral);
    add(g, new THREE.SphereGeometry(r * 1.25, 10, 8), coral, q.x, q.y, q.z);
    if (n) { twig(q, a + 0.6, l * 0.75, r * 0.8, n - 1); twig(q, a - 0.5, l * 0.7, r * 0.8, n - 1); }
  };
  for (const a of [-1.15, -0.55, 0.55, 1.15]) twig(V(0, 0.02, 0), a, 0.17, 0.034, 1);
  add(g, rough(new THREE.SphereGeometry(0.2, 20, 12, 0, 7, 0, 1.57), 0.08), '#d9c39a').scale.set(1.2, 0.45, 0.9);
  return g;
}
// The Phoenix Torch: a bronze torch whose fire has the wings and neck of a bird
function torch() {
  const g = new THREE.Group(), bronze = mat('#a9672c', { metalness: 0.6, roughness: 0.38 }), dark = mat('#4a2a18', { roughness: 0.8 });
  add(g, lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.06, 0.06], [0.035, 0.1], [0.04, 0.34], [0.06, 0.37], [0.05, 0.4], [0.13, 0.46], [0.17, 0.53], [0.155, 0.55], [0.1, 0.5], [0, 0.49]]), bronze);
  for (let i = 0; i < 5; i++) add(g, new THREE.TorusGeometry(0.041, 0.009, 6, 20), dark, 0, 0.13 + i * 0.045, 0, Math.PI / 2 + 0.2);
  const fire = (color, glow, z) => (pts, s = 1) => {
    const f = new THREE.Shape();
    f.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) f.quadraticCurveTo(...pts[i], ...pts[i + 1]);
    const o = add(g, new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12 }), mat(color, { emissive: glow, emissiveIntensity: 0.75, roughness: 0.45 }), 0, 0.5, z);
    o.scale.set(s, Math.abs(s), 1); o.userData.fire = true;
  };
  for (const s of [1, -1]) {
    fire('#e8431c', '#c22a08', -0.05)([[0, 0], [0.16, 0.04], [0.4, 0.42], [0.27, 0.3], [0.3, 0.52], [0.18, 0.34], [0.18, 0.5], [0.08, 0.3], [0, 0.34]].map(([x, y]) => [x * s, y]));
    fire('#ff8a24', '#f06408', -0.015)([[0, 0.02], [0.12, 0.05], [0.29, 0.34], [0.19, 0.24], [0.2, 0.38], [0.1, 0.24], [0, 0.26]].map(([x, y]) => [x * s, y]));
  }
  // the neck, the head and the beak
  const neck = mat('#ffc23a', { emissive: '#ff9a12', emissiveIntensity: 0.8 });
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.52, 0.05), V(-0.045, 0.66, 0.06), V(0.03, 0.78, 0.05), V(0, 0.89, 0.05)]), 24, 0.045, 12), neck);
  add(g, new THREE.SphereGeometry(0.06, 20, 14), neck, 0.005, 0.915, 0.05);
  add(g, new THREE.ConeGeometry(0.024, 0.09, 10), '#8a2a10', 0.075, 0.905, 0.05, 0, 0, -1.75);
  add(g, new THREE.SphereGeometry(0.011, 8, 8), '#2a0d05', 0.03, 0.93, 0.1);
  for (let i = 0; i < 3; i++) add(g, new THREE.ConeGeometry(0.016, 0.12, 8), neck, -0.03 - i * 0.022, 0.985 - i * 0.02, 0.05, 0, 0, 0.45 + i * 0.4);
  return g;
}
const TREASURE = { stone, harp, shell, torch };
export const treasure = (kind) => TREASURE[kind]();

// ---- the cards' own pieces ------------------------------------------------------------------------
// a little rescue helicopter; userData.spin turns its rotors
export function helicopter() {
  const g = new THREE.Group(), body = mat('#f2f0e8', { roughness: 0.35 }), trim = mat('#e0632c', { roughness: 0.4 }), glass = mat('#17394a', { roughness: 0.08, metalness: 0.2 }), steel = mat('#4b5560', { metalness: 0.5, roughness: 0.4 });
  add(g, new THREE.SphereGeometry(0.3, 32, 22), body, 0, 0.36, 0.08).scale.set(0.82, 0.8, 1.25);
  add(g, new THREE.SphereGeometry(0.29, 32, 18, 0, 7, 0, 1.35), glass, 0, 0.375, 0.115, 1.12).scale.set(0.83, 1.18, 0.82);
  const belt = add(g, new THREE.TorusGeometry(0.247, 0.02, 8, 48), trim, 0, 0.31, 0.08, Math.PI / 2); belt.scale.y = 1.5;
  add(g, new THREE.CylinderGeometry(0.035, 0.1, 0.62, 16), body, 0, 0.42, -0.5, Math.PI / 2 - 0.08);
  const fin = new THREE.Shape(); fin.moveTo(0, -0.05); fin.lineTo(0.1, 0.24); fin.lineTo(0.2, 0.24); fin.lineTo(0.17, -0.05); fin.closePath();
  add(g, new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: false }), trim, 0.015, 0.44, -0.72, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.24, 0.02, 0.44), V(s * 0.24, 0, 0.32), V(s * 0.24, 0, -0.25)]), 14, 0.017, 7), steel);
    for (const z of [-0.12, 0.22]) add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), steel, s * 0.2, 0.09, z, 0, 0, s * 0.4);
  }
  add(g, new THREE.CylinderGeometry(0.03, 0.05, 0.12, 12), steel, 0, 0.63, 0.04);
  const rotor = new THREE.Group(); rotor.position.set(0, 0.69, 0.04);
  for (let i = 0; i < 4; i++) { const b = add(rotor, new THREE.BoxGeometry(0.72, 0.01, 0.06), steel, 0, 0, 0); b.geometry.translate(0.36, 0, 0); b.rotation.y = i * Math.PI / 2; }
  const tail = new THREE.Group(); tail.position.set(0.05, 0.5, -0.8);
  for (let i = 0; i < 3; i++) { const b = add(tail, new THREE.BoxGeometry(0.01, 0.15, 0.03), steel); b.geometry.translate(0, 0.075, 0); b.rotation.x = i * 2.09; }
  g.add(rotor, tail);
  g.userData.spin = (dt) => { rotor.rotation.y += dt * 26; tail.rotation.x += dt * 30; };
  return g;
}
// a length of dry-stone wall that keeps the sea out
export function seawall() {
  const g = new THREE.Group(), r = noise(12), tones = ['#b9ab92', '#a3967f', '#c9bca3', '#8f8674'];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - (row % 2); i++) {
    const w = 0.21 + r() * 0.03, x = (i - (4 - (row % 2)) / 2) * 0.225;
    const o = add(g, rough(new THREE.BoxGeometry(w, 0.14, 0.24 - row * 0.02, 3, 2, 3), 0.05, 13), mat(tones[Math.floor(r() * 4)], { flatShading: true, roughness: 0.95 }), x, 0.07 + row * 0.142, 0);
    o.rotation.y = (r() - 0.5) * 0.12;
  }
  return g;
}
// the High Tide's breaking wave
export function wave() {
  const g = new THREE.Group();
  const curl = (s, colorA, z, d) => {
    const f = new THREE.Shape();
    f.moveTo(-0.62, 0); f.bezierCurveTo(-0.45, 0.12, -0.38, 0.62, 0.08, 0.74); f.bezierCurveTo(0.42, 0.8, 0.56, 0.5, 0.4, 0.36); f.bezierCurveTo(0.42, 0.52, 0.24, 0.58, 0.14, 0.46); f.bezierCurveTo(-0.02, 0.28, 0.12, 0.04, 0.62, 0); f.closePath();
    const o = add(g, new THREE.ExtrudeGeometry(f, { depth: d, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 3, curveSegments: 20 }), mat(colorA, { roughness: 0.25 }), 0, 0, z);
    o.scale.set(s, s, 1);
  };
  curl(1, '#1d6f95', -0.14, 0.08); curl(0.86, '#2f9dbb', -0.03, 0.08); curl(0.68, '#7fd3dc', 0.08, 0.06);
  const foam = mat('#ffffff', { roughness: 0.8 }), r = noise(3);
  for (let i = 0; i < 26; i++) { const a = -0.4 + (i / 25) * 2.3, R = 0.33 + r() * 0.05; add(g, new THREE.SphereGeometry(0.03 + r() * 0.035, 10, 8), foam, 0.12 + Math.sin(a) * R, 0.42 + Math.cos(a) * R, -0.06 + r() * 0.16); }
  for (let i = 0; i < 12; i++) add(g, new THREE.SphereGeometry(0.035 + r() * 0.03, 10, 8), foam, -0.55 + i * 0.1, 0.02, 0.12 + r() * 0.06);
  return g;
}
// three treasure cards, fanned out, and the Navigator's compass (pictures for the phone's buttons)
export function fan() {
  const g = new THREE.Group();
  [['#5f8344', 0.32, -0.2], ['#2596a6', 0, 0], ['#b5432b', -0.32, 0.2]].forEach(([c, a, x], i) => {
    const o = new THREE.Group();
    const s = (w, h, r) => { const q = new THREE.Shape(); q.moveTo(-w + r, -h); q.lineTo(w - r, -h); q.quadraticCurveTo(w, -h, w, -h + r); q.lineTo(w, h - r); q.quadraticCurveTo(w, h, w - r, h); q.lineTo(-w + r, h); q.quadraticCurveTo(-w, h, -w, h - r); q.lineTo(-w, -h + r); q.quadraticCurveTo(-w, -h, -w + r, -h); return q; };
    add(o, new THREE.ExtrudeGeometry(s(0.3, 0.42, 0.05), { depth: 0.012, bevelEnabled: false }), '#fbf1d9');
    add(o, new THREE.ExtrudeGeometry(s(0.255, 0.375, 0.03), { depth: 0.004, bevelEnabled: false }), c, 0, 0, 0.012);
    const t = treasure(['stone', 'shell', 'torch'][i]); t.scale.set(0.42, 0.42, 0.12); t.position.set(0, -0.2, 0.03); o.add(t);
    o.rotation.z = a; o.position.set(x, 0.5 - Math.abs(x) * 0.2, i * 0.06);
    g.add(o);
  });
  return g;
}
export function compass() {
  const g = new THREE.Group(), brass = mat('#c98f35', { metalness: 0.6, roughness: 0.35 });
  add(g, new THREE.CylinderGeometry(0.42, 0.42, 0.1, 48), brass, 0, 0.45, 0, Math.PI / 2);
  add(g, new THREE.TorusGeometry(0.4, 0.035, 12, 60), brass, 0, 0.45, 0.05);
  add(g, new THREE.CylinderGeometry(0.37, 0.37, 0.02, 48), '#fbf1d9', 0, 0.45, 0.05, Math.PI / 2);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, l = i % 2 ? 0.04 : 0.08; add(g, new THREE.BoxGeometry(0.018, l, 0.01), '#5b4326', Math.sin(a) * 0.3, 0.45 + Math.cos(a) * 0.3, 0.062, 0, 0, -a); }
  for (const s of [1, -1]) {
    const n = new THREE.Shape(); n.moveTo(-0.05, 0); n.lineTo(0, 0.27); n.lineTo(0.05, 0); n.closePath();
    add(g, new THREE.ExtrudeGeometry(n, { depth: 0.015, bevelEnabled: false }), s > 0 ? '#d0413f' : '#23485a', 0, 0.45, 0.075, 0, 0, -0.6 + (s > 0 ? 0 : Math.PI));
  }
  add(g, new THREE.SphereGeometry(0.03, 16, 12), brass, 0, 0.45, 0.09);
  add(g, new THREE.TorusGeometry(0.075, 0.018, 8, 30), brass, 0, 0.93, 0);
  return g;
}
