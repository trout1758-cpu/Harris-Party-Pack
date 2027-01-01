'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { TILES, TREASURES } = require('../../web/games/tidefall/js/tiles.js');
const R = require('../../web/games/tidefall/js/rules.js');
const CPU = require('../../web/games/tidefall/js/cpu.js');
const ART = path.join(__dirname, '../../web/games/tidefall/art');

// a dry island with everyone's hands empty and the roles given, tile i in cell i
function island(roles, o = {}) {
  const g = R.newGame({ players: roles.length, seed: 3 });
  g.cells = TILES.map((_, tile) => ({ tile, st: 'dry' }));
  g.sea = TILES.map((_, i) => i);
  g.seaUsed = [];
  g.roles = roles;
  g.hands = roles.map(() => []);
  g.pos = roles.map(() => 9);
  return Object.assign(g, o);
}
const flat = (o) => JSON.stringify(o);

test('the places: 24, two per treasure, one helipad, a start for every adventurer, and pictures that exist', () => {
  assert.equal(TILES.length, 24);
  assert.equal(new Set(TILES.map((t) => t.name)).size, 24);
  for (const k of Object.keys(TREASURES)) assert.equal(TILES.filter((t) => t.treasure === k).length, 2, k);
  assert.equal(TILES.filter((t) => t.pad).length, 1);
  assert.deepEqual(TILES.map((t) => t.start).filter(Boolean).sort(), Object.keys(R.ROLES).sort());
  const art = TILES.map((t) => t.art).filter(Boolean);
  assert.equal(new Set(art).size, art.length, 'a picture is used twice');
  for (const a of art) for (const d of ['', 'small']) assert.ok(fs.existsSync(path.join(ART, d, `${a}.jpg`)), a);
});

test('a new game: six places flooded, two cards each and never a High Tide, everyone at their start', () => {
  for (let seed = 1; seed < 60; seed++) {
    const g = R.newGame({ players: 4, level: 2, seed });
    assert.equal(g.cells.filter((c) => c.st === 'flood').length, 6);
    assert.deepEqual(g.seaUsed.map((t) => g.cells[R.cellOf(g, t)].st), Array(6).fill('flood'));
    assert.equal(g.sea.length, 18);
    for (const h of g.hands) { assert.equal(h.length, 2); assert.ok(!h.includes('tide')); }
    assert.equal(g.deck.length, 20);
    assert.equal(g.deck.filter((k) => k === 'tide').length, 3);
    g.roles.forEach((r, i) => assert.equal(R.place(g, g.pos[i]).start, r));
  }
});

test('walking: straight only, diagonally for the Explorer, never onto a sunken tile', () => {
  const g = island(['engineer', 'explorer']);
  assert.deepEqual(R.moves(g, 0).sort((a, b) => a - b), R.land({}).next[9].slice().sort((a, b) => a - b));
  assert.equal(R.land({}).next[9].length, 4);
  g.turn = 1;
  assert.equal(R.moves(g, 1).length, 8);
  g.cells[R.land({}).next[9][0]].st = 'gone';
  g.cells[R.land({}).next[9][1]].st = 'flood';
  assert.equal(R.moves(g, 1).length, 7);
  assert.equal(R.move(g, 1, R.land({}).next[9][0]), null);
  assert.equal(R.move(g, 0, R.land({}).next[9][1]), null, 'not their turn');
  assert.ok(R.move(g, 1, R.land({}).next[9][1]));
  assert.equal(g.left, 2);
});

test('the Pilot flies once a turn and then walks', () => {
  const g = island(['pilot', 'diver']);
  assert.equal(R.moves(g, 0).length, 23);
  // a step next door doesn't use the flight up
  assert.equal(R.move(g, 0, R.land({}).next[9][0])[0].how, 'walk');
  assert.equal(R.move(g, 0, 23)[0].how, 'fly');
  assert.deepEqual(R.moves(g, 0), R.land({}).next[23]);
});

test('the Diver swims through flooded and sunken tiles, and only comes up on a tile', () => {
  const g = island(['diver', 'pilot'], { pos: [2, 9] });
  assert.deepEqual(R.moves(g, 0).sort((a, b) => a - b), R.land({}).next[2].slice().sort((a, b) => a - b));
  g.cells[3].st = 'gone';
  g.cells[4].st = 'flood';
  const to = R.moves(g, 0);
  assert.ok(!to.includes(3));
  assert.ok(to.includes(4));
  for (const c of R.land({}).next[3].concat(R.land({}).next[4])) if (c !== 2 && c !== 3) assert.ok(to.includes(c), String(c));
  const far = R.land({}).next[4].find((c) => c !== 3 && !R.land({}).next[2].includes(c));
  assert.equal(R.move(g, 0, far)[0].how, 'dive');
  assert.equal(g.left, 2);
});

test('shoring up: here or next door, two at once for the Engineer, diagonally for the Explorer', () => {
  const g = island(['engineer', 'explorer']);
  const [a, b, c] = R.land({}).next[9];
  for (const x of [9, a, b, c]) g.cells[x].st = 'flood';
  assert.equal(R.shore(g, 0, [9, a, b]), null);
  assert.equal(R.shore(g, 0, [9, a]).length, 2);
  assert.equal(g.left, 2);
  const corner = R.land({}).round[9].find((x) => !R.land({}).next[9].includes(x));
  g.cells[corner].st = 'flood';
  assert.equal(R.shore(g, 0, [corner]), null);
  Object.assign(g, { turn: 1 });
  assert.equal(R.shore(g, 1, [b, c]), null);
  assert.ok(R.shore(g, 1, [corner]));
});

test('giving a card: same tile, or anywhere for the Messenger, and never a special card', () => {
  const g = island(['diver', 'messenger'], { pos: [9, 0] });
  g.hands = [['harp', 'lift'], ['stone']];
  assert.equal(R.give(g, 0, 1, 'harp'), null);
  g.pos[1] = 9;
  assert.equal(R.give(g, 0, 1, 'lift'), null);
  assert.ok(R.give(g, 0, 1, 'harp'));
  assert.deepEqual(g.hands, [['lift'], ['stone', 'harp']]);
  Object.assign(g, { turn: 1, pos: [9, 0] });
  assert.ok(R.give(g, 1, 0, 'stone'));
});

test('the Navigator guides another player up to two tiles', () => {
  const g = island(['navigator', 'diver'], { pos: [0, 9] });
  const to = R.guides(g, 0, 1);
  assert.ok(R.land({}).next[9].every((c) => to.includes(c)));
  assert.ok(to.length > 4 && !to.includes(9));
  assert.deepEqual(R.guides(g, 0, 0), []);
  assert.ok(R.guide(g, 0, 1, to[to.length - 1]));
  assert.equal(g.left, 2);
});

test('claiming takes four matching cards on a matching tile, flooded or not', () => {
  const g = island(['diver', 'pilot']);
  const cell = TILES.findIndex((t) => t.treasure === 'shell');
  g.pos[0] = cell;
  g.cells[cell].st = 'flood';
  g.hands[0] = ['shell', 'shell', 'shell', 'torch'];
  assert.equal(R.claim(g, 0), null);
  g.hands[0] = ['shell', 'shell', 'shell', 'torch', 'shell'];
  assert.ok(R.claim(g, 0));
  assert.equal(g.claimed.shell, 0);
  assert.deepEqual(g.hands[0], ['torch']);
});

test('three actions, two cards, then the sea; then the next player', () => {
  const g = island(['engineer', 'diver']);
  g.deck = ['harp', 'harp', 'harp'];
  assert.equal(R.draw(g, 0), null);
  assert.ok(R.move(g, 0, R.land({}).next[9][0]));
  assert.ok(R.stop(g, 0));
  assert.equal(g.phase, 'draw');
  assert.equal(R.move(g, 0, 9), null);
  R.draw(g, 0);
  assert.equal(g.phase, 'draw');
  R.draw(g, 0);
  assert.equal(g.phase, 'flood');
  assert.equal(g.floods, 2);
  R.flood(g, 0);
  const ev = R.flood(g, 0);
  assert.deepEqual(ev[ev.length - 1], { k: 'turn', seat: 1 });
  assert.equal(g.left, 3);
  assert.equal(g.cells.filter((c) => c.st === 'flood').length, 2);
});

test('six cards: the game waits for a discard, or for a special card to be played', () => {
  const g = island(['engineer', 'diver'], { phase: 'draw', draws: 2 });
  g.hands[0] = ['harp', 'harp', 'stone', 'wall', 'torch'];
  g.deck = ['shell', 'shell'];
  R.draw(g, 0);
  assert.equal(R.full(g), 0);
  assert.equal(R.draw(g, 0), null, 'at once, before the second card');
  g.cells[4].st = 'flood';
  assert.ok(R.wall(g, 0, 4));
  assert.equal(R.full(g), -1);
  R.draw(g, 0);
  assert.equal(g.phase, 'draw');
  assert.ok(R.discard(g, 0, 'torch'));
  assert.equal(g.phase, 'flood');
  assert.equal(R.discard(g, 0, 'harp'), null);
});

test('High Tide: the gauge goes up and the places that flooded lately come up again first', () => {
  const g = island(['engineer', 'diver'], { phase: 'draw', draws: 2, level: 1 });
  g.sea = [0, 1, 2, 3];
  g.seaUsed = [20, 21, 22];
  g.deck = ['tide', 'tide'];
  R.draw(g, 0);
  assert.equal(g.level, 2);
  assert.deepEqual(g.sea.slice(0, 4), [0, 1, 2, 3]);
  assert.deepEqual(g.sea.slice(4).sort(), [20, 21, 22]);
  assert.ok(!g.hands[0].length);
  R.draw(g, 0); // the second in a turn: nothing to shuffle, but up it goes
  assert.equal(g.level, 3);
  assert.equal(g.floods, 3);
  g.level = R.GAUGE.length - 1;
  Object.assign(g, { phase: 'draw', draws: 1, deck: ['tide'] });
  R.draw(g, 0);
  assert.deepEqual(g.over, { win: false, why: 'tide' });
});

test('an empty treasure deck is made again from the used cards', () => {
  const g = island(['engineer', 'diver'], { phase: 'draw', draws: 2, deck: [], used: ['harp', 'harp', 'stone'] });
  R.draw(g, 0);
  assert.equal(g.hands[0].length, 1);
  assert.equal(g.deck.length, 2);
  assert.equal(g.used.length, 0);
});

test('a flooded tile sinks for good, and whoever is on it swims', () => {
  const g = island(['engineer', 'explorer', 'pilot', 'diver'], { phase: 'flood', floods: 2 });
  g.cells[14].st = 'flood';
  g.pos = [14, 14, 14, 14];
  g.sea = [1, 14];
  R.flood(g, 0);
  assert.equal(g.cells[14].st, 'gone');
  assert.ok(!g.sea.concat(g.seaUsed).includes(14));
  assert.deepEqual(g.swim, [0, 1, 2, 3]);
  assert.equal(R.flood(g, 0), null, 'waits for them');
  assert.deepEqual(R.swims(g, 0), R.land({}).next[14]);
  assert.equal(R.swims(g, 1).length, R.land({}).round[14].length);
  assert.equal(R.swims(g, 2).length, 23);
  for (const s of [0, 1, 2, 3]) assert.ok(R.swim(g, s, R.land({}).next[14][0]));
  assert.ok(R.flood(g, 0));
});

test('the Diver swims to the closest tile when all around is gone; the others are lost', () => {
  for (const role of ['diver', 'engineer']) {
    const g = island([role, 'pilot'], { phase: 'flood', floods: 2, pos: [14, 0] });
    for (const c of R.land({}).next[14]) if (!TILES[c].pad && !TILES[c].treasure) g.cells[c].st = 'gone'; else { g.cells[c].tile = c; g.cells[c].st = 'gone'; }
    g.cells[14].st = 'flood';
    g.sea = [14];
    R.flood(g, 0);
    if (role === 'diver') { assert.equal(g.over, null); assert.ok(R.swims(g, 0).length); } else assert.equal(g.over.why, 'drown');
  }
});

test('lost: the helipad sinks, or both places of a treasure nobody has claimed', () => {
  const pad = TILES.findIndex((t) => t.pad), [a, b] = TILES.map((t, i) => (t.treasure === 'harp' ? i : -1)).filter((i) => i >= 0);
  let g = island(['engineer', 'diver'], { phase: 'flood', floods: 2, sea: [pad] });
  g.cells[pad].st = 'flood';
  R.flood(g, 0);
  assert.equal(g.over.why, 'pad');
  for (const claimed of [null, 1]) {
    g = island(['engineer', 'diver'], { phase: 'flood', floods: 2, sea: [a] });
    g.cells[a].st = 'flood';
    g.cells[b].st = 'gone';
    g.claimed.harp = claimed;
    R.flood(g, 0);
    if (claimed === null) assert.deepEqual([g.over.why, g.over.kind], ['treasure', 'harp']); else assert.equal(g.over, null);
  }
});

test('an Airlift carries players from one tile to any other, at any time', () => {
  const g = island(['engineer', 'diver', 'pilot'], { phase: 'flood', floods: 2, pos: [9, 9, 3] });
  g.hands[2] = ['lift'];
  assert.equal(R.lift(g, 2, [0, 2], 20), null, 'not from two tiles');
  assert.ok(R.lift(g, 2, [0, 1], 20));
  assert.deepEqual(g.pos, [20, 20, 3]);
  assert.deepEqual(g.hands[2], []);
});

test('won: all four treasures, everyone on the helipad, and an Airlift, even if it is flooded', () => {
  const pad = TILES.findIndex((t) => t.pad);
  const g = island(['engineer', 'diver'], { pos: [pad, pad] });
  g.hands[1] = ['lift'];
  g.claimed = { stone: 0, harp: 0, shell: 1, torch: null };
  assert.equal(R.escape(g, 1), null);
  g.claimed.torch = 1;
  g.pos[0] = 0;
  assert.equal(R.escape(g, 1), null);
  g.pos[0] = pad;
  g.cells[pad].st = 'flood';
  assert.equal(R.escape(g, 0), null, 'needs the card');
  assert.ok(R.escape(g, 1));
  assert.ok(g.over.win);
});

test('CPUs play whole games to an end, and win some', () => {
  const ends = {};
  let won = 0;
  for (let seed = 1; seed <= 240; seed++) {
    const g = R.newGame({ players: 2 + (seed % 3), level: 0, seed });
    let n = 0;
    while (!g.over && n++ < 3000) {
      const seat = g.pos.map((_, i) => i).find((i) => CPU.must(g, i));
      const who = seat === undefined ? g.turn : seat, m = CPU.next(g, who);
      assert.ok(m && CPU.act(g, who, m), `stuck: seed ${seed}, ${g.phase}, ${flat(m)}`);
      const cards = g.deck.length + g.used.length + g.hands.reduce((a, h) => a + h.length, 0);
      assert.equal(cards, 28);
      assert.equal(g.sea.length + g.seaUsed.length, g.cells.filter((c) => c.st !== 'gone').length);
      if (!g.over && !g.swim.length) for (const p of g.pos) assert.ok(R.stands(g, p));
    }
    assert.ok(g.over);
    ends[g.over.why] = (ends[g.over.why] || 0) + 1;
    if (g.over.win) won++;
  }
  console.log(ends);
  assert.ok(won > 5, `${won} of 240`);
});
