'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ISLES = require('../../web/games/tidefall/js/isles.js');
const R = require('../../web/games/tidefall/js/rules.js');
const CPU = require('../../web/games/tidefall/js/cpu.js');

test('24 island shapes: 24 tiles each, in one piece, all different', () => {
  assert.equal(ISLES.list.length, 24);
  assert.equal(new Set(ISLES.list.map((s) => s.name)).size, 24);
  assert.equal(new Set(ISLES.list.map((s) => JSON.stringify(s.cells))).size, 24);
  for (const s of ISLES.list) {
    assert.equal(s.cells.length, 24, s.name);
    const seen = new Set([0]);
    for (const c of seen) for (const n of s.next[c]) seen.add(n);
    assert.equal(seen.size, 24, `${s.name} is in one piece`);
  }
});

test('every shape fits every screen: on it, clear of the decks, with open water for the treasures', () => {
  for (const tv of [false, true]) for (const [aspect, height] of [[1.33, 768], [1.6, 800], [1.6, 600], [1.78, 720], [1.78, 1080], [2.1, 800]]) ISLES.list.forEach((s, i) => {
    const f = ISLES.fit(i, { aspect, tv, height }), u = ISLES.PITCH * f.k, name = `${s.name} ${tv ? 'tv' : 'tablet'} ${aspect} ${height}`;
    assert.ok(f.k >= 0.6 && f.k <= (tv ? 1.2 : 1), `${name}: size ${f.k}`);
    assert.ok(s.h * u <= 10.4 * Math.max(1, 1.6 / aspect) + 1e-9, name);
    const at = s.cells.map(([x, y]) => [x - (s.w - 1) / 2, y - (s.h - 1) / 2]);
    for (const [x, z] of at) assert.ok((Math.abs(x) + 0.5) * u < f.raft - 1.35 || (z + 0.5) * u < ISLES.RAFT_Z - (tv ? 0.85 : 1.35), `${name}: a tile under a deck`);
    f.stands.forEach((p, a) => {
      assert.ok(Math.abs(p[1]) * u < (tv ? 5.1 : 3.8) || !i, name);
      for (const [x, z] of at) assert.ok(Math.hypot(Math.max(0, Math.abs(x - p[0]) - 0.455), Math.max(0, Math.abs(z - p[1]) - 0.455)) > 0.16, `${name}: treasure ${a} on a tile`);
      for (let b = 0; b < a; b++) assert.ok(Math.hypot(p[0] - f.stands[b][0], p[1] - f.stands[b][1]) > 1.1, `${name}: treasures on top of each other`);
    });
  });
});

test('CPUs play a whole game on every shape', () => {
  ISLES.list.forEach((s, isle) => {
    const g = R.newGame({ players: 3, isle, seed: 5 + isle });
    let n = 0;
    while (!g.over && n++ < 3000) {
      let m = null, seat = 0;
      for (; seat < 3 && !m; seat++) m = CPU.must(g, seat);
      if (m) seat--; else { seat = g.turn; m = CPU.next(g, seat); }
      assert.ok(m, `${s.name}: nothing to do`);
      assert.ok(CPU.act(g, seat, m), `${s.name}: ${JSON.stringify(m)}`);
    }
    assert.ok(g.over, `${s.name} ends`);
  });
});
