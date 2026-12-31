// Speedy Bois — the scenery, drawn like a comic: a painted sky, city blocks sliding by behind,
// and the track itself in brick, concrete, girders and hazard stripes. Everything here is drawn
// once onto its own canvas (render.js keeps them), so it can be as detailed as it likes.
(function () {
  'use strict';
  const { T, RAMP } = SB, INK = '#1d141f';
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const { mix } = LOOK, dark = (c, k) => mix(c, '#160e1c', k), light = (c, k) => mix(c, '#fff3dc', k);
  const THEMES = {
    city: { sky: ['#54478a', '#96598f', '#e27a66', '#f9b05e', '#ffd987'], glow: '#ffe7a0', haze: '#f0a06a', ground: '#6a403b', brick: '#8a4f45', mortar: '#432930', top: '#bdaa93', topDark: '#8d7b6c', pillar: '#a8957f', steel: '#50515f', stripe: '#e9ae2b', ledge: '#e9ae2b', cave: '#5a3436', hook: '#f0b93a', gate: '#cf2430', floor: '#5a3a48' },
    lair: { sky: ['#0c2233', '#0f3a49', '#17606a', '#2b8d87', '#5fc9ab'], glow: '#a6ffd9', haze: '#2f9d92', ground: '#3d4558', brick: '#4b556b', mortar: '#252b3b', top: '#9aa6ba', topDark: '#667188', pillar: '#6d788e', steel: '#454c60', stripe: '#e9ae2b', ledge: '#e9ae2b', cave: '#143c46', hook: '#f0b93a', gate: '#cf2430', floor: '#0c2f3a' },
    museum: { sky: ['#141a48', '#2a357f', '#4f5cae', '#8d86c4', '#d9a9b4'], glow: '#ffdfe0', haze: '#7f7cc0', ground: '#756a83', brick: '#887c96', mortar: '#4b4259', top: '#efe2c8', topDark: '#b9a585', pillar: '#d2c2a6', steel: '#5d5470', stripe: '#c9973d', ledge: '#c98a3c', cave: '#64293a', hook: '#f0b93a', gate: '#1fa3a8', floor: '#2b2f68' },
  };

  // ---- small helpers: g is always passed in, sizes are in whatever units g is scaled to ----------------
  const ink = (g, w, c = INK) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const poly = (g, pts, fill, w = 0) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (w) ink(g, w); };
  const box = (g, x, y, w, h, fill, lw = 0, r = 0) => { g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (lw) ink(g, lw); };
  const line = (g, w, c, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); ink(g, w, c); };
  const dot = (g, x, y, r, c, w = 0) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); if (w) ink(g, w); };
  const down = (g, y0, y1, ...c) => { const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
  const across = (g, x0, x1, ...c) => { const q = g.createLinearGradient(x0, 0, x1, 0); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
  const glow = (g, x, y, r, c, a = 'cc') => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c + a); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  function lattice(g, x0, y0, x1, y1, w, n, c, lw) { // a girder of crossed bars between two points
    const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L * w, ny = (x1 - x0) / L * w, at = (k, s) => [x0 + (x1 - x0) * k + nx * s, y0 + (y1 - y0) * k + ny * s];
    const bars = () => { g.beginPath(); for (let i = 0; i < n; i++) { g.moveTo(...at(i / n, i % 2 ? 1 : 0)); g.lineTo(...at((i + 1) / n, i % 2 ? 0 : 1)); } };
    const rails = () => { g.beginPath(); g.moveTo(...at(0, 0)); g.lineTo(...at(1, 0)); g.moveTo(...at(0, 1)); g.lineTo(...at(1, 1)); };
    bars(); ink(g, lw * 1.9); bars(); ink(g, lw * 0.8, dark(c, 0.25)); rails(); ink(g, lw * 2.6); rails(); ink(g, lw * 1.4, c);
  }
  function crack(g, x, y, s, seed, lw, c) { g.beginPath(); g.moveTo(x, y); let a = hash(seed, 1) * 6; for (let i = 0; i < 5; i++) { a += (hash(seed, i + 3) - 0.5) * 1.8; x += Math.cos(a) * s; y += Math.sin(a) * s; g.lineTo(x, y); if (i === 2) { g.lineTo(x + s * 0.7, y - s * 0.5); g.moveTo(x, y); } } ink(g, lw, c); }
  // a sash window; u is the size of its details
  function pane(g, x, y, w, h, lit, u, trim) {
    box(g, x - u * 0.5, y - u * 0.5, w + u, h + u, dark(trim, 0.45), u * 0.3);
    g.fillStyle = lit ? down(g, y, y + h, '#ffe3a0', '#e9a552') : down(g, y, y + h, '#4a5a78', '#2b3148'); g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); poly(g, [[x + w * 0.1, y + h * 0.5], [x + w * 0.7, y], [x + w, y], [x + w * 0.15, y + h * 0.72]], lit ? '#fff4cf80' : '#8fa5c840'); g.restore();
    line(g, u * 0.42, dark(trim, 0.5), [x, y + h * 0.5], [x + w, y + h * 0.5]);
    box(g, x, y, w, h, null, u * 0.3);
    box(g, x - u * 0.9, y - u * 1.6, w + u * 1.8, u * 1.3, trim, u * 0.28); box(g, x - u * 0.8, y + h + u * 0.35, w + u * 1.6, u * 0.8, trim, u * 0.28);
  }
  const bricks = (g, x, y, w, h, bw, bh, c, seed, n, lw) => { // a few courses showing here and there
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath();
    for (let i = 0; i < n; i++) { const r = Math.floor(hash(seed, i) * (h / bh)), q = Math.floor(hash(seed + 9, i) * (w / bw - 1)); for (let k = 0; k < 2 + hash(seed, i + 50) * 3; k++) { const bx = x + (q + (k % 2 ? 0.5 : 0) + (k > 2 ? 1 : 0)) * bw, by = y + (r + k) * bh; if (bx + bw < x + w && by + bh < y + h) g.rect(bx, by, bw, bh); } }
    g.stroke();
  };
  const TAGS = ['ZOOM', 'KRSH', 'FAST', 'ROOF', 'SWNG', 'BOIS', 'WHAM', 'DASH'];
  function graffiti(g, x, y, s, seed) { // fat letters with an outline, a glow and drips
    const c = [['#56c8c0', '#1f6f86'], ['#e56aa8', '#6b2f86'], ['#f2b63a', '#b0402f'], ['#7bd06a', '#256a56']][Math.floor(hash(seed, 2) * 4)], word = TAGS[Math.floor(hash(seed, 4) * TAGS.length)];
    g.save(); g.translate(x, y); g.rotate(-0.05 - hash(seed, 3) * 0.08); g.scale(s, s); g.font = "400 1px Bangers, Rubik, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.78;
    [...word].forEach((ch, i) => { g.save(); g.translate((i - (word.length - 1) / 2) * 0.74, (i % 2 ? 0.06 : -0.05)); g.rotate((hash(seed, i + 8) - 0.5) * 0.3); g.scale(1.25, 1.1); g.lineJoin = 'round'; g.strokeStyle = c[1]; g.lineWidth = 0.3; g.strokeText(ch, 0.03, 0.03); g.strokeStyle = INK; g.lineWidth = 0.13; g.strokeText(ch, 0, 0); g.fillStyle = down(g, -0.4, 0.4, light(c[0], 0.35), c[0], c[1]); g.fillText(ch, 0, 0); g.restore(); });
    g.strokeStyle = c[1]; g.lineWidth = 0.045; for (let i = 0; i < 4; i++) { const a = (hash(seed, i + 20) - 0.5) * 2.6; g.beginPath(); g.moveTo(a, 0.42); g.lineTo(a, 0.6 + hash(seed, i + 30) * 0.4); g.stroke(); }
    g.restore();
  }
  function pipe(g, w, ...p) { // a steel pipe round its corners, with collars
    const d = () => { g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) g.arcTo(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], w * 0.9); g.lineTo(...p[p.length - 1]); };
    g.lineCap = 'butt'; d(); ink(g, w + 0.12); d(); ink(g, w, '#5a5d6b'); g.save(); g.translate(-w * 0.1, -w * 0.12); d(); ink(g, w * 0.55, '#7b7f8e'); g.translate(-w * 0.04, -w * 0.08); d(); ink(g, w * 0.16, '#b9bcc8'); g.restore();
    for (let i = 0; i < p.length - 1; i++) { const [x0, y0] = p[i], [x1, y1] = p[i + 1], L = Math.hypot(x1 - x0, y1 - y0); for (const q of L > w * 5 ? [w * 1.3, L - w * 1.3] : [L / 2]) { const k = q / L; g.save(); g.translate(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); g.rotate(Math.atan2(y1 - y0, x1 - x0)); box(g, -w * 0.16, -w * 0.66, w * 0.32, w * 1.32, '#6d707f', 0.06, w * 0.08); g.restore(); } }
    g.lineCap = 'round';
  }

  // ---- the city behind: u is a hundredth of the screen's height -------------------------------------------
  function cloud(g, x, y, w, h, c, lit) { // a long torn streak with a bright belly
    g.beginPath(); g.moveTo(x - w, y); const n = 9;
    for (let i = 0; i <= n; i++) { const k = i / n, a = Math.sin(k * Math.PI); g.quadraticCurveTo(x - w + (k - 0.5 / n) * 2 * w, y - h * a * (0.9 + hash(Math.round(x + y), i) * 1.3), x - w + k * 2 * w, y - h * a * 0.55); }
    g.quadraticCurveTo(x + w * 0.4, y + h * 0.45, x, y + h * 0.2); g.quadraticCurveTo(x - w * 0.5, y + h * 0.5, x - w, y); g.fillStyle = down(g, y - h * 1.6, y + h * 0.4, c, lit); g.fill();
  }
  function tower(g, u, x, base, w, h, c, lit, seed, near) { // glass and concrete, one side in the light
    const y = base - h, s = w * (0.24 + hash(seed, 6) * 0.14), left = hash(seed, 7) < 0.5, f0 = left ? x + s : x, fw = w - s;
    const front = down(g, y, base, c, mix(c, lit.haze, 0.62)), side = down(g, y, base, light(mix(c, lit.haze, 0.25), 0.08), mix(c, lit.haze, 0.75));
    if (hash(seed, 8) < 0.45) { box(g, x + w * 0.3, y - 3 * u, w * 0.36, 3.2 * u, front, near * u); if (hash(seed, 9) < 0.6) line(g, 0.35 * u, dark(c, 0.3), [x + w * 0.45, y - 3 * u], [x + w * 0.45, y - 11 * u]); }
    box(g, f0, y, fw, h, front, near * u); box(g, left ? x : x + fw, y, s, h, side, near * u);
    const style = hash(seed, 10), rows = Math.floor(h / (2.3 * u));
    for (let r = 1; r < rows; r++) { const wy = y + r * 2.3 * u; if (style < 0.5) { const n = Math.max(3, Math.round(fw / (2.1 * u))); for (let i = 0; i < n; i++) if (hash(seed * 17 + i, r) < 0.42) { g.fillStyle = hash(seed + i, r) < 0.7 ? lit.win : dark(c, 0.2); g.globalAlpha = 0.85 * (1 - r / rows * 0.55); g.fillRect(f0 + (i + 0.28) * fw / n, wy, fw / n * 0.62, 0.85 * u); } } else { let a = 0.06; while (a < 0.9) { const l = 0.08 + hash(seed + r, Math.round(a * 40)) * 0.3; if (hash(seed * 3 + r, Math.round(a * 50)) < 0.5) { g.fillStyle = lit.win; g.globalAlpha = 0.8 * (1 - r / rows * 0.55); g.fillRect(f0 + a * fw, wy, Math.min(l, 0.94 - a) * fw, 0.6 * u); } a += l + 0.05; } } }
    g.globalAlpha = 0.35; for (let r = 1; r < rows; r += 1) { g.fillStyle = dark(c, 0.2); g.fillRect((left ? x : x + fw) + s * 0.15, y + r * 2.3 * u, s * 0.7, 0.5 * u); } g.globalAlpha = 1;
  }
  function crane(g, u, x, base, h, dir, s = 1) {
    const c = '#b9742f', y = base - h; lattice(g, x - 1.1 * u * s, base, x - 1.1 * u * s, y, 2.2 * u * s, Math.round(h / (2.4 * u * s)), c, 0.3 * u);
    lattice(g, x - dir * 8 * u * s, y - 1.6 * u * s, x + dir * 24 * u * s, y - 3.4 * u * s, 1.7 * u * s, 18, c, 0.28 * u);
    line(g, 0.3 * u, dark(c, 0.3), [x - dir * 7 * u * s, y - 1.5 * u * s], [x, y - 7 * u * s], [x + dir * 17 * u * s, y - 3 * u * s]);
    box(g, x - 1.7 * u * s, y - 2.6 * u * s, 3.4 * u * s, 3 * u * s, '#d08a35', 0.28 * u); box(g, x - dir * 8 * u * s - 1.6 * u * s, y - 2.4 * u * s, 3.2 * u * s, 3 * u * s, '#8a5a34', 0.28 * u);
    const hx = x + dir * 19 * u * s; line(g, 0.22 * u, INK, [hx, y - 2.6 * u * s], [hx, y + 4 * u * s]); g.beginPath(); g.arc(hx, y + 5 * u * s, 0.9 * u * s, -1, 3); ink(g, 0.45 * u, dark(c, 0.35));
  }
  function block(g, u, x, y, w, base, seed, th) { // an old brick house on a corner: a front, and a side going away
    const wall = ['#94534a', '#7d4646', '#8a5a4c', '#74424a'][seed % 4], trim = '#b79c80', left = seed % 2 === 0, s = w * 0.27, fx = left ? x + s : x, fw = w - s, h = base - y, lw = 0.32 * u, slip = 5 * u;
    const front = down(g, y, base, wall, dark(wall, 0.12), mix(wall, th.haze, 0.35)), side = down(g, y, base, light(wall, 0.12), wall, mix(wall, th.haze, 0.45));
    const sx0 = left ? x : fx + fw, sx1 = left ? fx : x + w; // the side slopes down as it goes back
    poly(g, [[sx0, y + (left ? slip : 0)], [sx1, y + (left ? 0 : slip)], [sx1, base], [sx0, base]], side, lw); box(g, fx, y, fw, h, front, lw);
    bricks(g, fx + u, y + 6 * u, fw - 2 * u, h - 8 * u, 2 * u, 0.95 * u, dark(wall, 0.4), seed * 7, 16, 0.18 * u);
    const cols = Math.max(2, Math.round(fw / (9 * u))), ww = 4 * u, wh = 6.4 * u;
    for (let r = 0; r * 12 * u + 8 * u < h; r++) {
      for (let i = 0; i < cols; i++) pane(g, fx + (i + 0.5) * fw / cols - ww / 2, y + 8 * u + r * 12 * u, ww, wh, hash(seed * 5 + i, r) < 0.42, 0.75 * u, trim);
      const n = 2; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, wx = sx0 + (sx1 - sx0) * k, dy = slip * (left ? 1 - k : k); g.save(); g.transform(1, (left ? -1 : 1) * slip / s, 0, 1, wx - s * 0.13, y + 8 * u + r * 12 * u + dy - (left ? -1 : 1) * slip * 0.13); pane(g, 0, 0, s * 0.26, wh, hash(seed * 11 + i, r) < 0.6, 0.6 * u, trim); g.restore(); }
    }
    for (let r = 0; r * 3 * u < h; r++) box(g, (left ? fx : fx + fw) - (r % 2 ? 1 : 0.7) * u, y + 3 * u + r * 3 * u, (r % 2 ? 2 : 1.4) * u, 2 * u, trim, 0.2 * u); // the corner stones
    poly(g, [[sx0 - (left ? 1 : 0) * u, y + (left ? slip : 0) - 2.6 * u], [sx1 + (left ? 0 : 1) * u, y + (left ? 0 : slip) - 2.6 * u], [sx1, y + (left ? 0 : slip) + 1.2 * u], [sx0, y + (left ? slip : 0) + 1.2 * u]], light(trim, 0.15), lw);
    box(g, fx - u, y - 2.8 * u, fw + 2 * u, 1.6 * u, light(trim, 0.12), lw); box(g, fx - 0.4 * u, y - 1.2 * u, fw + 0.8 * u, 2.4 * u, trim, lw); for (let i = 0; i < fw / (2.2 * u); i++) box(g, fx + (i * 2.2 + 0.5) * u, y - 0.4 * u, 0.9 * u, 1.9 * u, dark(trim, 0.25), 0.16 * u);
    const k = seed % 5, mx = fx + fw * 0.55;
    if (k === 0) { for (const d of [-3.4, 2.6]) box(g, mx + d * u, y - 9 * u, 0.8 * u, 6.4 * u, '#4b3d48', 0.2 * u); box(g, mx - 4.6 * u, y - 18 * u, 9.2 * u, 10 * u, across(g, mx - 5 * u, mx + 5 * u, '#6d5a66', '#9a7f7c', '#5a4957'), lw); for (const d of [-15, -11]) line(g, 0.3 * u, INK, [mx - 4.6 * u, y + d * u], [mx + 4.6 * u, y + d * u]); poly(g, [[mx - 5.4 * u, y - 18 * u], [mx, y - 23 * u], [mx + 5.4 * u, y - 18 * u]], '#7a6470', lw); }
    if (k === 1) { box(g, mx - 6 * u, y - 8.5 * u, 8 * u, 6 * u, '#7d6a70', lw); box(g, mx - 5 * u, y - 7 * u, 3 * u, 3 * u, '#4b4250', 0.2 * u); for (const d of [4, 6]) box(g, mx + d * u, y - 8 * u, 1.1 * u, 5.4 * u, '#6b5a62', 0.24 * u); }
    if (k === 2) { for (const d of [-7, 7]) line(g, 0.8 * u, INK, [mx + d * u, y - 2.6 * u], [mx + d * u, y - 8 * u]); g.save(); g.translate(mx, y - 14.5 * u); g.transform(1, 0.09, 0, 1, 0, 0); box(g, -10 * u, -6.5 * u, 20 * u, 13 * u, '#3b3340', lw); box(g, -9 * u, -5.5 * u, 18 * u, 11 * u, across(g, -9 * u, 9 * u, '#2f8f94', '#e8a24a', '#c9503f')); poly(g, [[-9 * u, 3 * u], [2 * u, -5.5 * u], [7 * u, -5.5 * u], [-5 * u, 5.5 * u], [-9 * u, 5.5 * u]], '#fff1c040'); g.font = `400 ${7 * u}px Bangers, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3d6'; g.fillText('ZIP COLA', 0, 0.4 * u, 16 * u); g.restore(); }
    if (k === 3) { const nx = left ? x - 1.5 * u : x + w - 1.5 * u; glow(g, nx + 1.5 * u, y + 20 * u, 12 * u, '#58d8f0', '66'); box(g, nx, y + 10 * u, 4.4 * u, 19 * u, '#26304c', 0.3 * u, u); box(g, nx + 0.6 * u, y + 10.6 * u, 3.2 * u, 17.8 * u, null, 0); ink(g, 0.35 * u, '#62e2f5'); g.font = `400 ${4 * u}px Bangers, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff8fb0'; [...'DINER'].forEach((ch, i) => g.fillText(ch, nx + 2.2 * u, y + (12.8 + i * 3.4) * u)); }
    if (k === 4) { const ex = fx + fw * 0.5; for (const r of [0, 1]) { const ey = y + (16 + r * 12) * u; line(g, 0.5 * u, '#3a2f3a', [ex - 5 * u, ey], [ex + 5 * u, ey]); for (let i = 0; i <= 8; i++) line(g, 0.24 * u, '#3a2f3a', [ex - 5 * u + i * 1.25 * u, ey], [ex - 5 * u + i * 1.25 * u, ey - 3.4 * u]); line(g, 0.34 * u, '#3a2f3a', [ex - 5 * u, ey - 3.4 * u], [ex + 5 * u, ey - 3.4 * u]); line(g, 0.4 * u, '#3a2f3a', [ex + 3 * u, ey], [ex - 3 * u, ey + 11 * u]); } }
  }

  const SKIES = {
    city(L, W, H, u, th) {
      const lit = { win: '#ffd27a', haze: th.haze };
      const sky = L(W, H, (g) => {
        const q = g.createLinearGradient(0, 0, 0, H * 0.82); th.sky.forEach((c, i) => q.addColorStop([0, 0.24, 0.5, 0.76, 1][i], c)); g.fillStyle = q; g.fillRect(0, 0, W, H);
        glow(g, W * 0.52, H * 0.7, H * 0.62, th.glow, 'd0');
        for (const [x, y, w, h, c, l] of [[0.12, 14, 34, 5, '#5d467e', '#8a5a8c'], [0.62, 9, 40, 6, '#614880', '#9a5e8c'], [0.92, 21, 30, 5, '#75507f', '#c77a7a'], [0.34, 27, 30, 5, '#96587f', '#f29a74'], [0.75, 33, 34, 4.4, '#b8627a', '#ffb27a'], [0.08, 37, 28, 4, '#c56a76', '#ffbd7c'], [0.5, 43, 26, 3, '#e08468', '#ffd08a'], [0.88, 48, 22, 2.6, '#ea9468', '#ffd98f']]) cloud(g, W * x, y * u, w * u, h * u, c, l);
        // printed dots in the top corners, as on old comic paper
        g.fillStyle = '#ffffff0c'; for (let y = 0; y < 16; y++) for (let x = 0; x < W / (1.5 * u); x++) { const r = 0.42 * u * (1 - y / 16); if (r > 0) { g.beginPath(); g.arc((x + (y % 2) / 2) * 1.5 * u, y * 1.3 * u, r, 0, 7); g.fill(); } }
      });
      const far = L(W * 1.25, 62 * u, (g, w, h) => { const n = Math.round(w / (9 * u)); for (let i = 0; i < n; i++) tower(g, u, i * w / n + u, h, w / n * (0.62 + hash(i, 4) * 0.5), (18 + hash(i, 5) * 26) * u, '#a4627c', lit, i + 5, 0); });
      const mid = L(W * 1.45, 84 * u, (g, w, h) => {
        const n = Math.round(w / (17 * u)); crane(g, u, w * 0.17, h, 56 * u, 1); crane(g, u, w * 0.71, h, 62 * u, -1, 0.9);
        for (let i = 0; i < n; i++) tower(g, u, i * w / n + 2 * u, h, w / n * (0.55 + hash(i, 14) * 0.3), (28 + hash(i, 15) * 32) * u, ['#6d4c74', '#7a5072', '#5f4870'][i % 3], lit, i + 40, 0.24);
      });
      const near = L(W * 1.7, 128 * u, (g, w, h) => {
        const n = Math.max(5, Math.round(w / (44 * u)));
        for (let i = 0; i < n; i++) block(g, u, i * w / n + 3 * u, (26 + hash(i, 25) * 22) * u, w / n * (0.72 + hash(i, 26) * 0.16), h, i + (i > 4 ? 1 : 0), th);
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = down(g, 20 * u, h, '#f0a06a26', '#f0a06a30', '#5a3a4899'); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      });
      return { sky, strips: [[far, 0.1, 0.34], [mid, 0.2, 0.17], [near, 0.36, 0.42]] };
    },
    lair(L, W, H, u, th) {
      const sky = L(W, H, (g) => {
        g.fillStyle = down(g, 0, H, '#0b2030', '#124353', '#1c6a70'); g.fillRect(0, 0, W, H); glow(g, W * 0.5, H * 0.62, H * 0.75, '#54d8b4', '80');
        // ribs of rock and steel going back into the hill
        for (let i = 0; i < 6; i++) { const k = i / 6, x = W * 0.5 * (1 - k), c = mix('#1f7276', '#0c2636', k); g.lineWidth = (3 + k * 5) * u; g.strokeStyle = c; g.beginPath(); g.moveTo(W / 2 - x - 8 * u, H); g.lineTo(W / 2 - x - 8 * u, H * 0.34); g.quadraticCurveTo(W / 2, -H * 0.1 - k * H * 0.3, W / 2 + x + 8 * u, H * 0.34); g.lineTo(W / 2 + x + 8 * u, H); g.stroke(); }
        const x = W * 0.29, y = 12 * u, w = W * 0.42, h = 40 * u;
        glow(g, W * 0.5, 32 * u, 52 * u, '#5fffd0', '50'); box(g, x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u, '#2c3a4c', 0.5 * u, u); box(g, x, y, w, h, down(g, y, y + h, '#0c4148', '#125a5c'), 0.4 * u);
        g.fillStyle = down(g, y, y + h, '#5ff0c4', '#2aa68c'); for (const s of [[[0.06, 0.2], [0.16, 0.12], [0.3, 0.16], [0.32, 0.3], [0.24, 0.42], [0.2, 0.5], [0.12, 0.4]], [[0.23, 0.54], [0.33, 0.58], [0.31, 0.74], [0.26, 0.9], [0.24, 0.72]], [[0.46, 0.2], [0.56, 0.14], [0.6, 0.28], [0.5, 0.36], [0.45, 0.3]], [[0.47, 0.42], [0.6, 0.42], [0.62, 0.56], [0.55, 0.8], [0.5, 0.6]], [[0.6, 0.18], [0.8, 0.1], [0.94, 0.2], [0.88, 0.42], [0.74, 0.5], [0.64, 0.36]], [[0.8, 0.66], [0.92, 0.64], [0.92, 0.78], [0.82, 0.8]]]) { g.beginPath(); s.forEach(([a, b], i) => { const [c, d] = s[(i + 1) % s.length]; const mx = x + (a + c) / 2 * w, my = y + (b + d) / 2 * h; if (i) g.quadraticCurveTo(x + a * w, y + b * h, mx, my); else g.moveTo(mx, my); }); g.quadraticCurveTo(x + s[0][0] * w, y + s[0][1] * h, x + (s[0][0] + s[1][0]) / 2 * w, y + (s[0][1] + s[1][1]) / 2 * h); g.fill(); }
        g.strokeStyle = '#a6ffe03a'; g.lineWidth = 0.22 * u; for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(x + i * w / 12, y); g.lineTo(x + i * w / 12, y + h); g.stroke(); } for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo(x, y + i * h / 7); g.lineTo(x + w, y + i * h / 7); g.stroke(); }
        for (const [a, b] of [[0.2, 0.3], [0.54, 0.24], [0.78, 0.34]]) { const cx = x + a * w, cy = y + b * h; glow(g, cx, cy, 7 * u, '#ff5a4e', '99'); g.beginPath(); g.arc(cx, cy, 2.4 * u, 0, 7); g.moveTo(cx - 4 * u, cy); g.lineTo(cx + 4 * u, cy); g.moveTo(cx, cy - 4 * u); g.lineTo(cx, cy + 4 * u); ink(g, 0.6 * u, '#ff6a5a'); }
      });
      const far = L(W * 1.3, 92 * u, (g, w, h) => { // rockets waiting in their gantries
        for (let i = 0; i < 4; i++) {
          const x = (i + 0.5) * w / 4, c = '#2b7f83'; lattice(g, x + 10 * u, h, x + 10 * u, 8 * u, 6 * u, 16, '#1f5f68', 0.35 * u); lattice(g, x + 10 * u, 30 * u, x - 1 * u, 30 * u, 2 * u, 5, '#1f5f68', 0.3 * u);
          g.beginPath(); g.moveTo(x - 7 * u, h); g.lineTo(x - 7 * u, 32 * u); g.quadraticCurveTo(x - 6 * u, 14 * u, x, 6 * u); g.quadraticCurveTo(x + 6 * u, 14 * u, x + 7 * u, 32 * u); g.lineTo(x + 7 * u, h); g.closePath(); g.fillStyle = across(g, x - 7 * u, x + 7 * u, '#174f5a', c, '#57b9ac', '#1f6670'); g.fill(); ink(g, 0.35 * u, '#0c2c38');
          box(g, x - 7 * u, 36 * u, 14 * u, 4 * u, '#b04a46', 0.3 * u); dot(g, x, 26 * u, 2.4 * u, '#bff7e2', 0.4 * u); for (let k = 0; k < 4; k++) line(g, 0.24 * u, '#0c2c3880', [x - 7 * u, (48 + k * 11) * u], [x + 7 * u, (48 + k * 11) * u]);
        }
      });
      const near = L(W * 1.6, 128 * u, (g, w, h) => { // machine halls: tanks, ducts, catwalks, lamps
        const n = Math.max(4, Math.round(w / (52 * u)));
        for (let i = 0; i < n; i++) {
          const x = i * w / n, k = w / n, y = (40 + hash(i, 61) * 14) * u; box(g, x + 4 * u, y, k * 0.62, h, down(g, y, h, '#3a5866', '#1c3543'), 0.4 * u);
          for (let r = 0; r < 6; r++) { line(g, 0.24 * u, '#16303c', [x + 4 * u, y + (12 + r * 13) * u], [x + 4 * u + k * 0.62, y + (12 + r * 13) * u]); for (let c = 0; c < 4; c++) { const q = hash(i * 7 + c, r); if (q < 0.45) { const a = x + 4 * u + (c + 0.25) * k * 0.155, b = y + (3 + r * 13) * u; if (q < 0.16) { box(g, a, b, k * 0.1, 6 * u, '#0f5a5c', 0.28 * u, 0.5 * u); line(g, 0.4 * u, '#6dffd0', [a + u, b + 3 * u], [a + k * 0.03, b + 3 * u], [a + k * 0.045, b + 1.4 * u], [a + k * 0.06, b + 4.6 * u], [a + k * 0.09, b + 3 * u]); } else if (q < 0.3) for (let z = 0; z < 4; z++) box(g, a, b + z * 1.6 * u, k * 0.1, 0.9 * u, '#15303c'); else { dot(g, a + 2 * u, b + 2 * u, 1.1 * u, '#ffcf5a', 0.25 * u); dot(g, a + 6 * u, b + 2 * u, 1.1 * u, '#ff6a5a', 0.25 * u); } } } }
          const tx = x + k * 0.82, ty = y - 10 * u; glow(g, tx, ty + 24 * u, 26 * u, '#5fffc4', '55'); box(g, tx - 7 * u, ty, 14 * u, 48 * u, across(g, tx - 7 * u, tx + 7 * u, '#1b8a74', '#6dffc8', '#2fb898', '#15705f'), 0.4 * u, 3 * u); for (const b of [0, 44]) box(g, tx - 8.4 * u, ty + b * u, 16.8 * u, 5 * u, across(g, tx - 8 * u, tx + 8 * u, '#4b5f6e', '#8ba3ac', '#3a4c5a'), 0.4 * u, u); for (let b = 0; b < 7; b++) { g.beginPath(); g.arc(tx + (hash(i, b) - 0.5) * 9 * u, ty + (9 + hash(b, i) * 32) * u, (0.5 + hash(b, 3) * 0.7) * u, 0, 7); ink(g, 0.24 * u, '#d8ffee'); }
          box(g, tx - 5 * u, ty + 49 * u, 10 * u, h, '#22404d', 0.4 * u);
        }
        lattice(g, 0, 78 * u, w, 78 * u, 5 * u, Math.round(w / (6 * u)), '#4f6f7a', 0.4 * u); g.save(); g.scale(u, u); pipe(g, 4, [-5, 36], [w / u + 5, 36]); g.restore();
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = down(g, 0, h, '#2f9d9233', '#0c2f3a99'); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      });
      return { sky, strips: [[far, 0.14, 0.2], [near, 0.34, 0.3]] };
    },
    museum(L, W, H, u, th) {
      const lit = { win: '#ffe2a0', haze: th.haze };
      const sky = L(W, H, (g) => {
        const q = g.createLinearGradient(0, 0, 0, H * 0.9); th.sky.forEach((c, i) => q.addColorStop(i / 4, c)); g.fillStyle = q; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 110; i++) dot(g, hash(i, 1) * W, hash(i, 2) * H * 0.55, (0.1 + hash(i, 9) * 0.22) * u, `rgba(255,255,255,${0.25 + hash(i, 3) * 0.7})`);
        const mx = W * 0.25, my = 25 * u; glow(g, mx, my, 40 * u, '#dfe6ff', '80'); dot(g, mx, my, 10 * u, '#f6f3e6'); g.save(); g.beginPath(); g.arc(mx, my, 10 * u, 0, 7); g.clip(); dot(g, mx - 3 * u, my - 2 * u, 10.5 * u, '#fffdf4'); for (const [a, b, r] of [[3, 3, 2.4], [-3, 4.5, 1.6], [1.5, -4.5, 1.4], [6, -1, 1.2]]) dot(g, mx + a * u, my + b * u, r * u, '#d9d6dc'); g.restore();
        for (const [x, y, w, h, c, l] of [[0.2, 31, 30, 4, '#39428c', '#7f86cc'], [0.7, 16, 40, 6, '#262f74', '#5a66b4'], [0.9, 36, 30, 5, '#4a529c', '#a197cf'], [0.5, 47, 34, 4, '#6a66ae', '#d2a9c4']]) cloud(g, W * x, y * u, w * u, h * u, c, l);
      });
      const far = L(W * 1.35, 80 * u, (g, w, h) => { const n = Math.round(w / (15 * u)); for (let i = 0; i < n; i++) tower(g, u, i * w / n + 2 * u, h, w / n * (0.55 + hash(i, 74) * 0.35), (22 + hash(i, 75) * 32) * u, ['#3b437f', '#46488c', '#343b78'][i % 3], lit, i + 90, 0.2); });
      const near = L(W * 1.6, 124 * u, (g, w, h) => { // the museum's own wings, lit from below
        const n = Math.max(2, Math.round(w / (86 * u))), st = '#6d6aa6';
        for (let i = 0; i < n; i++) {
          const x = i * w / n, k = w / n, m = x + k / 2; glow(g, m, 40 * u, 46 * u, '#ffe2a0', '40');
          g.beginPath(); g.arc(m, 34 * u, 15 * u, Math.PI, 0); g.closePath(); g.fillStyle = across(g, m - 15 * u, m + 15 * u, '#3f7f86', '#8fc9b8', '#4f9390', '#2f5f74'); g.fill(); ink(g, 0.4 * u); for (const a of [-0.66, -0.33, 0, 0.33, 0.66]) { g.beginPath(); g.ellipse(m, 34 * u, Math.abs(a) * 15 * u, 15 * u, 0, a < 0 ? Math.PI : -Math.PI / 2, a < 0 ? Math.PI * 1.5 : 0); ink(g, 0.25 * u, '#24505e'); }
          box(g, m - 1.6 * u, 13 * u, 3.2 * u, 6 * u, '#d9c08a', 0.3 * u); poly(g, [[m - 2.2 * u, 13 * u], [m, 7 * u], [m + 2.2 * u, 13 * u]], '#e8b84a', 0.3 * u); box(g, m - 17 * u, 34 * u, 34 * u, 8 * u, down(g, 34 * u, 42 * u, '#a49cc4', st), 0.36 * u); for (let q = 0; q < 7; q++) box(g, m + (-15 + q * 4.6) * u, 35.6 * u, 2.4 * u, 5 * u, q % 3 ? '#ffd98a' : '#39407a', 0.24 * u);
          box(g, x, 44 * u, k + 1, h, down(g, 44 * u, h, '#8d86b8', '#4a4a86'), 0.36 * u); box(g, x - 1, 41 * u, k + 2, 4 * u, '#b8add0', 0.36 * u); for (let q = 0; q < k / (3 * u); q++) box(g, x + (q * 3 + 0.6) * u, 45 * u, 1.5 * u, 1.6 * u, '#6b659c', 0.18 * u);
          const c = Math.round(k / (11 * u)); for (let q = 0; q < c; q++) { const a = x + (q + 0.5) * k / c; if (q % 2) { const lt = hash(i, q) < 0.6; g.beginPath(); g.moveTo(a - 3 * u, 76 * u); g.lineTo(a - 3 * u, 58 * u); g.arc(a, 58 * u, 3 * u, Math.PI, 0); g.lineTo(a + 3 * u, 76 * u); g.closePath(); g.fillStyle = lt ? down(g, 54 * u, 76 * u, '#fff0b8', '#e8a65a') : '#343a72'; g.fill(); ink(g, 0.4 * u); line(g, 0.3 * u, '#4a4478', [a, 55 * u], [a, 76 * u]); line(g, 0.3 * u, '#4a4478', [a - 3 * u, 64 * u], [a + 3 * u, 64 * u]); } else { box(g, a - 2 * u, 50 * u, 4 * u, 34 * u, across(g, a - 2 * u, a + 2 * u, '#7f78ac', '#cfc4dc', '#8f86b4', '#5f5a94'), 0.3 * u); box(g, a - 2.8 * u, 48 * u, 5.6 * u, 2.4 * u, '#c4b9d8', 0.3 * u); box(g, a - 2.8 * u, 83 * u, 5.6 * u, 2.6 * u, '#a59cc4', 0.3 * u); } }
          box(g, x - 1, 86 * u, k + 2, h, down(g, 86 * u, h, '#6a659c', '#33366e'), 0.36 * u);
        }
      });
      return { sky, strips: [[far, 0.14, 0.24], [near, 0.34, 0.38]] };
    },
  };

  // something standing on the track, with light from one side and a shadow at its foot
  const made = new Map();
  function prop(g, d, PROPS, th) {
    const k = Math.min(160, Math.ceil(Math.abs(g.getTransform().a) * d.s)), key = d.kind + th.haze + k;
    let c = made.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = 10 * k; c.height = 7 * k; const q = c.getContext('2d'); q.lineJoin = q.lineCap = 'round'; q.scale(k, k); q.translate(5, 6.7); PROPS[d.kind](q);
      q.globalCompositeOperation = 'source-atop'; q.fillStyle = across(q, -2.4, 2.4, '#1a0e2a70', '#1a0e2a10', th.haze + '55'); q.fillRect(-5, -7, 10, 8); q.fillStyle = down(q, -4, 0, '#fff0d022', '#1a0e2a00', '#1a0e2a60'); q.fillRect(-5, -7, 10, 8);
      made.set(key, c);
    }
    g.save(); g.translate(d.x, d.y - 0.12); g.fillStyle = '#160c1a55'; g.beginPath(); g.ellipse(0.1, 0, 1.7 * d.s, 0.16, 0, 0, 7); g.fill(); g.scale(d.s, d.s); g.drawImage(c, -5, -6.7, 10, 7); g.restore();
  }

  // ---- the track: one square of it, x0, y0 being its corner in tiles --------------------------------------
  function chunk(g, t, x0, y0, n, extra) {
    const th = THEMES[t.theme], city = t.theme === 'city', lair = t.theme === 'lair', gallery = t.theme === 'museum';
    const solid = (x, y) => { const q = t.at(x, y); return q === T.SOLID || q === T.HOOK; }, hard = (x, y) => solid(x, y) || !!RAMP[t.at(x, y)];
    const each = (f, m = 0) => { for (let y = y0 - m; y < y0 + n + m; y++) for (let x = x0 - m; x < x0 + n + m; x++) f(x, y, t.at(x, y)); };
    const all = (x, y, w, h, f) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!f(x + i, y + j)) return false; return true; };
    const indoors = (x, y) => { if (!gallery) return false; for (let j = y; j >= 0; j--) if (solid(x, j)) { if (y - j > 22) return false; let k = 0; for (let q = j; q >= j - 5; q--) if (t.at(x, q) === T.SOLID) k++; return k >= 4; } return false; };
    const shape = (x, y, q) => { const r = RAMP[q]; if (r) { g.moveTo(x, y + 1); g.lineTo(x, y + 1 - r[0]); g.lineTo(x + 1, y + 1 - r[1]); g.lineTo(x + 1, y + 1); g.closePath(); } else if (q === T.SOLID || q === T.HOOK) g.rect(x, y, 1, 1); };
    // the wall at the back of a gallery
    each((x, y, q) => {
      if (solid(x, y) || y < 0 || !indoors(x, y)) return;
      g.fillStyle = (x >> 1) % 2 ? '#7a3044' : '#722b40'; g.fillRect(x, y, 1.02, 1.02);
      if ((x + y) % 2) poly(g, [[x + 0.5, y + 0.2], [x + 0.7, y + 0.5], [x + 0.5, y + 0.8], [x + 0.3, y + 0.5]], '#93445840');
      if (hard(x, y + 1) || hard(x, y + 2)) { const f = hard(x, y + 1); box(g, x, y, 1.02, 1.02, f ? '#4d2a34' : '#5b323c'); if (!f) { box(g, x, y, 1.02, 0.16, '#b98a4a'); line(g, 0.04, INK, [x, y + 0.16], [x + 1, y + 0.16]); } if (x % 2) line(g, 0.05, '#36202a', [x, y + (f ? 0 : 0.16)], [x, y + 1]); }
      if (solid(x, y - 1)) { g.fillStyle = down(g, y, y + 1, '#1a0c18b0', '#1a0c1800'); g.fillRect(x, y, 1.02, 1.02); }
    });
    const free = (x, y) => !hard(x, y) && t.at(x, y) !== T.LEDGE;
    if (gallery) each((x, y) => { if (x % 11 === 4 && y % 10 === 7 && all(x - 1, y - 1, 5, 4, (a, b) => free(a, b) && indoors(a, b))) { const q = g.createLinearGradient(0, y - 1.4, 0, y + 3); q.addColorStop(0, '#ffe9b060'); q.addColorStop(1, '#ffe9b000'); poly(g, [[x + 1.2, y - 1.4], [x + 1.8, y - 1.4], [x + 4, y + 3], [x - 1, y + 3]], q); extra.painting(g, x, y, hash(x, y)); } }, 6);
    // railings, lamps and cables where there's room behind the runners
    const deck = (x, y) => hard(x, y) && !hard(x, y - 1) && !RAMP[t.at(x, y)];
    each((x, y) => {
      if (x % 9 === 2 && hash(x, y) < 0.75 && all(x, y, 4, 1, deck) && all(x, y - 2, 4, 2, free) && !gallery) { // a railing
        const r = () => { g.beginPath(); for (const i of [0.1, 1.3, 2.5, 3.7]) { g.moveTo(x + i, y - 0.25); g.lineTo(x + i, y - 1.3); } g.moveTo(x + 0.1, y - 0.8); g.lineTo(x + 3.7, y - 0.8); g.moveTo(x + 0.1, y - 0.4); g.lineTo(x + 0.1, y - 1.15); g.quadraticCurveTo(x + 0.1, y - 1.35, x + 0.3, y - 1.35); g.lineTo(x + 3.5, y - 1.35); g.quadraticCurveTo(x + 3.7, y - 1.35, x + 3.7, y - 1.15); }; r(); ink(g, 0.22); r(); ink(g, 0.12, '#80828f');
      }
      if (hash(x + 3, y * 7) < 0.1 && solid(x, y) && all(x, y, 4, 1, solid) && all(x, y + 1, 4, 3, free)) { g.beginPath(); g.moveTo(x + 0.3, y + 1); g.quadraticCurveTo(x + 1.6, y + 2.1, x + 3.4, y + 1); g.moveTo(x + 1.2, y + 1); g.quadraticCurveTo(x + 2.4, y + 1.7, x + 3.8, y + 1); ink(g, 0.09); }
    }, 5);
    for (const d of t.decor) if (d.x > x0 - 5 && d.x < x0 + n + 5 && d.y > y0 - 1 && d.y < y0 + n + 8) { prop(g, d, extra.PROPS, th); }

    // the mass itself
    g.beginPath(); each(shape, 1); ink(g, 0.2); g.fillStyle = th.ground; g.fill(); ink(g, 0.02, th.ground);
    g.save(); g.beginPath(); each(shape, 1); g.clip();
    each((x, y, q) => {
      if (!hard(x, y)) return;
      if (city) for (let r = 0; r < 4; r++) for (let i = 0; i < 2; i++) { const k = hash(x * 2 + i, y * 4 + r); g.fillStyle = k < 0.1 ? dark(th.ground, 0.14) : k < 0.2 ? mix(th.ground, th.brick, 0.6) : k < 0.55 ? light(th.ground, 0.04) : th.ground; const off = r % 2 ? 0.25 : 0; g.fillRect(x + i * 0.5 + off, y + r * 0.25, 0.5, 0.25); }
      else if (lair) { if (x % 3 === 0 && y % 2 === 0) { g.fillStyle = hash(x, y) < 0.4 ? light(th.ground, 0.07) : dark(th.ground, hash(y, x) * 0.16); g.fillRect(x, y, 3.02, 2.02); } }
      else { const w = 2, a = x - ((y % 2 ? x + 1 : x) % 2); g.fillStyle = mix(th.ground, hash(a, y) < 0.5 ? '#fff3dc' : '#160e1c', hash(y, a) * 0.09); g.fillRect(a, y, w + 0.02, 1.02); }
    }, 3);
    g.beginPath();
    each((x, y) => {
      if (!hard(x, y)) return;
      if (city) for (let r = 0; r < 4; r++) { g.moveTo(x, y + r * 0.25); g.lineTo(x + 1, y + r * 0.25); for (const i of [0, 0.5]) { const a = x + i + (r % 2 ? 0.25 : 0); g.moveTo(a, y + r * 0.25); g.lineTo(a, y + r * 0.25 + 0.25); } }
      else if (lair) { if (x % 3 === 0) { g.moveTo(x, y); g.lineTo(x, y + 1); } if (y % 2 === 0) { g.moveTo(x, y); g.lineTo(x + 1, y); } }
      else { g.moveTo(x, y); g.lineTo(x + 1, y); if ((y % 2 ? x + 1 : x) % 2 === 0) { g.moveTo(x, y); g.lineTo(x, y + 1); } }
    });
    ink(g, city ? 0.035 : 0.06, th.mortar + (city ? 'b0' : ''));
    if (lair) each((x, y) => { if (hard(x, y) && x % 3 === 0 && y % 2 === 0) for (const [a, b] of [[0.2, 0.2], [2.8, 0.2], [0.2, 1.8], [2.8, 1.8]]) dot(g, x + a, y + b, 0.07, '#8b97ac'); }, 3);
    // it gets darker the deeper in you look
    each((x, y) => { if (!solid(x, y)) return; let d = 9; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (!hard(x + i, y + j)) d = Math.min(d, Math.max(Math.abs(i), Math.abs(j))); if (d > 1) { g.fillStyle = `rgba(24,12,28,${Math.min(0.42, (d - 1) * 0.11)})`; g.fillRect(x, y, 1.02, 1.02); } });
    // what hangs on the walls: windows, posters, paint, pipes, vents
    const wall = (x, y, w, h) => all(x, y, w, h, (a, b) => t.at(a, b) === T.SOLID) && all(x, y - 1, w, 1, hard) && all(x - 1, y, 1, h, hard) && all(x + w, y, 1, h, hard);
    each((x, y) => {
      if (x % 6 === 1 && y % 5 === 2 && wall(x, y, 5, 4)) {
        const k = hash(x, y);
        if (city) {
          if (k < 0.5) for (const i of [0.6, 2.9]) { box(g, x + i - 0.25, y + 0.3, 2, 0.4, '#4f4a57', 0.07); pane(g, x + i, y + 0.85, 1.5, 2.1, hash(x + i * 10, y) < 0.3, 0.17, '#8f7a6c'); }
          else if (k < 0.74) graffiti(g, x + 2.5, y + 1.9, 1.5, x * 7 + y);
          else if (k < 0.9) pipe(g, 0.55, [x - 0.4, y + 0.6], [x + 3.2, y + 0.6], [x + 3.2, y + 4.4]);
          else { g.save(); g.translate(x + 2, y + 1.6); g.rotate(-0.06); box(g, -0.8, -1, 1.7, 2.2, '#cdbb9c', 0.06); poly(g, [[-0.6, 0.6], [0, -0.7], [0.7, 0.5]], '#b0503f'); dot(g, 0.3, -0.4, 0.3, '#3f8f8f'); box(g, -0.6, 0.8, 1.3, 0.14, '#5f4a48'); g.restore(); }
        } else if (lair) {
          if (k < 0.35) { box(g, x + 0.5, y + 0.5, 3.8, 2.4, '#20283a', 0.1, 0.2); for (let i = 0; i < 5; i++) { box(g, x + 0.8, y + 0.8 + i * 0.4, 3.2, 0.2, '#0d1320'); } }
          else if (k < 0.6) { glow(g, x + 2.5, y + 1.6, 3, '#5fffc4', '55'); box(g, x + 0.6, y + 1.3, 3.8, 0.55, '#263044', 0.09, 0.2); box(g, x + 0.8, y + 1.45, 3.4, 0.25, '#8dffd8'); }
          else if (k < 0.85) pipe(g, 0.6, [x - 0.4, y + 3], [x + 2, y + 3], [x + 2, y - 0.2]); else { poly(g, [[x + 2.4, y + 0.4], [x + 3.8, y + 2.8], [x + 1, y + 2.8]], '#e9ae2b', 0.12); poly(g, [[x + 2.5, y + 1], [x + 2.1, y + 1.95], [x + 2.45, y + 1.95], [x + 2.2, y + 2.6], [x + 2.85, y + 1.7], [x + 2.5, y + 1.7]], INK); }
        } else if (k < 0.5) { g.beginPath(); g.moveTo(x + 1.4, y + 3.4); g.lineTo(x + 1.4, y + 1.4); g.arc(x + 2.5, y + 1.4, 1.1, Math.PI, 0); g.lineTo(x + 3.6, y + 3.4); g.closePath(); g.fillStyle = '#544a66'; g.fill(); ink(g, 0.1); g.beginPath(); g.moveTo(x + 1.6, y + 3.3); g.lineTo(x + 1.6, y + 1.5); g.arc(x + 2.5, y + 1.5, 0.9, Math.PI, 0); g.lineTo(x + 3.4, y + 3.3); ink(g, 0.08, '#a89cb8'); }
      }
    }, 6);
    // sides: a strip of plaster or plate; undersides: a steel beam
    each((x, y) => {
      if (!solid(x, y)) return;
      for (const [d, a] of [[-1, 0], [1, 1]]) if (!hard(x + d, y)) {
        const w = 0.62, sx = d < 0 ? x : x + 1 - w; g.fillStyle = d < 0 ? across(g, x, x + w, light(th.pillar, 0.18), th.pillar, dark(th.pillar, 0.18)) : across(g, sx, x + 1, dark(th.pillar, 0.3), th.pillar, dark(th.pillar, 0.08)); g.fillRect(sx, y, w, 1.02);
        const e = d < 0 ? x + w : sx; line(g, 0.07, INK, [e, y], [e + (city ? (hash(x, y) - 0.5) * 0.14 : 0), y + 0.5], [e, y + 1]); if (!lair && hash(x * 3, y) < 0.3) crack(g, sx + w * 0.4, y + 0.3, 0.14, x * 5 + y, 0.035, dark(th.pillar, 0.5)); if (lair) dot(g, sx + w / 2, y + 0.5, 0.07, '#39425a');
      }
      if (!hard(x, y + 1) && t.at(x, y) !== T.HOOK) {
        box(g, x, y + 0.36, 1.02, 0.64, down(g, y + 0.36, y + 1, light(th.steel, 0.16), th.steel, dark(th.steel, 0.4))); line(g, 0.07, INK, [x, y + 0.36], [x + 1, y + 0.36]); line(g, 0.05, INK, [x, y + 0.86], [x + 1, y + 0.86]); line(g, 0.035, '#ffffff38', [x, y + 0.42], [x + 1, y + 0.42]);
        if (x % 2 === 0) dot(g, x + 0.5, y + 0.62, 0.08, light(th.steel, 0.3), 0.03);
        if (x % 5 === 0) box(g, x - 0.35, y + 0.28, 0.7, 0.72, light(th.steel, 0.08), 0.07), [[-0.2, 0.42], [0.2, 0.42], [-0.2, 0.84], [0.2, 0.84]].forEach(([a, b]) => dot(g, x + a, y + b, 0.05, '#22202c'));
      }
      if (hard(x, y - 1) && !hard(x, y - 2) && !hard(x, y - 3)) { g.fillStyle = down(g, y - 0.25, y + 0.9, '#160c1a80', '#160c1a00'); g.fillRect(x, y - 0.25, 1.02, 1.2); }
    }, 1);
    // ramps: a black plate with arrows up it
    each((x, y, q) => {
      const r = RAMP[q]; if (!r) return;
      const a = y + 1 - r[0], b = y + 1 - r[1], up = b < a ? 1 : -1, band = (h0, h1, c) => poly(g, [[x - 0.01, a + h0], [x + 1.01, b + h0], [x + 1.01, b + h1], [x - 0.01, a + h1]], c);
      band(0, 1.18, th.steel); band(0.2, 0.98, '#241f29'); g.save(); g.transform(1, b - a, 0, 1, x, a); const k = up > 0 ? 0 : 1; for (const s of [0, 0.5]) { const X = (v) => (up > 0 ? s + v : 1 - s - v); poly(g, [[X(0.06), 0.28], [X(0.28), 0.28], [X(0.46), 0.59], [X(0.28), 0.9], [X(0.06), 0.9], [X(0.24), 0.59]], '#ffc93c'); } g.restore();
      line(g, 0.06, INK, [x, a + 0.2], [x + 1, b + 0.2]); line(g, 0.06, INK, [x, a + 0.98], [x + 1, b + 0.98]); line(g, 0.09, INK, [x, a + 1.18], [x + 1, b + 1.18]);
    }, 2);
    g.restore();

    // the edge all round
    g.beginPath(); each((x, y, q) => { if (!solid(x, y)) return; if (!hard(x, y + 1)) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); } if (!hard(x - 1, y)) { g.moveTo(x, y); g.lineTo(x, y + 1); } if (!hard(x + 1, y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); } }, 1); ink(g, 0.1);
    // the floor: seen a little from above, so it reaches up behind the runners' feet
    const B = 0.42, F = 0.24; // how far back and how far forward of the line you run on
    const floorAt = (x, y, l, r) => {
      const c = gallery ? '#efe2c8' : th.top; g.fillStyle = down(g, y - B, y + F, dark(c, 0.2), c, light(c, 0.2)); g.fillRect(x, y - B, 1.02, B + F);
      if (x % 3 === 0) line(g, 0.045, dark(c, 0.45), [x + 0.22, y - B], [x, y + F]);
      if (hash(x, y * 3) < 0.35 && !lair) crack(g, x + 0.2, y - 0.12, 0.1, x * 3 + y, 0.03, dark(c, 0.4)); if (hash(x * 7, y) < 0.3) line(g, 0.035, light(c, 0.5), [x + 0.2, y + F - 0.05], [x + 0.8, y + F - 0.05]);
      line(g, 0.07, INK, [x, y - B], [x + 1, y - B]);
      if (gallery) { box(g, x, y + F, 1.02, 0.44, down(g, y + F, y + F + 0.44, '#f0cf7a', '#c9973d', '#8a6128')); for (const d of [0.08, 0.42, 0.76]) box(g, x + d, y + F + 0.14, 0.18, 0.18, '#7a5524'); }
      else { box(g, x, y + F, 1.02, 0.42, th.stripe); g.save(); g.beginPath(); g.rect(x, y + F, 1.02, 0.42); g.clip(); for (const d of [-0.5, 0, 0.5, 1]) poly(g, [[x + d + 0.27, y + F], [x + d + 0.52, y + F], [x + d + 0.25, y + F + 0.42], [x + d, y + F + 0.42]], '#26202b'); g.fillStyle = '#ffffff30'; g.fillRect(x, y + F, 1.02, 0.06); g.fillStyle = '#0000002c'; g.fillRect(x, y + F + 0.33, 1.02, 0.1); g.restore(); }
      box(g, x, y + F + 0.42, 1.02, 0.17, th.steel); line(g, 0.06, INK, [x, y + F], [x + 1, y + F]); line(g, 0.06, INK, [x, y + F + 0.42], [x + 1, y + F + 0.42]); line(g, 0.08, INK, [x, y + F + 0.6], [x + 1, y + F + 0.6]);
      if (l) line(g, 0.1, INK, [x, y - B], [x, y + F + 0.6]); if (r) line(g, 0.1, INK, [x + 1, y - B], [x + 1, y + F + 0.6]);
    };
    each((x, y, q) => { if ((q === T.SOLID || q === T.HOOK) && !hard(x, y - 1)) floorAt(x, y, !hard(x - 1, y), !hard(x + 1, y)); }, 1);
    each((x, y, q) => { const r = RAMP[q]; if (!r) return; const a = y + 1 - r[0], b = y + 1 - r[1]; poly(g, [[x, a - 0.2], [x + 1.01, b - 0.2], [x + 1.01, b + 0.1], [x, a + 0.1]], '#7f8290'); line(g, 0.05, '#c9ccd8', [x, a + 0.02], [x + 1, b + 0.02]); line(g, 0.07, INK, [x, a - 0.2], [x + 1, b - 0.2]); line(g, 0.07, INK, [x, a + 0.1], [x + 1, b + 0.1]); }, 1);
    // girders the grapple holds on to, with rings to swing from
    each((x, y, q) => {
      if (q !== T.HOOK) return;
      box(g, x - 0.01, y + 0.3, 1.03, 0.7, down(g, y + 0.3, y + 1, '#c98f3f', '#a06a2c', '#6b4322')); line(g, 0.07, INK, [x, y + 0.3], [x + 1, y + 0.3]); line(g, 0.09, INK, [x, y + 1], [x + 1, y + 1]); line(g, 0.04, '#ffd98a90', [x, y + 0.37], [x + 1, y + 0.37]);
      if (x % 2) { dot(g, x + 0.2, y + 0.62, 0.08, '#f0c06a', 0.035); dot(g, x + 0.8, y + 0.62, 0.08, '#f0c06a', 0.035); return; }
      box(g, x + 0.12, y + 0.86, 0.76, 0.24, '#e0a23c', 0.07, 0.05); line(g, 0.17, INK, [x + 0.5, y + 1.1], [x + 0.5, y + 1.35]); line(g, 0.08, '#b9bcc8', [x + 0.5, y + 1.1], [x + 0.5, y + 1.35]);
      g.beginPath(); g.ellipse(x + 0.5, y + 1.72, 0.3, 0.38, 0, 0, 7); ink(g, 0.24); ink(g, 0.14, '#e9a92c'); g.beginPath(); g.ellipse(x + 0.5, y + 1.72, 0.3, 0.38, 0, 2.6, 4.4); ink(g, 0.06, '#fff0b0');
    }, 3);
    // thin decks you can jump up through, on a little truss
    each((x, y, q) => {
      if (q !== T.LEDGE) return;
      const l = t.at(x - 1, y) !== T.LEDGE, r = t.at(x + 1, y) !== T.LEDGE; lattice(g, x, y + 0.62, x + 1, y + 0.62, 0.55, 2, '#6d6f7e', 0.07); floorAt(x, y, l, r);
    }, 1);
  }
  SB.THEMES = THEMES;
  SB.Scene = {
    chunk, glow,
    sky(kind, W, H) { const L = (w, h, f) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; f(g, c.width, c.height); return c; }; return SKIES[kind](L, W, H, H / 100, THEMES[kind]); },
  };
})();
