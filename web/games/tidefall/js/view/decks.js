// Forgotten Island — the two decks, on rafts moored beside the island: treasure cards on one, flood cards
// on the other, each with its discards next to it. Cards turn over there, come up to be read, and
// go to a player, to the discards or under the sea.
//
//   build() sync(g)            as a game (rules.js) stands
//   turn(which, face, o)       the top card turns over and goes on. which: 'draw' or 'flood';
//                              o: { rot (deg, for whoever reads it), to: 'pile' | 'gone' | [x, y] on screen }
//   play(kind, from, rot)      a card from a player's hand, shown and discarded
//   toss(kinds, from)          cards from a hand straight to the discards
//   surge()                    High Tide: the flood discards go back on their deck
//   glow(which)                the deck to tap now, or null
//   place(x)                   how far to each side they lie
//   face(angle)                the cards turn to read right for whoever is "down"
//   pick(x, y)                 the deck under a spot on the screen, or null
import * as THREE from '../../../settlers/js/vendor/three.module.min.js';
import { picture } from './faces.js';

const { CARDS } = window, { TILES } = window.TILES;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = 0.96, H = 1.34, THIN = 0.014, DECK_Y = 0.2;
const ease = (a) => a * a * (3 - 2 * a);
const AT = { draw: V(-5.4, 0, 3.9), flood: V(5.4, 0, 3.9) };
const COLOR = { stone: ['#6d8f4c', '#38502b'], harp: ['#8ea9d3', '#4a618e'], shell: ['#25a0b0', '#0f5566'], torch: ['#b5432b', '#5d1a1c'], lift: ['#5c6a7c', '#2c3644'], wall: ['#96805f', '#57452f'], tide: ['#124766', '#071f33'] };

// ---- the pictures on them ------------------------------------------------------------------
const CW = 384, CH = 536;
function sheet(a, b, rim) {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, CW * 0.4, CH);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = rim; x.fillRect(0, 0, CW, CH);
  x.fillStyle = g; x.beginPath(); x.roundRect(16, 16, CW - 32, CH - 32, 26); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  return [c, x];
}
function words(x, text, y, size, font, color, wide = CW - 64) {
  const lines = [[]];
  x.font = font.replace('$', `${size}px`); x.fillStyle = color;
  for (const w of text.split(' ')) { const l = lines[lines.length - 1]; if (l.length && x.measureText([...l, w].join(' ')).width > wide) lines.push([w]); else l.push(w); }
  lines.forEach((l, i) => x.fillText(l.join(' '), CW / 2, y + (i - (lines.length - 1) / 2) * size * 1.12));
}
const textures = new Map();
function texture(key, make) {
  if (!textures.has(key)) textures.set(key, make().then((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }));
  return textures.get(key);
}
const fonts = () => Promise.all([document.fonts.load('40px Bungee'), document.fonts.load('600 30px Rubik')]).catch(() => {});
// a treasure or special card: 'harp', 'lift' ...
const kindFace = (kind) => texture(kind, async () => {
  const [im] = await Promise.all([picture(CARDS.pic(kind)), fonts()]), [c, x] = sheet(...COLOR[kind], '#fbf1d9');
  if (im) x.drawImage(im, 42, 44, 300, 300);
  words(x, CARDS.INFO[kind].name, 428, 42, '$ Bungee, Rubik, sans-serif', '#fff6df');
  return c;
});
// a flood card: the place it names, flooded or lost
const placeFace = (tile, st) => texture(`${tile}${st}`, async () => {
  const [im] = await Promise.all([CARDS.art(tile) ? picture(CARDS.art(tile)) : null, fonts()]), gone = st === 'gone', [c, x] = sheet(...(gone ? ['#2b2f3d', '#11131c'] : ['#1c6a90', '#0c3550']), gone ? '#8a93a8' : '#bfe6f5');
  x.save(); x.beginPath(); x.roundRect(36, 36, CW - 72, CW - 72, 18); x.clip();
  if (gone) x.filter = 'grayscale(1) brightness(.8)';
  if (im) x.drawImage(im, 36, 36, CW - 72, CW - 72);
  x.restore();
  words(x, TILES[tile].name, 412, 36, '$ Bungee, Rubik, sans-serif', '#fff');
  words(x, gone ? 'Lost to the sea' : 'Flooded', 482, 27, '600 $ Rubik, sans-serif', '#cfe8f4');
  return c;
});
// the backs: a knot of the four treasures' colors; rings on water
const back = (which) => texture(`back-${which}`, async () => {
  const sea = which === 'flood', [c, x] = sheet(...(sea ? ['#1b7f9c', '#0d3f5a'] : ['#7a4b2a', '#3c2314']), sea ? '#bfe6f5' : '#e9cf9c');
  x.lineWidth = 7;
  if (sea) for (let i = 1; i < 11; i++) { x.strokeStyle = `rgba(191,230,245,${0.5 - i * 0.035})`; x.beginPath(); x.ellipse(CW / 2, CH / 2, i * 24, i * 15, 0, 0, 7); x.save(); x.clip(); x.restore(); x.stroke(); }
  else ['#6d8f4c', '#8ea9d3', '#25a0b0', '#c65434'].forEach((k, i) => {
    const a = i * Math.PI / 2 + Math.PI / 4, px = CW / 2 + Math.cos(a) * 58, py = CH / 2 + Math.sin(a) * 58;
    x.strokeStyle = '#e9cf9c'; x.fillStyle = k; x.beginPath(); x.arc(px, py, 50, 0, 7); x.fill(); x.stroke();
  });
  return c;
});

// a card with round corners: its face, its back and its edge are material 0, 1 and 2
function outline(w, h, q) {
  const s = new THREE.Shape();
  s.moveTo(-w + q, -h); s.lineTo(w - q, -h); s.absarc(w - q, -h + q, q, -Math.PI / 2, 0); s.lineTo(w, h - q); s.absarc(w - q, h - q, q, 0, Math.PI / 2);
  s.lineTo(-w + q, h); s.absarc(-w + q, h - q, q, Math.PI / 2, Math.PI); s.lineTo(-w, -h + q); s.absarc(-w + q, -h + q, q, Math.PI, Math.PI * 1.5);
  return s;
}
function blank() {
  const g = new THREE.ExtrudeGeometry(outline(W / 2, H / 2, 0.075), { depth: THIN, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position, uv = g.attributes.uv, [caps, rim] = g.groups;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  g.clearGroups();
  g.addGroup(caps.start, caps.count / 2, 1); g.addGroup(caps.start + caps.count / 2, caps.count / 2, 0); g.addGroup(rim.start, rim.count, 2);
  return g.translate(0, 0, -THIN / 2).rotateX(-Math.PI / 2);
}

export function createDecks(world, { sfx, fast = 1 }) {
  const root = new THREE.Group();
  root.visible = false;
  world.scene.add(root);
  const cardGeo = blank(), side = new THREE.MeshStandardMaterial({ color: '#efe5cd', roughness: 0.8 });
  const faceMat = () => new THREE.MeshStandardMaterial({ color: '#cbb78f', roughness: 0.6 });
  const paint = (m, tex) => tex.then((t) => { m.map = t; m.color.set('#ffffff'); m.needsUpdate = true; world.wake(0.3); });
  const moving = new Set();
  function run(ms, step) {
    world.wake(ms / 1000 + 0.3);
    return new Promise((done) => moving.add({ t0: world.time, s: ms / 1000 / fast, step, done }));
  }

  // a raft: planks across two logs, a deck on the left and its discards on the right
  function raft(which) {
    const g = new THREE.Group(), wood = ['#8a6239', '#7b5430', '#956c42'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 1.66 + (i % 3) * 0.06), wood[i % 3]); p.position.set((i - 3) * 0.355, 0.12, (i % 2) * 0.03); g.add(p); }
    for (const z of [-0.6, 0.6]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.7, 10).rotateZ(Math.PI / 2), wood[1]); l.position.set(0, 0.03, z); g.add(l); }
    g.position.copy(AT[which]);
    const top = faceMat(), deck = new THREE.Mesh(cardGeo, [top, side, side]);
    paint(top, back(which));
    const used = faceMat(), pile = new THREE.Mesh(cardGeo, [used, side, side]);
    const halo = new THREE.Mesh(new THREE.ShapeGeometry(outline(W / 2 + 0.13, H / 2 + 0.13, 0.19), 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false, toneMapped: false }));
    halo.position.set(-0.6, DECK_Y - 0.035, 0); halo.visible = false;
    g.add(deck, pile, halo);
    g.traverse((m) => { if (m.isMesh && m !== halo) m.castShadow = m.receiveShadow = true; });
    root.add(g);
    return { which, g, deck, pile, used, halo, left: 0, spent: 0, face: '' };
  }
  const rafts = { draw: raft('draw'), flood: raft('flood') };
  // how high a pile stands, and what lies on top of it
  function stack(r, left, spent, face) {
    Object.assign(r, { left, spent });
    const set = (m, n, x) => { m.visible = n > 0; m.scale.y = Math.max(1, n * 1.35); m.position.set(x, DECK_Y - 0.045 + (m.scale.y * THIN) / 2, 0); };
    set(r.deck, left, -0.6); r.halo.position.y = r.deck.position.y + (r.deck.scale.y * THIN) / 2 - 0.012; set(r.pile, spent, 0.6);
    if (face) { const key = JSON.stringify(face); if (key !== r.face) { r.face = key; paint(r.used, faceOf(face)); } }
    world.wake(0.3);
  }
  const faceOf = (f) => (f.kind ? kindFace(f.kind) : placeFace(f.tile, f.st));
  const lastOf = (list) => list[list.length - 1];
  function sync(g) {
    root.visible = true;
    stack(rafts.draw, g.deck.length, g.used.length, g.used.length ? { kind: lastOf(g.used) } : null);
    stack(rafts.flood, g.sea.length, g.seaUsed.length, g.seaUsed.length ? { tile: lastOf(g.seaUsed), st: 'flood' } : null);
  }
  let lit = null;
  function glow(which) { if (which === lit) return; lit = which; for (const r of Object.values(rafts)) r.halo.visible = r.which === which; world.wake(0.3); }
  world.onFrame((t) => {
    for (const m of [...moving]) { const a = Math.min(1, (t - m.t0) / m.s); m.step(a); if (a >= 1) { moving.delete(m); m.done(); } }
    if (moving.size) world.wake(0.2);
    for (const [i, r] of Object.values(rafts).entries()) { r.g.position.y = Math.sin(t * 0.8 + i * 2) * 0.012; r.g.rotation.z = Math.sin(t * 0.6 + i) * 0.006; }
    if (lit) { rafts[lit].halo.material.opacity = 0.75 + 0.25 * Math.sin(t * 4.2); world.wake(0.2); }
  });

  // ---- a card on its way ---------------------------------------------------------------------
  const cam = world.camera, box = () => world.canvas.getBoundingClientRect();
  const seen = (v) => { const r = box(), p = v.clone().project(cam); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; };
  // the point `far` in front of the camera, at a spot of the screen
  function ahead([x, y], far) {
    const r = box(), p = V((x / r.width) * 2 - 1, 1 - (y / r.height) * 2, 0.5).unproject(cam).sub(cam.position).normalize(), d = cam.getWorldDirection(V(0, 0, 0));
    return cam.position.clone().addScaledVector(p, far / p.dot(d));
  }
  const NEAR = 6;            // how far from the camera a card is held to be read
  // a card's own axes are the table's (its face up, y); held: its face to the camera, upright for the reader
  const held = (rot) => cam.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -rot * Math.PI / 180)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
  // held up at a readable size: about a third of the screen high
  const big = () => (2 * NEAR * Math.tan((cam.fov * Math.PI) / 360) * 0.36) / H;
  const turned = () => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), over = () => turned().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI));
  function loose(face, which) {
    const f = faceMat(), b = faceMat(), m = new THREE.Mesh(cardGeo, [f, b, side]);
    paint(b, back(which));
    m.castShadow = true; m.renderOrder = 5;
    world.scene.add(m);
    return faceOf(face).then((t) => { f.map = t; f.color.set('#ffffff'); f.needsUpdate = true; return m; });
  }
  const spot = (r, used) => r.g.localToWorld(V(used ? 0.6 : -0.6, DECK_Y + (used ? r.spent : r.left) * THIN * 1.35, 0));
  function drop(m) { world.scene.remove(m); m.material[0].dispose(); m.material[1].dispose(); }
  // from where and how it is now to there, on a curve
  function fly(m, ms, to, quat, size, lift = 0) {
    const p = m.position.clone(), q = m.quaternion.clone(), s = m.scale.x;
    return run(ms, (a) => { const k = ease(a); m.position.lerpVectors(p, to, k); m.position.y += Math.sin(a * Math.PI) * lift; m.quaternion.slerpQuaternions(q, quat, k); m.scale.setScalar(s + (size - s) * k); });
  }
  // where a card is held up: over its raft, but well inside the screen
  function reading(at) { const r = box(), [x, y] = seen(at), c = (v, n, lo, hi) => Math.max(n * lo, Math.min(n * hi, v)); return ahead([c(x, r.width, 0.2, 0.8), c(y, r.height, 0.3, 0.68)], NEAR); }
  const away = ([x, y]) => ahead([x, y], NEAR);

  async function turn(which, face, { rot = 0, to, hold = 700 }) {
    const r = rafts[which], m = await loose(face, which), from = spot(r, false);
    m.position.copy(from); m.quaternion.copy(over());
    stack(r, Math.max(0, r.left - 1), r.spent);
    sfx.play('card');
    await fly(m, 620, reading(from), held(rot), big(), 0.3);
    await run(hold, () => {});
    if (to === 'pile') { await fly(m, 420, spot(r, true), turned(), 1); stack(r, r.left, r.spent + 1, face); }
    else if (to === 'gone') await fly(m, 520, spot(r, true).add(V(0, -1.2, 1.6)), over(), 0.7);
    else await fly(m, 480, away(to), held(rot), 0.12);
    drop(m);
  }
  async function play(kind, from, rot) {
    const r = rafts.draw, m = await loose({ kind }, 'draw');
    m.position.copy(away(from)); m.quaternion.copy(held(rot)); m.scale.setScalar(0.12);
    sfx.play('card');
    const q = box();
    await fly(m, 480, ahead([from[0] * 0.45 + q.width * 0.275, from[1] * 0.45 + q.height * 0.275], NEAR), held(rot), big());
    await run(700, () => {});
    await fly(m, 480, spot(r, true), turned(), 1);
    stack(r, r.left, r.spent + 1, { kind });
    drop(m);
  }
  function toss(kinds, from) {
    const r = rafts.draw;
    return Promise.all(kinds.map(async (kind, i) => {
      const m = await loose({ kind }, 'draw');
      m.position.copy(away(from)); m.quaternion.copy(held(0)); m.scale.setScalar(0.12);
      await run(i * 130 + 1, () => {});
      await fly(m, 620, spot(r, true), turned(), 1, 0.6);
      stack(r, r.left, r.spent + 1, { kind });
      drop(m);
    }));
  }
  async function surge() {
    const r = rafts.flood, n = r.spent;
    if (!n) return;
    const from = r.pile.position.clone(), to = r.deck.position.clone();
    sfx.play('card');
    await run(700, (a) => { const k = ease(a); r.pile.position.lerpVectors(from, to, k); r.pile.position.y += Math.sin(a * Math.PI) * 0.7 + k * 0.1; r.pile.rotation.z = k * Math.PI; });
    r.pile.rotation.z = 0; r.face = '';
    stack(r, r.left + n, 0);
  }
  const ray = new THREE.Raycaster();
  function pick(px, py) {
    const r = box();
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), cam);
    const hit = V(0, 0, 0);
    if (!root.visible || !ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -DECK_Y), hit)) return null;
    return Object.keys(AT).find((k) => Math.hypot(hit.x - AT[k].x, hit.z - AT[k].z) < 1.4) || null;
  }
  // how far to each side of the island the rafts lie
  function place(x) { AT.draw.x = -x; AT.flood.x = x; for (const r of Object.values(rafts)) r.g.position.x = AT[r.which].x; world.wake(0.3); }
  let yaw = 0;
  function face(angle) {
    const q = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2), by = Math.atan2(Math.sin(q - yaw), Math.cos(q - yaw)), from = yaw;
    if (Math.abs(by) < 0.01) return;
    yaw = q;
    run(520, (a) => { for (const r of Object.values(rafts)) r.g.rotation.y = from + by * ease(a); });
  }
  // a new game drops whatever was on its way
  function clear() { for (const m of [...moving]) { moving.delete(m); m.step(1); m.done(); } glow(null); }
  return { build(g) { clear(); sync(g); }, hide() { clear(); root.visible = false; }, sync, turn, play, toss, surge, glow, pick, face, place, at: AT };
}
