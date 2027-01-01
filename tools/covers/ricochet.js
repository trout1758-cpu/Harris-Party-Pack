// Ricochet Rumble: nose to nose with the red tank as it fires, a battle going on behind it.
'use strict';
module.exports = (page) => page.evaluate(() => {
  const C = RR.CFG, c = COVER.clear(), g = c.getContext('2d'), col = (i) => C.PLAYER_COLORS[i];
  // a real arena, close up
  const back = document.createElement('canvas'), R = new RR.Renderer(back);
  const def = RR.ARENA_DEFS.find((a) => a.name === 'Crate Alley');
  const w = new RR.World(def, { colors: [0, 1, 2, 3].map(col), hats: ['none', 'none', 'none', 'none'], ammo: C.AMMO.classic, minesEnabled: true, effects: true, powerups: false, cpu: {}, players: 4, absent: [], spawns: RR.Spawns.battle(def, [0, 1, 2, 3], null, () => 0.3) });
  R.setWorld(w);
  const size = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { value: 2300, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 1350, configurable: true });
  R.resize(0);
  Object.defineProperty(window, 'innerWidth', { value: size });
  Object.assign(w.tanks[1], { x: 9.2, y: 4.2, angle: 2.2, turret: 2.1 }); Object.assign(w.tanks[2], { x: 13.4, y: 3.6, angle: 1, turret: 1.9 }); w.tanks[0].alive = w.tanks[3].alive = false;
  R.boom(13.4, 3.6, 1.6, ['#7cc242', '#4e8722']);
  for (let i = 0; i < 7; i++) R.render(0.016, { aims: [] });
  g.save(); g.translate(900, 1100); g.rotate(-0.14); g.scale(1.15, 1.15);
  g.drawImage(back, -(R.ox + 11 * R.s), -(R.oy + 6.6 * R.s)); g.restore();
  const shade = g.createLinearGradient(0, 0, 0, 2400); shade.addColorStop(0, '#1a1020f0'); shade.addColorStop(0.26, '#1a1020b0'); shade.addColorStop(0.42, '#1a102000'); shade.addColorStop(0.8, '#1a102000'); shade.addColorStop(1, '#1a1020c0');
  g.fillStyle = shade; g.fillRect(0, 0, 1800, 2400);
  // the shell's path off the walls
  const path = [[1340, 1600], [1660, 1240], [1180, 1010], [640, 1120]];
  g.lineCap = g.lineJoin = 'round';
  for (const [lw, color] of [[60, '#ff7a1a50'], [30, '#ffb43ab0'], [12, '#fff6d8']]) { g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); }
  const burst = (x, y, r, n, ...cs) => cs.forEach((q, k) => { const rr = r * (1 - k * 0.27); g.fillStyle = q; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n + 0.3 + k * 0.2, z = i % 2 ? rr * 0.55 : rr * (0.85 + ((i * 7) % 5) * 0.07); g.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); } g.closePath(); g.fill(); });
  burst(1660, 1240, 150, 9, '#ff8a2b', '#ffd84d', '#ffffff'); burst(1180, 1010, 110, 8, '#ff8a2b', '#ffd84d', '#ffffff');
  // the shell itself
  const fly = { s: 620, ox: 590, oy: 1130 + 0.18 * 620, world: w };
  RR.Renderer.prototype.drawShell.call(Object.assign(Object.create(R), fly), g, { x: 0, y: 0, vx: -7, vy: 2, owner: 0, a: 2.9, r: 0.1 });
  // who it's coming for
  g.fillStyle = '#00000050'; g.beginPath(); g.ellipse(300, 1290, 230, 170, 0.2, 0, 7); g.fill();
  RR.Renderer.prototype.drawTank.call({ s: 440, ox: 270, oy: 1260 }, g, { x: 0, y: 0, angle: 0.5, turret: 0.15, color: col(1), treadPhase: 0, recoil: 0, hat: 'none' });
  // the star of the show
  const s = 1120;
  g.fillStyle = '#00000060'; g.beginPath(); g.ellipse(870, 2000, 560, 420, -0.6, 0, 7); g.fill();
  const t = { x: 0, y: 0, angle: -0.75, turret: -0.5, color: col(0), treadPhase: 0.03, recoil: 0.6, hat: 'none' };
  RR.Renderer.prototype.drawTank.call({ s, ox: 800, oy: 1940 }, g, t);
  const m = [800 + Math.cos(-0.5) * s * 0.55, 1862 + Math.sin(-0.5) * s * 0.55];
  burst(m[0] + 60, m[1] - 30, 300, 11, '#ff6a1a', '#ffb43a', '#fff3b8', '#ffffff');
  COVER.line('RICOCHET', { y: 118, size: 188, font: "'Lilita One'", fill: 'linear-gradient(#fff3a8, #ffcd45 50%, #ff8a2b)', ink: '#241420', stroke: 26, deep: 18, deepColor: '#8c2413', turn: -4 });
  COVER.line('RUMBLE', { y: 282, size: 218, font: "'Lilita One'", fill: 'linear-gradient(#ffffff, #ffe2c8 55%, #ffb08a)', ink: '#241420', stroke: 26, deep: 18, deepColor: '#8c2413', turn: -4 });
});
