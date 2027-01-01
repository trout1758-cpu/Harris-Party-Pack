// Forgotten Island — the things that stand on the island, all made here: a plain wooden pawn for
// each adventurer, the four treasures (from their files), the helicopter, and the pieces
// on the cards. Used by the board and by tools/tidefall/pictures.js (the phones' pictures).
import * as THREE from '../../../settlers/js/vendor/three.module.min.js';
import { woodMaterial, grained } from '../../../settlers/js/view/grain.js';
import { loadModel } from './model.js';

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

// ---- the treasures (each about 1 tall, standing at 0) ---------------------------------------------
// Nathan's own models (../../models), at the size of the board. A treasure is an empty group until
// its model is in; `ready` says when all four are.
const KINDS = ['stone', 'harp', 'shell', 'torch'], SIZE = 0.6;
const models = Object.fromEntries(KINDS.map((k) => [k, loadModel(new URL(`../../models/${k}.glb`, import.meta.url).href).catch((e) => { console.error(e); return new THREE.Group(); })]));
// (the heart's own gloss picture is all but black, which would make it a mirror: plain stone instead, and
// a little brighter, or it is lost against the sea)
models.stone.then((m) => m.traverse((o) => { if (o.isMesh) Object.assign(o.material, { roughnessMap: null, metalnessMap: null, roughness: 0.85, metalness: 0, emissiveIntensity: 2.2 }); }));
export const ready = Promise.all(Object.values(models));
export function treasure(kind) {
  const g = new THREE.Group();
  models[kind].then((m) => { const o = m.clone(); o.scale.setScalar(SIZE); g.add(o); });
  return g;
}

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
    const t = treasure(['stone', 'shell', 'torch'][i]); t.scale.set(0.58, 0.58, 0.12); t.position.set(0, -0.29, 0.03); o.add(t);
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
