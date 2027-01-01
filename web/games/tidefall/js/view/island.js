// Forgotten Island — the island: 24 stone tiles in the sea, the adventurers on them, and the four
// treasures on rocks at the corners. Everything moves by a promise, so main.js can act a turn out
// one thing after another.
//
//   build(g)                 lay out a game as it stands
//   flood(cell) shore(cell) sink(cell)        water comes over a tile, drains off, or takes it
//   walk(seat, cell, how) lift(seats, cell) claim(kind, seat) escape(seats)
//   glow(list) ghosts(list)  where something can go, and what's laid out there
import * as THREE from '../../../settlers/js/vendor/three.module.min.js';
import { faces } from './faces.js';
import { picture } from './faces.js';
import { pawn, treasure, helicopter, ready as treasuresIn } from './figures.js';

const R = window.RULES;
const { PITCH } = R.ISLES;
export const SLAB = 1.31, THICK = 0.2;
const DRY = 0.1, WET = -0.045;               // where the middle of a tile lies, dry and flooded
const TOP = { dry: DRY + THICK / 2, flood: WET + THICK / 2 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (a) => a * a * (3 - 2 * a);
let land = R.land({}); // the shape it has now
// where a cell is on the island itself; the whole of it is made k times as big to fit the screen
const cellPos = (cell) => { const [x, y] = land.cells[cell]; return V((x - (land.w - 1) / 2) * PITCH, 0, (y - (land.h - 1) / 2) * PITCH); };
// how far a spot in the sea is from a tile, for the waves (ocean.js)
function offSquare(x, z) {
  const r = 0.16, h = SLAB / 2 - r + 0.03, a = Math.abs(x) - h, b = Math.abs(z) - h;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
}

function plate(half, r) {
  const s = new THREE.Shape();
  s.moveTo(-half + r, -half); s.lineTo(half - r, -half); s.absarc(half - r, -half + r, r, -Math.PI / 2, 0); s.lineTo(half, half - r); s.absarc(half - r, half - r, r, 0, Math.PI / 2);
  s.lineTo(-half + r, half); s.absarc(-half + r, half - r, r, Math.PI / 2, Math.PI); s.lineTo(-half, -half + r); s.absarc(-half + r, -half + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
function frame(half, w) { const s = plate(half, 0.16); s.holes.push(new THREE.Path(plate(half - w, 0.13).getPoints(8))); return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2); }

// the flooded picture lies over the dry one and comes through in soft patches, from the rim
// inward, as `water` goes from 0 to 1
function soak(m, water) {
  m.transparent = true; m.depthWrite = false;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWater = water;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoak;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoak = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoak;\nuniform float uWater;').replace('#include <map_fragment>', `#include <map_fragment>
      float inside = 1.0 - max(abs(vSoak.x), abs(vSoak.y)) / 0.66;
      float patchy = 0.5 + 0.25 * sin(vSoak.x * 7.0 + sin(vSoak.y * 5.0) * 1.4) + 0.25 * sin(vSoak.y * 8.0 + sin(vSoak.x * 6.0 + 1.0) * 1.6);
      diffuseColor.a *= smoothstep(0.0, 0.6, uWater * 1.6 - (inside * 0.6 + patchy * 0.4));`);
  };
}

export function createIsland(world, { fx, sfx, ocean, fast = 1 }) {
  const root = new THREE.Group();
  world.scene.add(root);
  let k = 1, view = {}, stands = null, isle = 0;
  const puff = (p, o) => fx.puff(p.multiplyScalar(k), o);
  const bevel = 0.025;
  const slab = new THREE.ExtrudeGeometry(plate(SLAB / 2 - bevel, 0.13), { depth: THICK - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -(THICK - bevel * 2) / 2).rotateX(-Math.PI / 2);
  const top = new THREE.ShapeGeometry(plate(SLAB / 2 - 0.02, 0.13), 8);
  { const p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SLAB + 0.5, p.getY(i) / SLAB + 0.5); }
  top.rotateX(-Math.PI / 2);
  const rock = new THREE.MeshStandardMaterial({ color: '#a89b84', roughness: 0.92 });
  const edge = frame(SLAB / 2 + 0.05, 0.085);

  let tiles = [], pawns = [], relics = {}, copter = null, yaw = 0;
  const shown = [];        // the glowing frames now
  // the badge on a flooded tile that can be shored up: a seawall on a brass coin
  const coin = new THREE.CircleGeometry(0.23, 40).rotateX(-Math.PI / 2), stamp = document.createElement('canvas');
  stamp.width = stamp.height = 192;
  const stampMap = new THREE.CanvasTexture(stamp);
  stampMap.colorSpace = THREE.SRGBColorSpace; stampMap.anisotropy = 8;
  picture(window.CARDS.pic('wall')).then((im) => {
    const x = stamp.getContext('2d');
    x.fillStyle = '#fbf1d9'; x.beginPath(); x.arc(96, 96, 95, 0, 7); x.fill();
    x.fillStyle = '#0f5566'; x.beginPath(); x.arc(96, 96, 82, 0, 7); x.fill();
    if (im) x.drawImage(im, 28, 26, 136, 136);
    stampMap.needsUpdate = true; world.wake(0.3);
  });
  const badges = new Map(); // cell -> where its badge is
  const badgeAt = (cell) => { const c = cellPos(cell), x = 0.42, z = -0.42, cs = Math.cos(yaw), sn = Math.sin(yaw); return V(c.x + x * cs + z * sn, TOP.dry + 0.06, c.z - x * sn + z * cs); };
  const moving = new Set(); // running animations: { t0, ms, step, done }

  // runs step(0..1) for ms, then resolves
  function run(ms, step) {
    world.wake(ms / 1000 + 0.3);
    return new Promise((done) => moving.add({ t0: world.time, s: ms / 1000 / fast, step, done }));
  }
  world.onFrame((t, dt) => {
    for (const m of [...moving]) {
      const a = Math.min(1, (t - m.t0) / m.s);
      m.step(a);
      if (a >= 1) { moving.delete(m); m.done(); }
    }
    if (moving.size) world.wake(0.2);
    // tiles bob a little in the swell, the flooded ones more; the treasures turn slowly
    for (const [i, T] of tiles.entries()) if (T.st !== 'gone' && !T.busy) T.group.position.y = (T.st === 'dry' ? DRY : WET) + Math.sin(t * 0.9 + i * 1.7) * (T.st === 'dry' ? 0.004 : 0.012);
    for (const p of pawns) if (p.at >= 0 && !p.busy) p.o.position.y = height(p.at);
    for (const k of Object.keys(relics)) if (!relics[k].busy) relics[k].o.rotation.y = Math.sin(t * 0.35 + relics[k].i) * 0.5 + relics[k].turn;
    for (const s of shown) if (s.userData.badge) s.scale.setScalar((s.userData.on ? 1.3 : 1.05) + 0.06 * Math.sin(t * 4.2)); else s.material.opacity = s.userData.on ? 0.95 : 0.5 + 0.3 * Math.sin(t * 4.2);
    if (copter) copter.userData.spin(dt);
  });

  const height = (cell) => tiles[cell].group.position.y + THICK / 2;
  const splash = (cell, n = 12, big = 1) => {
    const c = cellPos(cell);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = SLAB * 0.52; puff(V(c.x + Math.cos(a) * d, 0.02, c.z + Math.sin(a) * d), { color: '#e8f8ff', vx: Math.cos(a) * 0.4 * big, vz: Math.sin(a) * 0.4 * big, vy: 0.5 * big, life: 0.9, from: 0.08, to: 0.26 * big, alpha: 0.75 }); }
  };
  function coast() { ocean.setCoast(tiles.map((T, i) => (T.st === 'gone' ? null : [cellPos(i).x * k, cellPos(i).z * k])).filter(Boolean), (x, z) => offSquare(x / k, z / k) * k); }
  // the shape's size and where the treasures stand, for this screen ({ aspect, tv })
  function fit(screen) {
    Object.assign(view, screen);
    const f = R.ISLES.fit(isle, view);
    k = f.k; stands = f.stands;
    root.scale.setScalar(k);
    for (const o of root.children) if (o.userData.corner !== undefined && !(relics[o.userData.kind] || {}).busy) { const [x, z] = stands[o.userData.corner]; o.position.x = x * PITCH; o.position.z = z * PITCH; }
    if (tiles.length) coast();
    world.wake(0.3);
    return f;
  }

  function clear() {
    for (const T of tiles) { for (const m of T.own) { if (m.map) m.map.dispose(); m.dispose(); } }
    root.clear(); tiles = []; pawns = []; relics = {}; copter = null; shown.length = 0; ghostly.length = 0;
    for (const m of moving) { moving.delete(m); m.done(); }
  }

  // a game (rules.js), as it stands now
  function build(g) {
    clear();
    isle = g.isle || 0; land = R.land(g);
    fit({});
    tiles = g.cells.map((c, i) => {
      const spin = new THREE.Group(), group = new THREE.Group();   // group rises and sinks, spin faces the players
      const base = new THREE.Mesh(slab, rock);
      base.castShadow = base.receiveShadow = true;
      const own = [0, 1].map((k) => new THREE.MeshStandardMaterial({ color: k ? '#2c6d8f' : '#cdb98e', roughness: k ? 0.3 : 0.75 }));
      const dry = new THREE.Mesh(top, own[0]), wet = new THREE.Mesh(top, own[1]);
      dry.position.y = THICK / 2 + 0.002; wet.position.y = THICK / 2 + 0.006;
      const water = { value: c.st === 'dry' ? 0 : 1 };
      soak(own[1], water); wet.visible = c.st !== 'dry'; wet.renderOrder = 1;
      dry.receiveShadow = wet.receiveShadow = true;
      group.add(base, dry, wet); spin.add(group);
      spin.position.copy(cellPos(i)); spin.rotation.y = yaw;
      root.add(spin);
      const T = { spin, group, own, wet, water, st: c.st, tile: c.tile, busy: false };
      group.position.y = c.st === 'dry' ? DRY : WET;
      if (c.st === 'gone') spin.visible = false;
      else faces(c.tile).then((pair) => { // (its picture, as soon as it's there)
        if (!T.spin.parent) return;
        pair.forEach((cv, k) => { const x = new THREE.CanvasTexture(cv); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; own[k].map = x; own[k].color.set('#ffffff'); own[k].needsUpdate = true; });
        world.wake(0.3);
      });
      return T;
    });
    pawns = g.pos.map((cell, seat) => {
      const role = R.ROLES[g.roles[seat]], o = pawn(role.color);
      if (role.ring) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.178, 0.215, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: role.ring }));
        ring.position.y = 0.012;
        o.add(ring);
      }
      o.scale.setScalar(1.05);
      root.add(o);
      return { o, at: cell, busy: false };
    });
    R.KINDS.forEach((kind, i) => {
      const at = V(stands[i][0] * PITCH, 0, stands[i][1] * PITCH);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.66, 0.42, 9), new THREE.MeshStandardMaterial({ color: '#8b8272', roughness: 0.95, flatShading: true }));
      plinth.position.copy(at); plinth.rotation.y = i; plinth.castShadow = plinth.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: window.TILES.TREASURES[kind].color, roughness: 0.4, metalness: 0.3 }));
      rim.position.set(at.x, 0.215, at.z);
      plinth.userData.corner = rim.userData.corner = i;
      root.add(plinth, rim);
      if (g.claimed[kind] !== null) return;
      const o = treasure(kind);
      o.position.set(at.x, 0.21, at.z);
      o.userData.corner = i; o.userData.kind = kind;
      root.add(o);
      relics[kind] = { o, i, turn: yaw, busy: false };
    });
    treasuresIn.then(() => world.wake(0.5));
    coast();
    seatPawns(true);
    world.wake(1);
  }

  // pawns sharing a tile stand side by side, clear of the name and the sign
  function spots(cell, n) {
    const c = cellPos(cell), at = [[[0, 0]], [[-0.24, 0], [0.24, 0]], [[-0.3, 0.05], [0, -0.16], [0.3, 0.05]], [[-0.27, 0.12], [0.27, 0.12], [-0.27, -0.2], [0.27, -0.2]]][n - 1];
    return at.map(([x, z]) => { const cs = Math.cos(yaw), sn = Math.sin(yaw); return V(c.x + x * cs + z * sn, 0, c.z - x * sn + z * cs); });
  }
  function seatPawns(now) {
    const by = new Map();
    pawns.forEach((p, i) => { if (p.at >= 0) by.set(p.at, (by.get(p.at) || []).concat(i)); });
    for (const [cell, who] of by) spots(cell, who.length).forEach((to, k) => {
      const p = pawns[who[k]];
      if (p.busy) return;
      const from = p.o.position.clone();
      if (now || from.distanceTo(V(to.x, from.y, to.z)) < 0.01) { p.o.position.set(to.x, height(cell), to.z); return; }
      run(260, (a) => { if (!p.busy) { p.o.position.x = from.x + (to.x - from.x) * ease(a); p.o.position.z = from.z + (to.z - from.z) * ease(a); } });
    });
  }

  // ---- tiles ------------------------------------------------------------------------------------
  async function soaked(cell, to) {
    const T = tiles[cell], w0 = T.water.value, w1 = to === 'dry' ? 0 : 1, y0 = T.group.position.y, y1 = to === 'dry' ? DRY : WET;
    T.busy = true; T.wet.visible = true;
    splash(cell, 10, 0.5);
    await run(1100, (a) => { T.water.value = w0 + (w1 - w0) * a; T.group.position.y = y0 + (y1 - y0) * ease(a); });
    T.wet.visible = to !== 'dry'; T.st = to; T.busy = false;
  }
  const flood = (cell) => { sfx.play('ship'); return soaked(cell, 'flood'); };
  const shore = (cells) => { sfx.play('build'); return Promise.all(cells.map((c) => soaked(c, 'dry'))); };
  async function sink(cell) {
    const T = tiles[cell], g = T.group;
    T.busy = true;
    sfx.play('slam');
    splash(cell, 14, 1.2);
    let bubbled = 0;
    await run(1900, (a) => {
      const k = Math.pow(a, 1.7);
      g.position.y = WET - k * 1.5; g.rotation.x = k * 0.55; g.rotation.z = Math.sin(a * 9) * 0.05 + k * 0.4;
      if (a * 14 > bubbled) { bubbled++; const c = cellPos(cell); puff(V(c.x + (Math.random() - 0.5), 0, c.z + (Math.random() - 0.5)), { color: '#e8f8ff', vy: 0.25, life: 1, from: 0.05, to: 0.22, alpha: 0.7 }); }
      for (const p of pawns) if (p.at === cell && !p.busy) p.o.position.y = Math.max(-0.22, g.position.y + THICK / 2);
    });
    T.st = 'gone'; T.spin.visible = false;
    g.position.y = -0.38; // (whoever was on it is in the water there)
    coast();
  }

  // ---- adventurers ----------------------------------------------------------------------------------
  async function walk(seat, cell, how) {
    const p = pawns[seat];
    p.busy = true;
    const from = p.o.position.clone();
    p.at = cell;
    const n = pawns.filter((q) => q.at === cell), to = spots(cell, n.length)[n.indexOf(p)];
    to.y = height(cell);
    const d = Math.hypot(to.x - from.x, to.z - from.z), face = Math.atan2(to.x - from.x, to.z - from.z);
    const go = (ms, y) => run(ms, (a) => { const k = ease(a); p.o.position.set(from.x + (to.x - from.x) * k, y(a, k), from.z + (to.z - from.z) * k); p.o.rotation.y = face * Math.min(1, a * 5); });
    if (how === 'fly') {
      sfx.play('whoosh');
      await go(900 + d * 90, (a, k) => from.y + (to.y - from.y) * k + Math.sin(a * Math.PI) * (0.9 + d * 0.12));
    } else if (how === 'dive' || how === 'swim') {
      sfx.play('ship');
      let last = 0;
      await go(800 + d * 260, (a, k) => {
        if (a - last > 0.07) { last = a; puff(V(p.o.position.x, 0, p.o.position.z), { color: '#e8f8ff', vy: 0.12, life: 0.8, from: 0.06, to: 0.24, alpha: 0.6 }); }
        return a < 0.12 || a > 0.88 ? from.y + (to.y - from.y) * k + Math.sin(Math.min(a, 1 - a) / 0.12 * Math.PI) * 0.25 : -0.38;
      });
    } else {
      const hops = Math.max(1, Math.round(d / PITCH));
      let n1 = 0;
      await go(380 + d * 190, (a, k) => { const h = a * hops * 2; if (Math.floor(h) > n1) { n1 = Math.floor(h); sfx.play('tap'); } return from.y + (to.y - from.y) * k + Math.abs(Math.sin(h * Math.PI)) * 0.2; });
    }
    p.busy = false; p.o.rotation.y = 0;
    seatPawns();
  }

  // the helicopter comes in, takes some of them, and sets them down (or flies off with them)
  async function lift(seats, cell, away) {
    const a0 = cellPos(pawns[seats[0]].at), b0 = away ? V(a0.x + 3, 9, a0.z - 9) : cellPos(cell), sky = V(a0.x - 7, 5, a0.z - 5);
    copter = helicopter(); root.add(copter); copter.scale.setScalar(1.25);
    sfx.play('whoosh');
    const gust = (p) => { for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28; puff(V(p.x + Math.cos(a) * 0.5, 0.05, p.z + Math.sin(a) * 0.5), { color: '#e8f8ff', vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, vy: 0.05, life: 0.6, from: 0.05, to: 0.2, alpha: 0.35 }); } };
    const fly = (from, to, ms, high, carry) => run(ms, (t) => {
      const k = ease(t), p = from.clone().lerp(to, k);
      p.y += Math.sin(t * Math.PI) * high;
      copter.position.copy(p);
      copter.rotation.set(Math.sin(t * Math.PI) * 0.22, Math.atan2(to.x - from.x, to.z - from.z), 0);
      if (carry) seats.forEach((s, i) => { pawns[s].o.position.set(p.x + (i - (seats.length - 1) / 2) * 0.2, p.y - 0.62, p.z); });
      if (p.y < 1.6) gust(p);
    });
    const over = a0.clone().setY(0.95), there = b0.clone().setY(away ? b0.y : 0.95);
    await fly(sky, over, 1300, 0.4);
    for (const s of seats) pawns[s].busy = true;
    const was = seats.map((s) => pawns[s].o.position.clone());
    await run(320, (t) => seats.forEach((s, i) => pawns[s].o.position.lerpVectors(was[i], V(a0.x + (i - (seats.length - 1) / 2) * 0.2, 0.33, a0.z), ease(t))));
    sfx.play('whoosh');
    await fly(over, there, away ? 3200 : 1700, away ? 0 : 1.5, true);
    if (!away) {
      for (const s of seats) { pawns[s].at = cell; pawns[s].busy = false; pawns[s].o.rotation.y = 0; }
      seatPawns();
      await fly(there, V(b0.x + 7, 6, b0.z - 5), 1000, 0);
    }
    root.remove(copter); copter = null;
  }

  // ---- treasures: it rises, turns in the light, and goes to whoever claimed it -----------------------
  async function claim(kind, to) {
    const r = relics[kind];
    if (!r) return;
    r.busy = true;
    const from = r.o.position.clone(), mid = V(0, 2.6, 0), y0 = r.o.rotation.y, color = window.TILES.TREASURES[kind].color;
    sfx.play('award');
    await run(1500, (a) => {
      const k = ease(a);
      r.o.position.lerpVectors(from, mid, k); r.o.position.y += Math.sin(a * Math.PI) * 0.5; r.o.rotation.y = y0 + k * Math.PI * 2; r.o.scale.setScalar(1 + k * 0.9);
      puff(r.o.position.clone().add(V((Math.random() - 0.5) * 0.8, Math.random() * 0.8, (Math.random() - 0.5) * 0.8)), { color, life: 0.9, from: 0.03, to: 0.1, vy: 0.1, alpha: 0.8 });
    });
    await run(1300, (a) => { r.o.rotation.y = y0 + a * Math.PI * 2; });
    await run(750, (a) => { const k = a * a; r.o.position.lerpVectors(mid, V(to[0] * 7, 1, to[1] * 7), k); r.o.scale.setScalar(1.9 - k * 1.5); });
    root.remove(r.o); delete relics[kind];
  }

  // the whole island goes under
  async function drown() {
    const list = tiles.map((T, i) => i).filter((i) => tiles[i].st !== 'gone').sort(() => Math.random() - 0.5);
    await Promise.all(list.map((c, i) => new Promise((ok) => setTimeout(() => sink(c).then(ok), (i * 110) / fast))));
  }

  // ---- where something can go --------------------------------------------------------------------------
  // list: [{ cell, color, on, frame, badge }] (frame: false for a badge alone)
  function glow(list) {
    for (const m of shown) { root.remove(m); m.material.dispose(); }
    shown.length = 0; badges.clear();
    for (const { cell, on, badge } of list) if (badge) {
      const m = new THREE.Mesh(coin, new THREE.MeshBasicMaterial({ map: stampMap, color: '#ffffff', transparent: true, depthWrite: false }));
      badges.set(cell, badgeAt(cell));
      m.position.copy(badges.get(cell)); m.rotation.y = yaw; m.userData = { badge: true, on }; m.renderOrder = 4;
      root.add(m); shown.push(m);
    }
    for (const { cell, color, on, frame: framed = true } of list) {
      if (!framed) continue;
      const m = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: color === window.RULES.ROLES.messenger.color ? (on ? '#ff9f2e' : '#ffd23f') : on ? '#ffffff' : color, transparent: true, depthWrite: false }));
      m.position.copy(cellPos(cell)); m.position.y = TOP.dry + 0.03; m.userData.on = on;
      if (on) m.scale.set(1.03, 1, 1.03);
      root.add(m); shown.push(m);
    }
    world.wake(0.3);
  }
  // see-through pawns where they would stand: [{ seat, cell }]
  const ghostly = [];
  function ghosts(list) {
    for (const o of ghostly) root.remove(o);
    ghostly.length = 0;
    for (const { seat, cell, pull = [0, 0] } of list) {
      if (!pawns[seat]) continue;
      const o = pawns[seat].o.clone();
      o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.62; m.castShadow = false; } });
      const c = cellPos(cell); o.position.set(c.x + pull[0] * 0.4, height(cell) + 0.12, c.z + pull[1] * 0.4);
      root.add(o); ghostly.push(o);
    }
  }

  // tiles turn by quarters so their names read right for whoever is "down" (angle: radians)
  function faceAngle(angle) {
    const q = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(Math.atan2(Math.sin(q - yaw), Math.cos(q - yaw))) < 0.01) return;
    const from = yaw, by = Math.atan2(Math.sin(q - yaw), Math.cos(q - yaw));
    yaw = q;
    for (const k of Object.keys(relics)) relics[k].turn = q;
    run(520, (a) => { for (const T of tiles) T.spin.rotation.y = from + by * ease(a); });
    seatPawns();
    for (const m of shown) if (m.userData.badge) { root.remove(m); }
    badges.clear(); // (drawn again for the new side, see main.js)
  }

  const ray = new THREE.Raycaster(), sea = new THREE.Plane(V(0, 1, 0), -0.1);
  // what's under a spot on the screen: { cell (or -1), badge (its badge?), who (a pawn, or -1) }
  function pick(px, py) {
    const r = world.canvas.getBoundingClientRect(), hit = V(0, 0, 0);
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), world.camera);
    const none = { cell: -1, badge: false, who: -1 };
    if (!ray.ray.intersectPlane(sea, hit)) return none;
    hit.divideScalar(k);
    const who = pawns.findIndex((p) => p.at >= 0 && ray.ray.distanceToPoint(p.o.position.clone().setY(p.o.position.y + 0.24).multiplyScalar(k)) < 0.27 * k);
    for (const [cell, at] of badges) if (Math.hypot(at.x - hit.x, at.z - hit.z) < 0.36) return { cell, badge: true, who: -1 };
    return { badge: false, who, cell: land.cells.findIndex((_, i) => { const c = cellPos(i); return Math.abs(c.x - hit.x) < PITCH / 2 && Math.abs(c.z - hit.z) < PITCH / 2; }) };
  }

  // the board exactly as a game says, for anything an animation was cut short on
  function sync(g) {
    g.cells.forEach((c, i) => { const T = tiles[i]; if (T.busy || T.st === c.st) return; T.st = c.st; T.group.rotation.set(0, 0, 0); T.water.value = c.st === 'dry' ? 0 : 1; T.wet.visible = c.st !== 'dry'; T.spin.visible = c.st !== 'gone'; coast(); });
    g.pos.forEach((c, s) => { pawns[s].at = c; });
    seatPawns(true);
  }

  return { build, sync, flood, shore, sink, walk, lift, claim, drown, glow, ghosts, faceAngle, pick, fit, hexPos: (cell) => cellPos(cell).multiplyScalar(k), get ready() { return tiles.length > 0; } };
}
