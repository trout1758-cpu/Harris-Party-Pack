// Speedy Bois — the picture: scenery behind, the track in ready-drawn squares, items, runners,
// the closing frame. Canvas 2D; everything about the race comes from world.js.
(function () {
  'use strict';
  const { T, C, RAMP } = SB, INK = LOOK.INK;
  const THEMES = {
    city: { sky: ['#2b1036', '#b5322f', '#f39a45'], ground: '#34304a', deep: '#211e33', top: '#a9a3bd', topDark: '#6d6787', ledge: '#c98a3c', cave: '#4b2d3a', cave2: '#5a3743', hook: '#f2b630', gate: '#cf2430', floor: '#1a1428' },
    lair: { sky: ['#0a2530', '#12545c', '#1f8a7d'], ground: '#30364f', deep: '#1c2034', top: '#bcc6da', topDark: '#737d99', ledge: '#e8632a', cave: '#143c46', cave2: '#1a4b54', hook: '#f2b630', gate: '#cf2430', floor: '#0c2028' },
    museum: { sky: ['#0b1036', '#25387f', '#6f8fd0'], ground: '#6c6480', deep: '#4a4460', top: '#ece1c8', topDark: '#b3a588', ledge: '#c98a3c', cave: '#4a1f30', cave2: '#5b293b', hook: '#f2b630', gate: '#1fa3a8', floor: '#121a40' },
  };
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const CH = 8; // tiles per ready-drawn square

  class Renderer {
    constructor(canvas) {
      this.cv = canvas; this.g = canvas.getContext('2d', { alpha: false });
      this.chunks = new Map(); this.bits = []; this.shake = 0; this.seen = new Map(); this.flash = 0; this.pops = [];
      this.zoom = 1;
    }
    size() {
      const w = Math.min(1920, Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2))), h = Math.round(w * innerHeight / innerWidth);
      if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.chunks.clear(); this.sky = null; }
      this.px = Math.ceil(w / C.VIEW * 2) / 2;
    }
    use(track) { if (this.track === track) return; this.track = track; this.th = THEMES[track.theme]; this.chunks.clear(); this.sky = null; this.bits.length = 0; }

    // ---- scenery ---------------------------------------------------------------------------------
    makeSky() {
      const { width: W, height: H } = this.cv, th = this.th, kind = this.track.theme;
      const layer = (h, f) => { const c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round'; f(g, W, h); return c; };
      const u = H / 100, disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      const beam = (g, x, y, a, len, wide, c) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, 0, 0, -len); q.addColorStop(0, c + '70'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.beginPath(); g.moveTo(-u * 0.6, 0); g.lineTo(-wide, -len); g.lineTo(wide, -len); g.lineTo(u * 0.6, 0); g.fill(); g.restore(); };
      // a stepped tower with a spire: x is its middle, h how tall, lit: how many windows are on
      const tower = (g, x, base, w, h, seed, wall, glow, lit) => {
        g.fillStyle = wall;
        for (const [k, q] of [[1, 0.62], [0.74, 0.82], [0.48, 0.94], [0.2, 1]]) g.fillRect(x - w * k / 2, base - h * q, w * k, h * q);
        if (hash(seed, 1) < 0.6) { g.beginPath(); g.moveTo(x - w * 0.07, base - h); g.lineTo(x, base - h * 1.22); g.lineTo(x + w * 0.07, base - h); g.fill(); }
        g.fillStyle = glow; const n = Math.max(3, Math.round(w / (2 * u)));
        for (let r = 0; r < h * 0.9 / (2.6 * u); r++) for (let i = 0; i < n; i++) { const y = base - r * 2.6 * u - 2.4 * u, k = (base - y) / h, half = k < 0.6 ? 0.46 : k < 0.8 ? 0.33 : 0.2, wx = (i + 0.5) / n - 0.5; if (Math.abs(wx) < half && hash(seed * 31 + i, r) < lit) g.fillRect(x + wx * w - 0.3 * u, y, 0.6 * u, 1.2 * u); }
      };
      const sky = layer(H, (g) => {
        const q = g.createLinearGradient(0, 0, 0, H); th.sky.forEach((c, i) => q.addColorStop([0, 0.5, 0.95][i], c)); g.fillStyle = q; g.fillRect(0, 0, W, H);
        if (kind === 'lair') { // the war room's big map, on a wall of steel panels
          g.strokeStyle = '#06161d66'; g.lineWidth = 0.4 * u;
          for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * W / 11, 0); g.lineTo(i * W / 11, H); g.stroke(); }
          for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(0, i * 22 * u); g.lineTo(W, i * 22 * u); g.stroke(); }
          const x = W * 0.29, y = 10 * u, w = W * 0.42, h = 40 * u;
          g.fillStyle = '#06161d'; g.fillRect(x - 1.5 * u, y - 1.5 * u, w + 3 * u, h + 3 * u); g.fillStyle = '#0d3a3c'; g.fillRect(x, y, w, h);
          g.fillStyle = '#2fae8f'; for (const [a, b, c, d, r] of [[0.17, 0.3, 0.1, 0.17, 0.3], [0.27, 0.68, 0.05, 0.2, -0.3], [0.52, 0.26, 0.07, 0.11, 0], [0.54, 0.6, 0.06, 0.19, 0.1], [0.74, 0.32, 0.16, 0.18, 0.1], [0.85, 0.74, 0.06, 0.08, 0]]) { g.beginPath(); g.ellipse(x + a * w, y + b * h, c * w, d * h, r, 0, 7); g.fill(); }
          g.strokeStyle = '#7dffd23a'; g.lineWidth = 0.25 * u;
          for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(x + i * w / 10, y); g.lineTo(x + i * w / 10, y + h); g.stroke(); }
          for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x, y + i * h / 6); g.lineTo(x + w, y + i * h / 6); g.stroke(); }
          g.strokeStyle = '#ff5a4e'; g.lineWidth = 0.6 * u; for (const [a, b] of [[0.2, 0.36], [0.54, 0.3], [0.78, 0.4]]) { const cx = x + a * w, cy = y + b * h; g.beginPath(); g.arc(cx, cy, 2.4 * u, 0, 7); g.moveTo(cx - 4 * u, cy); g.lineTo(cx + 4 * u, cy); g.moveTo(cx, cy - 4 * u); g.lineTo(cx, cy + 4 * u); g.stroke(); }
          return;
        }
        const city = kind === 'city', mx = W * (city ? 0.74 : 0.24), my = (city ? 30 : 24) * u, mr = (city ? 17 : 10) * u, mc = city ? '#ffd98a' : '#eef3ff';
        disc(g, mx, my, mr * 1.5, mc + '18'); disc(g, mx, my, mr * 1.22, mc + '26'); disc(g, mx, my, mr, mc);
        for (const [x, y, r] of [[-0.35, -0.2, 0.2], [0.3, 0.3, 0.26], [0.2, -0.45, 0.13], [-0.3, 0.45, 0.12]]) disc(g, mx + x * mr, my + y * mr, r * mr, city ? '#f3b95f55' : '#a9b9e855');
        if (!city) for (let i = 0; i < 90; i++) disc(g, hash(i, 1) * W, hash(i, 2) * H * 0.6, (0.1 + hash(i, 9) * 0.2) * u, `rgba(255,255,255,${0.2 + hash(i, 3) * 0.7})`);
        // long flat clouds across the moon
        g.fillStyle = city ? '#3d1238c0' : '#141f56c0';
        for (const [x, y, w] of [[0.72, 36, 30], [0.86, 41, 26], [0.2, 19, 34], [0.3, 27, 22], [0.5, 12, 26], [0.05, 38, 22]]) { g.beginPath(); g.roundRect(W * x - w * u, y * u, w * 2 * u, 1.7 * u, u); g.roundRect(W * x - w * 0.55 * u, (y - 1.5) * u, w * 1.2 * u, 1.8 * u, u); g.fill(); }
        beam(g, W * 0.12, H * 0.85, 0.32, 105 * u, 9 * u, '#ffe9b0'); beam(g, W * 0.55, H * 0.85, -0.28, 105 * u, 8 * u, '#ffe9b0');
        if (city) { const x = W * 0.36, y = 21 * u; g.fillStyle = '#1b0d26'; g.beginPath(); g.ellipse(x, y, 13 * u, 3.6 * u, 0, 0, 7); g.moveTo(x - 9 * u, y); g.lineTo(x - 15 * u, y - 4 * u); g.lineTo(x - 13 * u, y); g.lineTo(x - 15 * u, y + 4 * u); g.fill(); g.fillRect(x - 3 * u, y + 3 * u, 7 * u, 1.8 * u); disc(g, x + 11 * u, y, 0.5 * u, '#ff5a4e'); }
      });
      // two strips that repeat sideways and slide slower than the track
      const far = layer(Math.round(66 * u), (g, w, h) => {
        if (kind === 'lair') { // rockets and glowing vats
          for (let i = 0; i < 5; i++) {
            const x = (i + 0.5) * w / 5; g.fillStyle = '#0c323c';
            if (i % 2) { g.beginPath(); g.moveTo(x - 6 * u, h); g.lineTo(x - 6 * u, 24 * u); g.quadraticCurveTo(x - 5 * u, 10 * u, x, 3 * u); g.quadraticCurveTo(x + 5 * u, 10 * u, x + 6 * u, 24 * u); g.lineTo(x + 6 * u, h); g.fill(); g.fillStyle = '#cf243055'; g.fillRect(x - 6 * u, 27 * u, 12 * u, 3 * u); }
            else { g.beginPath(); g.roundRect(x - 10 * u, 20 * u, 20 * u, h, [10 * u, 10 * u, 0, 0]); g.fill(); g.fillStyle = '#3ff0b455'; for (let k = 0; k < 4; k++) g.fillRect(x - 6 * u, (32 + k * 6) * u, 12 * u, 1.6 * u); }
          }
          return;
        }
        const city = kind === 'city';
        for (let i = 0; i < 13; i++) tower(g, (i + 0.5) * w / 13, h, w / 13 * (0.75 + hash(i, 4) * 0.35), (24 + hash(i, 5) * 32) * u, i + 5, city ? '#4a1838' : '#1b2a66', city ? '#ffc45e' : '#ffe08a', city ? 0.26 : 0.16);
      });
      const near = layer(Math.round(48 * u), (g, w, h) => {
        if (kind === 'lair') { // pipes
          g.fillStyle = '#0a2029'; for (const y of [8, 30]) g.fillRect(0, y * u, w, 5 * u);
          for (let i = 0; i < 9; i++) { const x = (i + 0.3) * w / 9; g.fillStyle = '#0a2029'; g.fillRect(x, 4 * u, 4 * u, 13 * u); g.fillRect(x + 5 * u, 13 * u, 3 * u, h); disc(g, x + 14 * u, 32.5 * u, 4 * u, '#0a2029'); disc(g, x + 14 * u, 32.5 * u, 1.5 * u, '#f2b63080'); }
          return;
        }
        if (kind === 'city') { // rooftops close by, with their water tanks
          for (let i = 0; i < 8; i++) {
            const x = i * w / 8, k = w / 8, top = (13 + hash(i, 8) * 16) * u; g.fillStyle = '#26122c'; g.fillRect(x, top, k + 1, h); g.fillRect(x - 0.6 * u, top, k + 1.2 * u, 2 * u);
            if (i % 3 === 1) { const c = x + k * 0.55; g.fillRect(c - 4 * u, top - 9 * u, 8 * u, 7 * u); g.beginPath(); g.moveTo(c - 5 * u, top - 9 * u); g.lineTo(c, top - 13 * u); g.lineTo(c + 5 * u, top - 9 * u); g.fill(); g.fillRect(c - 3.5 * u, top - 3 * u, u, 4 * u); g.fillRect(c + 2.5 * u, top - 3 * u, u, 4 * u); }
            g.fillStyle = '#f5a544'; for (let r = 0; r < 6; r++) for (let q = 0; q < 5; q++) if (hash(i * 9 + q, r + 40) < 0.2) g.fillRect(x + (q + 0.7) * k / 6, top + (5 + r * 5.5) * u, 1.6 * u, 2.6 * u);
          }
          return;
        }
        // the museum's own wings: domes and columns
        g.fillStyle = '#16205a'; g.fillRect(0, 27 * u, w, h);
        for (let i = 0; i < 2; i++) { const x = (0.25 + i * 0.5) * w; g.beginPath(); g.arc(x, 19 * u, 13 * u, Math.PI, 0); g.fill(); g.fillRect(x - 15 * u, 18 * u, 30 * u, 12 * u); g.fillRect(x - 0.7 * u, u, 1.4 * u, 7 * u); }
        g.fillStyle = '#263580'; g.fillRect(0, 27 * u, w, 2 * u); for (let i = 0; i < 30; i++) g.fillRect((i + 0.3) * w / 30, 31 * u, w / 75, h);
        g.fillStyle = '#ffd98a70'; for (let i = 0; i < 30; i++) if (hash(i, 77) < 0.3) g.fillRect((i + 0.82) * w / 30, 35 * u, w / 110, 9 * u);
      });
      this.sky = { sky, far, near };
    }
    backdrop(vx, vy) {
      if (!this.sky) this.makeSky();
      const { g, cv } = this, W = cv.width, H = cv.height, s = this.sky;
      g.drawImage(s.sky, 0, 0);
      const strip = (c, k, base) => { let x = -((vx * this.px * k) % W); if (x > 0) x -= W; const y = Math.round(H * base - vy * this.px * k * 0.55); for (; x < W; x += W) g.drawImage(c, Math.round(x), y); return y + c.height; };
      const th = this.track.h * this.px;
      strip(s.far, 0.18, 0.44); const b = strip(s.near, 0.36, 0.62 + 0.1 * (th > 0));
      if (b < H) { g.fillStyle = this.th.floor; g.fillRect(0, b, W, H - b); }
    }

    // is this patch of air indoors (dirt, base, lair) with a wall behind it?
    inside(x, y) { const t = this.track; if (t.theme === 'lair') return false; for (let j = y; j >= 0; j--) { const c = t.at(x, j); if (c === T.SOLID || c === T.HOOK) { if (y - j > 22) return false; return this.thick(x, j); } } return false; }
    thick(x, y) { let n = 0; for (let j = y; j >= y - 5; j--) if (this.track.at(x, j) === T.SOLID) n++; return n >= 4; }

    chunk(cx, cy) {
      const key = cx + ',' + cy;
      let c = this.chunks.get(key);
      if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
      const t = this.track, th = this.th, p = this.px, x0 = cx * CH, y0 = cy * CH;
      c = document.createElement('canvas'); c.width = c.height = Math.ceil(CH * p) + 1;
      const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round';
      g.scale(p, p); g.translate(-x0, -y0);
      const solid = (x, y) => { const q = t.at(x, y); return q === T.SOLID || q === T.HOOK; };
      const hard = (x, y) => solid(x, y) || !!RAMP[t.at(x, y)];
      const each = (f, m = 0) => { for (let y = y0 - m; y < y0 + CH + m; y++) for (let x = x0 - m; x < x0 + CH + m; x++) f(x, y, t.at(x, y)); };
      // the wall behind, indoors
      each((x, y, q) => {
        if (q === T.SOLID || q === T.HOOK || y < 0 || !this.inside(x, y)) return;
        g.fillStyle = th.cave; g.fillRect(x, y, 1.02, 1.02);
        if (t.theme === 'city') { // brick
          g.fillStyle = th.cave2; for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) if (hash(x * 2 + i, y * 2 + r) < 0.55) g.fillRect(x + i * 0.5 + (r ? 0.03 : -0.2), y + r * 0.5 + 0.05, 0.44, 0.4);
        } else { // panelled walls
          g.fillStyle = th.cave2; g.fillRect(x + (x % 3 === 0 ? 0.12 : 0), y, x % 3 === 0 ? 0.9 : 1.02, 1.02);
          if ((x + y) % 2) { g.fillStyle = '#00000018'; g.beginPath(); g.moveTo(x + 0.5, y + 0.15); g.lineTo(x + 0.75, y + 0.5); g.lineTo(x + 0.5, y + 0.85); g.lineTo(x + 0.25, y + 0.5); g.fill(); }
        }
      });
      const room = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = t.at(x + i, y + j); if (q === T.SOLID || q === T.HOOK || RAMP[q] || !this.inside(x + i, y + j)) return false; } return true; };
      each((x, y) => {
        if (t.theme === 'city' && x % 13 === 5 && y % 12 === 9 && room(x - 1, y - 1, 3, 5)) { // a lamp and the light under it
          const q = g.createLinearGradient(0, y, 0, y + 5); q.addColorStop(0, '#ffcf7a80'); q.addColorStop(1, '#ffcf7a00'); g.fillStyle = q; g.beginPath(); g.moveTo(x + 0.3, y + 0.3); g.lineTo(x - 1.6, y + 5); g.lineTo(x + 2.6, y + 5); g.lineTo(x + 0.7, y + 0.3); g.fill();
          g.fillStyle = INK; g.beginPath(); g.moveTo(x + 0.35, y - 0.35); g.lineTo(x + 0.65, y - 0.35); g.lineTo(x + 1.05, y + 0.25); g.lineTo(x - 0.05, y + 0.25); g.fill(); g.fillStyle = '#ffe9b0'; g.fillRect(x + 0.2, y + 0.25, 0.6, 0.16);
        }
        if (t.theme === 'museum' && x % 11 === 4 && y % 10 === 7 && room(x - 1, y - 1, 5, 4)) painting(g, x, y, hash(x, y));
      }, 5);
      // things standing about
      for (const d of t.decor) if (d.x > x0 - 4 && d.x < x0 + CH + 4 && d.y > y0 - 1 && d.y < y0 + CH + 7) { g.save(); g.translate(d.x, d.y); g.scale(d.s, d.s); PROPS[d.kind](g); g.restore(); }
      // solid ground, one shape with an outline round all of it
      const shape = (x, y, q) => { const r = RAMP[q]; if (r) { g.moveTo(x, y + 1); g.lineTo(x, y + 1 - r[0]); g.lineTo(x + 1, y + 1 - r[1]); g.lineTo(x + 1, y + 1); g.closePath(); } else if (q === T.SOLID || q === T.HOOK) g.rect(x, y, 1, 1); };
      g.beginPath(); each(shape, 1); g.strokeStyle = INK; g.lineWidth = 0.22; g.stroke(); g.fillStyle = th.ground; g.fill(); g.lineWidth = 0.02; g.strokeStyle = th.ground; g.stroke();
      const deeps = [];
      each((x, y, q) => {
        if (q !== T.SOLID && q !== T.HOOK) return;
        const r = hash(x, y), up = hard(x, y - 1), near = !up || !hard(x + 1, y) || !hard(x - 1, y) || !solid(x, y + 1);
        if (!near) { const deep = [1, 2, 3].every((k) => hard(x, y - k)) && solid(x, y + 1) && solid(x + 1, y) && solid(x - 1, y) && solid(x + 2, y) && solid(x - 2, y); if (deep) deeps.push([x, y]); }
        g.lineWidth = 0.05; g.strokeStyle = '#00000038';
        if (t.theme === 'city') { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y); g.moveTo(x, y + 0.5); g.lineTo(x + 1, y + 0.5); g.moveTo(x + 0.25, y); g.lineTo(x + 0.25, y + 0.5); g.moveTo(x + 0.75, y + 0.5); g.lineTo(x + 0.75, y + 1); g.stroke(); if (r < 0.12) { g.fillStyle = '#ffffff10'; g.fillRect(x + 0.25, y, 0.75, 0.5); } }
        else if (t.theme === 'museum') { g.beginPath(); if (y % 2 === 0) { g.moveTo(x, y); g.lineTo(x + 1, y); } if ((x + (y >> 1) * 2) % 4 === 0) { g.moveTo(x, y); g.lineTo(x, y + 1); } g.stroke(); if (r < 0.1) { g.strokeStyle = '#ffffff20'; g.beginPath(); g.moveTo(x, y + r * 8); g.quadraticCurveTo(x + 0.5, y + 0.2, x + 1, y + 0.8); g.stroke(); } }
        else { g.beginPath(); if (x % 3 === 0) { g.moveTo(x, y); g.lineTo(x, y + 1); } if (y % 3 === 0) { g.moveTo(x, y); g.lineTo(x + 1, y); } g.stroke(); if (x % 3 === 0 && y % 3 === 0) { g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(x + 0.25, y + 0.25, 0.07, 0, 7); g.fill(); } }
      });
      g.globalAlpha = 0.5; g.fillStyle = th.deep; g.globalCompositeOperation = 'source-over'; g.beginPath(); for (const [x, y] of deeps) g.rect(x, y, 1, 1); g.fill(); g.globalAlpha = 1;
      // windows in the thick of the buildings, some with somebody home
      if (t.theme === 'city') {
        const thick = (x, y) => [0, 1, 2, 3].every((k) => hard(x, y - k)) && solid(x, y) && solid(x, y + 1) && solid(x + 1, y) && solid(x - 1, y);
        each((x, y) => {
          if (x % 4 !== 1 || y % 4 !== 1 || !thick(x, y) || !thick(x + 1, y) || !thick(x, y + 1) || !thick(x + 1, y + 1)) return;
          g.fillStyle = INK; g.fillRect(x + 0.3, y + 0.05, 1.4, 1.8); g.fillStyle = hash(x, y + 7) < 0.3 ? '#f5a544' : '#2c2a48'; g.fillRect(x + 0.42, y + 0.17, 0.52, 1.56); g.fillRect(x + 1.06, y + 0.17, 0.52, 1.56);
        }, 2);
      }
      // the top: a stone or steel edge
      const topline = () => { g.beginPath(); each((x, y, q) => { const r = RAMP[q]; if (r) { g.moveTo(x - 0.01, y + 1 - r[0]); g.lineTo(x + 1.01, y + 1 - r[1]); } else if ((q === T.SOLID || q === T.HOOK) && !hard(x, y - 1)) { g.moveTo(x, y); g.lineTo(x + 1, y); } }, 1); };
      g.save(); g.beginPath(); each(shape, 1); g.clip();
      g.lineCap = 'butt';
      topline(); g.strokeStyle = th.topDark; g.lineWidth = 0.95; g.stroke(); g.strokeStyle = th.top; g.lineWidth = 0.66; g.stroke();
      each((x, y, q) => {
        if ((q !== T.SOLID && q !== T.HOOK) || hard(x, y - 1)) return;
        if (t.theme === 'lair') { if (x % 2) { g.fillStyle = INK; g.fillRect(x + 0.1, y + 0.14, 0.8, 0.08); } return; }
        g.fillStyle = th.topDark; for (const d of [0.08, 0.58]) g.fillRect(x + d, y + 0.46, 0.34, 0.24);
      });
      g.restore();
      // the edge again, over the trim
      g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 0.11; g.beginPath();
      each((x, y, q) => { const r = RAMP[q]; if (r) { g.moveTo(x, y + 1 - r[0]); g.lineTo(x + 1, y + 1 - r[1]); return; } if (q !== T.SOLID && q !== T.HOOK) return; if (!hard(x, y - 1)) { g.moveTo(x, y); g.lineTo(x + 1, y); } if (!hard(x, y + 1)) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); } if (!hard(x - 1, y)) { g.moveTo(x, y); g.lineTo(x, y + 1); } if (!hard(x + 1, y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); } }, 1);
      g.stroke();
      // ceilings the grapple holds on to: a bright rail with rings
      each((x, y, q) => {
        if (q !== T.HOOK) return;
        g.fillStyle = INK; g.fillRect(x - 0.02, y + 0.42, 1.04, 0.62); g.fillStyle = th.hook; g.fillRect(x - 0.01, y + 0.52, 1.02, 0.42);
        g.fillStyle = INK; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x + 0.2, y + 0.52); g.lineTo(x + 0.5, y + 0.52); g.lineTo(x + 0.3, y + 0.94); g.lineTo(x, y + 0.94); g.fill(); g.globalAlpha = 1;
      }, 1);
      each((x, y, q) => { if (q !== T.LEDGE) return; g.fillStyle = INK; const l = t.at(x - 1, y) !== T.LEDGE, r = t.at(x + 1, y) !== T.LEDGE; g.beginPath(); g.roundRect(x - 0.02, y - 0.05, 1.04, 0.5, [l ? 0.15 : 0, r ? 0.15 : 0, r ? 0.25 : 0, l ? 0.25 : 0]); g.fill(); g.fillStyle = th.ledge; g.fillRect(x + (l ? 0.08 : 0), y + 0.05, 1 - (l ? 0.08 : 0) - (r ? 0.08 : 0), 0.28); g.fillStyle = '#fff6'; g.fillRect(x + (l ? 0.12 : 0), y + 0.07, 1 - (l ? 0.12 : 0) - (r ? 0.12 : 0), 0.09); });
      for (const s of t.spikes) { for (let i = 0; i < s.w * 2; i++) { const x = s.x + i / 2; if (x < x0 - 1 || x > x0 + CH + 1) continue; g.beginPath(); g.moveTo(x + 0.02, s.y + 1.02); g.lineTo(x + 0.25, s.y + 0.22 + (i % 2) * 0.1); g.lineTo(x + 0.48, s.y + 1.02); g.closePath(); g.fillStyle = '#d5dbea'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.09; g.stroke(); } }
      this.chunks.set(key, c);
      if (this.chunks.size > 70) this.chunks.delete(this.chunks.keys().next().value);
      return c;
    }

    // ---- one picture ------------------------------------------------------------------------------------
    // people: id -> { look, color, name }; o: { t, dt, count, dance }
    draw(w, people, o) {
      this.size(); this.use(w.track);
      const { g, cv, px } = this, W = cv.width, H = cv.height, t = o.t;
      w.aspect = W / H;
      let left = w.cam.vx - W / px / 2, top = w.cam.vy - H / px / 2;
      if (this.shake > 0) { this.shake = Math.max(0, this.shake - o.dt * 2.2); left += Math.sin(t * 71) * 0.28 * this.shake; top += Math.cos(t * 57) * 0.28 * this.shake; }
      left = SB.clamp(left, 0, Math.max(0, w.track.w - W / px)); top = SB.clamp(top, 0, Math.max(0, w.track.h - H / px));
      g.setTransform(1, 0, 0, 1, 0, 0);
      this.backdrop(left, top);
      for (let cy = Math.floor(top / CH); cy * CH < top + H / px; cy++) for (let cx = Math.floor(left / CH); cx * CH < left + W / px; cx++) if (cx >= 0 && cy >= 0) g.drawImage(this.chunk(cx, cy), Math.round((cx * CH - left) * px), Math.round((cy * CH - top) * px));
      g.setTransform(px, 0, 0, px, -left * px, -top * px);
      g.lineJoin = 'round'; g.lineCap = 'round';
      const on = (x, y, m = 3) => x > left - m && x < left + W / px + m && y > top - m && y < top + H / px + m;
      this.fixtures(w, t, on);
      for (const q of w.things) if (on(q.x, q.y, 14)) this.thing(q, w, t);
      this.particles(o.dt, true);
      for (const r of w.runners) {
        const p = people(r.id);
        if (!p) continue;
        this.runner(r, p, w, t, o);
      }
      this.particles(0, false);
      // the closing frame
      g.setTransform(1, 0, 0, 1, 0, 0);
      const f = w.frame();
      if (w.cam.f < 0.995) {
        const x = (f.x - left) * px, y = (f.y - top) * px, ww = f.w * px, hh = f.h * px, k = Math.sin(t * 9) * 0.5 + 0.5;
        g.fillStyle = 'rgba(8,8,18,.78)'; g.beginPath(); g.rect(0, 0, W, H); g.rect(x, y, ww, hh); g.fill('evenodd');
        g.lineWidth = px * 0.26; g.strokeStyle = INK; g.strokeRect(x, y, ww, hh); g.lineWidth = px * 0.15; g.strokeStyle = k > 0.5 ? '#ff4b3e' : '#ffd84d'; g.setLineDash([px * 0.7, px * 0.5]); g.lineDashOffset = -t * px * 1.5; g.strokeRect(x, y, ww, hh); g.setLineDash([]);
      }
      // someone just off the screen gets an arrow
      for (const r of w.runners) if (!r.out && r.off > 0) { const p = people(r.id); if (!p) continue; const x = SB.clamp((r.x - left) * px, px, W - px), y = SB.clamp((r.y - 0.8 - top) * px, px, H - px); g.fillStyle = p.color; g.strokeStyle = INK; g.lineWidth = px * 0.09; g.beginPath(); g.arc(x, y, px * 0.62, 0, 7); g.fill(); g.stroke(); g.save(); g.translate(x, y + px * 0.05); g.scale(px * 0.022, px * 0.022); LOOK.head(g, p.look, { t }); g.restore(); }
      if (this.flash > 0) { this.flash = Math.max(0, this.flash - o.dt * 3); g.fillStyle = `rgba(255,255,255,${this.flash * 0.5})`; g.fillRect(0, 0, W, H); }
    }

    fixtures(w, t, on) {
      const g = this.g, th = this.th, tr = w.track, ink = (lw = 0.1) => { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); };
      for (const b of tr.boosts) if (on(b.x, b.y)) {
        g.fillStyle = '#1d1f30'; g.beginPath(); g.roundRect(b.x, b.y + 0.82, b.w, 0.26, 0.1); g.fill(); ink();
        for (let i = 0; i < b.w; i++) {
          const n = b.dir > 0 ? i : b.w - 1 - i, lit = Math.floor(t * 11) % b.w === n, x = b.x + 0.5 + i, y = b.y + 0.42, d = b.dir;
          g.beginPath(); g.moveTo(x - 0.36 * d, y - 0.36); g.lineTo(x + 0.02 * d, y - 0.36); g.lineTo(x + 0.42 * d, y); g.lineTo(x + 0.02 * d, y + 0.36); g.lineTo(x - 0.36 * d, y + 0.36); g.lineTo(x + 0.04 * d, y); g.closePath();
          g.fillStyle = lit ? '#fff' : '#f2b630'; g.fill(); ink(0.09);
        }
      }
      for (const s of tr.springs) if (on(s.x, s.y)) {
        const k = s.hit !== undefined && w.t >= s.hit ? Math.max(0, 1 - (w.t - s.hit) * 4) : 0, h = 0.35 + k * 0.8;
        g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo(s.x + (i % 2 ? 1.5 : 0.5), s.y + 1 - h * i / 6); g.strokeStyle = INK; g.lineWidth = 0.22; g.stroke(); g.strokeStyle = '#e8ecf7'; g.lineWidth = 0.1; g.stroke();
        g.fillStyle = '#ff4b3e'; g.beginPath(); g.roundRect(s.x + 0.1, s.y + 0.78 - h, 1.8, 0.28, 0.12); g.fill(); ink();
      }
      for (const q of w.gates) if (on(q.x, q.y, 8)) {
        const k = q.shut ? 1 : 0; q.show = (q.show || 0) + (k - (q.show || 0)) * 0.3;
        g.fillStyle = th.gate; g.beginPath(); g.roundRect(q.pad.x, q.pad.y + 0.28 + k * 0.12, q.pad.w, 0.26 - k * 0.1, 0.08); g.fill(); ink();
        const h = Math.max(0.3, q.h * q.show); g.save(); g.beginPath(); g.rect(q.x, q.y, q.w, h); g.fillStyle = th.gate; g.fill(); g.clip(); g.fillStyle = '#fff'; for (let i = -2; i < 9; i++) { g.beginPath(); g.moveTo(q.x - 0.2, q.y + i * 0.7); g.lineTo(q.x + q.w + 0.2, q.y + i * 0.7 - 0.5); g.lineTo(q.x + q.w + 0.2, q.y + i * 0.7 - 0.2); g.lineTo(q.x - 0.2, q.y + i * 0.7 + 0.3); g.fill(); } g.restore(); g.beginPath(); g.rect(q.x, q.y, q.w, h); ink();
      }
      if (w.itemsOn) for (const c of w.crates) if (!c.back && on(c.x, c.y)) {
        g.save(); g.translate(c.x, c.y + Math.sin(t * 3 + c.x) * 0.12); g.rotate(Math.sin(t * 2 + c.x) * 0.09);
        g.beginPath(); g.roundRect(-0.24, -0.72, 0.48, 0.4, 0.12); ln(g, 0.2); g.strokeStyle = '#f2b630'; g.lineWidth = 0.09; g.stroke(); g.fillStyle = '#f2b630'; g.beginPath(); g.roundRect(-0.68, -0.5, 1.36, 1.02, 0.12); g.fill(); ink(0.12); g.fillStyle = '#1d1f30'; g.fillRect(-0.54, -0.37, 1.08, 0.76);
        g.fillStyle = '#ffe08a'; g.font = "700 0.72px Oswald, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 0.06); g.restore();
      }
    }

    thing(q, w, t) {
      const g = this.g; const age = w.t - q.born;
      g.save();
      if (q.kind === 'claw') { const r = w.runners.find((a) => a.id === q.by); if (r) { g.beginPath(); g.moveTo(r.x, r.y - 1); g.lineTo(q.x, q.y); ln(g, 0.26); g.strokeStyle = '#b9c2d6'; g.lineWidth = 0.13; g.stroke(); } g.translate(q.x, q.y); ITEM.claw(g, t); }
      else if (q.kind === 'chill') { const l = q.len || 1; const gr = g.createLinearGradient(q.x, 0, q.x + q.dir * l, 0); gr.addColorStop(0, '#e6fdffee'); gr.addColorStop(1, '#7fe3ff50'); g.fillStyle = gr; g.beginPath(); g.moveTo(q.x + q.dir * 0.5, q.y - 0.15); g.lineTo(q.x + q.dir * l, q.y - 0.7); g.lineTo(q.x + q.dir * l, q.y + 0.7); g.lineTo(q.x + q.dir * 0.5, q.y + 0.15); g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { const k = (i / 12 + t * 1.8) % 1; g.beginPath(); g.arc(q.x + q.dir * (0.5 + k * l), q.y + Math.sin(i * 5 + t * 9) * 0.5 * k, 0.1, 0, 7); g.fill(); } }
      else if (q.kind === 'missile') { g.translate(q.x, q.y); g.rotate(q.a); if (Math.cos(q.a) < 0) g.scale(1, -1); g.scale(1.15, 1.15); ITEM.missile(g, t); if (Math.random() < 0.5) this.bit(q.x - Math.cos(q.a) * 0.9, q.y - Math.sin(q.a) * 0.9, 0, 0, '#fff', 0.35, 0.22); }
      else { g.translate(q.x, q.y - 0.42); if (q.kind === 'ball') g.rotate((q.x - 0) * 2.2); if (q.kind === 'boom') { const k = 1 + Math.sin(t * (8 + age * 3)) * 0.07; g.scale(k, k); } if (q.kind === 'ball') g.scale(1.25, 1.25); (ITEM[q.kind === 'box' ? 'boxes1' : q.kind])(g, t); }
      g.restore();
    }

    runner(r, p, w, t, o) {
      const s = this.seen.get(r.id) || { run: 0, ax: r.x, ay: r.y, face: r.face, hist: [] };
      this.seen.set(r.id, s);
      if (r.out) return;
      const g = this.g, v = Math.abs(r.vx) / C.RUN;
      if (Math.abs(r.x - s.ax) < 3) s.run += Math.abs(r.x - s.ax) * 1.55;
      s.ax = r.x;
      s.face += (r.face - s.face) * Math.min(1, o.dt * 22);
      // the trail, when going faster than legs can
      const hot = r.serum > 0 || r.car > 0 || Math.abs(r.vx) > C.RUN + 2.2;
      if (hot && !r.ice) this.trail(p.look, r, s.run);
      else if (r.pose === 'wall' && Math.random() < 0.4) this.bit(r.x + r.face * 0.36, r.y - 0.3 - Math.random() * 0.9, -r.face * 1.2, -1.2, '#ffffffcc', 0.3, 0.16);
      else if (r.pose === 'slide' && Math.abs(r.vx) > 4 && Math.random() < 0.6) this.bit(r.x - r.face * 0.6, r.y - 0.08, -r.vx * 0.1, -1.5, '#ffffffcc', 0.3, 0.17);
      const won = w.winner === r.id, pose = won && r.ground ? 'dance:' + p.look.dance : r.pose;
      g.save(); g.translate(r.x, r.y);
      if (r.safe > 0 && !r.stun && !r.ice && Math.floor(t * 14) % 2) g.globalAlpha = 0.55;
      const k = 0.0215;
      g.save();
      const lean = r.ground && r.ramp ? Math.atan(-r.ramp) * 0.5 : 0; g.rotate(lean);
      g.scale(k * (Math.abs(s.face) < 0.2 ? 0.2 * Math.sign(s.face || 1) : s.face), k);
      if (r.car > 0) { g.save(); g.translate(0, 4); CAR(g, t, false); g.restore(); }
      let hook; if (r.hook) hook = SB.clamp(Math.atan2((r.hook.x - r.x) * r.face, -(r.hook.y - r.y + 1.75)), -1.5, 1.5);
      LOOK.draw(g, p.look, pose, { t: t + r.i * 0.37, run: s.run, v, hook, rim: p.color });
      const hand = LOOK.hand;
      if (r.car > 0) { g.save(); g.translate(0, 4); CAR(g, t, true); g.restore(); }
      g.restore();
      if (r.hook || r.miss) { // the rope runs from the hand to where it caught
        const h = r.hook || r.miss, m = g.getTransform().inverse(), x = m.a * hand[0] + m.c * hand[1] + m.e, y = m.b * hand[0] + m.d * hand[1] + m.f, hx = h.x - r.x, hy = h.y - r.y;
        g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy); g.strokeStyle = INK; g.lineWidth = 0.17; g.stroke(); g.strokeStyle = p.color; g.lineWidth = 0.09; g.stroke();
        g.fillStyle = '#e8ecf7'; g.beginPath(); g.arc(hx, hy, 0.17, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 0.07; g.stroke();
      }
      if (r.ice > 0) { g.fillStyle = '#9feaff90'; g.strokeStyle = '#e9fdff'; g.lineWidth = 0.1; g.beginPath(); g.roundRect(-0.95, -2.4, 1.9, 2.45, 0.2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-0.55, -1.6); g.lineTo(-0.2, -1.8); g.moveTo(-0.55, -1.2); g.lineTo(0.1, -1.72); g.stroke(); }
      if (r.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(g, Math.cos(a) * 0.65, -1.72 + Math.sin(a) * 0.16, 0.19, '#ffd84d'); }
      g.globalAlpha = 1;
      // whose it is
      if (!won) {
        const y = (r.pose === 'slide' || r.pose === 'butt' ? -1.75 : -2.7) - (r.i % 3) * 0.62; // three heights, so names in a bunch can be read
        g.font = "700 0.6px Oswald, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 0.17; g.strokeStyle = INK; g.strokeText(p.name, 0, y - 0.12); g.fillStyle = p.color; g.fillText(p.name, 0, y - 0.12);
        g.beginPath(); g.moveTo(-0.17, y + 0.02); g.lineTo(0.17, y + 0.02); g.lineTo(0, y + 0.24); g.closePath(); g.fill();
      }
      g.restore();
    }

    // ---- little bits: dust, sparks, confetti ---------------------------------------------------------------
    bit(x, y, vx, vy, color, life, size, kind = 'dot', grav = 0, behind = true) { if (this.bits.length < 420) this.bits.push({ x, y, vx, vy, color, life, max: life, size, kind, grav, behind, r: Math.random() * 6, vr: (Math.random() - 0.5) * 9 }); }
    burst(x, y, colors, n, speed, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = speed * (0.3 + Math.random() * 0.7); this.bit(x, y, Math.cos(a) * v, Math.sin(a) * v, colors[i % colors.length], (o.life || 0.6) * (0.6 + Math.random() * 0.6), o.size || 0.2, o.kind || 'dot', o.grav || 0, false); } }
    trail(look, r, run) {
      const kind = look.trail;
      const x = r.x - r.face * 0.5, y = r.y - 0.2 - Math.random() * 1.1, j = (Math.random() - 0.5) * 2;
      if (kind === 'shadow') { if (Math.random() < 0.3) this.bits.push({ x: r.x, y: r.y, vx: 0, vy: 0, color: '#12101f', life: 0.32, max: 0.32, size: 1, kind: 'ghost', grav: 0, behind: true, r: 0, vr: 0, look, face: r.face, pose: r.pose, run }); return; }
      const [c, shape, size] = { smoke: [['#d8d6e6', '#8f8ca8', '#5f5b78'], 'dot', 0.34], fire: [['#ffd23c', '#ff8a2b', '#ff4b3e'], 'dot', 0.27], lightning: [['#ffffff', '#8fe9ff', '#ffe14d'], 'zap', 0.36], stars: [['#ffd84d', '#fff'], 'star', 0.27], cash: [['#8fd08a', '#5fae6a'], 'paper', 0.27], cards: [['#fff', '#f1ece0', '#cf2430'], 'paper', 0.22], feathers: [['#1d1f30', '#5f6680'], 'feather', 0.3] }[kind];
      if (Math.random() < 0.75) this.bit(x, y, j - r.vx * 0.06, j * 0.6 - 0.3, c[Math.floor(Math.random() * c.length)], 0.55, size, shape);
    }
    particles(dt, behind) {
      const g = this.g;
      if (dt) this.bits = this.bits.filter((b) => { b.life -= dt; b.vy += b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; return b.life > 0; });
      for (const b of this.bits) {
        if (b.behind !== behind) continue;
        const k = b.life / b.max, s = b.size * (b.kind === 'square' ? 1 : 0.35 + 0.65 * k);
        g.globalAlpha = Math.min(1, k * 1.8); g.fillStyle = b.color;
        if (b.kind === 'dot') { g.beginPath(); g.arc(b.x, b.y, s, 0, 7); g.fill(); }
        else if (b.kind === 'square') g.fillRect(b.x - s, b.y - s / 2, s * 2, s);
        else if (b.kind === 'ring') { g.beginPath(); g.arc(b.x, b.y, s, 0, 7); g.strokeStyle = b.color; g.lineWidth = 0.07; g.stroke(); }
        else if (b.kind === 'star') star(g, b.x, b.y, s, b.color, b.r);
        else if (b.kind === 'zap') { g.save(); g.translate(b.x, b.y); g.rotate(b.r * 0.2); g.beginPath(); g.moveTo(-s * 1.6, -s * 0.3); g.lineTo(s * 0.2, -s * 0.5); g.lineTo(-s * 0.2, s * 0.2); g.lineTo(s * 1.6, s * 0.1); g.strokeStyle = b.color; g.lineWidth = 0.11; g.stroke(); g.restore(); }
        else if (b.kind === 'feather') { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.beginPath(); g.ellipse(0, 0, s * 1.3, s * 0.4, 0, 0, 7); g.fill(); g.restore(); }
        else if (b.kind === 'ghost') { g.save(); g.globalAlpha = k * 0.5; g.translate(b.x, b.y); g.scale(0.0215 * b.face, 0.0215); LOOK.draw(g, b.look, b.pose, { run: b.run, v: 1, flat: b.color }); g.restore(); }
        else { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.abs(Math.cos(b.r * 1.7)) + 0.15); g.fillRect(-s, -s * 0.6, s * 2, s * 1.2); g.restore(); }
      }
      g.globalAlpha = 1;
    }
    // what just happened in the race
    event(e, people) {
      const p = e.id && people(e.id), col = p ? p.color : '#fff';
      switch (e.type) {
        case 'land': for (const d of [-1, 1]) for (let i = 0; i < 3; i++) this.bit(e.x, e.y - 0.05, d * (1 + Math.random() * 3), -Math.random() * 1.500, '#ffffffc0', 0.35, 0.18); break;
        case 'walljump': this.burst(e.x, e.y, ['#fff'], 6, 3, { life: 0.3, size: 0.15 }); break;
        case 'knock': this.burst(e.x, e.y - 0.8, ['#ffd84d', '#fff', col], 14, 8, { kind: 'star', size: 0.26, grav: 12 }); this.shake = Math.max(this.shake, 0.6); break;
        case 'got': this.burst(e.x, e.y - 1, ['#ffd84d', '#ff8a2b', '#fff'], 14, 7, { size: 0.18, grav: 10 }); break;
        case 'crate': this.burst(e.x, e.y - 1, ['#ffd84d', '#fff'], 7, 5, { size: 0.14 }); break;
        case 'pop': this.burst(e.x, e.y - 0.4, e.kind === 'box' ? ['#c98553', '#8d5634'] : e.kind === 'missile' ? ['#ffd84d', '#ff8a2b', '#5f6680'] : ['#fff', '#ffd84d'], 12, 7, { size: 0.2, grav: 14, kind: 'paper' }); break;
        case 'boom': this.burst(e.x, e.y, ['#ffd84d', '#ff8a2b', '#ff4b3e', '#fff'], 46, 17, { size: 0.42, life: 0.55 }); this.shake = 1.2; this.flash = 0.7; break;
        case 'shock': for (let i = 0; i < 40; i++) { const a = i / 40 * 6.28; this.bit(e.x, e.y, Math.cos(a) * 17, Math.sin(a) * 17, i % 2 ? '#fff' : '#8fe9ff', 0.36, 0.3, 'dot', 0, false); } this.shake = 0.7; break;
        case 'freeze': this.burst(e.x, e.y - 0.8, ['#fff', '#9feaff'], 18, 7, { size: 0.18, kind: 'star' }); break;
        case 'swap': for (const [x, y] of [[e.x, e.y], [e.x2, e.y2]]) this.burst(x, y - 0.8, ['#8fe9ff', '#fff'], 16, 8, { size: 0.24, kind: 'star' }); break;
        case 'spring': case 'boost': this.burst(e.x, e.y - 0.1, ['#ff8a2b', '#fff'], 7, 6, { life: 0.3, size: 0.16 }); break;
        case 'out': { this.burst(e.x, e.y - 0.8, [col, '#fff', INK], 40, 20, { size: 0.36, life: 0.8 }); this.shake = 1; break; }
        case 'win': for (let i = 0; i < 90; i++) this.bit(e.x + (Math.random() - 0.5) * 26, e.y - 10 - Math.random() * 7, (Math.random() - 0.5) * 4, 2 + Math.random() * 3, ['#ff4b3e', '#ffd84d', '#36d6a8', '#3b8bff', '#ff77b7'][i % 5], 3.2, 0.22, 'paper', 1.5, false); break;
      }
    }
  }

  function star(g, x, y, r, c, a = 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const q = a + i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(q) * k, y + Math.sin(q) * k); } g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = INK; g.lineWidth = r * 0.28; g.lineJoin = 'round'; g.stroke(); }

  // ---- props: feet at 0, 0, in tiles --------------------------------------------------------------------------
  const ln = (g, w = 0.1) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
  const ell = (g, x, y, a, b, c, w = 0.1, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fillStyle = c; g.fill(); if (w) ln(g, w); };
  const R4 = (g, x, y, w, h, c, r = 0, lw = 0.12) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); if (lw) ln(g, lw); };
  const cutout = (g, c, pts, lw = 0.12) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = c; g.fill(); if (lw) ln(g, lw); };
  const PROPS = {
    // the rooftops
    gargoyle(g) { R4(g, -1.3, -1.1, 2.6, 1.1, '#6d6787'); R4(g, -1.5, -1.35, 3, 0.35, '#a9a3bd'); cutout(g, '#57516f', [[-0.4, -2.6], [-2.1, -4.2], [-1.9, -3.1], [-2.4, -2.7], [-1.5, -1.9]]); g.beginPath(); g.moveTo(-1, -1.35); g.quadraticCurveTo(-1.3, -3, 0.1, -3.2); g.quadraticCurveTo(1, -2.9, 0.9, -1.35); g.closePath(); g.fillStyle = '#7d7798'; g.fill(); ln(g); cutout(g, '#7d7798', [[0.1, -3.4], [0, -4.5], [0.6, -3.9], [1.1, -4.6], [1.3, -3.5], [2, -3.1], [1.3, -2.6], [0.3, -2.6]]); ell(g, 1, -3.35, 0.13, 0.11, '#ffcf5a', 0); },
    tower(g) { for (const x of [-1.1, 0.8]) R4(g, x, -1.9, 0.3, 1.9, '#4a3a30'); g.beginPath(); g.moveTo(-0.9, -0.2); g.lineTo(0.9, -1.8); g.moveTo(0.9, -0.2); g.lineTo(-0.9, -1.8); ln(g, 0.12); R4(g, -1.5, -4.4, 3, 2.6, '#8a5a3b'); g.fillStyle = '#0003'; for (let i = 0; i < 5; i++) g.fillRect(-1.1 + i * 0.55, -4.3, 0.08, 2.4); g.fillStyle = INK; g.fillRect(-1.5, -3.8, 3, 0.12); g.fillRect(-1.5, -2.6, 3, 0.12); cutout(g, '#5f3c2c', [[-1.8, -4.4], [0, -5.7], [1.8, -4.4]]); },
    aerial(g) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -4.4); g.moveTo(-1.2, -4); g.lineTo(1.2, -4); g.moveTo(-0.85, -3.3); g.lineTo(0.85, -3.3); g.moveTo(-0.5, -2.6); g.lineTo(0.5, -2.6); ln(g, 0.2); R4(g, -0.4, -0.45, 0.8, 0.45, '#6d6787'); ell(g, 0, -4.5, 0.16, 0.16, '#ff5a4e', 0.06); },
    hydrant(g) { R4(g, -0.65, -0.3, 1.3, 0.3, '#8e1a24'); R4(g, -0.42, -1.7, 0.84, 1.5, '#cf2430', 0.1); R4(g, -0.75, -1.25, 1.5, 0.45, '#cf2430', 0.12); g.beginPath(); g.arc(0, -1.7, 0.5, Math.PI, 0); g.closePath(); g.fillStyle = '#e24a50'; g.fill(); ln(g); ell(g, 0, -1.02, 0.17, 0.17, '#f2b630', 0.07); },
    bins(g) { for (const [x, h, c] of [[-0.85, 1.9, '#5f6680'], [0.75, 1.6, '#4a5068']]) { cutout(g, c, [[x - 0.65, -h], [x + 0.65, -h], [x + 0.52, 0], [x - 0.52, 0]]); g.fillStyle = '#0004'; for (const d of [-0.3, 0, 0.3]) g.fillRect(x + d - 0.04, -h + 0.25, 0.08, h - 0.4); R4(g, x - 0.8, -h - 0.25, 1.6, 0.3, '#8a92aa', 0.1); } R4(g, -1.05, -2.4, 0.4, 0.28, '#8a92aa', 0.08); },
    sign(g) { for (const x of [-1.1, 1]) R4(g, x, -1.6, 0.18, 1.6, '#4a3a30', 0, 0.08); R4(g, -1.9, -4.2, 3.8, 2.6, '#1d1f30'); g.strokeStyle = '#ff5a4e'; g.lineWidth = 0.12; g.strokeRect(-1.65, -3.95, 3.3, 2.1); g.fillStyle = '#ffe08a'; g.font = '700 1.15px Oswald, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HOTEL', 0, -2.83); },
    // the lair
    tank(g) { R4(g, -1.6, -0.6, 3.2, 0.6, '#5f6680', 0.08); const q = g.createLinearGradient(0, -4.4, 0, -0.6); q.addColorStop(0, '#3ff0b4'); q.addColorStop(1, '#128a78'); g.beginPath(); g.roundRect(-1.4, -4.5, 2.8, 4, 0.2); g.fillStyle = q; g.fill(); ln(g); g.fillStyle = '#0b3a3acc'; g.beginPath(); g.ellipse(0, -3, 0.62, 0.72, 0, 0, 7); g.fill(); g.strokeStyle = '#0b3a3acc'; g.lineWidth = 0.17; for (const d of [-0.5, -0.18, 0.18, 0.5]) { g.beginPath(); g.moveTo(d, -2.5); g.quadraticCurveTo(d * 2.4, -1.8, d * 1.3, -1.1); g.stroke(); } ell(g, 0.2, -3.05, 0.17, 0.17, '#ffe14d', 0); g.fillStyle = '#ffffff55'; g.fillRect(-1.15, -4.2, 0.2, 3.3); for (const [x, y] of [[0.9, -3.8], [0.8, -2], [-0.7, -3.9]]) ell(g, x, y, 0.1, 0.1, '#ffffff80', 0); R4(g, -1.6, -4.95, 3.2, 0.55, '#8a92aa', 0.1); },
    rocket(g) { cutout(g, '#cf2430', [[-0.8, -1.8], [-1.6, -0.1], [-0.6, -0.5]]); cutout(g, '#8e1a24', [[0.8, -1.8], [1.6, -0.1], [0.6, -0.5]]); g.beginPath(); g.moveTo(-0.85, -0.4); g.lineTo(-0.85, -4); g.quadraticCurveTo(-0.7, -5.4, 0, -6.1); g.quadraticCurveTo(0.7, -5.4, 0.85, -4); g.lineTo(0.85, -0.4); g.closePath(); g.fillStyle = '#d5dbea'; g.fill(); ln(g); g.fillStyle = '#8a92aa'; g.fillRect(-0.79, -4, 0.45, 3.5); g.beginPath(); g.moveTo(-0.72, -4.7); g.quadraticCurveTo(-0.5, -5.5, 0, -6.05); g.quadraticCurveTo(0.5, -5.5, 0.72, -4.7); g.closePath(); g.fillStyle = '#cf2430'; g.fill(); ln(g, 0.08); ell(g, 0.1, -3.4, 0.36, 0.36, '#1fa3a8', 0.1); g.fillStyle = INK; g.fillRect(-0.8, -2.2, 1.6, 0.13); },
    console(g) { cutout(g, '#3b425e', [[-1.8, 0], [-1.8, -1.5], [1.8, -1.5], [1.8, 0]]); cutout(g, '#5f6680', [[-2, -1.4], [-1.6, -2.2], [1.6, -2.2], [2, -1.4]]); R4(g, -1.4, -3.9, 2.8, 1.6, '#0d3a3c', 0.08); g.strokeStyle = '#3ff0b4'; g.lineWidth = 0.1; g.beginPath(); for (const [x, y] of [[-1.2, -3], [-0.5, -3], [-0.2, -3.6], [0.2, -2.6], [0.5, -3], [1.2, -3]]) g.lineTo(x, y); g.stroke(); ['#cf2430', '#f2b630', '#3ff0b4', '#f2b630', '#cf2430'].forEach((c, i) => ell(g, -1.1 + i * 0.55, -1.8, 0.14, 0.12, c, 0.05)); R4(g, -0.5, -1.05, 1, 0.6, '#f2b630', 0.05, 0.08); ell(g, 0, -0.75, 0.2, 0.2, '#cf2430', 0.06); },
    // the museum
    chopper(g) { g.beginPath(); g.moveTo(-1.6, -0.1); g.lineTo(1.7, -0.1); g.moveTo(-0.9, -0.1); g.lineTo(-0.6, -1); g.moveTo(1, -0.1); g.lineTo(0.7, -1); ln(g, 0.17); cutout(g, '#1d1f30', [[-0.9, -2.2], [-4.2, -2.7], [-4.6, -3.6], [-4, -3.5], [-3.8, -2.95], [-0.8, -3]]); g.beginPath(); g.ellipse(0.3, -2.1, 1.9, 1.25, 0, 0, 7); g.fillStyle = '#343a56'; g.fill(); ln(g); g.beginPath(); g.moveTo(0.7, -3.2); g.quadraticCurveTo(2.1, -2.9, 2.15, -1.9); g.lineTo(0.7, -1.9); g.closePath(); g.fillStyle = '#8fb8f0'; g.fill(); ln(g, 0.1); R4(g, 0.1, -3.9, 0.25, 0.65, '#5f6680', 0, 0.08); g.beginPath(); g.moveTo(-3, -3.95); g.lineTo(3.5, -3.95); ln(g, 0.17); star(g, -0.5, -2, 0.42, '#f2b630'); },
    lamp(g) { R4(g, -0.35, -0.35, 0.7, 0.35, '#343a56'); R4(g, -0.1, -3.4, 0.2, 3.1, '#343a56', 0, 0.09); g.fillStyle = '#ffe9b030'; g.beginPath(); g.arc(0, -3.9, 1.5, 0, 7); g.fill(); ell(g, 0, -3.9, 0.55, 0.55, '#ffe9b0', 0.1); R4(g, -0.3, -4.65, 0.6, 0.22, '#343a56', 0.05, 0.08); },
    bust(g) { R4(g, -0.9, -2, 1.8, 2, '#8f86a3'); R4(g, -1.1, -2.2, 2.2, 0.35, '#ece1c8'); cutout(g, '#ece1c8', [[-0.9, -2.2], [-0.7, -2.95], [0.7, -2.95], [0.9, -2.2]]); R4(g, -0.22, -3.3, 0.44, 0.45, '#d8ccb0', 0, 0.08); ell(g, 0, -3.8, 0.55, 0.68, '#ece1c8'); cutout(g, '#ece1c8', [[0.45, -3.95], [0.8, -3.6], [0.45, -3.55]], 0.08); g.beginPath(); g.arc(0, -4, 0.58, 3.3, 6); ln(g, 0.22); g.strokeStyle = '#f2b630'; g.lineWidth = 0.12; g.stroke(); },
    knight(g) { R4(g, -1, -0.4, 2, 0.4, '#8f86a3'); for (const x of [-0.55, 0.12]) R4(g, x, -1.9, 0.44, 1.55, '#a9afc0', 0.08, 0.09); cutout(g, '#c3c9d8', [[-0.85, -3.4], [0.85, -3.4], [0.6, -1.8], [-0.6, -1.8]]); for (const x of [-1.15, 0.7]) R4(g, x, -3.4, 0.45, 1.5, '#a9afc0', 0.15, 0.09); R4(g, -0.48, -4.5, 0.96, 1.05, '#c3c9d8', 0.25); g.fillStyle = INK; g.fillRect(-0.2, -4.12, 0.68, 0.13); cutout(g, '#cf2430', [[0, -4.5], [-0.9, -5.3], [-1.1, -4.4], [-0.45, -4.3]], 0.09); g.beginPath(); g.moveTo(1.25, 0); g.lineTo(1.25, -5); ln(g, 0.2); cutout(g, '#d5dbea', [[1.02, -4.9], [1.25, -5.9], [1.48, -4.9]], 0.09); },
    gem(g) { R4(g, -0.8, -1.5, 1.6, 1.5, '#5a1f30'); R4(g, -0.95, -1.7, 1.9, 0.3, '#f2b630', 0.05); R4(g, -0.8, -3.6, 1.6, 1.9, '#cfe4ff35', 0.08, 0.09); cutout(g, '#e23a6a', [[-0.45, -2.85], [-0.25, -3.1], [0.25, -3.1], [0.45, -2.85], [0, -2.2]], 0.08); g.fillStyle = '#ffffffb0'; g.fillRect(-0.22, -3.02, 0.2, 0.12); g.fillRect(-0.65, -3.45, 0.12, 1.4); },
    dino(g) { R4(g, -2.6, -0.4, 5.2, 0.4, '#8f86a3'); const b = (w, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); ln(g, w + 0.18); g.strokeStyle = '#ece1c8'; g.lineWidth = w; g.stroke(); }; b(0.24, [-3.1, -1.3], [-1.8, -2.1], [-0.4, -2.7], [0.7, -3.3], [1.1, -4.3]); b(0.28, [-0.5, -2.5], [-0.1, -1.5], [-0.6, -0.5], [-0.1, -0.5]); b(0.22, [-0.8, -2.4], [-1.1, -1.4], [-1.5, -0.5], [-1, -0.5]); for (let i = 0; i < 4; i++) b(0.1, [-0.2 + i * 0.27, -2.75 - i * 0.14], [0.05 + i * 0.24, -1.95 - i * 0.12]); b(0.13, [0.8, -2.9], [1.2, -2.5], [1.45, -2.7]); cutout(g, '#ece1c8', [[0.7, -4.9], [1.5, -5.1], [2.7, -4.5], [2.7, -4.15], [1.6, -4.15], [0.9, -4]]); cutout(g, '#ece1c8', [[1, -3.95], [2.4, -3.75], [2.3, -3.5], [1, -3.6]], 0.1); ell(g, 1.45, -4.65, 0.2, 0.18, INK, 0); },
  };
  // something in a gold frame, three tiles wide; h picks which
  function painting(g, x, y, h) {
    const k = Math.floor(h * 4);
    g.save(); g.translate(x, y); R4(g, 0, 0, 3, 2.1, '#d9a53a', 0.05);
    g.save(); g.beginPath(); g.rect(0.25, 0.25, 2.5, 1.6); g.clip();
    g.fillStyle = ['#2f6f7a', '#c9783c', '#27335e', '#5c7a4a'][k]; g.fillRect(0, 0, 3, 2.1);
    if (k === 0) { g.fillStyle = '#8fc7c0'; g.fillRect(0, 1.2, 3, 1); cutout(g, '#ece1c8', [[1, 1.15], [1.5, 0.45], [1.6, 1.15]], 0); g.fillStyle = '#5f3c2c'; g.fillRect(0.9, 1.15, 0.9, 0.2); }
    if (k === 1) { ell(g, 2, 0.8, 0.35, 0.35, '#ffe08a', 0); cutout(g, '#6b2f2a', [[0, 1.9], [0.8, 0.8], [1.5, 1.4], [2.1, 1], [3, 1.9]], 0); }
    if (k === 2) { ell(g, 1.5, 1.05, 0.42, 0.55, '#dda273', 0); cutout(g, '#cf2430', [[0.7, 2], [1.1, 1.55], [1.9, 1.55], [2.3, 2]], 0); g.fillStyle = INK; g.fillRect(1.02, 0.42, 0.96, 0.3); g.fillRect(1.15, 0.95, 0.75, 0.16); }
    if (k === 3) { cutout(g, '#f2b630', [[0.5, 1.7], [1, 0.5], [1.4, 1.7]], 0); cutout(g, '#cf2430', [[1.2, 0.4], [2.5, 0.7], [1.8, 1.6]], 0); ell(g, 2.2, 1.4, 0.3, 0.3, '#1d1f30', 0); }
    g.restore(); g.beginPath(); g.rect(0.25, 0.25, 2.5, 1.6); ln(g, 0.08); g.restore();
  }

  // ---- items: about one tile across, middle at 0, 0. The phones draw their buttons with these too -----------------
  const ITEM = {
    banana(g) { g.save(); g.scale(1.1, 1.1); for (const [a, l] of [[-1.25, 0.5], [1.25, 0.5], [0.15, 0.42]]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-0.13, -0.14); g.quadraticCurveTo(-0.26, l * 0.6, 0.02, l); g.quadraticCurveTo(0.24, l * 0.6, 0.13, -0.14); g.closePath(); g.fillStyle = a > 0.5 ? '#ffc81f' : '#ffe14d'; g.fill(); ln(g, 0.07); g.restore(); } g.beginPath(); g.roundRect(-0.09, -0.5, 0.18, 0.42, 0.07); g.fillStyle = '#ffe14d'; g.fill(); ln(g, 0.07); g.fillStyle = '#6b4a1a'; g.fillRect(-0.06, -0.5, 0.12, 0.1); g.restore(); },
    missile(g, t = 0) { const f = 0.24 + Math.sin(t * 40) * 0.08, body = () => { g.beginPath(); g.moveTo(-0.52, -0.19); g.lineTo(0.22, -0.19); g.quadraticCurveTo(0.48, -0.16, 0.62, 0); g.quadraticCurveTo(0.48, 0.16, 0.22, 0.19); g.lineTo(-0.52, 0.19); g.closePath(); }; cutout(g, '#ff8a2b', [[-0.5, -0.13], [-0.5 - f, 0], [-0.5, 0.13]], 0); for (const d of [-1, 1]) cutout(g, '#cf2430', [[-0.55, d * 0.42], [-0.28, d * 0.42], [-0.05, d * 0.15], [-0.5, d * 0.12]], 0.07); body(); g.fillStyle = '#d5dbea'; g.fill(); g.save(); g.clip(); g.fillStyle = '#cf2430'; g.fillRect(0.24, -0.3, 0.5, 0.6); g.fillStyle = '#8a92aa'; g.fillRect(-0.6, 0.06, 0.84, 0.2); g.restore(); body(); ln(g, 0.07); ell(g, -0.05, -0.03, 0.09, 0.09, '#1fa3a8', 0.05); },
    serum(g) { g.save(); g.rotate(0.6); R4(g, -0.17, -0.3, 0.34, 0.62, '#dff6ff', 0.06, 0.08); g.fillStyle = '#3ff0b4'; g.fillRect(-0.13, -0.08, 0.26, 0.36); g.fillStyle = '#fff'; g.fillRect(-0.1, -0.24, 0.06, 0.5); R4(g, -0.23, -0.4, 0.46, 0.12, '#f2b630', 0.03, 0.06); R4(g, -0.05, -0.58, 0.1, 0.18, '#a9afc0', 0, 0.05); R4(g, -0.16, -0.64, 0.32, 0.09, '#f2b630', 0.03, 0.06); R4(g, -0.08, 0.32, 0.16, 0.1, '#a9afc0', 0, 0.05); g.beginPath(); g.moveTo(0, 0.42); g.lineTo(0, 0.6); ln(g, 0.07); g.restore(); },
    claw(g) { g.save(); g.rotate(-0.25); R4(g, -0.62, -0.1, 0.5, 0.2, '#5f6680', 0.04, 0.07); for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-0.05, d * 0.06); g.lineTo(0.12, d * 0.4); g.lineTo(0.46, d * 0.42); g.lineTo(0.6, d * 0.12); ln(g, 0.24); g.strokeStyle = '#d5dbea'; g.lineWidth = 0.12; g.stroke(); } ell(g, -0.08, 0, 0.2, 0.2, '#f2b630', 0.08); ell(g, -0.08, 0, 0.07, 0.07, '#cf2430', 0.04); g.restore(); },
    boxes1(g) { R4(g, -0.42, -0.42, 0.84, 0.84, '#a06a3c', 0.04, 0.08); g.fillStyle = '#7d4a2c'; g.fillRect(-0.36, -0.14, 0.72, 0.05); g.fillRect(-0.36, 0.1, 0.72, 0.05); g.beginPath(); g.moveTo(-0.32, 0.32); g.lineTo(0.32, -0.32); g.strokeStyle = '#c98a4e'; g.lineWidth = 0.12; g.stroke(); g.strokeRect(-0.33, -0.33, 0.66, 0.66); },
    boxes(g) { for (const [x, y] of [[-0.27, 0.25], [0.27, 0.25], [0, -0.26]]) { g.save(); g.translate(x, y); g.scale(0.62, 0.62); ITEM.boxes1(g); g.restore(); } },
    boom(g, t = 0) { for (const x of [-0.28, 0, 0.28]) R4(g, x - 0.14, -0.34, 0.28, 0.82, '#cf2430', 0.05, 0.07); g.fillStyle = INK; g.fillRect(-0.44, -0.2, 0.88, 0.09); g.fillRect(-0.44, 0.3, 0.88, 0.09); R4(g, -0.27, -0.06, 0.54, 0.3, '#1d1f30', 0.04, 0.07); g.fillStyle = Math.sin(t * 12) > -0.3 ? '#ff5a4e' : '#6b1a20'; for (const x of [-0.18, -0.04, 0.1]) g.fillRect(x, 0.03, 0.1, 0.12); g.beginPath(); g.moveTo(-0.28, -0.34); g.quadraticCurveTo(-0.2, -0.62, 0, -0.5); g.quadraticCurveTo(0.2, -0.38, 0.28, -0.56); ln(g, 0.07); ell(g, 0.28, -0.56, 0.08 + Math.max(0, Math.sin(t * 12)) * 0.04, 0.09, '#ffe14d', 0.05); },
    shock(g) { for (const [r, c] of [[0.52, '#1fa3a8'], [0.35, '#8fe9ff']]) for (const a of [0, Math.PI]) { g.beginPath(); g.arc(0, 0, r, a - 0.85, a + 0.85); ln(g, 0.17); g.strokeStyle = c; g.lineWidth = 0.09; g.stroke(); } cutout(g, '#ffe14d', [[0.08, -0.46], [-0.24, 0.08], [-0.02, 0.08], [-0.1, 0.48], [0.24, -0.1], [0.02, -0.1]], 0.07); },
    chill(g) { g.save(); g.rotate(-0.12); cutout(g, '#5f6680', [[-0.38, 0.02], [-0.12, 0.02], [-0.2, 0.46], [-0.46, 0.46]], 0.07); R4(g, -0.5, -0.24, 0.62, 0.32, '#a9afc0', 0.08, 0.08); R4(g, -0.36, -0.42, 0.34, 0.18, '#8fe9ff', 0.08, 0.06); R4(g, 0.12, -0.15, 0.28, 0.14, '#5f6680', 0, 0.06); for (const x of [0.16, 0.27]) R4(g, x, -0.22, 0.06, 0.28, '#8fe9ff', 0.02, 0.04); for (let i = 0; i < 3; i++) { g.save(); g.translate(0.53, -0.08); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, -0.17); g.lineTo(0, 0.17); ln(g, 0.12); g.strokeStyle = '#dffaff'; g.lineWidth = 0.05; g.stroke(); g.restore(); } g.restore(); },
    ball(g) { ell(g, 0, 0, 0.46, 0.46, '#5f6680', 0.08); g.beginPath(); g.arc(0, 0, 0.3, 3.5, 4.6); g.strokeStyle = '#d5dbea'; g.lineWidth = 0.09; g.stroke(); for (let i = 0; i < 5; i++) ell(g, Math.cos(i * 1.257 + 0.5) * 0.3, Math.sin(i * 1.257 + 0.5) * 0.3, 0.06, 0.06, '#1d1f30', 0); R4(g, -0.13, -0.62, 0.26, 0.2, '#f2b630', 0.05, 0.07); },
    car(g, t) { g.save(); g.scale(0.0092, 0.0092); g.translate(0, 22); CAR(g, t || 0, false); CAR(g, t || 0, true); g.restore(); },
  };
  // a low black roadster: the runner sits between its two halves
  function CAR(g, t, front) {
    g.lineCap = g.lineJoin = 'round';
    const edge = (w = 3.5) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
    if (!front) { g.beginPath(); g.moveTo(-40, -22); g.quadraticCurveTo(-52, -46, -66, -44); g.lineTo(-52, -18); g.closePath(); g.fillStyle = '#cf2430'; g.fill(); edge(); return; }
    const f = 10 + Math.abs(Math.sin(t * 34)) * 12;
    g.beginPath(); g.moveTo(-56, -20); g.lineTo(-60 - f, -14); g.lineTo(-56, -8); g.fillStyle = '#ff8a2b'; g.fill();
    g.beginPath(); g.moveTo(-58, -8); g.quadraticCurveTo(-60, -28, -36, -29); g.lineTo(18, -29); g.quadraticCurveTo(54, -27, 64, -8); g.closePath(); g.fillStyle = '#3a4064'; g.fill(); edge();
    g.beginPath(); g.moveTo(-54, -17); g.lineTo(52, -17); g.strokeStyle = '#cf2430'; g.lineWidth = 3.5; g.stroke();
    g.beginPath(); g.moveTo(16, -29); g.lineTo(8, -46); edge(6); g.strokeStyle = '#8fe9ff'; g.lineWidth = 2.6; g.stroke();
    g.beginPath(); g.ellipse(56, -16, 4.5, 4, 0, 0, 7); g.fillStyle = '#ffe9b0'; g.fill(); edge(2);
    for (const x of [-34, 34]) { g.beginPath(); g.arc(x, -6, 10.5, 0, 7); g.fillStyle = '#12131f'; g.fill(); edge(3); g.beginPath(); g.arc(x, -6, 5, 0, 7); g.fillStyle = '#d5dbea'; g.fill(); g.beginPath(); g.moveTo(x - Math.cos(t * 30) * 5, -6 - Math.sin(t * 30) * 5); g.lineTo(x + Math.cos(t * 30) * 5, -6 + Math.sin(t * 30) * 5); edge(2); }
  }
  SB.Renderer = Renderer; SB.ITEM_ART = ITEM; SB.THEMES = THEMES;
})();
