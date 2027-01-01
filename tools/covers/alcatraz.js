// Alcatraz: the inmate caught in the light, out of his cell and loose in the tunnels.
'use strict';
module.exports = (page) => page.evaluate(async () => {
  const c = COVER.clear(), rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // the table: whichever of many little games fills the picture best
  let best = null;
  for (let seed = 1; seed <= 120; seed++) {
    const rand = rng(seed), b = new ALC.Board('SUPER');
    for (let n = 0; n < 17; n++) {
      const can = [];
      for (const [x, y] of b.targets()) if (x >= -2 && x <= 3 && y >= -2 && y <= 5) for (const id of ALC.DECK_IDS) for (const p of b.placementsCovering(id, x, y)) if (!b.check(id, p.r, p.x, p.y)) can.push([id, p.r, p.x, p.y]);
      if (!can.length) break;
      b.put(...can[Math.floor(rand() * can.length)]);
    }
    let full = 0;
    for (let x = -1; x <= 2; x++) for (let y = -1; y <= 4; y++) if (b.cells.has(`${x},${y}`)) full++;
    if (!best || full > best.full) best = { full, cards: b.cards };
  }
  const view = new BoardView(c, await ART.load(560));
  view.setCards(best.cards);
  view.s = 285; view.ox = 450 - view.s; view.oy = 45;
  view.board.openEnds = () => [];
  c.getContext('2d').fillStyle = '#14161c';
  view.draw({ showLast: false, grid: false });
  // dark down there, but for the beam
  COVER.layer('background:radial-gradient(70% 50% at 50% 66%, transparent 0 55%, #05060b90 88%, #05060bd0 100%), linear-gradient(#05060bf4 0 10%, #05060bb0 24%, transparent 42%)');
  COVER.layer('mix-blend-mode:screen;background:radial-gradient(60% 42% at 50% 62%, #ffd86a88, #ffb84a38 55%, transparent)');
  // the inmate, as he is on the card, big
  const svg = ART.superSVG(false), from = svg.indexOf('<rect x="84" y="52" width="32" height="22" rx="8" fill'), to = svg.indexOf('<rect x="46"', from);
  COVER.layer('filter:drop-shadow(-26px 22px 0 #000a)', `<svg viewBox="80 24 40 52" style="position:absolute;left:170px;top:440px;width:600px;height:780px;overflow:visible"><defs><clipPath id="shirt"><rect x="84" y="52" width="32" height="22" rx="8"/></clipPath></defs>${svg.slice(from, to)}</svg>`);
  COVER.line('ALCATRAZ', { y: 152, size: 150, font: "'Black Ops One'", fill: 'linear-gradient(#fff0a8, #f5c84b 45%, #d98a1e)', ink: '#14100a', stroke: 22, deep: 18, deepColor: '#3a2208', space: -0.01 });
});
