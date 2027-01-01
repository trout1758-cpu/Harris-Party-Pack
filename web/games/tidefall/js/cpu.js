// Forgotten Island — a CPU adventurer. next(g, seat) gives its next move as [action, ...arguments] for
// rules.js, or null when it has nothing to do. It plays for the team: it tries out every way to
// spend the rest of its turn and takes the one that leaves everybody best off (score). It never
// looks at the order of the decks, only at what everybody at the table could know.
(function (root) {
  'use strict';
  const R = root.RULES || require('./rules.js');
  const { TILES, KINDS, SET } = R;
  // how much things count for (tuned over thousands of games)
  const W = { lose: 100, first: 12, other: 0.58, on: 2, near: 1.6, far: 0.84, claim: 42, full: 40.5, walk: 1.6, card: 4.66, pow: 1.6, close: 0.46, apart: 0.12, home: 2, lift: 5.1, wall: 3 };
  const FAR = 9;

  // steps between cells over tiles that are still there (FAR or more when there's no way)
  function steps(g, from) {
    const d = Array(g.cells.length).fill(-1), line = [from], { next } = R.land(g);
    d[from] = 0;
    for (let i = 0; i < line.length; i++) for (const n of next[line[i]]) if (d[n] < 0 && R.stands(g, n)) { d[n] = d[line[i]] + 1; line.push(n); }
    const none = Math.max(FAR, d[line[line.length - 1]] + 2);
    return d.map((n) => (n < 0 ? none : n));
  }

  // how likely a flooded tile is to sink before the team gets round to it
  function odds(g) {
    const rate = R.GAUGE[g.level] || 5, hot = new Set(g.hot ? g.sea.slice(-g.hot) : []);
    const deck = Math.max(1, g.deck.length), tides = R.count(g.deck, 'tide') || (g.deck.length < 4 ? 1 : 0);
    const soon = Math.min(0.9, (tides / deck) * 2 * W.far * 1.5);
    const top = Math.min(0.95, (rate * W.near) / Math.max(1, g.hot, rate * W.near));
    const again = soon * Math.min(1, (rate * W.near) / Math.max(1, g.seaUsed.length + rate));
    const rest = Math.min(0.9, (Math.max(0, rate * W.near - g.hot)) / Math.max(1, g.sea.length - g.hot));
    return (cell) => { const t = g.cells[cell].tile; return hot.has(t) ? top : g.sea.includes(t) ? Math.max(rest, 0.02) : again; };
  }

  // how good things look for the team
  function score(g) {
    if (g.over) return g.over.win ? 1e6 : -1e6;
    const p = odds(g), left = R.treasuresLeft(g), spots = {};
    let v = 0;
    g.cells.forEach((c, i) => {
      if (c.st === 'gone') return;
      const t = TILES[c.tile];
      if (t.treasure && g.claimed[t.treasure] === null) (spots[t.treasure] = spots[t.treasure] || []).push(i);
      if (c.st !== 'flood') return;
      v -= p(i) * (t.pad ? W.lose : g.pos.includes(i) ? W.on + W.other : W.other);
    });
    for (const k of left) {
      const at = spots[k] || [], q = at.map((i) => (g.cells[i].st === 'flood' ? p(i) : 0));
      if (at.length === 1) v -= q[0] * W.lose;
      else if (at.length === 2) v -= q[0] * q[1] * W.lose + (q[0] + q[1]) * W.first;
    }
    const d = g.pos.map((c) => steps(g, c));
    v += (KINDS.length - left.length) * W.claim;
    for (const k of left) {
      let best = 0;
      for (let s = 0; s < g.players; s++) {
        const mine = R.count(g.hands[s], k), way = Math.min(FAR, ...(spots[k] || []).map((c) => d[s][c]));
        let n = mine;
        if (mine < SET) for (let o = 0; o < g.players; o++) if (o !== s) n += R.count(g.hands[o], k) * (g.roles[o] === 'messenger' ? W.close + 0.1 : Math.max(0.1, W.close - W.apart * d[o][g.pos[s]]));
        const is = mine >= SET ? W.full + W.card * SET ** W.pow - way * W.walk : W.card * Math.min(SET - 0.15, n) ** W.pow - (n >= 3 ? way * 0.35 : 0);
        best = Math.max(best, is);
      }
      v += best;
    }
    const pad = R.padCell(g), lifts = g.hands.reduce((n, h) => n + R.count(h, 'lift'), 0);
    if (!left.length) for (const x of d) v -= x[pad] * W.home;
    v += Math.min(1, lifts) * W.lift * (1 + (KINDS.length - left.length) * 0.6) + Math.max(0, lifts - 1) * W.lift * 0.4;
    for (const h of g.hands) v += R.count(h, 'wall') * W.wall;
    return v;
  }

  const copy = (g) => Object.assign({}, g, { cells: g.cells.map((c) => ({ tile: c.tile, st: c.st })), pos: g.pos.slice(), hands: g.hands.map((h) => h.slice()), claimed: Object.assign({}, g.claimed), used: g.used.slice(), swim: g.swim.slice() });
  const act = (g, seat, m) => (m ? R[m[0]](g, seat, ...m.slice(1)) : null);
  const after = (g, seat, m) => { const n = copy(g); act(n, seat, m); return n; };
  // of some moves, the one that leaves things best
  function best(g, seat, list, least = -Infinity) {
    let pick = null;
    for (const m of list) { const v = score(after(g, seat, m)); if (v > least) { least = v; pick = m; } }
    return pick;
  }

  // everything worth trying with one action
  function choices(g, seat) {
    const out = [];
    if (R.claimable(g, seat)) return [['claim']];
    const wet = R.shores(g, seat);
    if (g.roles[seat] === 'engineer' && !g.more && wet.length > 1) { for (let i = 0; i < wet.length; i++) for (let j = 0; j < i; j++) out.push(['shore', [wet[i], wet[j]]]); } else for (const c of wet) out.push(['shore', [c]]);
    for (const c of R.moves(g, seat)) out.push(['move', c]);
    for (const w of R.takers(g, seat)) for (const k of KINDS) if (g.claimed[k] === null && g.hands[seat].includes(k) && g.hands[w].length < R.LIMIT) out.push(['give', w, k]);
    if (g.roles[seat] === 'navigator') {
      const at = R.land(g).cells, pad = R.padCell(g), done = !R.treasuresLeft(g).length;
      for (let w = 0; w < g.players; w++) for (const c of R.guides(g, seat, w)) {
        const k = R.place(g, c).treasure;
        if (done ? c === pad || at[c].reduce((n, x, i) => n + Math.abs(x - at[pad][i]), 0) <= 2 : g.pos.includes(c) || (k && g.claimed[k] === null && R.count(g.hands[w], k) >= SET - 1)) out.push(['guide', w, c]);
      }
    }
    return out;
  }
  function plan(g, seat) {
    let top = score(g), first = null;
    const seen = new Map();
    const look = (s, m0) => {
      for (const m of choices(s, seat)) {
        const n = after(s, seat, m), key = `${n.left}|${n.flew}|${!!n.more}|${n.pos}|${n.cells.map((c) => c.st[0]).join('')}|${n.hands.map((h) => h.slice().sort()).join('/')}`;
        if (seen.has(key)) continue;
        seen.set(key, 1);
        const v = score(n) + (n.phase === 'act' ? n.left * 0.01 : 0);
        if (v > top + 0.001) { top = v; first = m0 || m; }
        if (n.phase === 'act') look(n, m0 || m);
      }
    };
    look(g, null);
    return first;
  }

  // something only this seat can do now, whoever's turn it is
  // still: seats an Airlift shouldn't carry off to a treasure unasked
  function must(g, seat, still = []) {
    if (g.over) return null;
    if (g.swim.includes(seat)) return best(g, seat, R.swims(g, seat).map((c) => ['swim', c]));
    if (R.escapes(g, seat)) return ['escape'];
    const walls = R.walls(g, seat).map((c) => ['wall', c]);
    if (g.hands[seat].length > R.LIMIT) return best(g, seat, walls.concat([...new Set(g.hands[seat])].map((k) => ['discard', k])));
    if (g.swim.length || R.full(g) >= 0) return null;
    // a wall, just before the sea turns its cards, for a place we'd be sorry to lose
    if (g.phase === 'flood' && walls.length) { const m = best(g, seat, walls, score(g) + 6); if (m) return m; }
    // a spare Airlift takes whoever has a full set to where it's needed; with everything claimed
    // it fetches whoever is furthest from the helipad
    if (g.phase === 'act' && g.left && g.hands[seat].includes('lift') && g.hands.reduce((n, h) => n + R.count(h, 'lift'), 0) > 1) {
      const pad = R.padCell(g);
      if (!R.treasuresLeft(g).length) {
        const w = g.pos.findIndex((c) => c !== pad);
        return w >= 0 ? ['lift', g.pos.map((_, i) => i).filter((i) => g.pos[i] === g.pos[w]), pad] : null;
      }
      const k = KINDS.find((q) => g.claimed[q] === null && R.count(g.hands[g.turn], q) >= SET);
      if (k && !still.includes(g.turn)) {
        const to = g.cells.map((_, i) => i).filter((i) => R.stands(g, i) && R.place(g, i).treasure === k), d = steps(g, g.pos[g.turn]);
        if (Math.min(...to.map((c) => d[c])) >= g.left) return ['lift', [g.turn], to[0]];
      }
    }
    return null;
  }

  function next(g, seat, still) {
    const now = must(g, seat, still);
    if (now) return now;
    if (g.over || g.turn !== seat || R.waiting(g)) return null;
    if (g.phase !== 'act') return [g.phase];
    return R.claimable(g, seat) ? ['claim'] : plan(g, seat) || ['stop'];
  }

  const CPU = { next, must, act, score, W };
  if (typeof module === 'object' && module.exports) module.exports = CPU;
  else root.CPU = CPU;
})(this);
