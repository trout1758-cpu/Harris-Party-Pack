// Forgotten Island — the rules, with no page code, so they can be tested and played by CPUs.
//
// The island is 24 cells in one of the shapes in isles.js. Each
// cell holds one of the 24 places (tiles.js), dry, flooded, or gone.
//
// Every action is a function (g, seat, ...) that returns the list of events it caused, or null
// if it isn't allowed. The table (table.js) and the CPUs (cpu.js) use nothing else.
//   act phase    move, shore, give, guide, claim, stop (done early)
//   draw phase   draw: one card at a time, two in all
//   flood phase  flood: one card at a time, as many as the tide gauge says
//   any time     lift, escape, wall; and swim, discard when somebody must
(function (root) {
  'use strict';
  const { TILES, KINDS } = root.TILES || require('./tiles.js');

  const ISLES = root.ISLES || require('./isles.js');
  const land = (g) => ISLES.list[g.isle || 0]; // the island's shape: where its cells are and which touch

  // color: the pawn; trim: outlines in its place where the color itself wouldn't show;
  // ring: a line round its foot, so that black shows on dark tiles and white on pale ones
  const ROLES = {
    explorer: { name: 'Explorer', color: '#3f9a45', text: 'Moves and shores up diagonally as well as straight.' },
    pilot: { name: 'Pilot', color: '#f2c42c', text: 'Once each turn, flies to any tile on the island for 1 action.' },
    engineer: { name: 'Engineer', color: '#d23b36', text: 'Shores up 2 tiles for 1 action.' },
    messenger: { name: 'Messenger', color: '#f4f2ec', ring: '#1d2733', text: 'Gives treasure cards to any player, wherever they are.' },
    navigator: { name: 'Navigator', color: '#2f74dd', text: 'Guides another player up to 2 tiles for 1 action.' },
    diver: { name: 'Diver', color: '#24272d', trim: '#a3afc0', ring: '#e3ebf5', text: 'Swims through any number of flooded or sunken tiles for 1 action, and comes up on a tile.' },
  };
  const LEVELS = ['Calm', 'Choppy', 'Stormy', 'Hurricane'];  // where the gauge starts: 0, 1, 2 or 3
  const GAUGE = [2, 2, 3, 3, 3, 4, 4, 5, 5];                  // cards turned at each level; past the last, the island is lost
  const ACTIONS = 3, DRAWS = 2, LIMIT = 5, SET = 4, MIN = 2, MAX = 4;
  const DECK = { stone: 5, harp: 5, shell: 5, torch: 5, tide: 3, lift: 3, wall: 2 };

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // (the count of numbers drawn is kept in the game, so a saved game goes on the same way)
  function random(g) { g.seed = (g.seed + 0x9e3779b9) >>> 0; return rng(g.seed)(); }
  function shuffle(g, list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random(g) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // roles: who each seat has picked to be; whoever hasn't gets one at random
  function newGame({ players, level = 0, isle = 0, seed = 1, roles = [] }) {
    const g = { seed: seed >>> 0, players, level, isle, turn: 0, phase: 'act', left: ACTIONS, flew: false, draws: 0, floods: 0, claimed: { stone: null, harp: null, shell: null, torch: null }, swim: [], over: null };
    const places = shuffle(g, TILES.map((_, i) => i));
    g.cells = places.map((tile) => ({ tile, st: 'dry' }));
    // the first six places flood
    g.sea = shuffle(g, places);
    g.seaUsed = g.sea.splice(-6);
    g.hot = 0; // how many cards on top of the deck are known to be ones that flooded lately
    for (const t of g.seaUsed) g.cells[cellOf(g, t)].st = 'flood';
    const spare = shuffle(g, Object.keys(ROLES)).filter((k) => !roles.includes(k));
    g.roles = Array.from({ length: players }, (_, i) => roles[i] || spare.shift());
    g.pos = g.roles.map((r) => cellOf(g, TILES.findIndex((t) => t.start === r)));
    const all = Object.entries(DECK).flatMap(([k, n]) => Array(n).fill(k));
    const deck = shuffle(g, all.filter((k) => k !== 'tide'));
    g.hands = g.roles.map(() => deck.splice(-2));
    g.deck = shuffle(g, deck.concat(all.filter((k) => k === 'tide')));
    g.used = [];
    return g;
  }

  // ---- what there is ------------------------------------------------------------------------
  const cellOf = (g, tile) => g.cells.findIndex((c) => c.tile === tile);
  const place = (g, cell) => TILES[g.cells[cell].tile];
  const stands = (g, cell) => g.cells[cell].st !== 'gone';
  const padCell = (g) => g.cells.findIndex((c) => TILES[c.tile].pad);
  const count = (hand, kind) => hand.filter((k) => k === kind).length;
  const treasuresLeft = (g) => KINDS.filter((k) => g.claimed[k] === null);
  const full = (g) => g.hands.findIndex((h) => h.length > LIMIT);     // who must discard, or -1
  const waiting = (g) => g.swim.length > 0 || full(g) >= 0;           // the turn can't go on
  const acting = (g, seat) => !g.over && g.turn === seat && g.phase === 'act' && g.left > 0 && !waiting(g);

  // ---- where things can go ---------------------------------------------------------------------
  const near = (g, seat) => (g.roles[seat] === 'explorer' ? land(g).round : land(g).next)[g.pos[seat]];
  // the tiles a diver can come up on, through water; steps: how many cells away each is
  function dive(g, from) {
    const seen = new Map([[from, 0]]), out = new Map(), line = [from];
    while (line.length) {
      const c = line.shift();
      for (const n of land(g).next[c]) {
        if (seen.has(n)) continue;
        seen.set(n, seen.get(c) + 1);
        if (stands(g, n)) out.set(n, seen.get(n));
        if (g.cells[n].st !== 'dry') line.push(n);
      }
    }
    return out;
  }
  const walks = (g, seat) => (g.roles[seat] === 'diver' ? [...dive(g, g.pos[seat]).keys()] : near(g, seat).filter((c) => stands(g, c)));
  const anywhere = (g, but) => g.cells.map((_, i) => i).filter((c) => c !== but && stands(g, c));
  function moves(g, seat) {
    if (!acting(g, seat)) return [];
    return g.roles[seat] === 'pilot' && !g.flew ? anywhere(g, g.pos[seat]) : walks(g, seat);
  }
  // more: the Engineer has shored up one tile, and a second from the same spot is free
  const freely = (g, seat) => !!g.more && !g.over && g.turn === seat && g.phase === 'act' && !waiting(g);
  function shores(g, seat) {
    return acting(g, seat) || freely(g, seat) ? [g.pos[seat]].concat(near(g, seat)).filter((c) => g.cells[c].st === 'flood') : [];
  }
  function guides(g, seat, who) {
    if (!acting(g, seat) || g.roles[seat] !== 'navigator' || who === seat || g.pos[who] === undefined) return [];
    const from = g.pos[who], one = land(g).next[from].filter((c) => stands(g, c)), out = new Set(one);
    for (const c of one) for (const n of land(g).next[c]) if (stands(g, n) && n !== from) out.add(n);
    return [...out];
  }
  // from a tile that has just sunk
  function swims(g, seat) {
    const role = g.roles[seat];
    if (role === 'pilot') return anywhere(g, -1);
    if (role === 'diver') { const d = dive(g, g.pos[seat]), least = Math.min(...d.values()); return [...d.keys()].filter((c) => d.get(c) === least); }
    return near(g, seat).filter((c) => stands(g, c));
  }
  // who a card can be given to
  const takers = (g, seat) => (acting(g, seat) && g.hands[seat].some((k) => KINDS.includes(k)) ? g.pos.map((_, i) => i).filter((i) => i !== seat && (g.roles[seat] === 'messenger' || g.pos[i] === g.pos[seat])) : []);
  function claimable(g, seat) {
    const k = acting(g, seat) ? place(g, g.pos[seat]).treasure : null;
    return k && g.claimed[k] === null && count(g.hands[seat], k) >= SET ? k : null;
  }
  const holds = (g, seat, kind) => !g.over && !g.swim.length && g.hands[seat].includes(kind);
  const lifts = (g, seat, who) => (holds(g, seat, 'lift') && who.length && who.every((w) => g.pos[w] === g.pos[who[0]]) ? anywhere(g, g.pos[who[0]]) : []);
  const walls = (g, seat) => (holds(g, seat, 'wall') ? g.cells.map((_, i) => i).filter((c) => g.cells[c].st === 'flood') : []);
  const ready = (g) => !treasuresLeft(g).length && g.pos.every((c) => c === padCell(g));
  const escapes = (g, seat) => holds(g, seat, 'lift') && ready(g);

  // ---- doing them --------------------------------------------------------------------------
  function toss(g, seat, kind) { g.hands[seat].splice(g.hands[seat].indexOf(kind), 1); g.used.push(kind); }
  // an action is done: after the last one it's time to draw
  function spend(g, ev, more = false) {
    g.left--;
    g.more = more;
    return settle(g, ev);
  }
  function settle(g, ev) {
    if (g.more && !waiting(g) && !shores(g, g.turn).length) g.more = false;
    if (!g.over && g.phase === 'act' && g.left <= 0 && !g.more && !waiting(g)) { g.phase = 'draw'; g.draws = DRAWS; ev.push({ k: 'phase', phase: 'draw', seat: g.turn }); }
    if (!g.over && g.phase === 'draw' && g.draws <= 0 && !waiting(g)) { g.phase = 'flood'; g.floods = GAUGE[g.level]; ev.push({ k: 'phase', phase: 'flood', seat: g.turn, n: g.floods }); }
    if (!g.over && g.phase === 'flood' && g.floods <= 0 && !waiting(g)) {
      g.turn = (g.turn + 1) % g.players;
      Object.assign(g, { phase: 'act', left: ACTIONS, flew: false, more: false });
      ev.push({ k: 'turn', seat: g.turn });
    }
    return ev;
  }
  function lose(g, ev, why, o = {}) {
    if (!g.over) { g.over = Object.assign({ win: false, why }, o); ev.push(Object.assign({ k: 'over', win: false, why }, o)); }
    return ev;
  }

  function move(g, seat, cell) {
    if (!moves(g, seat).includes(cell)) return null;
    const from = g.pos[seat], how = walks(g, seat).includes(cell) ? (g.roles[seat] === 'diver' && !land(g).next[from].includes(cell) ? 'dive' : 'walk') : 'fly';
    if (how === 'fly') g.flew = true;
    g.pos[seat] = cell;
    return spend(g, [{ k: 'move', seat, from, to: cell, how }]);
  }
  function shore(g, seat, cells) {
    const can = shores(g, seat), list = [...new Set(cells)];
    if (!list.length || list.length > (g.roles[seat] === 'engineer' && !g.more ? 2 : 1) || !list.every((c) => can.includes(c))) return null;
    for (const c of list) g.cells[c].st = 'dry';
    const ev = list.map((cell) => ({ k: 'shore', seat, cell }));
    if (g.more) { g.more = false; return settle(g, ev); }
    spend(g, ev, g.roles[seat] === 'engineer' && list.length === 1);
    if (g.more) ev[0].more = true;
    return ev;
  }
  function give(g, seat, to, kind) {
    if (!KINDS.includes(kind) || !g.hands[seat].includes(kind) || !takers(g, seat).includes(to)) return null;
    g.hands[seat].splice(g.hands[seat].indexOf(kind), 1);
    g.hands[to].push(kind);
    return spend(g, [{ k: 'give', seat, to, kind }]);
  }
  function guide(g, seat, who, cell) {
    if (!guides(g, seat, who).includes(cell)) return null;
    const from = g.pos[who];
    g.pos[who] = cell;
    return spend(g, [{ k: 'move', seat: who, from, to: cell, how: 'guide', by: seat }]);
  }
  function claim(g, seat) {
    const kind = claimable(g, seat);
    if (!kind) return null;
    for (let i = 0; i < SET; i++) toss(g, seat, kind);
    g.claimed[kind] = seat;
    return spend(g, [{ k: 'claim', seat, kind, cell: g.pos[seat] }]);
  }
  function stop(g, seat) {
    if (!acting(g, seat) && !freely(g, seat)) return null;
    g.left = 0;
    g.more = false;
    return settle(g, []);
  }

  // one card from the treasure deck
  function draw(g, seat) {
    if (g.over || g.turn !== seat || g.phase !== 'draw' || g.draws <= 0 || waiting(g)) return null;
    if (!g.deck.length) { g.deck = shuffle(g, g.used); g.used = []; }
    const kind = g.deck.pop();
    g.draws--;
    if (!kind) return settle(g, []);
    const ev = [{ k: 'draw', seat, kind }];
    if (kind !== 'tide') { g.hands[seat].push(kind); return settle(g, ev); }
    // the water climbs, and the places that flooded lately come up again first
    g.used.push('tide');
    g.level++;
    ev.push({ k: 'tide', level: g.level, n: GAUGE[g.level] || 0, shuffled: g.seaUsed.length });
    if (g.level >= GAUGE.length) return lose(g, ev, 'tide');
    g.sea = g.sea.concat(shuffle(g, g.seaUsed));
    g.hot += g.seaUsed.length;
    g.seaUsed = [];
    return settle(g, ev);
  }

  // one card from the flood deck
  function flood(g, seat) {
    if (g.over || g.turn !== seat || g.phase !== 'flood' || g.floods <= 0 || waiting(g)) return null;
    if (!g.sea.length) { g.sea = shuffle(g, g.seaUsed); g.seaUsed = []; }
    const tile = g.sea.pop();
    g.hot = Math.max(0, g.hot - 1);
    g.floods--;
    if (tile === undefined) return settle(g, []);
    const cell = cellOf(g, tile), c = g.cells[cell];
    if (c.st === 'dry') {
      c.st = 'flood';
      g.seaUsed.push(tile);
      return settle(g, [{ k: 'flood', cell, tile }]);
    }
    // flooded already: it sinks for good, and its card goes with it
    c.st = 'gone';
    const ev = [{ k: 'sink', cell, tile }];
    const kind = TILES[tile].treasure;
    if (TILES[tile].pad) return lose(g, ev, 'pad', { cell });
    if (kind && g.claimed[kind] === null && !g.cells.some((q) => q.st !== 'gone' && TILES[q.tile].treasure === kind)) return lose(g, ev, 'treasure', { kind, cell });
    g.swim = g.pos.map((p, i) => (p === cell ? i : -1)).filter((i) => i >= 0);
    for (const s of g.swim) if (!swims(g, s).length) return lose(g, ev, 'drown', { seat: s, cell });
    return settle(g, ev);
  }
  function swim(g, seat, cell) {
    if (g.over || !g.swim.includes(seat) || !swims(g, seat).includes(cell)) return null;
    const from = g.pos[seat];
    g.pos[seat] = cell;
    g.swim = g.swim.filter((s) => s !== seat);
    return settle(g, [{ k: 'move', seat, from, to: cell, how: 'swim' }]);
  }
  function discard(g, seat, kind) {
    if (g.over || g.hands[seat].length <= LIMIT || !g.hands[seat].includes(kind)) return null;
    toss(g, seat, kind);
    return settle(g, [{ k: 'discard', seat, kind }]);
  }

  // ---- the cards that can be played at any time ------------------------------------------------
  function lift(g, seat, who, cell) {
    const list = [...new Set(who)].filter((w) => g.pos[w] !== undefined);
    if (!lifts(g, seat, list).includes(cell)) return null;
    toss(g, seat, 'lift');
    const from = g.pos[list[0]];
    for (const w of list) g.pos[w] = cell;
    return settle(g, [{ k: 'lift', seat, who: list, from, to: cell }]);
  }
  function wall(g, seat, cell) {
    if (!walls(g, seat).includes(cell)) return null;
    toss(g, seat, 'wall');
    g.cells[cell].st = 'dry';
    return settle(g, [{ k: 'shore', seat, cell, card: true }]);
  }
  function escape(g, seat) {
    if (!escapes(g, seat)) return null;
    toss(g, seat, 'lift');
    g.over = { win: true, why: 'escape' };
    return [{ k: 'over', win: true, why: 'escape', seat, cell: padCell(g) }];
  }

  const RULES = {
    land, ROLES, LEVELS, GAUGE, ACTIONS, DRAWS, LIMIT, SET, MIN, MAX, DECK, TILES, KINDS, ISLES,
    newGame, cellOf, place, stands, padCell, count, treasuresLeft, full, waiting, acting,
    moves, walks, shores, guides, swims, takers, claimable, lifts, walls, ready, escapes, holds,
    move, shore, give, guide, claim, stop, draw, flood, swim, discard, lift, wall, escape,
  };
  if (typeof module === 'object' && module.exports) module.exports = RULES;
  else root.RULES = RULES;
})(this);
