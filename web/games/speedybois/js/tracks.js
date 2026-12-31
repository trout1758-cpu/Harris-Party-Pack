// Speedy Bois — the tracks. Each one is a loop on a grid of tiles, dug out of solid ground.
// Everyone runs along `path`; how far along it you are decides who's in front.
// To add a track: copy one below, and run the tests (CPU runners have to finish laps of it).
(function (root) {
  'use strict';
  const SB = root.SB = root.SB || {}, T = SB.T;

  class Track {
    constructor(id, name, theme, w, h) {
      Object.assign(this, { id, name, theme, w, h, cells: new Uint8Array(w * h).fill(T.SOLID), spikes: [], boosts: [], springs: [], gates: [], crates: [], hints: [], decor: [], path: [] });
    }
    at(x, y) { if (x < 0 || x >= this.w || y >= this.h) return T.SOLID; return y < 0 ? T.AIR : this.cells[y * this.w + x]; }
    // is this side (-1 left, 1 right) of a tile a wall to jump off? Only walls three tiles tall or more. The picture marks the same ones white.
    grips(x, y, d) {
      const face = (j) => { const q = this.at(x, j); return (q === T.SOLID || q === T.HOOK) && this.at(x + d, j) === T.AIR; };
      if (y < 0 || !face(y)) return false;
      let n = 1; for (let j = y - 1; n < 3 && j >= 0 && face(j); j--) n++; for (let j = y + 1; n < 3 && face(j); j++) n++;
      return n >= 3;
    }
    fill(x, y, w, h, t = T.SOLID) { for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.cells[j * this.w + i] = t; return this; }
    dig(x, y, w, h) { return this.fill(x, y, w, h, T.AIR); }
    ledge(x, y, w) { return this.fill(x, y, w, 1, T.LEDGE); }
    // a ramp that climbs n tiles from the floor at y, going right (1) or left (-1)
    ramp(x, y, n, dir) {
      for (let i = 0; i < n; i++) { const c = dir > 0 ? x + i : x + n - 1 - i; this.fill(c, y - 1 - i, 1, 1, dir > 0 ? T.UP : T.DOWN); if (i) this.fill(c, y - i, 1, i); }
      return this;
    }
    // the same, half as steep: 2n tiles long
    slope(x, y, n, dir) {
      for (let i = 0; i < 2 * n; i++) {
        const c = dir > 0 ? x + i : x + 2 * n - 1 - i, up = i >> 1;
        this.fill(c, y - 1 - up, 1, 1, dir > 0 ? (i % 2 ? T.UP2 : T.UP1) : (i % 2 ? T.DN1 : T.DN2));
        if (up) this.fill(c, y - up, 1, up);
      }
      return this;
    }
    // a wall from the ceiling with just enough room to slide under
    tunnel(x, y, w, top) { this.fill(x, top, w, y - 1 - top); return this.hint('slide', x - 2.2, y - 3, w + 4.4, 4); }
    // a ceiling the grapple holds on to; from: where a runner jumps for it
    hook(x, y, w, thick = 1) { if (thick > 1) this.fill(x, y - thick + 1, w, thick - 1); return this.fill(x, y, w, 1, T.HOOK); }
    spike(x, y, w) { this.spikes.push({ x, y: y - 1, w }); return this; }
    boost(x, y, dir, w = 3) { this.boosts.push({ x, y: y - 1, w, dir }); return this; }
    spring(x, y, v, vx) { this.springs.push({ x, y: y - 1, w: 2, v, vx }); return this; }
    gate(x, y, w, h, pad, secs = 5) { this.fill(x, y, w, h, T.GATE); this.gates.push({ x, y, w, h, pad: { x: pad.x, y: pad.y - 0.5, w: 1.4, h: 0.5 }, secs }); return this; }
    crate(...at) { for (const [x, y] of at) this.crates.push({ x, y }); return this; }
    hint(act, x, y, w, h) { this.hints.push({ act, x, y, w, h }); return this; }
    put(kind, x, y, s = 1) { this.decor.push({ kind, x, y, s }); return this; }
    route(dir, ...pts) {
      this.path = pts.map(([x, y]) => ({ x, y }));
      let s = 0;
      this.path.forEach((p, i) => { const q = this.path[(i + 1) % this.path.length]; p.s = s; p.len = Math.hypot(q.x - p.x, q.y - p.y); s += p.len; });
      this.length = s;
      this.start = { x: this.path[0].x, y: this.path[0].y, dir };
      return this;
    }
    // how far along the loop the nearest point is; `was` keeps it from jumping to another floor
    near(x, y, was) {
      let best = 0, bd = Infinity;
      const L = this.length;
      for (let i = 0; i < this.path.length; i++) {
        const p = this.path[i], q = this.path[(i + 1) % this.path.length];
        const k = SB.clamp(((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / (p.len * p.len || 1), 0, 1);
        const s = p.s + k * p.len;
        if (was !== null && was !== undefined) { let d = Math.abs(s - was) % L; d = Math.min(d, L - d); if (d > 16) continue; }
        const d = Math.hypot(p.x + (q.x - p.x) * k - x, p.y + (q.y - p.y) * k - y);
        if (d < bd) { bd = d; best = s; }
      }
      if (bd === Infinity) return was;
      return best % L;
    }
    point(s) {
      const L = this.length;
      s = ((s % L) + L) % L;
      for (let i = this.path.length - 1; i >= 0; i--) if (this.path[i].s <= s) { const p = this.path[i], q = this.path[(i + 1) % this.path.length], k = (s - p.s) / (p.len || 1); return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; }
      return this.path[0];
    }
  }

  const MAKE = {
    // ---- the rooftops at sunset, and the alley under them ---------------------------------------
    rooftops() {
      const t = new Track('rooftops', 'Gargoyle Heights', 'city', 126, 50);
      t.dig(3, 31, 120, 12);                       // the alley: to the right
      t.fill(28, 41, 2, 2).fill(34, 40, 2, 3);
      t.tunnel(42, 43, 9, 31);
      t.crate([55, 41.5], [57, 40.5], [59, 41.5]);
      t.dig(64, 43, 18, 3).ramp(79, 46, 3, 1).spike(69, 46, 6);
      t.hook(66, 35, 14, 5).hint('hook', 61, 36, 3.5, 8);
      t.slope(88, 43, 3, 1).fill(94, 40, 5, 3).slope(99, 43, 3, -1);
      t.boost(95, 40, 1).spike(107, 43, 2);
      t.dig(112, 8, 11, 35);                       // up the air shaft
      t.spring(116, 43, 27.5).ledge(114, 33, 6).spring(116, 33, 27.5);
      t.dig(3, 0, 120, 23);                        // over the rooftops: to the left
      t.fill(114, 23, 9, 1, T.AIR);
      t.boost(103, 23, -1).fill(94, 21, 2, 2).spike(89, 23, 3);
      t.ramp(80, 23, 4, -1).fill(70, 19, 10, 4);
      t.crate([77, 17.5], [74, 17.5]);
      t.dig(52, 23, 18, 3).ramp(52, 26, 3, -1).spike(59, 26, 6);
      t.hook(54, 11, 14).hint('hook', 70, 11, 3.5, 9);
      t.crate([48, 21.5]);
      t.fill(43, 21, 3, 2).fill(28, 18, 13, 2);    // over the high deck, or under it if it's open
      t.gate(39, 20, 1, 3, { x: 31, y: 23 }).boost(32, 18, -1);
      t.spike(20, 23, 2);
      t.dig(3, 22, 10, 21).ledge(8, 29, 5).ledge(3, 35, 5);
      t.put('gargoyle', 88, 23).put('bins', 25, 43).put('tower', 107, 23).put('aerial', 72, 19, 0.8).put('hydrant', 85, 43).put('tower', 17, 23, 0.9).put('sign', 49.5, 23).put('bins', 104.5, 43, 0.9);
      return t.route(1, [18, 43], [64, 43], [80, 43], [88, 43], [94, 40], [99, 40], [105, 43], [117, 43], [117, 23], [84, 23], [80, 19], [70, 19], [52, 23], [44, 21], [40, 18], [28, 18], [25, 23], [8, 23], [8, 43]);
    },
    // ---- a villain's hideout: four floors ----------------------------------------------------------
    lair() {
      const t = new Track('lair', 'Doomsday Lair', 'lair', 104, 72);
      t.dig(3, 56, 98, 10);                        // bottom floor: right
      t.fill(34, 64, 3, 2).fill(42, 63, 3, 3).fill(50, 64, 3, 2).spike(46, 66, 3);
      t.tunnel(60, 66, 8, 56).crate([73, 64.5], [75, 64.5]).boost(27, 66, 1).spike(82, 66, 3);
      t.dig(91, 40, 10, 26).spring(95, 66, 34.7);
      t.dig(16, 40, 85, 10);                       // second floor: left
      t.boost(84, 50, -1).ramp(74, 50, 3, -1).fill(70, 47, 4, 3).crate([72, 45.5]);
      t.dig(50, 50, 20, 3).ramp(50, 53, 3, -1).spike(57, 53, 7);
      t.hook(51, 41, 17, 2).hint('hook', 70, 40, 3.2, 8);
      t.tunnel(36, 50, 7, 40).spike(29, 50, 2);
      t.dig(16, 24, 10, 26).spring(19, 50, 34.7);
      t.dig(16, 24, 85, 10);                       // third floor: right
      t.boost(31, 34, 1).slope(38, 34, 2, 1).fill(42, 32, 4, 2).slope(46, 34, 2, -1);
      t.crate([54, 32.5], [56, 31.5]).fill(60, 31, 14, 1).fill(56, 32, 2, 2);
      t.gate(62, 32, 1, 2, { x: 70, y: 34 }).spike(80, 34, 2).fill(85, 32, 2, 2);
      t.dig(91, 5, 10, 29).spring(95, 34, 34.7);
      t.dig(3, 5, 98, 13);                         // top floor: left
      t.boost(82, 18, -1).fill(76, 16, 2, 2).fill(70, 15, 2, 3).crate([66, 16.5], [64, 15.5]);
      t.dig(40, 18, 18, 3).ramp(40, 21, 3, -1).spike(46, 21, 7);
      t.hook(41, 9, 15, 3).hint('hook', 58, 8, 3.2, 10);
      t.tunnel(27, 18, 7, 5).spike(19, 18, 2);
      t.dig(3, 18, 9, 48).ledge(3, 30, 4).ledge(8, 40, 4).ledge(3, 50, 4);
      t.put('tank', 22, 66).put('tank', 87, 50, 0.9).put('console', 78, 66).put('rocket', 47, 50).put('console', 89, 34).put('tank', 28.5, 34, 0.8).put('console', 61, 18).put('rocket', 88, 18).put('tank', 37, 18, 0.85);
      return t.route(1, [18, 66], [96, 66], [96, 50], [77, 50], [74, 47], [70, 47], [50, 50], [20, 50], [20, 34], [38, 34], [42, 32], [46, 32], [50, 34], [55, 33], [60, 31], [74, 31], [78, 34], [96, 34], [96, 18], [58, 18], [40, 18], [7, 18], [7, 66]);
    },
    // ---- a museum after closing time ----------------------------------------------------------------
    museum() {
      const t = new Track('museum', 'Midnight Museum', 'museum', 140, 52);
      t.dig(3, 34, 134, 11);                       // through the galleries: right
      t.boost(26, 45, 1).tunnel(36, 45, 6, 34).fill(47, 43, 2, 2).tunnel(54, 45, 6, 34);
      t.crate([65, 43.500], [67, 42.500], [69, 43.500]);
      t.ramp(74, 45, 4, 1).fill(78, 41, 6, 4);
      t.dig(84, 45, 18, 2).ramp(100, 47, 2, 1).spike(89, 47, 7);
      t.hook(84, 35, 16, 2).hint('hook', 80.5, 34, 3.4, 8);
      t.boost(106, 45, 1).fill(114, 43, 2, 2).spike(118, 45, 2);
      t.dig(126, 10, 11, 35).spring(130, 45, 28.3).ledge(128, 35, 6).spring(130, 35, 28.3);
      t.dig(3, 0, 134, 25);                        // out on the roof: left
      t.slope(110, 25, 3, -1).fill(104, 22, 6, 3).slope(98, 25, 3, 1).boost(105, 22, -1);
      t.crate([94, 23.500], [92, 23.500]).spike(87, 25, 2);
      t.dig(62, 25, 20, 4).ramp(62, 29, 4, -1).spike(69, 29, 7);
      t.hook(64, 14, 16).hint('hook', 82, 13, 3.4, 13);
      t.fill(54, 23, 3, 2).fill(40, 20, 12, 2);
      t.gate(50, 22, 1, 3, { x: 43, y: 25 }).boost(42, 20, -1).crate([46, 18.500]);
      t.ramp(30, 25, 3, -1).fill(24, 22, 6, 3).ramp(21, 25, 3, 1).spike(16, 25, 2);
      t.dig(3, 24, 10, 21).ledge(3, 31, 5).ledge(8, 38, 5);
      t.put('chopper', 119, 25).put('lamp', 107, 22).put('knight', 51, 45).put('gem', 72, 45).put('lamp', 26, 22).put('lamp', 90, 25).put('bust', 104, 45).put('lamp', 60, 25).put('dino', 22, 45);
      return t.route(1, [18, 45], [74, 45], [78, 41], [84, 41], [102, 45], [131, 45], [131, 25], [116, 25], [110, 22], [104, 22], [98, 25], [82, 25], [62, 25], [56, 23], [51, 20], [40, 20], [37, 25], [33, 25], [30, 22], [24, 22], [21, 25], [8, 25], [8, 45]);
    },
  };
  const made = {};
  SB.TRACKS = Object.keys(MAKE);
  SB.TRACK_NAMES = { rooftops: 'Gargoyle Heights', lair: 'Doomsday Lair', museum: 'Midnight Museum' };
  SB.track = (id) => (made[id] = made[id] || MAKE[id]());
})(typeof window !== 'undefined' ? window : globalThis);
