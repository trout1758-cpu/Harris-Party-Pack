// Speedy Bois — the picture: scenery behind, the track in ready-drawn squares, items, runners,
// the closing frame. Canvas 2D; everything about the race comes from world.js.
(function () {
  'use strict';
  const { C } = SB, INK = LOOK.INK;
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
    use(track) { if (this.track === track) return; this.track = track; this.th = SB.THEMES[track.theme]; this.chunks.clear(); this.sky = null; this.bits.length = 0; }

    // ---- scenery (drawn by scene.js, kept here) ----------------------------------------------------
    backdrop(vx, vy) {
      const { g, cv } = this, W = cv.width, H = cv.height, s = this.sky || (this.sky = SB.Scene.sky(this.track.theme, W, H));
      g.drawImage(s.sky, 0, 0);
      const deep = SB.clamp(vy / Math.max(1, this.track.h - H / this.px), 0, 1); // 0 at the top of the track, 1 at the bottom
      for (const [c, k, base] of s.strips) {
        const y = Math.round(H * (base - deep * k * 0.9)); let x = -((vx * this.px * k) % c.width);
        for (; x < W; x += c.width) g.drawImage(c, Math.round(x), y);
        if (y + c.height < H && k > 0.3) { g.fillStyle = this.th.floor; g.fillRect(0, y + c.height, W, H); }
      }
    }
    chunk(cx, cy) {
      const key = cx + ',' + cy;
      let c = this.chunks.get(key);
      if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
      const p = this.px;
      c = document.createElement('canvas'); c.width = c.height = Math.ceil(CH * p) + 1;
      const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'butt';
      g.scale(p, p); g.translate(-cx * CH, -cy * CH);
      SB.Scene.chunk(g, this.track, cx * CH, cy * CH, CH, { painting, PROPS });
      this.chunks.set(key, c);
      if (this.chunks.size > 90) this.chunks.delete(this.chunks.keys().next().value);
      return c;
    }
    // one square just out of sight, drawn before it's needed, so nothing stutters as it comes in
    ahead(left, top, W, H) {
      const x0 = Math.floor(left / CH) - 1, y0 = Math.floor(top / CH) - 1, x1 = Math.floor((left + W) / CH) + 1, y1 = Math.floor((top + H) / CH) + 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x * CH < this.track.w && y * CH < this.track.h && !this.chunks.has(x + ',' + y)) { this.chunk(x, y); return; }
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
      this.ahead(left, top, W / px, H / px);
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
      const g = this.g, tr = w.track, ink = (lw = 0.07) => { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }, glow = SB.Scene.glow;
      const line = (c, lw, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); };
      for (const b of tr.boosts) if (on(b.x, b.y)) { // a pad of light set in the floor, and arrows standing over it
        const y = b.y + 1, d = b.dir, m = b.x + b.w / 2;
        g.save(); g.globalCompositeOperation = 'lighter'; g.translate(m, y - 0.2); g.scale(1, 0.42); glow(g, 0, 0, b.w * 0.95, '#2f8dff', 'aa'); g.restore();
        g.beginPath(); g.moveTo(b.x + 0.12, y - 0.32); g.lineTo(b.x + b.w + 0.12, y - 0.32); g.lineTo(b.x + b.w - 0.12, y + 0.16); g.lineTo(b.x - 0.12, y + 0.16); g.closePath(); g.fillStyle = '#17366e'; g.fill(); ink(0.09); g.strokeStyle = '#56c8ff'; g.lineWidth = 0.045; g.stroke();
        for (let i = 0; i < b.w * 2; i++) { const n = d > 0 ? i : b.w * 2 - 1 - i, lit = (Math.floor(t * 14) - n + 60) % (b.w * 2) < 2, x = b.x + 0.25 + i / 2; g.beginPath(); g.moveTo(x - 0.16 * d, y - 0.27); g.lineTo(x + 0.02 * d, y - 0.27); g.lineTo(x + 0.22 * d, y - 0.08); g.lineTo(x - 0.02 * d, y + 0.11); g.lineTo(x - 0.2 * d, y + 0.11); g.lineTo(x + 0.02 * d, y - 0.08); g.closePath(); g.fillStyle = lit ? '#eaffff' : '#39a4ff'; g.fill(); }
      }
      for (const s of tr.springs) if (on(s.x, s.y)) { // a launch pad under a column of light
        const k = s.hit !== undefined && w.t >= s.hit ? Math.max(0, 1 - (w.t - s.hit) * 3) : 0, y = s.y + 1, m = s.x + 1, h = 4.2 + k * 5;
        g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(0, y, 0, y - h); q.addColorStop(0, k ? '#9fe8ffd0' : '#3f9dff90'); q.addColorStop(1, '#2f7dff00'); g.fillStyle = q; g.beginPath(); g.moveTo(m - 0.85, y - 0.15); g.lineTo(m - 1.15, y - h); g.lineTo(m + 1.15, y - h); g.lineTo(m + 0.85, y - 0.15); g.fill();
        for (let i = 0; i < 4; i++) { const f = (t * (0.7 + k) + i / 4) % 1, a = y - 0.4 - f * (h - 0.8); g.globalAlpha = (1 - f) * 0.9; line('#bff2ff', 0.13, [m - 0.5, a], [m, a - 0.4], [m + 0.5, a]); } g.globalAlpha = 1; glow(g, m, y - 0.15, 1.7, '#3f9dff', 'aa'); g.restore();
        const lift = k * 0.35; g.beginPath(); g.ellipse(m, y + 0.02, 1.12, 0.26, 0, 0, 7); g.fillStyle = '#3b4056'; g.fill(); ink(0.09); if (lift) { g.fillStyle = '#8a90a5'; g.fillRect(m - 0.25, y - lift, 0.5, lift); }
        g.beginPath(); g.ellipse(m, y - 0.08 - lift, 0.95, 0.2, 0, 0, 7); g.fillStyle = '#1f5fc4'; g.fill(); ink(0.06); g.beginPath(); g.ellipse(m, y - 0.1 - lift, 0.68, 0.12, 0, 0, 7); g.fillStyle = k ? '#ffffff' : '#7fdcff'; g.fill();
      }
      for (const s of tr.spikes) if (on(s.x, s.y, 9)) { // a red beam just over the floor, between two posts
        const y = s.y + 1, a = s.x - 0.02, b = s.x + s.w + 0.02, f = 0.85 + Math.sin(t * 31) * 0.15;
        g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(0, y - 0.95, 0, y + 0.1); q.addColorStop(0, '#ff203000'); q.addColorStop(0.5, '#ff2030a0'); q.addColorStop(1, '#ff203000'); g.fillStyle = q; g.fillRect(a, y - 0.95, b - a, 1.05); g.restore();
        for (const h of [0.52, 0.22]) { line('#ff2b3c', 0.15 * f, [a, y - h], [b, y - h]); line('#ffe0dc', 0.05, [a, y - h], [b, y - h]); }
        for (const [x, d] of [[a, 1], [b, -1]]) { g.beginPath(); g.roundRect(x - 0.22, y - 0.78, 0.44, 0.88, 0.09); g.fillStyle = '#565a6b'; g.fill(); ink(); g.fillStyle = '#8d92a4'; g.fillRect(x - 0.14, y - 0.7, 0.1, 0.7); g.beginPath(); g.roundRect(x - 0.28, y - 0.02, 0.56, 0.18, 0.05); g.fillStyle = '#e9ae2b'; g.fill(); ink(0.06); for (const h of [0.52, 0.22]) { g.beginPath(); g.arc(x + d * 0.16, y - h, 0.1, 0, 7); g.fillStyle = '#ff6a5f'; g.fill(); ink(0.045); } }
      }
      for (const q of w.gates) if (on(q.x, q.y, 8)) { // a steel shutter, and the plate that drops it
        const k = q.shut ? 1 : 0; q.show = (q.show || 0) + (k - (q.show || 0)) * 0.3;
        const y = q.pad.y + 0.5, c = q.shut ? '#ff4b3e' : '#58f0a0'; g.beginPath(); g.roundRect(q.pad.x - 0.08, y - 0.12, q.pad.w + 0.16, 0.26, 0.06); g.fillStyle = '#3b4056'; g.fill(); ink(); g.beginPath(); g.roundRect(q.pad.x + 0.06, y - 0.24 + k * 0.12, q.pad.w - 0.12, 0.2, 0.06); g.fillStyle = c; g.fill(); ink(0.05);
        g.save(); g.globalCompositeOperation = 'lighter'; glow(g, q.pad.x + q.pad.w / 2, y - 0.1, 1, c, '70'); g.restore();
        const h = Math.max(0.3, q.h * q.show); g.save(); g.beginPath(); g.rect(q.x, q.y, q.w, h); g.clip(); for (let i = 0; i * 0.36 < q.h; i++) { const yy = q.y + h - (i + 1) * 0.36; g.fillStyle = i ? (i % 2 ? '#8a90a3' : '#777d91') : '#e9ae2b'; g.fillRect(q.x, yy, q.w, 0.36); if (!i) { g.fillStyle = '#26202b'; for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(q.x + j * 0.4 + 0.15, yy); g.lineTo(q.x + j * 0.4 + 0.35, yy); g.lineTo(q.x + j * 0.4 + 0.17, yy + 0.36); g.lineTo(q.x + j * 0.4 - 0.03, yy + 0.36); g.fill(); } } line('#3b3f4e', 0.05, [q.x, yy], [q.x + q.w, yy]); g.fillStyle = '#ffffff30'; g.fillRect(q.x, yy + 0.05, q.w, 0.06); } g.restore(); g.beginPath(); g.rect(q.x, q.y, q.w, h); ink(0.1);
      }
      if (w.itemsOn) for (const c of w.crates) if (!c.back && on(c.x, c.y)) { // a glowing cube, turning
        g.save(); g.translate(c.x, c.y + Math.sin(t * 3 + c.x) * 0.1);
        g.globalCompositeOperation = 'lighter'; glow(g, 0, 0, 1.75, '#ff9a2e', '99'); g.fillStyle = '#ffd06a26'; for (let i = 0; i < 6; i++) { const a = t * 0.5 + i * 1.047; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1.7, Math.sin(a) * 1.7); g.lineTo(Math.cos(a + 0.24) * 1.7, Math.sin(a + 0.24) * 1.7); g.fill(); } g.globalCompositeOperation = 'source-over';
        g.rotate(Math.sin(t * 1.7 + c.x) * 0.06); const S = 0.62, D = 0.24;
        g.beginPath(); g.moveTo(-S, -S + D / 2); g.lineTo(-S + D, -S - D / 2); g.lineTo(S + D, -S - D / 2); g.lineTo(S, -S + D / 2); g.closePath(); g.fillStyle = '#d9dce6'; g.fill(); ink(0.06); g.beginPath(); g.moveTo(S, -S + D / 2); g.lineTo(S + D, -S - D / 2); g.lineTo(S + D, S - D); g.lineTo(S, S); g.closePath(); g.fillStyle = '#5b6072'; g.fill(); ink(0.06);
        g.beginPath(); g.rect(-S, -S + D / 2, S * 2, S * 2 - D / 2); g.fillStyle = '#8c92a6'; g.fill(); ink(); const f = g.createLinearGradient(0, -S, 0, S); f.addColorStop(0, '#ffe58a'); f.addColorStop(0.6, '#ffa52e'); f.addColorStop(1, '#e0601f'); g.beginPath(); g.roundRect(-S + 0.15, -S + D / 2 + 0.14, S * 2 - 0.3, S * 2 - D / 2 - 0.28, 0.1); g.fillStyle = f; g.fill(); ink(0.05);
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(x * (S - 0.08), y * (S - 0.08) + (y < 0 ? D / 2 : 0), 0.045, 0, 7); g.fillStyle = '#2a2d3a'; g.fill(); }
        g.font = '400 0.98px Bangers, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#7a2c12'; g.lineWidth = 0.16; g.strokeText('?', -0.02, 0.09); g.fillStyle = '#fffbe8'; g.fillText('?', -0.02, 0.09); g.restore();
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
      const k = 0.0245;
      if (r.ground) { g.fillStyle = '#160c1a50'; g.beginPath(); g.ellipse(0, 0.04, 0.85, 0.13, 0, 0, 7); g.fill(); }
      if (Math.abs(r.vx) > C.RUN * 0.9 && !r.stun && !r.ice && r.pose !== 'butt') this.streaks(r, p, t, hot);
      g.save();
      const lean = r.ground && r.ramp ? Math.atan(-r.ramp) * 0.5 : 0; g.rotate(lean);
      g.scale(k * (Math.abs(s.face) < 0.2 ? 0.2 * Math.sign(s.face || 1) : s.face), k);
      if (r.car > 0) { g.save(); g.translate(0, 4); CAR(g, t, false); g.restore(); }
      let hook; if (r.hook) hook = SB.clamp(Math.atan2((r.hook.x - r.x) * r.face, -(r.hook.y - r.y + 1.75)), -1.5, 1.5);
      LOOK.draw(g, p.look, pose, { t: t + r.i * 0.37, run: s.run, v, hook, rim: LOOK.mix(p.color, '#fff4dc', 0.35), thin: 0.42 });
      const hand = LOOK.hand;
      if (r.car > 0) { g.save(); g.translate(0, 4); CAR(g, t, true); g.restore(); }
      g.restore();
      if (r.hook || r.miss) { // the rope runs from the hand to where it caught
        const h = r.hook || r.miss, m = g.getTransform().inverse(), x = m.a * hand[0] + m.c * hand[1] + m.e, y = m.b * hand[0] + m.d * hand[1] + m.f, hx = h.x - r.x, hy = h.y - r.y;
        g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#2f9dff55'; g.lineWidth = 0.42; g.stroke(); g.restore(); g.strokeStyle = '#39a4ff'; g.lineWidth = 0.15; g.stroke(); g.strokeStyle = '#e4faff'; g.lineWidth = 0.07; g.stroke();
        g.save(); g.translate(hx, hy); g.rotate(Math.atan2(hy - y, hx - x)); g.beginPath(); g.moveTo(-0.5, 0); g.lineTo(0.05, 0); g.moveTo(-0.28, -0.36); g.quadraticCurveTo(0.2, -0.34, 0.1, 0); g.quadraticCurveTo(0.2, 0.34, -0.28, 0.36); g.strokeStyle = INK; g.lineWidth = 0.24; g.stroke(); g.strokeStyle = '#aab0c2'; g.lineWidth = 0.12; g.stroke(); g.restore();
      }
      if (r.ice > 0) { g.fillStyle = '#9feaff90'; g.strokeStyle = '#e9fdff'; g.lineWidth = 0.1; g.beginPath(); g.roundRect(-0.95, -2.4, 1.9, 2.45, 0.2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-0.55, -1.6); g.lineTo(-0.2, -1.8); g.moveTo(-0.55, -1.2); g.lineTo(0.1, -1.72); g.stroke(); }
      if (r.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(g, Math.cos(a) * 0.65, -1.72 + Math.sin(a) * 0.16, 0.19, '#ffd84d'); }
      g.globalAlpha = 1;
      // whose it is
      if (!won) {
        const y = (r.pose === 'slide' || r.pose === 'butt' ? -2 : -3) - (r.i % 3) * 0.56; // three heights, so names in a bunch can be read
        g.font = 'italic 400 0.6px Bangers, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 0.15; g.strokeStyle = INK; g.strokeText(p.name, 0, y - 0.12); g.fillStyle = p.color; g.fillText(p.name, 0, y - 0.12);
        g.beginPath(); g.moveTo(-0.17, y + 0.02); g.lineTo(0.17, y + 0.02); g.lineTo(0, y + 0.24); g.closePath(); g.fill();
      }
      g.restore();
    }

    // ---- little bits: dust, sparks, confetti ---------------------------------------------------------------
    bit(x, y, vx, vy, color, life, size, kind = 'dot', grav = 0, behind = true) { if (this.bits.length < 420) this.bits.push({ x, y, vx, vy, color, life, max: life, size, kind, grav, behind, r: Math.random() * 6, vr: (Math.random() - 0.5) * 9 }); }
    burst(x, y, colors, n, speed, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = speed * (0.3 + Math.random() * 0.7); this.bit(x, y, Math.cos(a) * v, Math.sin(a) * v, colors[i % colors.length], (o.life || 0.6) * (0.6 + Math.random() * 0.6), o.size || 0.2, o.kind || 'dot', o.grav || 0, false); } }
    // lines of light hanging in the air behind someone at full speed
    streaks(r, p, t, hot) {
      const g = this.g, d = -Math.sign(r.vx), c = p.look.trail === 'ribbon' ? LOOK.light(LOOK.COLORS[p.look.suitC], 0.25) : p.look.trail === 'streaks' ? LOOK.light(LOOK.COLORS[p.look.suitC2], 0.25) : p.color, L = hot ? 1.7 : 1;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) { const k = (i * 0.618 + Math.floor(t * 9 + i * 0.37) * 0.381) % 1, y = -0.35 - i * 0.27, len = (1.3 + k * 2) * L, q = g.createLinearGradient(d * 0.1, 0, d * len, 0); q.addColorStop(0, c + 'b0'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.beginPath(); g.moveTo(d * 0.1, y - 0.05); g.lineTo(d * len, y); g.lineTo(d * 0.1, y + 0.05); g.fill(); }
      g.restore();
      const s = this.seen.get(r.id); if (p.look.trail !== 'ribbon' || !s) return;
      s.hist.push([r.x, r.y - 1.3 + Math.sin(t * 9) * 0.25]); if (s.hist.length > 26) s.hist.shift();
      if (Math.hypot(s.hist[0][0] - r.x, s.hist[0][1] - r.y) > 14) s.hist.length = 0;
      const h = s.hist; if (h.length < 4) return;
      g.beginPath(); h.forEach(([x, y], i) => g.lineTo(x - r.x, y - r.y - 0.24 * i / h.length)); for (let i = h.length - 1; i >= 0; i--) g.lineTo(h[i][0] - r.x, h[i][1] - r.y + 0.24 * i / h.length); g.closePath(); g.globalAlpha *= 0.8; g.fillStyle = c; g.fill(); g.strokeStyle = '#ffffff90'; g.lineWidth = 0.04; g.stroke(); g.globalAlpha /= 0.8;
      if (Math.random() < 0.4) this.bit(h[0][0] + Math.random() * 2, h[0][1], 0, 0, '#fff6d8', 0.5, 0.2, 'star');
    }
    trail(look, r, run) {
      const kind = look.trail;
      if (kind === 'streaks' || kind === 'ribbon') { if (Math.random() < 0.5) this.bit(r.x - r.face * 0.4, r.y - 0.2 - Math.random() * 1.8, -r.vx * 0.1, (Math.random() - 0.5) * 2, '#d8f6ff', 0.35, 0.1); return; }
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
        else if (b.kind === 'puff') { g.beginPath(); g.ellipse(b.x, b.y, 0.4 + 0.8 * (1 - k), 0.16 + 0.3 * (1 - k), 0, 0, 7); g.strokeStyle = b.color; g.lineWidth = 0.05 + 0.2 * k; g.stroke(); }
        else if (b.kind === 'star') star(g, b.x, b.y, s, b.color, b.r);
        else if (b.kind === 'zap') { g.save(); g.translate(b.x, b.y); g.rotate(b.r * 0.2); g.beginPath(); g.moveTo(-s * 1.6, -s * 0.3); g.lineTo(s * 0.2, -s * 0.5); g.lineTo(-s * 0.2, s * 0.2); g.lineTo(s * 1.6, s * 0.1); g.strokeStyle = b.color; g.lineWidth = 0.11; g.stroke(); g.restore(); }
        else if (b.kind === 'feather') { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.beginPath(); g.ellipse(0, 0, s * 1.3, s * 0.4, 0, 0, 7); g.fill(); g.restore(); }
        else if (b.kind === 'ghost') { g.save(); g.globalAlpha = k * 0.5; g.translate(b.x, b.y); g.scale(0.0245 * b.face, 0.0245); LOOK.draw(g, b.look, b.pose, { run: b.run, v: 1, flat: b.color }); g.restore(); }
        else { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.abs(Math.cos(b.r * 1.7)) + 0.15); g.fillRect(-s, -s * 0.6, s * 2, s * 1.2); g.restore(); }
      }
      g.globalAlpha = 1;
    }
    // what just happened in the race
    event(e, people) {
      const p = e.id && people(e.id), col = p ? p.color : '#fff';
      switch (e.type) {
        case 'land': for (const d of [-1, 1]) for (let i = 0; i < 3; i++) this.bit(e.x, e.y - 0.05, d * (1 + Math.random() * 3), -Math.random() * 1.500, '#ffffffc0', 0.35, 0.18); break;
        case 'airjump': this.bit(e.x, e.y, 0, 0, '#ffffff', 0.28, 1, 'puff'); this.burst(e.x, e.y, ['#fff'], 5, 2.5, { life: 0.25, size: 0.12 }); break;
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
  SB.Renderer = Renderer; SB.ITEM_ART = ITEM; SB.SCENE_BITS = { painting, PROPS }; 
})();
