// Garbage Band: the alley at night, a song rolling down it and every lid ringing.
'use strict';
module.exports = (page) => page.evaluate(() => {
  const c = COVER.clear(), road = new Highway(c);
  const beat = 500, tune = [[0.95, 3.4], [2.1, 3.9], [0.55, 2.7], [1.5, 3]];
  const lanes = ['#ff4b4b', '#4a90ff', '#3fcf6a', '#ffd23c'].map((color, i) => ({ who: 'p' + i, name: '', color, key: 'k' + i, bell: 'CEGA'[i], shade: 0, notes: tune[i].map((b) => b * beat) }));
  road.setup(lanes, { title: '', length: 9000, beat, meter: 4, count: 4, big: false, signs: null });
  road.hw = c.width * 0.47; road.ny = c.height * 0.76; road.paint();
  road.names = road.top = () => {};
  lanes.forEach((l, i) => road.strike(i, -60 * i, 'perfect', 0)); road.words = [];
  road.draw(60);
  // the alley's cans, up close at the corners
  const g = road.g;
  for (const [x, k, from, y0] of [[0.06, 1.75, 0.06, 0.98], [0.95, 1.9, 0.945, 0.97]]) {
    g.save(); g.beginPath(); g.rect(x < 0.5 ? 0 : c.width * 0.7, c.height * 0.8, c.width * 0.3, c.height); g.clip();
    g.translate(c.width * x, c.height * 1.03); g.scale(k, k); g.translate(-c.width * from, -c.height * y0);
    road.hw = 0; road.junk(g); g.restore();
  }
  COVER.layer('background:linear-gradient(#120b24f0 0 18%, #120b2490 30%, transparent 42%)');
  COVER.line('GARBAGE', { y: 118, size: 168, font: "'Permanent Marker'", fill: 'linear-gradient(#fff0b8, #ffbe4d 55%, #ff8a2b)', ink: '#1d0f2a', stroke: 24, deep: 14, deepColor: '#7a2a5a', turn: -5 });
  COVER.line('BAND', { y: 268, size: 240, font: "'Permanent Marker'", fill: 'linear-gradient(#d8fff0, #4fe0b8 55%, #1d9a80)', ink: '#1d0f2a', stroke: 24, deep: 14, deepColor: '#0d4a46', turn: -5 });
});
