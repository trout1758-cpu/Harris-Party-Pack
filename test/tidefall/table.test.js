'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../web/games/tidefall/js/rules.js');
const TABLE = require('../../web/games/tidefall/js/table.js');

function table(o = {}) {
  const w = { now: 0, busy: false, tv: false, got: {}, events: [], kept: null };
  const T = TABLE.create(Object.assign({
    send: (pad, m) => { w.got[pad] = m; (w.log = w.log || []).push([pad, m]); }, emit: (ev) => w.events.push(...ev), busy: () => w.busy, tv: () => w.tv,
    kept: () => w.kept, keep: (x) => { w.kept = Object.assign({}, x); }, now: () => w.now, seed: () => 4,
  }, o));
  return { T, w };
}
function game(n = 2) {
  const t = table();
  for (let i = 1; i <= n; i++) t.T.join({ pad: i, phone: `p${i}`, name: `P${i}` });
  t.T.message(1, { t: 'start' });
  t.pad = (seat) => t.T.seats[seat].pad;
  return t;
}

test('lobby: the first phone is the host, four seats, a fifth watches, CPUs give way', () => {
  const { T, w } = table();
  T.join({ pad: 1, phone: 'a', name: 'Ann' });
  assert.ok(!T.canStart());
  T.addCpu();
  assert.ok(T.canStart());
  for (const i of [2, 3, 4, 5]) T.join({ pad: i, phone: `x${i}`, name: '' });
  assert.equal(T.seats.length, 4);
  assert.ok(T.seats.every((p) => !p.cpu));
  assert.equal(T.watchers.length, 1);
  assert.ok(w.got[1].leader && !w.got[2].leader);
  T.message(2, { t: 'start' });
  assert.equal(T.phase, 'lobby');
  T.message(1, { t: 'level', n: 2 });
  assert.equal(w.kept.level, 2);
  T.message(1, { t: 'level', n: 9 });
  assert.equal(T.opts.level, 2);
  T.message(1, { t: 'start' });
  assert.equal(T.phase, 'play');
  assert.equal(T.g.level, 2);
});

test('a move picked on the phone happens at a tap', () => {
  const { T, pad } = game();
  T.message(pad(1), { t: 'pick', kind: 'move' });
  assert.equal(T.picks.size, 0);
  T.message(pad(0), { t: 'pick', kind: 'move' });
  const to = T.options(0)[0], from = T.g.pos[0];
  assert.ok(!T.tap(from));
  assert.ok(T.tap(to));
  assert.equal(T.g.pos[0], to);
  assert.equal(T.g.left, 2);
  assert.equal(T.picks.size, 0);
});

test('the board is open on your turn: tap a tile to go there, its badge to shore it up, and undo both', () => {
  const { T, w, pad } = game();
  T.g.roles = ['messenger', 'navigator'];
  T.g.cells.forEach((c) => { c.st = 'dry'; });
  const from = T.g.pos[0], [a, b] = R.moves(T.g, 0);
  T.g.cells[a].st = 'flood';
  assert.ok(!T.tap(from), 'nothing to do on your own dry tile');
  assert.ok(T.tap(a, true));
  assert.equal(T.g.cells[a].st, 'dry');
  assert.equal(T.g.pos[0], from);
  assert.ok(T.tap(b));
  assert.equal(T.g.pos[0], b);
  assert.equal(T.g.left, 1);
  assert.ok(w.got[pad(0)].can.undo && !w.got[pad(1)].can.undo);
  T.message(pad(1), { t: 'undo' });
  assert.equal(T.g.pos[0], b);
  T.message(pad(0), { t: 'undo' });
  T.message(pad(0), { t: 'undo' });
  assert.equal(T.g.pos[0], from);
  assert.equal(T.g.cells[a].st, 'flood');
  assert.equal(T.g.left, 3);
  T.message(pad(0), { t: 'undo' });
  assert.equal(T.g.left, 3);
});

test('the Engineer: each tap shores up at once, and the second tile is free', () => {
  const { T, w, pad } = game();
  T.g.roles = ['engineer', 'navigator'];
  T.g.cells.forEach((c) => { c.st = 'dry'; });
  const [a, b] = R.moves(T.g, 0), st = () => [T.g.cells[a].st, T.g.cells[b].st, T.g.left];
  const wet = (...l) => l.forEach((c) => { T.g.cells[c].st = 'flood'; });
  wet(a, b);
  T.tap(a, true);
  assert.deepEqual(st(), ['dry', 'flood', 2]);
  assert.ok(w.events.at(-1).more && w.got[pad(0)].more);
  T.tap(b, true);
  assert.deepEqual(st(), ['dry', 'dry', 2]);
  assert.ok(!w.got[pad(0)].more);
  T.message(pad(0), { t: 'undo' });
  assert.deepEqual(st(), ['dry', 'flood', 2]);
  T.tap(b, true);
  assert.deepEqual(st(), ['dry', 'dry', 2], 'still free after Undo');
  // with the last action too: the turn waits for the free one, or for End turn
  for (const end of [false, true]) {
    Object.assign(T.g, { left: 1, more: false, phase: 'act' }); wet(a, b);
    T.tap(a, true);
    assert.deepEqual([T.g.phase, T.g.left, T.open().moves.length], ['act', 0, 0]);
    if (end) T.message(pad(0), { t: 'stop' }); else T.tap(b);
    assert.deepEqual([T.g.phase, T.g.cells[b].st], ['draw', end ? 'flood' : 'dry']);
  }
  // moving on gives it up, and one alone leaves nothing owing
  Object.assign(T.g, { left: 3, more: false, phase: 'act' }); wet(a, b);
  T.tap(a, true); T.tap(a);
  assert.ok(!T.g.more);
  assert.equal(T.g.left, 1);
});

test('the Navigator taps a pawn and then a tile to guide it; the pawn again goes there', () => {
  const { T } = game();
  T.g.roles = ['navigator', 'messenger'];
  T.g.cells.forEach((c) => { c.st = 'dry'; });
  T.g.pos[1] = R.moves(T.g, 0)[0];
  assert.ok(!T.tapPawn(0));
  assert.ok(T.tapPawn(1));
  const to = R.guides(T.g, 0, 1).find((c) => !R.moves(T.g, 0).includes(c) && c !== T.g.pos[0]);
  assert.ok(T.tap(to));
  assert.equal(T.g.pos[1], to);
  T.undo(0);
  T.tapPawn(1); T.tapPawn(1);
  assert.equal(T.g.pos[0], T.g.pos[1]);
  T.undo(0);
  T.g.roles = ['pilot', 'messenger'];
  assert.ok(!T.tapPawn(1));
});

test('decks: only the one whose turn it is, and a card turned over ends the undoing', () => {
  const { T, w, pad } = game();
  assert.ok(!T.tapDeck('draw'));
  T.message(pad(0), { t: 'stop' });
  assert.ok(w.got[pad(0)].can.undo, 'ending the turn too early can be undone');
  assert.ok(!T.tapDeck('flood'));
  T.g.deck.push('harp');
  T.g.hands[0] = [];
  assert.ok(T.tapDeck('draw'));
  assert.deepEqual(T.g.hands[0], ['harp']);
  assert.ok(!w.got[pad(0)].can.undo);
  w.busy = true;
  assert.ok(!T.tapDeck('draw'));
});

test('phones hear about it only when the board has finished, and nothing can be done meanwhile', () => {
  const { T, w, pad } = game();
  const me = pad(0);
  T.message(me, { t: 'stop' });
  assert.equal(w.got[me].step, 'draw');
  // the board starts turning the card over as soon as it's told
  const deck = T.g.deck.length;
  w.busy = true;
  T.message(me, { t: 'draw' });
  assert.equal(T.g.deck.length, deck);
  w.busy = false;
  const before = w.got[me].draws;
  T.g.deck.push('harp');
  const { T: T2, w: w2 } = (() => { const t = table({ emit: () => { t.w.busy = true; } }); t.T.join({ pad: 1, phone: 'a', name: 'A' }); t.T.addCpu(); t.T.start(); t.w.busy = false; t.T.reveal(); return t; })();
  assert.equal(before, 2);
  const seat = T2.seats.findIndex((p) => !p.cpu);
  Object.assign(T2.g, { turn: seat, phase: 'draw', draws: 2, left: 0 });
  T2.g.deck.push('harp');
  T2.refresh();
  const had = w2.got[1].hands[seat].length;
  T2.message(1, { t: 'draw' });
  assert.equal(T2.g.hands[seat].length, had + 1);
  assert.equal(w2.got[1].hands[seat].length, had + (w2.got[1].hands[seat] === T2.g.hands[seat] ? 1 : 0));
  assert.equal(w2.got[1].draws, 2, 'still what it was');
  w2.busy = false;
  T2.reveal();
  assert.equal(w2.got[1].draws, 1);
});

test('a sinking tile: whoever is on it gets the choice of where to swim, whoever’s turn it is', () => {
  const { T, w, pad } = game();
  const g = T.g, cell = g.pos[1], tile = g.cells[cell].tile;
  g.cells.forEach((c) => { c.st = 'dry'; });
  g.cells[cell].st = 'flood';
  Object.assign(g, { phase: 'flood', floods: 2, left: 0 });
  g.sea = g.sea.filter((t) => t !== tile).concat(tile);
  if (R.place(g, cell).pad) return;
  T.message(pad(0), { t: 'flood' });
  assert.equal(w.got[pad(1)].pick.kind, 'swim');
  T.message(pad(1), { t: 'cancel' });
  assert.equal(w.got[pad(1)].pick.kind, 'swim');
  T.tap(T.options(1)[0]);
  T.message(pad(1), { t: 'confirm' });
  assert.deepEqual(g.swim, []);
});

test('two people can have something laid out at once: a tap goes to whoever it fits', () => {
  const { T, pad } = game();
  const g = T.g;
  g.cells.forEach((c) => { c.st = 'dry'; });
  const far = g.cells.findIndex((_, i) => !R.moves(g, 0).includes(i) && i !== g.pos[0]);
  g.cells[far].st = 'flood';
  g.hands[1] = ['wall'];
  T.message(pad(1), { t: 'pick', kind: 'wall' });
  T.message(pad(0), { t: 'pick', kind: 'move' });
  assert.ok(T.tap(far));
  assert.deepEqual(T.picks.get(1).cells, [far]);
  T.message(pad(1), { t: 'confirm' });
  assert.equal(g.cells[far].st, 'dry');
  assert.equal(T.picks.get(0).kind, 'move');
});

test('on a TV, placing is confirming; the Engineer goes straight on to the free tile', () => {
  const { T, w, pad } = game();
  w.tv = true;
  const g = T.g;
  g.roles[0] = 'engineer';
  g.cells.forEach((c) => { c.st = 'dry'; });
  const [a, b] = [g.pos[0], R.land(g).next[g.pos[0]][0]];
  g.cells[a].st = g.cells[b].st = 'flood';
  T.message(pad(0), { t: 'pick', kind: 'shore' });
  T.place(0, a);
  assert.deepEqual([g.cells[a].st, g.left, w.got[pad(0)].pick.kind], ['dry', 2, 'shore']);
  T.place(0, b);
  assert.deepEqual([g.cells[b].st, g.left, T.picks.size], ['dry', 2, 0]);
  T.message(pad(0), { t: 'pick', kind: 'move' });
  const to = T.options(0)[0];
  T.place(0, to);
  assert.equal(g.pos[0], to);
});

test('a phone that drops keeps its seat, the game goes on, and it comes back to the same hand', () => {
  const { T, w, pad } = game();
  const p = T.seats[0], hand = T.g.hands[0].slice(), n = T.g.turn;
  T.leave(pad(0));
  w.now = 5000; T.tick();
  assert.equal(T.g.turn, n);
  T.join({ pad: 9, phone: p.phone, name: 'Other' });
  assert.equal(T.seats[0].pad, 9);
  assert.deepEqual(w.got[9].hands[0], hand);
  T.leave(9);
  w.now = 40000;
  for (let i = 0; i < 80 && T.g.turn === n && !T.g.over; i++) { w.now += 2000; T.tick(); }
  assert.ok(T.g.turn !== n || T.g.over || T.g.swim.includes(1), 'their turn was played for them');
  // a phone nobody knows can take the seat over
  T.join({ pad: 7, phone: 'new', name: 'New' });
  if (T.phase === 'play') {
    assert.equal(w.got[7].claim.length, 1);
    T.message(7, { t: 'claim', seat: 0 });
    assert.equal(T.seats[0].pad, 7);
  }
});

test('a saved game picks up where it was, and phones find their seats', () => {
  const { T, pad } = game(3);
  T.message(pad(0), { t: 'stop' });
  const json = T.snapshot();
  const { T: T2, w: w2 } = table();
  T2.join({ pad: 5, phone: T.seats[1].phone, name: 'x' });
  assert.ok(T2.restore(json));
  assert.equal(T2.seats[1].pad, 5);
  assert.equal(w2.got[5].step, 'draw');
  assert.deepEqual(T2.g.hands, T.g.hands);
  assert.ok(!table().T.restore('{"v":1}'));
  // a game saved when the roles had other names
  const old = JSON.parse(json), { T: T3 } = table();
  old.g.roles = old.g.roles.map((_, i) => ['glider', 'stonemason', 'diver', 'falconer'][i]);
  assert.ok(T3.restore(JSON.stringify(old)));
  assert.deepEqual(T3.g.roles, ['pilot', 'engineer', 'diver', 'messenger'].slice(0, old.g.roles.length));
});

test('nonsense from a phone changes nothing', () => {
  const { T, pad } = game();
  const was = JSON.stringify(T.g);
  for (const m of [null, {}, { t: 'pick', kind: 'constructor' }, { t: 'pick', kind: 'guide', who: [99] }, { t: 'pick', kind: 'lift', who: 'x' }, { t: 'give', to: 'a', kind: '__proto__' }, { t: 'confirm' }, { t: 'discard', kind: 'harp' }, { t: 'escape' }, { t: 'claim', seat: 1 }, { t: 'again' }]) T.message(pad(0), m);
  assert.equal(JSON.stringify(T.g), was);
});

test('a table of one phone and CPUs plays to an end', () => {
  const { T, w } = table();
  T.join({ pad: 1, phone: 'a', name: 'A' });
  T.addCpu(); T.addCpu();
  T.start();
  T.leave(1);
  for (let i = 0; i < 4000 && T.phase === 'play'; i++) { w.now += 1000; T.tick(); }
  assert.equal(T.phase, 'over');
  T.toLobby();
  assert.equal(T.seats.length, 2);
});

test('steering from a phone knows when a game is on; a CPU never airlifts a person mid-turn', () => {
  const { T, w } = table();
  T.join({ pad: 1, phone: 'a', name: 'A' });
  T.addCpu();
  assert.equal(T.state, null);
  T.start();
  assert.equal(T.state.seats.length, 2);
  const g = T.g, me = T.seats.findIndex((p) => !p.cpu), cpu = 1 - me, kind = R.KINDS[0];
  g.cells.forEach((c) => { c.st = 'dry'; });
  const d = (c) => Math.min(...g.cells.map((x, i) => (R.TILES[x.tile].treasure === kind ? Math.abs(R.land(g).cells[i][0] - R.land(g).cells[c][0]) + Math.abs(R.land(g).cells[i][1] - R.land(g).cells[c][1]) : 99)));
  Object.assign(g, { turn: me, phase: 'act', left: 1 });
  g.hands[me] = [kind, kind, kind, kind];
  g.hands[cpu] = ['lift', 'lift'];
  g.pos[me] = g.cells.findIndex((_, i) => d(i) >= 2);
  const at = g.pos[me];
  w.now = 60000;
  T.tick();
  assert.equal(g.pos[me], at);
  assert.equal(g.hands[cpu].length, 2);
});

test('in the lobby each player can pick who to be; the rest are given out at random', () => {
  const { T, w } = table();
  for (const i of [1, 2, 3]) T.join({ pad: i, phone: `p${i}`, name: `P${i}` });
  T.addCpu();
  const seat = (i) => T.seats.find((p) => p.phone === `p${i}`), role = (i, r) => { T.message(i, { t: 'role', role: r }); return seat(i).role; };
  assert.equal(role(1, 'diver'), 'diver');
  assert.equal(role(2, 'diver'), null, 'taken');
  assert.equal(w.got[2].players[0].role, 'diver');
  assert.equal(role(2, 'explorer'), 'explorer');
  assert.equal(role(2, 'toString'), 'explorer');
  assert.equal(role(1, 'pilot'), 'pilot');
  assert.equal(role(3, 'diver'), 'diver', 'free again');
  assert.equal(role(3, null), null);
  assert.equal(seat(1).color, R.ROLES.pilot.color);
  assert.equal(new Set(T.seats.map((p) => p.color)).size, 4);
  for (let n = 0; n < 2; n++) {
    T.message(1, { t: 'start' });
    const at = (i) => T.g.roles[T.seats.indexOf(seat(i))];
    assert.equal(at(1), 'pilot');
    assert.equal(at(2), 'explorer');
    assert.equal(new Set(T.g.roles).size, 4);
    assert.ok(T.g.roles.every((k) => R.ROLES[k]));
    T.g.pos.forEach((c, i) => assert.equal(R.TILES ? R.TILES[T.g.cells[c].tile].start : T.g.roles[i], T.g.roles[i]));
    T.message(1, { t: 'role', role: 'diver' });
    assert.equal(seat(1).role, 'pilot', 'not during a game');
    T.toLobby();
    assert.equal(new Set(T.seats.map((p) => p.color)).size, 4);
  }
});
