// Forgotten Island — the table: who sits where, what each phone may do, and what it is told. No page
// code, so it can be tested. main.js gives it the connection and draws what it says.
//
// On your turn the board is open: tap a tile you can reach to go there, tap the seawall badge on a
// flooded one to shore it up, tap a deck to draw from it (tap, tapDeck). Undo takes back whatever
// was done since the last card was turned over.
// A phone can also pick what to do: the tiles that fits glow, and somebody taps one (or the phone
// steers there, on a TV). Swimming and the special cards wait for that phone to confirm. A phone's
// open pick is in `picks`: { kind, who, cells }.
//
//   deps: { send(pad, msg), emit(events), busy(), tv(), kept(), keep(opts), now(), seed(), changed() }
// busy(): the board is still acting something out. Until it's done nothing else can happen, and
// phones keep what they showed before, so they never give anything away (reveal()).
(function (root) {
  'use strict';
  const R = root.RULES || require('./rules.js');
  const CPU = root.CPU || require('./cpu.js');
  const EDGES = root.EDGES || require('../../settlers/js/edges.js');
  const COLORS = ['#3f9a45', '#2f74dd', '#d23b36', '#f2c42c'];
  const CPU_NAMES = ['Coral', 'Finn', 'Marina', 'Skipper'];
  const AWAY = 12000;   // a phone gone this long has its turn played for it
  const THINK = 900;    // a CPU's pause before each move
  const OPTIONS = { level: [0, 1, 2, 3], isle: R.ISLES.list.map((_, i) => i) };
  const cleanName = (n, or) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16) || or;

  function create(deps) {
    const T = { seats: [], watchers: [], phase: 'lobby', opts: { level: 0, isle: 0 }, g: null };
    const picks = new Map();   // seat -> { kind, who, cells, at }
    let past = [];             // the game before each thing done this turn that can be undone
    let joined = 0, stamp = 0, held = false, thinkAt = 0;
    const kept = deps.kept && deps.kept();
    if (kept) for (const k of Object.keys(OPTIONS)) if (OPTIONS[k].includes(kept[k])) T.opts[k] = kept[k];

    const online = (p) => p.cpu || p.online;
    const everyone = () => T.seats.filter((p) => !p.cpu).concat(T.watchers);
    const byPad = (pad) => everyone().find((p) => p.pad === pad);
    const seatOf = (p) => T.seats.indexOf(p);
    const host = () => T.seats.filter((p) => !p.cpu && p.online).sort((a, b) => a.joined - b.joined)[0] || null;
    const freeEdge = () => { const n = [0, 1, 2, 3].map((e) => T.seats.filter((p) => p.edge === e).length); return [0, 2, 1, 3].sort((a, b) => n[a] - n[b])[0]; };
    // in the lobby: the color of the adventurer they've picked, or one nobody else has
    function recolor() {
      const had = new Set(T.seats.filter((p) => p.role).map((p) => (p.color = R.ROLES[p.role].color)));
      const rest = T.seats.filter((p) => !p.role);
      for (const p of rest) if (COLORS.includes(p.color) && !had.has(p.color)) had.add(p.color); else p.color = null;
      for (const p of rest) if (!p.color) had.add(p.color = COLORS.find((c) => !had.has(c)));
    }
    const sit = (p) => { Object.assign(p, { edge: freeEdge(), pos: 0.5, color: null, role: null, joined: ++joined, away: 0 }); T.seats.push(p); recolor(); return p; };
    // who somebody wants to be, as long as nobody else has picked them (null: anyone)
    function setRole(p, role) {
      if (T.phase !== 'lobby' || !T.seats.includes(p)) return false;
      if (role !== null && (!Object.prototype.hasOwnProperty.call(R.ROLES, role) || T.seats.some((q) => q !== p && q.role === role))) return false;
      p.role = role;
      recolor();
      changed();
      return true;
    }

    // ---- coming and going -----------------------------------------------------------------------
    function join({ pad, phone, name }) {
      let p = phone && everyone().find((q) => q.phone === phone);
      if (p) Object.assign(p, { pad, online: true, away: 0 });
      else {
        p = { id: phone || `pad${pad}`, phone, pad, name: cleanName(name, `Player ${T.seats.length + 1}`), online: true, cpu: false };
        if (T.phase === 'lobby') {
          if (T.seats.length >= R.MAX) { const c = T.seats.findIndex((q) => q.cpu); if (c >= 0) T.seats.splice(c, 1); }
          if (T.seats.length < R.MAX) sit(p); else T.watchers.push(p);
        } else T.watchers.push(p);
      }
      changed();
    }
    function leave(pad) {
      const p = byPad(pad);
      if (!p) return;
      Object.assign(p, { pad: 0, online: false, away: deps.now() });
      if (T.watchers.includes(p)) T.watchers.splice(T.watchers.indexOf(p), 1);
      changed();
    }
    // "Are you one of these?": a phone takes a seat whose phone is gone, or a CPU's
    function claimSeat(p, seat) {
      const q = T.seats[seat];
      if (T.phase === 'lobby' || seatOf(p) >= 0 || !q || (!q.cpu && q.online)) return;
      T.watchers.splice(T.watchers.indexOf(p), 1);
      Object.assign(q, { id: p.id, phone: p.phone, pad: p.pad, name: q.cpu ? p.name : q.name, online: true, cpu: false, away: 0 });
      changed();
    }
    function addCpu() {
      if (T.phase !== 'lobby' || T.seats.length >= R.MAX) return;
      const name = CPU_NAMES.find((n) => !T.seats.some((p) => p.name === n)) || 'CPU';
      sit({ id: `cpu-${joined}-${name}`, phone: null, pad: 0, name, online: true, cpu: true });
      changed();
    }
    function remove(id) {
      const p = T.seats.find((q) => q.id === id);
      if (T.phase !== 'lobby' || !p) return;
      T.seats.splice(T.seats.indexOf(p), 1);
      if (p.pad) deps.send(p.pad, { t: 'reject', why: 'removed' });
      changed();
    }
    function moveSeat(id, edge, pos) {
      const p = T.seats.find((q) => q.id === id);
      if (p) { p.edge = edge; p.pos = pos; changed(); }
    }
    // on a TV the turns go in the order of the name tags
    function reorder(seat, index) {
      const p = T.phase === 'lobby' && T.seats.splice(seat, 1)[0];
      if (p) { T.seats.splice(index, 0, p); changed(); }
    }
    // a CPU plays on for somebody who has left; their phone can take the seat back
    function toCpu(seat) {
      const p = T.seats[seat];
      if (T.phase !== 'play' || !p || p.cpu) return;
      if (p.pad) T.watchers.push({ id: p.id, phone: p.phone, pad: p.pad, name: p.name, online: true, cpu: false });
      Object.assign(p, { cpu: true, phone: null, pad: 0, online: true, role: null });
      changed();
    }
    function setOption(k, v) {
      if (T.phase !== 'lobby' || !OPTIONS[k] || !OPTIONS[k].includes(v)) return;
      T.opts[k] = v;
      if (deps.keep) deps.keep(T.opts);
      changed();
    }

    // ---- a game ---------------------------------------------------------------------------------
    const canStart = () => T.phase === 'lobby' && T.seats.filter(online).length >= R.MIN && T.seats.some((p) => !p.cpu && p.online);
    function start() {
      if (!canStart()) return false;
      T.seats = T.seats.filter(online);
      // round the table, clockwise; somebody at random goes first
      const seed = deps.seed(), order = deps.tv() ? T.seats.slice() : T.seats.slice().sort((a, b) => a.edge - b.edge || a.pos - b.pos), k = seed % order.length;
      T.seats = order.slice(k).concat(order.slice(0, k));
      T.g = R.newGame({ players: T.seats.length, level: T.opts.level, isle: T.opts.isle, seed, roles: T.seats.map((p) => p.role) });
      T.phase = 'play';
      dress();
      picks.clear(); past = [];
      thinkAt = deps.now() + 3500;
      deps.emit([{ k: 'start' }]);
      changed();
      return true;
    }
    // everyone wears their adventurer's color
    const dress = () => T.seats.forEach((p, i) => { p.color = R.ROLES[T.g.roles[i]].color; });
    const leaveGame = (again) => { if (T.onLeave) T.onLeave(again); else { toLobby(); if (again) start(); } };
    function toLobby() {
      T.phase = 'lobby';
      T.g = null;
      picks.clear();
      T.seats = T.seats.filter(online);
      recolor(); // (whoever picked an adventurer keeps them for the next game)
      for (const w of T.watchers.slice()) if (T.seats.length < R.MAX) { T.watchers.splice(T.watchers.indexOf(w), 1); sit(w); }
      changed();
    }

    // what came of an action: the board acts it out, and picks that no longer fit are dropped
    function did(ev) {
      if (!ev) return false;
      for (const [seat, p] of picks) if (!kinds[p.kind] || !options(seat).length) picks.delete(seat); else { const can = options(seat); p.cells = p.cells.filter((c) => can.includes(c)); }
      thinkAt = deps.now() + THINK;
      deps.emit(ev);
      if (T.g.over) { T.phase = 'over'; picks.clear(); }
      changed();
      return true;
    }

    // something a player does that turns no card over: it can be undone until one is
    function act(seat, go) {
      const g = T.g, was = g.turn === seat && g.phase === 'act' ? JSON.stringify(g) : null, ev = go();
      if (!ev) return false;
      if (was && !ev.some((e) => e.k === 'claim')) past.push(was); else past = [];
      return did(ev);
    }
    // (a card drawn, or a turn passed: no way back)
    function sure(ev) { if (ev) past = []; return did(ev); }
    const canUndo = (seat) => T.phase === 'play' && past.length > 0 && T.g.turn === seat && !T.g.swim.length && !picks.has(seat);
    function undo(seat) {
      if (!canUndo(seat)) return false;
      T.g = JSON.parse(past.pop());
      return did([{ k: 'undo', seat }]);
    }

    // ---- laying things on the board ------------------------------------------------------------
    // kind -> the cells it can go to, and doing it
    const kinds = {
      move: { cells: (s) => R.moves(T.g, s), go: (s, p) => R.move(T.g, s, p.cells[0]) },
      shore: { cells: (s) => R.shores(T.g, s), go: (s, p) => R.shore(T.g, s, p.cells), most: (s) => (T.g.roles[s] === 'engineer' ? 2 : 1) },
      guide: { cells: (s, p) => R.guides(T.g, s, p.who[0]), go: (s, p) => R.guide(T.g, s, p.who[0], p.cells[0]) },
      swim: { cells: (s) => (T.g.swim.includes(s) ? R.swims(T.g, s) : []), go: (s, p) => R.swim(T.g, s, p.cells[0]) },
      lift: { cells: (s, p) => R.lifts(T.g, s, p.who), go: (s, p) => R.lift(T.g, s, p.who, p.cells[0]) },
      wall: { cells: (s) => R.walls(T.g, s), go: (s, p) => R.wall(T.g, s, p.cells[0]) },
    };
    // (whoever has to swim has nothing else to choose)
    function syncSwims() {
      if (!T.g || T.phase !== 'play') return;
      for (const s of T.g.swim) if (!picks.has(s) || picks.get(s).kind !== 'swim') picks.set(s, { kind: 'swim', who: [s], cells: [], at: ++stamp });
    }
    const options = (seat) => { const p = picks.get(seat); return p && T.g ? kinds[p.kind].cells(seat, p) : []; };
    const most = (seat) => { const k = kinds[picks.get(seat).kind]; return k.most ? k.most(seat) : 1; };
    function pick(seat, kind, who) {
      if (!Object.prototype.hasOwnProperty.call(kinds, kind) || kind === 'swim') return false;
      const list = Array.isArray(who) ? who.map(Number).filter((w) => T.seats[w]) : [seat];
      const was = picks.get(seat);
      picks.set(seat, { kind, who: list, cells: [], at: ++stamp });
      if (options(seat).length) return true;
      if (was) picks.set(seat, was); else picks.delete(seat);
      return false;
    }
    function toggle(seat, cell) {
      const p = picks.get(seat);
      if (!p || !options(seat).includes(cell)) return false;
      if (p.cells.includes(cell)) p.cells = p.cells.filter((c) => c !== cell);
      else p.cells = p.cells.concat(cell).slice(-most(seat));
      return true;
    }
    const QUICK = ['move', 'shore', 'guide']; // done at a tap: there's Undo
    // whose turn is open on the board: what they can do there with nothing picked
    function open() {
      const g = T.g, seat = g ? g.turn : -1;
      if (T.phase !== 'play' || deps.busy() || !T.seats[seat] || robot(seat) || picks.has(seat)) return null;
      return { seat, moves: R.moves(g, seat), shores: R.shores(g, seat), deck: R.full(g) >= 0 || g.swim.length ? null : g.phase === 'draw' ? 'draw' : g.phase === 'flood' ? 'flood' : null };
    }
    // a tap on the board goes to whoever's pick it fits, the latest to choose first; then to
    // whose turn it is. badge: on a flooded tile's seawall badge
    function tap(cell, badge = false) {
      if (T.phase !== 'play' || deps.busy()) return false;
      for (const [seat, p] of [...picks].sort((a, b) => b[1].at - a[1].at)) {
        const again = p.cells.includes(cell), before = p.cells.length;
        if (!toggle(seat, cell)) continue;
        // (two tiles for one action: the second tap does both, and the first tile again does just that one)
        if (again && p.kind === 'shore') p.cells = [cell];
        if (QUICK.includes(p.kind) && (again || before + 1 >= Math.min(most(seat), options(seat).length))) return confirm(seat);
        changed();
        return true;
      }
      // (somewhere else to go drops what was half chosen)
      const mine = T.g.turn, half = picks.get(mine);
      if (half && QUICK.includes(half.kind) && R.moves(T.g, mine).includes(cell)) picks.delete(mine);
      const o = open();
      if (!o) return false;
      const { seat } = o;
      if (o.shores.includes(cell) && (badge || !o.moves.includes(cell))) {
        pick(seat, 'shore');
        return tap(cell);
      }
      return o.moves.includes(cell) && act(seat, () => R.move(T.g, seat, cell));
    }
    // the Navigator taps somebody's pawn to guide it; again goes to its
    // tile, or if that's out of reach lets go of it
    function tapPawn(who) {
      const g = T.g, seat = g ? g.turn : -1, p = picks.get(seat);
      if (T.phase !== 'play' || deps.busy() || robot(seat) || who === seat || (p && !QUICK.includes(p.kind))) return false;
      if (p && p.kind === 'guide' && p.who[0] === who) {
        picks.delete(seat);
        if (R.moves(g, seat).includes(g.pos[who])) return act(seat, () => R.move(g, seat, g.pos[who]));
      }
      else if (!pick(seat, 'guide', [who])) return false;
      changed();
      return true;
    }
    // a tap on a deck, by whoever's turn it is to draw from it
    function tapDeck(which) {
      const o = open();
      return !!o && o.deck === which && sure(R[which](T.g, o.seat));
    }
    function confirm(seat) {
      const p = picks.get(seat);
      if (!p || !p.cells.length) return false;
      return act(seat, () => { const ev = kinds[p.kind].go(seat, p); if (ev) picks.delete(seat); return ev; });
    }
    // on a TV: put it where the phone has steered it (remote.js)
    function place(seat, cell) {
      const p = picks.get(seat);
      if (!p || deps.busy() || !options(seat).includes(cell)) return;
      if (most(seat) > 1) { toggle(seat, cell); changed(); return; }
      p.cells = [cell];
      confirm(seat);
    }
    // what each person is steering, for remote.js
    const placements = () => (T.phase !== 'play' || deps.busy() ? [] : [...picks].map(([seat, p]) => ({ seat, kind: p.kind, step: p.at, n: p.cells.length, first: null, shape: 'hex', ids: options(seat) })));

    // ---- what phones say -------------------------------------------------------------------------
    function message(pad, m) {
      const p = byPad(pad);
      if (!p || !m || typeof m.t !== 'string') return;
      const seat = seatOf(p), lead = p === host();
      switch (m.t) {
        case 'name': if (T.phase === 'lobby') { p.name = cleanName(m.name, p.name); changed(); } return;
        case 'role': if (!setRole(p, m.role === undefined ? null : m.role)) sendTo(p); return;
        case 'start': if (lead) start(); return;
        case 'isle': if (lead) setOption('isle', +m.n); return;
        case 'level': if (lead) setOption('level', +m.n); return;
        case 'again': if (lead && T.phase === 'over' && !deps.busy()) leaveGame(true); return;
        case 'lobby': if (lead && T.phase === 'over' && !deps.busy()) leaveGame(false); return;
        case 'claim': claimSeat(p, +m.seat); return;
        default:
      }
      if (seat < 0 || T.phase !== 'play') return;
      if (!['pick', 'cancel', 'confirm', 'give', 'treasure', 'stop', 'draw', 'flood', 'discard', 'escape', 'undo'].includes(m.t)) return;
      if (deps.busy()) { sendTo(p); return; }
      const g = T.g;
      let ok = false;
      switch (m.t) {
        case 'pick': ok = pick(seat, m.kind, m.who); if (ok) changed(); break;
        case 'cancel': if (picks.has(seat) && picks.get(seat).kind !== 'swim') { picks.delete(seat); changed(); ok = true; } break;
        case 'confirm': ok = confirm(seat); break;
        case 'give': ok = act(seat, () => R.give(g, seat, +m.to, m.kind)); break;
        case 'treasure': ok = act(seat, () => R.claim(g, seat)); break;
        case 'stop': ok = act(seat, () => R.stop(g, seat)); break;
        case 'draw': ok = sure(R.draw(g, seat)); break;
        case 'flood': ok = sure(R.flood(g, seat)); break;
        case 'discard': ok = sure(R.discard(g, seat, m.kind)); break;
        case 'escape': ok = sure(R.escape(g, seat)); break;
        case 'undo': ok = undo(seat); break;
        default:
      }
      if (!ok) sendTo(p); // it was behind: show it how things stand
    }

    // ---- what phones are told ----------------------------------------------------------------------
    function stateFor(p) {
      const seat = seatOf(p), h = host(), g = T.g;
      const st = {
        t: 'state', phase: T.phase, you: seat, name: p.name, leader: p === h, hostName: h ? h.name : '', min: R.MIN, max: R.MAX, level: T.opts.level, isle: T.opts.isle, tv: !!deps.tv(),
        players: T.seats.map((q) => ({ name: q.name, color: q.color, cpu: q.cpu, online: online(q), role: q.role || null })),
      };
      if (!g) return st;
      Object.assign(st, {
        turn: g.turn, step: g.phase, left: g.left, draws: g.draws, floods: g.floods, gauge: g.level, rate: R.GAUGE[g.level] || 0, claimed: g.claimed,
        swim: g.swim, full: R.full(g), over: g.over,
        roles: g.roles, hands: g.hands, on: g.pos.map((c) => g.cells[c].tile), at: g.pos, wet: g.pos.map((c) => g.cells[c].st), flew: g.flew,
        ready: R.ready(g),
      });
      if (seat < 0) st.claim = T.seats.map((q, i) => ({ seat: i, name: q.name, color: q.color, cpu: q.cpu, open: q.cpu || !q.online })).filter((c) => c.open);
      else {
        st.can = {
          move: R.moves(g, seat).length, shore: R.shores(g, seat).length, claim: R.claimable(g, seat), takers: R.takers(g, seat),
          guide: g.pos.map((_, i) => i).filter((i) => R.guides(g, seat, i).length), wall: R.walls(g, seat).length, lift: R.holds(g, seat, 'lift'), escape: R.escapes(g, seat), undo: canUndo(seat),
        };
        const k = picks.get(seat);
        st.pick = k ? { kind: k.kind, who: k.who, step: k.at, tiles: k.cells.map((c) => g.cells[c].tile), wet: k.cells.map((c) => g.cells[c].st), n: k.cells.length, most: most(seat) } : null;
      }
      return st;
    }
    const sendTo = (p) => { if (p.pad) deps.send(p.pad, T.phase !== 'lobby' && deps.busy() && p.last ? p.last : (p.last = stateFor(p))); };
    // everybody is told, now or as soon as the board has finished
    function changed() {
      syncSwims();
      if (T.phase !== 'lobby' && deps.busy()) held = true;
      else { held = false; for (const p of everyone()) sendTo(p); }
      if (deps.changed) deps.changed();
    }
    function reveal() { if (held && !deps.busy()) changed(); }

    // ---- CPUs, and people whose phones have been gone a while -----------------------------------------
    const robot = (seat) => { const p = T.seats[seat]; return p.cpu || (!p.online && deps.now() - p.away > AWAY); };
    function tick() {
      // someone who left the lobby gives up their seat
      if (T.phase === 'lobby') {
        const gone = T.seats.filter((p) => !p.cpu && !p.online && deps.now() - p.away > 8000);
        if (gone.length) { T.seats = T.seats.filter((p) => !gone.includes(p)); changed(); }
        return;
      }
      const g = T.g;
      if (T.phase !== 'play' || deps.busy()) return;
      if (deps.now() < thinkAt) return;
      const people = T.seats.map((_, s) => s).filter((s) => !robot(s)); // (nobody is flown off in the middle of their own plans)
      for (let s = 0; s < T.seats.length; s++) { const m = robot(s) && CPU.must(g, s, people); if (m) { sure(CPU.act(g, s, m)); return; } }
      if (robot(g.turn)) { picks.delete(g.turn); const m = CPU.next(g, g.turn, people); if (m) sure(CPU.act(g, g.turn, m)); }
    }

    // ---- keeping a game -----------------------------------------------------------------------------
    const snapshot = () => JSON.stringify({ v: 1, g: T.g, opts: T.opts, seats: T.seats.map((p) => ({ id: p.id, phone: p.phone, name: p.name, cpu: p.cpu, edge: p.edge, pos: p.pos, joined: p.joined, role: p.role })) });
    // (what the roles were called in the first version, for a game saved back then)
    const WAS = { trailblazer: 'explorer', glider: 'pilot', stonemason: 'engineer', falconer: 'messenger', lamplighter: 'navigator' };
    function restore(json) {
      let s;
      try { s = JSON.parse(json); } catch (e) { return false; }
      if (!s || s.v !== 1 || !s.g || s.g.over || !Array.isArray(s.seats)) return false;
      const here = everyone().filter((p) => p.pad); // (whoever is in the lobby already)
      T.watchers = [];
      T.g = s.g;
      T.g.roles = T.g.roles.map((k) => WAS[k] || k);
      T.opts = Object.assign(T.opts, s.opts);
      T.seats = s.seats.map((p) => Object.assign(p, { pad: 0, online: !!p.cpu, away: deps.now() + 20000 }));
      joined = Math.max(0, ...T.seats.map((p) => p.joined || 0));
      T.phase = 'play';
      past = [];
      dress();
      thinkAt = deps.now() + 3000;
      for (const w of here) join({ pad: w.pad, phone: w.phone, name: w.name });
      changed();
      return true;
    }

    // for Settlers' remote.js, which steers pieces from a phone on a TV
    Object.defineProperty(T, 'state', { get: () => (T.g && T.phase !== 'lobby' ? { phase: T.phase, seats: T.seats } : null) });
    return Object.assign(T, {
      join, leave, addCpu, remove, moveSeat, reorder, toCpu, setOption, canStart, start, toLobby, tap, tapDeck, tapPawn, open, undo, message, placements, place, reveal, tick, snapshot, restore, stateFor, host, options, robot,
      picks, refresh: changed,
      seatOfPad: (pad) => { const p = byPad(pad); return p && seatOf(p) >= 0 ? seatOf(p) : null; },
      viewer: () => (T.g ? T.g.turn : null),
      aiming() {},
      spread: () => EDGES.spread(T.seats.map((p, seat) => ({ seat, edge: p.edge, pos: p.pos }))),
    });
  }

  const TABLE = { create };
  if (typeof module === 'object' && module.exports) module.exports = TABLE;
  else root.TABLE = TABLE;
})(this);
