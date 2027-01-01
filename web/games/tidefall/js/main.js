// Forgotten Island — the big screen: it runs the table (table.js) and acts out what happens on the
// island. Phones talk to it through the pack's local server: /ws?role=game.
// The sea, the camera, the name tags, the sounds and steering from a phone are Settlers' own.
import { createWorld } from '../../settlers/js/view/world.js';
import { createCamera } from '../../settlers/js/view/camera.js';
import { createFx } from '../../settlers/js/view/fx.js';
import { createSfx } from '../../settlers/js/view/sfx.js';
import { createOcean } from '../../settlers/js/view/ocean.js';
import { createOverlay } from '../../settlers/js/view/overlay.js';
import { createRemote } from '../../settlers/js/view/remote.js';
import { createIsland } from './view/island.js';
import { createDecks } from './view/decks.js';

const { TABLE, RULES, ISLES, PACK, MUSIC, CARDS, EDGES } = window;
const { TREASURES } = window.TILES;
const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms / FAST));
const FAST = Math.max(1, +(new URLSearchParams(location.search).get('fast')) || 1); // (for tests)

// what this screen remembers
const recall = (k) => { try { return localStorage.getItem(`hpp-tidefall-${k}`); } catch (e) { return null; } };
const remember = (k, v) => { try { if (v === null) localStorage.removeItem(`hpp-tidefall-${k}`); else localStorage.setItem(`hpp-tidefall-${k}`, v); } catch (e) { /* private mode */ } };
let tv = recall('screen') === 'tv', fine = recall('graphics') !== 'low';

let glowKey = '', queued = false; // (see draw)

// ---- the stage ---------------------------------------------------------------------------
const sfx = createSfx();
const world = createWorld($('world'));
const fx = createFx(world);
const ocean = createOcean(world);
const plain = world.sea.material;
const looks = () => { world.sea.material = fine ? ocean.material : plain; world.wake(0.3); };
looks();
world.onFrame((t) => ocean.frame(t, T && T.g ? T.g.level / 12 : 0));
const island = createIsland(world, { fx, sfx, ocean, fast: FAST });
const decks = createDecks(world, { sfx, fast: FAST });
const camera = createCamera(world, { faceAngle(a) { island.faceAngle(a); decks.face(a); glowKey = ''; schedule(); } }, { onTap, rig: window.RIG.createRig({ still: true }) });
camera.setScale(1.1); // (room for the name tags above and below)
world.setScale(1.1);

// ---- the table -----------------------------------------------------------------------------
let ws = null;
const pads = new Map(); // pad -> { pad, phone, name }
let asking = false;     // the Resume question is up: nobody joins a game yet
const enc = new TextEncoder(), dec = new TextDecoder();
function send(pad, msg) {
  if (!ws || ws.readyState !== 1) return;
  const body = enc.encode(JSON.stringify(msg)), out = new Uint8Array(body.length + 1);
  out[0] = pad;
  out.set(body, 1);
  ws.send(out);
}
let acting = 0;     // how many lots of events are still to act out
let shown = null;   // the game as the screen has shown it so far (the rules are ahead of it)
let T = null;
T = TABLE.create({
  send, emit, busy: () => acting > 0, tv: () => tv,
  kept: () => { try { return JSON.parse(recall('options')); } catch (e) { return null; } },
  keep: (o) => remember('options', JSON.stringify(o)),
  now: () => Date.now(), seed: () => (Math.random() * 2 ** 32) >>> 0, changed: () => schedule(),
});
const remote = createRemote({ table: () => T, island: () => (island.ready ? island : null), camera, moved: () => schedule(), send });
const nameOf = (seat) => (T.seats[seat] ? T.seats[seat].name : 'Someone');
// outlines and glows round a seat: its color, or the lighter trim a black pawn needs to be seen
const trimOf = (seat) => (T.g && T.phase !== 'lobby' && T.g.roles[seat] && RULES.ROLES[T.g.roles[seat]].trim) || T.seats[seat].color;
const colorOf = (seat) => (T.seats[seat] ? trimOf(seat) : '#ffcf6b');
const edgeOf = (seat) => { const s = T.spread()[seat]; return s && !tv ? s.edge : 0; };
// who the board faces: whoever has to do something now
const focus = () => (!shown ? 0 : shown.swim.length ? shown.swim[0] : shown.turn);

// ---- acting it out ---------------------------------------------------------------------------
let line = Promise.resolve();
let game = 0; // which game the events belong to: a new one drops what's left of the last
function emit(events) {
  const after = JSON.parse(JSON.stringify(T.g)), mine = game;
  acting++;
  line = line.then(async () => {
    for (const e of events) { if (mine !== game) break; try { await act(e, after); } catch (err) { console.error(err); } }
    if (mine === game) { shown = after; if (!after.over) { island.sync(after); decks.sync(after); } }
    acting--;
    schedule();
    T.reveal();
  });
}
// where a card on its way to or from somebody's hand goes: their name tag, turned their way
const rotOf = (seat) => EDGES.point(edgeOf(seat), 0.5, 1, 1).rot;
const handOf = (seat) => { const p = overlay.badgePoint(seat); return p ? [p.x, p.y] : [innerWidth / 2, innerHeight]; };
const say = (text, seat) => overlay.banner(text, edgeOf(seat), colorOf(seat));
async function act(e, after) {
  switch (e.k) {
    case 'start':
      begin(after);
      if (MUSIC.on) MUSIC.sting('start'); else sfx.play('start');
      say(`${nameOf(after.turn)} goes first`, after.turn);
      return wait(1600);
    case 'turn':
      shown.turn = e.seat; shown.left = RULES.ACTIONS; shown.phase = 'act';
      sfx.play('turn'); say(`${nameOf(e.seat)}’s turn`, e.seat); draw();
      return wait(900);
    case 'phase': shown.phase = e.phase; shown.left = 0; draw(); return wait(250);
    case 'move': shown.swim = shown.swim.filter((s) => s !== e.seat); await island.walk(e.seat, e.to, e.how); return undefined;
    case 'shore':
      if (e.card) { lose(e.seat, 'wall'); await decks.play('wall', handOf(e.seat), rotOf(e.seat)); }
      if (e.more) overlay.float(e.seat, '1 more tile, free', 'gain');
      return island.shore([e.cell]);
    case 'give': await pass(e); lose(e.seat, e.kind); shown.hands[e.to].push(e.kind); draw(); return wait(200);
    case 'claim': {
      const d = camera.side(edgeOf(e.seat));
      say(TREASURES[e.kind].name, e.seat);
      for (let i = 0; i < RULES.SET; i++) lose(e.seat, e.kind);
      await Promise.all([decks.toss(Array(RULES.SET).fill(e.kind), handOf(e.seat)), island.claim(e.kind, d)]);
      shown.claimed[e.kind] = e.seat; draw();
      return wait(300);
    }
    case 'draw':
      await decks.turn('draw', { kind: e.kind }, { rot: rotOf(shown.turn), to: e.kind === 'tide' ? 'pile' : handOf(e.seat) });
      if (e.kind !== 'tide') { shown.hands[e.seat].push(e.kind); sfx.play('gain'); draw(); }
      return undefined;
    case 'tide':
      sfx.play('warhorn'); shown.level = e.level; draw();
      $('gauge').classList.remove('up'); void $('gauge').offsetWidth; $('gauge').classList.add('up');
      say('High Tide', shown.turn); camera.wide(true);
      await wait(900); await decks.surge(); await wait(600);
      camera.wide(false);
      if (e.level >= 4) MUSIC.play('rising');
      return undefined;
    case 'flood': { const c = decks.turn('flood', { tile: e.tile, st: 'flood' }, { rot: rotOf(shown.turn), to: 'pile' }); await wait(700); await Promise.all([c, island.flood(e.cell)]); return wait(150); }
    case 'sink': { const c = decks.turn('flood', { tile: e.tile, st: 'gone' }, { rot: rotOf(shown.turn), to: 'gone', hold: 1000 }); await wait(900); await Promise.all([c, island.sink(e.cell)]); shown.swim = after.swim.slice(); return wait(200); }
    case 'discard': lose(e.seat, e.kind); sfx.play('card'); overlay.float(e.seat, `Discarded: ${CARDS.INFO[e.kind].name}`, 'loss'); draw(); return decks.toss([e.kind], handOf(e.seat));
    case 'undo': sfx.play('card'); shown = JSON.parse(JSON.stringify(after)); island.sync(after); draw(); return wait(200);
    case 'lift': lose(e.seat, 'lift'); await decks.play('lift', handOf(e.seat), rotOf(e.seat)); return island.lift(e.who, e.to);
    case 'over': return finish(e, after);
    default: return undefined;
  }
}
function lose(seat, kind) { const h = shown.hands[seat], i = h.indexOf(kind); if (i >= 0) h.splice(i, 1); draw(); }
// a card goes from one name tag to another
async function pass(e) {
  const a = overlay.badgePoint(e.seat), b = overlay.badgePoint(e.to);
  if (!a || !b) return;
  const f = el('div', 'flying', CARDS.html(e.kind)), at = (p, edge) => `translate(${p.x}px, ${p.y}px) rotate(${EDGES.point(edge, 0.5, 1, 1).rot}deg)`;
  f.style.transform = at(a, edgeOf(e.seat));
  document.body.appendChild(f);
  sfx.play('trade');
  void f.offsetWidth;
  f.style.transform = at(b, edgeOf(e.to));
  await wait(850);
  f.remove();
}

const WHY = {
  escape: () => 'All four treasures, and everybody home.',
  tide: () => 'The sea rose over the whole island.',
  pad: () => 'Cloudbreak Terrace sank, and with it the only way home.',
  treasure: (e) => `${TREASURES[e.kind].name} is lost: both of its places have sunk.`,
  drown: (e) => `${nameOf(e.seat)} had nowhere left to swim to.`,
};
async function finish(e, after) {
  camera.wide(true);
  MUSIC.play('');
  if (e.win) {
    lose(e.seat, 'lift'); await decks.play('lift', handOf(e.seat), rotOf(e.seat));
    await island.lift(after.pos.map((_, i) => i), 0, true);
    if (MUSIC.on) MUSIC.sting('win'); else sfx.play('win');
  } else {
    if (MUSIC.on) MUSIC.sting('lose'); else sfx.play('lurk');
    if (e.why === 'tide' || e.why === 'pad') await island.drown(); else await wait(1400);
  }
  $('over').classList.toggle('lost', !e.win);
  $('over-title').textContent = e.win ? 'You made it!' : 'The island is lost';
  $('over-why').textContent = WHY[e.why](e);
  $('over-haul').innerHTML = RULES.KINDS.map((k) => `<span class="${after.claimed[k] === null ? 'no' : ''}"><img src="${CARDS.pic(k)}" alt="">${TREASURES[k].name.replace('The ', '')}</span>`).join('');
  $('over').classList.remove('hidden');
  shown = after;
}

// the island and the decks, made to fit this screen
function fitBoard() { decks.place(island.fit({ aspect: innerWidth / innerHeight, height: innerHeight, tv }).raft); glowKey = ''; schedule(); }
window.addEventListener('resize', fitBoard);
// a game goes on the table: a new one, or one picked up again
function begin(g) {
  shown = JSON.parse(JSON.stringify(g));
  island.build(shown); decks.build(shown); fitBoard();
  camera.setTv(tv);
  camera.reset();
  $('over').classList.add('hidden');
  MUSIC.play(g.level >= 4 ? 'rising' : 'island');
  draw();
}
let sample = -1; // behind the lobby lies the island that's picked
function showSample() {
  if (sample === T.opts.isle) return;
  sample = T.opts.isle;
  const g = RULES.newGame({ players: 2, seed: 7, isle: sample });
  g.cells.forEach((c, i) => { c.st = [3, 9, 20].includes(i) ? 'flood' : 'dry'; });
  island.build(g); decks.build(g); fitBoard();
  camera.reset();
}

// ---- drawing over it -------------------------------------------------------------------------
const overlay = createOverlay($('hud'), {
  move: (seat, edge, pos) => { const p = T.seats[seat]; if (p) T.moveSeat(p.id, edge, pos); },
  reorder: (seat, index) => T.reorder(seat, index),
  drop: (seat) => { const p = T.seats[seat]; if (p) T.remove(p.id); },
  badge: (seat, choice) => { if (choice === 'cpu') T.toCpu(seat); },
  menuInfo: (seat) => (T.phase === 'play' && T.seats[seat] && !T.seats[seat].cpu ? { name: nameOf(seat), canCpu: true } : null),
  relayout: () => schedule(),
  stats: tagHand,
});
// on a name tag in a game: who they are, and their cards, open for all to see
function tagHand(e) {
  const g = shown, role = RULES.ROLES[g.roles[e.seat]], box = el('div'), hand = g.hands[e.seat];
  const pips = g.turn === e.seat && g.phase === 'act' ? `<span class="pips" title="Actions left">${[0, 1, 2].map((i) => `<i class="${i < g.left ? 'on' : ''}"></i>`).join('')}</span>` : '';
  box.appendChild(el('div', 'stats', `<img class="role" src="${CARDS.pic(g.roles[e.seat])}" alt=""><span class="role-name">${role.name}</span>${pips}`));
  const kinds = Object.keys(RULES.DECK).filter((k) => hand.includes(k));
  box.appendChild(el('div', 'stats hand', kinds.map((k) => CARDS.mini(k, RULES.count(hand, k), true)).join('') || '<span class="none">No cards</span>'));
  return box;
}

let gaugeKey = '';
function drawGauge() {
  $('gauge').classList.toggle('hidden', !shown);
  if (!shown) return;
  $('gauge').style.transform = `rotate(${EDGES.point(edgeOf(focus()), 0.5, 1, 1).rot}deg)`;
  if (gaugeKey === String(shown.level)) return;
  gaugeKey = String(shown.level);
  const N = RULES.GAUGE.length, a = (i) => (-215 + (i * 250) / N) * Math.PI / 180, at = (r, w) => [100 + Math.cos(w) * r, 100 + Math.sin(w) * r].map((v) => v.toFixed(1)).join(' ');
  const arc = (i, j, r, c, w) => `<path d="M${at(r, a(i))}A${r} ${r} 0 ${a(j) - a(i) > Math.PI ? 1 : 0} 1 ${at(r, a(j))}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const n = RULES.GAUGE[shown.level], tone = ['', '', '#58c3cf', '#e8c04a', '#ee8a3a', '#e0482f'];
  $('gauge').setAttribute('aria-label', `Tide gauge: ${n || 'over the top'}`);
  $('gauge').innerHTML = `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="95" fill="#10273a" stroke="#d9c79c" stroke-width="7"/>${RULES.GAUGE.map((q, i) => arc(i + 0.05, i + 0.95, 72, i <= shown.level ? tone[q] : '#2d485c', 20)).join('')}${RULES.GAUGE.map((q, i) => (i && RULES.GAUGE[i - 1] === q ? '' : `<text x="${at(49, a(i + 0.5)).split(' ')[0]}" y="${at(49, a(i + 0.5)).split(' ')[1]}" fill="#c9dbe4" font-family="Rubik" font-weight="600" font-size="16" text-anchor="middle" dominant-baseline="central">${q}</text>`)).join('')}<path d="M${at(83, a(N))}L${at(58, a(N))}" stroke="#e0482f" stroke-width="8" stroke-linecap="round"/><text x="100" y="104" fill="#fff" font-family="Bungee" font-size="52" text-anchor="middle" dominant-baseline="central">${n || '!'}</text><text x="100" y="148" fill="#c9dbe4" font-family="Rubik" font-weight="600" font-size="14" text-anchor="middle">flood cards</text></svg>`;
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; draw(); save(); });
}
function draw() {
  if (!T) return;
  const playing = T.phase !== 'lobby' && shown;
  document.body.classList.toggle('in-game', !!playing);
  $('lobby').classList.toggle('hidden', T.phase !== 'lobby' || asking);
  drawGauge();
  if (!playing) { drawLobby(); return; }
  const list = T.seats.map((p, seat) => ({ seat, name: p.name, color: trimOf(seat), dot: p.color, edge: p.edge, pos: p.pos, cpu: p.cpu, auto: T.robot(seat) && !p.cpu, online: p.cpu || p.online }));
  overlay.seats(list, { mode: 'game', tv, active: focus() });
  camera.setEdge(edgeOf(focus()));
  // what's being laid out: the latest to choose last, so theirs shows on top
  remote.sync();
  const glows = new Map(), ghosts = [];
  if (!acting) for (const [seat, p] of [...T.picks].sort((a, b) => a[1].at - b[1].at)) {
    const aim = tv ? remote.at(seat) : null, on = p.cells.concat(aim === null ? [] : [aim]);
    for (const cell of T.options(seat)) glows.set(cell, { cell, color: colorOf(seat), on: on.includes(cell) });
    if (p.kind !== 'shore' && p.kind !== 'wall') for (const cell of aim !== null ? [aim] : p.cells) for (const who of p.kind === 'guide' || p.kind === 'lift' ? p.who : [seat]) ghosts.push({ seat: who, cell, pull: aim !== null ? remote.pull(seat) : [0, 0] });
  }
  // nothing picked: whoever's turn it is sees all they can do, and the deck to draw from
  const o = acting ? null : T.open();
  if (o) {
    for (const cell of o.moves) glows.set(cell, { cell, color: colorOf(o.seat), on: false });
    for (const cell of o.shores) glows.set(cell, Object.assign({ cell, color: colorOf(o.seat), on: false, frame: glows.has(cell) }, { badge: true }));
  }
  for (const [seat, p] of T.picks) if (!acting && p.kind === 'shore') for (const cell of T.options(seat)) if (glows.has(cell)) glows.get(cell).badge = true;
  decks.glow(o && o.deck);
  const key = JSON.stringify([[...glows.values()], ghosts]);
  if (key !== glowKey) { glowKey = key; island.glow([...glows.values()]); island.ghosts(ghosts); }
}

function drawLobby() {
  showSample();
  glowKey = '';
  overlay.seats(T.seats.map((p, seat) => ({ seat, name: p.name, color: (p.role && RULES.ROLES[p.role].trim) || p.color, dot: p.color, edge: p.edge, pos: p.pos, cpu: p.cpu, online: p.cpu || p.online, as: p.role ? `<img src="${CARDS.pic(p.role)}" alt="">${RULES.ROLES[p.role].name}` : '' })), { mode: 'lobby', tv });
  $('count').textContent = `${T.seats.length} / ${RULES.MAX}`;
  $('start').disabled = !T.canStart();
  $('add-cpu').disabled = T.seats.length >= RULES.MAX;
  const people = T.seats.some((p) => !p.cpu && p.online);
  $('start-hint').textContent = !people ? 'Waiting for a phone to join.' : T.seats.length < RULES.MIN ? `You need ${RULES.MIN} to ${RULES.MAX} players. Add a CPU to fill a seat.` : tv ? 'Turns go in the order of the name tags. Drag one to change it.' : 'Drag the name tags to where everyone is sitting, then start.';
  for (const b of document.querySelectorAll('#levels button')) b.classList.toggle('on', +b.dataset.level === T.opts.level);
  $('isle').innerHTML = `${ISLES.svg(T.opts.isle)}${ISLES.list[T.opts.isle].name}`;
  for (const b of $('isle-grid').children) b.classList.toggle('on', +b.dataset.isle === T.opts.isle);
}
RULES.LEVELS.forEach((name, i) => { const b = el('button', '', name); b.dataset.level = i; b.onclick = () => T.setOption('level', i); $('levels').appendChild(b); });
// the island's shape: a page of little drawings, closed by picking one, Close or Back
const islesOpen = () => !$('isles').classList.contains('hidden');
function showIsles(on) {
  $('isles').classList.toggle('hidden', !on);
  (on ? $('isle-grid').children[T.opts.isle] : $('isle')).focus({ preventScroll: true });
}
ISLES.list.forEach((s, i) => { const b = el('button', '', `${ISLES.svg(i)}${s.name}`); b.dataset.isle = i; b.onclick = () => { T.setOption('isle', i); showIsles(false); }; $('isle-grid').appendChild(b); });
$('isle').onclick = () => showIsles(true);
$('isles-close').onclick = () => showIsles(false);
$('isles').onclick = (e) => { if (e.target === $('isles')) showIsles(false); };
$('rules').content.getElementById('rules-roles').innerHTML = Object.values(RULES.ROLES).map((r) => `<li><b>${r.name}:</b> ${r.text}</li>`).join('');
$('add-cpu').onclick = () => T.addCpu();
$('start').onclick = () => T.start();

function onTap(x, y) {
  sfx.unlock();
  if (tv || T.phase !== 'play') return;
  const deck = decks.pick(x, y), { cell, badge, who } = island.pick(x, y);
  if (deck ? T.tapDeck(deck) : (who >= 0 && T.tapPawn(who)) || (cell >= 0 && T.tap(cell, badge))) sfx.play('tap');
}

// ---- the end, Back, and picking a game up again --------------------------------------------------
function endGame(again) {
  game++;
  shown = null; sample = -1; gaugeKey = '';
  $('over').classList.add('hidden');
  T.toLobby();
  MUSIC.play('lobby');
  if (again) T.start();
}
T.onLeave = endGame; // (Play again and Back to lobby on the host's phone)
PACK.endButtons($('over-buttons'), { again: () => endGame(true), lobby: () => endGame(false) });
PACK.gameBack({ where: () => (T.phase === 'lobby' ? 'lobby' : T.phase === 'over' ? 'end' : 'game'), end: () => endGame(false) });
const back = PACK.onBack;
PACK.onBack = () => { if (islesOpen()) { showIsles(false); return true; } return back(); };

function save() {
  if (asking) return;
  remember('save', T.phase === 'play' ? T.snapshot() : null);
}
function offerResume() {
  const json = recall('save');
  let s = null;
  try { s = JSON.parse(json); } catch (e) { /* not a game */ }
  if (!s || !s.g || s.g.over) return;
  $('resume-who').textContent = s.seats.map((p) => p.name).join(', ');
  $('resume').classList.remove('hidden');
  asking = true;
  const done = () => { asking = false; $('resume').classList.add('hidden'); for (const p of pads.values()) T.join(p); schedule(); };
  $('resume-yes').onclick = () => { if (T.restore(json)) begin(T.g); done(); };
  $('resume-no').onclick = () => { remember('save', null); done(); };
}

// ---- the connection --------------------------------------------------------------------------------
function connect() {
  if (!/^https?:$/.test(location.protocol)) { $('join-warn').classList.remove('hidden'); return; }
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=game`);
  sock.binaryType = 'arraybuffer';
  ws = sock;
  TVREMOTE.on(ws); // before the game's own listener
  ws.onmessage = (e) => onMessage(e.data);
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    for (const pad of [...pads.keys()]) { pads.delete(pad); T.leave(pad); }
    setTimeout(connect, 2000);
  };
  sock.onerror = () => { $('join-warn').classList.remove('hidden'); };
}
function onMessage(data) {
  let m;
  if (typeof data === 'string') {
    try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === 'hello') drawJoin((m.urls || [])[0]);
    else if (m.t === 'join') {
      const wrong = PACK.wrongGame(m, 'tidefall');
      if (wrong) { send(m.pad, wrong); return; }
      pads.set(m.pad, { pad: m.pad, phone: m.id, name: m.name });
      if (!asking) T.join(pads.get(m.pad));
    } else if (m.t === 'leave') { pads.delete(m.pad); if (!asking) T.leave(m.pad); }
    return;
  }
  const bytes = new Uint8Array(data);
  if (bytes.length < 2 || asking) return;
  try { m = JSON.parse(dec.decode(bytes.subarray(1))); } catch (e) { return; }
  T.message(bytes[0], m);
  if (m && tv) remote.message(bytes[0], m);
}
function drawJoin(address) {
  const url = PACK.joinUrl(address, 'tidefall'), canvas = $('qr'), x = canvas.getContext('2d');
  $('join-url').textContent = url || 'No network found';
  $('join-warn').classList.toggle('hidden', !!url);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, canvas.width, canvas.height);
  if (!url) return;
  const qr = window.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(), cell = Math.floor(canvas.width / (n + 4)), off = Math.floor((canvas.width - cell * n) / 2);
  x.fillStyle = '#1d1a17';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) x.fillRect(off + c * cell, off + r * cell, cell, cell);
}
// phones drop a quiet connection after 4.5 s, so say something every second
setInterval(() => { for (const pad of pads.keys()) send(pad, { t: 'hb' }); }, 1000);
setInterval(() => T.tick(), 250 / FAST);

// ---- Settings -----------------------------------------------------------------------------------------
function fitLobby() { $('lobby').style.zoom = tv ? Math.min(1.35, (window.innerHeight - 120) / 520) : ''; }
window.addEventListener('resize', fitLobby);
function setTv(on) {
  tv = on;
  document.body.classList.toggle('tv', tv);
  fitLobby();
  remote.on = tv;
  camera.setTv(tv);
  camera.reset();
  fitBoard();
  T.refresh();
}
setTv(tv);
PACK.bar(document.body, { music: 'settings', rules: $('rules'), settings: [{ title: 'Forgotten Island', toggles: [{
  label: 'Playing on', choices: ['Tablet', 'TV'], value: tv ? 'TV' : 'Tablet',
  set(v) { remember('screen', v.toLowerCase()); setTv(v === 'TV'); },
}, {
  label: 'Graphics quality', choices: ['High', 'Low'], value: fine ? 'High' : 'Low',
  set(v) { fine = v === 'High'; remember('graphics', fine ? 'high' : 'low'); looks(); },
}] }] });
window.TIDEFALL = { decks, get T() { return T; }, camera, hexPos: island.hexPos, busy: () => acting > 0 }; // (for tests)
MUSIC.play('lobby');
draw();
offerResume();
draw();
connect();
PACK.freshUrls(() => ws);
