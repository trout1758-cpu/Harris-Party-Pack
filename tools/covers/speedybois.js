// Speedy Bois: two masked heroes neck and neck over the rooftops, a third swinging in.
'use strict';
module.exports = (page) => page.evaluate(() => {
  const c = COVER.clear(), g = c.getContext('2d'), W = c.width, H = c.height;
  const theme = Object.keys(SB.THEMES)[0], sky = SB.Scene.sky(theme, W * 1.3, H * 0.9);
  g.drawImage(sky.sky, 0, 0, W, H);
  for (const [q, , base] of sky.strips) for (let x = -300; x < W; x += q.width) g.drawImage(q, x, H * base * 0.98);
  // the roof they run on, as in the lobby
  const th = SB.THEMES[theme], u = H / 140, floor = 2235;
  const face = g.createLinearGradient(0, floor - 7 * u, 0, floor); face.addColorStop(0, th.topDark); face.addColorStop(1, LOOK.mix(th.top, '#ffffff', 0.15)); g.fillStyle = face; g.fillRect(0, floor - 7 * u, W, 9 * u);
  g.fillStyle = th.stripe; g.fillRect(0, floor + 2 * u, W, 5 * u); g.fillStyle = '#26202b';
  for (let x = -8 * u; x < W; x += 9 * u) { g.beginPath(); g.moveTo(x + 4.6 * u, floor + 2 * u); g.lineTo(x + 9 * u, floor + 2 * u); g.lineTo(x + 4.4 * u, floor + 7 * u); g.lineTo(x, floor + 7 * u); g.fill(); }
  g.fillStyle = th.steel; g.fillRect(0, floor + 7 * u, W, H); g.fillStyle = LOOK.INK; for (const y of [-7.4, 1.8, 6.8]) g.fillRect(0, floor + y * u, W, 0.5 * u);
  // the air tearing past them
  for (let i = 0; i < 26; i++) { const y = 1150 + ((i * 397) % 1000), x = (i * 733) % W - 400, len = 300 + ((i * 211) % 600), q = g.createLinearGradient(x, 0, x + len, 0); q.addColorStop(0, '#ffffff00'); q.addColorStop(1, '#ffffff90'); g.fillStyle = q; g.fillRect(x, y, len, 4 + (i % 4) * 2); }
  g.fillStyle = '#160c1a60'; for (const [x, w] of [[440, 190], [1130, 330]]) { g.beginPath(); g.ellipse(x, floor - 4, w, 26, 0, 0, 7); g.fill(); }
  const look = (o) => LOOK.clean(Object.assign({}, LOOK.DEFAULT, o));
  const hero = (l, pose, x, y, s, turn, o) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s); LOOK.draw(g, l, pose, Object.assign({ t: 0.4, run: 1.1, v: 1.1, thin: 0.42 }, o)); g.restore(); return LOOK.hand.slice(); };
  hero(look({ suit: 'racer', suitC: 10, legs: 10, suitC2: 5, gloves: 9, maskC: 9, hair: 'ponytail', hairC: 11, build: 'sleek', shoes: 'sneakers' }), 'run', 400, 2170, 9.6, 0.02, { run: 2.9, rim: '#ffe2b0' });
  hero(look({}), 'run', 1130, 2290, 11.8, 0.05, { rim: '#cfe6ff' });
  COVER.line('SPEEDY', { y: 96, size: 258, font: 'Bangers', fill: 'linear-gradient(#fffbd0, #ffd23c 50%, #ff8a1e)', ink: '#14102a', stroke: 28, deep: 20, deepColor: '#a3201a', turn: -5, skew: -8 });
  COVER.line('BOIS', { y: 296, size: 258, font: 'Bangers', fill: 'linear-gradient(#ffffff, #bfe6ff 50%, #4aa3ff)', ink: '#14102a', stroke: 28, deep: 20, deepColor: '#123a86', turn: -5, skew: -8 });
});
