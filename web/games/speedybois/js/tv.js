// Speedy Bois — the big screen: who's in, the lobby, rounds and the match.
(function () {
  'use strict';
  const ME = 'speedybois', MAX = 6, MIN = 2;
  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const COLORS = ['#ff5a4e', '#4aa3ff', '#ffd23c', '#3fdc97', '#ff86c3', '#b98bff'];
  const CPU_NAMES = ['Agent Biscuit', 'Night Newt', 'Velvet Viper', 'The Moth', 'Captain Dusk', 'Lady Static', 'Iron Heron', 'Mister Hush', 'Turbo Tina', 'Doctor Oops'];
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const S = {
    ws: null, urls: [], phase: 'lobby',   // lobby, race, board, over
    players: [],                          // people: phones, controllers, the keyboard
    cpus: [],                             // CPU runners, made to fit the lobby's number
    opt: cleanOpt(store.get('sb-options', {})),
    w: null, count: 0, after: 0, pts: {}, bag: [], champ: null, trackId: null,
  };
  function cleanOpt(o) {
    const n = (v, a, b, d) => (Number.isInteger(v) ? SB.clamp(v, a, b) : d);
    return { track: SB.TRACKS.includes(o.track) ? o.track : 'any', wins: n(o.wins, 1, 9, 3), cpus: n(o.cpus, 0, MAX - 1, 2), items: o.items !== false };
  }
  const R = new SB.Renderer($('race'));

  // ---- everyone's runner is remembered here too, for a phone that forgets --------------------
  const looks = store.get('sb-looks2', {});
  function remember(p) {
    looks[p.id] = { look: p.look, at: Date.now() };
    const ids = Object.keys(looks);
    if (ids.length > 80) { ids.sort((a, b) => looks[a].at - looks[b].at); delete looks[ids[0]]; }
    store.set('sb-looks2', looks);
  }
  const lookFor = (id) => (looks[id] ? LOOK.clean(looks[id].look) : LOOK.random());

  const online = () => S.players.filter((p) => p.online);
  const host = () => S.players.find((p) => p.online && !p.local) || null;
  const cpuCount = () => Math.min(S.opt.cpus, MAX - S.players.length);
  const field = () => S.players.concat(S.cpus.slice(0, cpuCount()));
  const who = (id) => S.players.find((p) => p.id === id) || S.cpus.find((p) => p.id === id) || (S.gone && S.gone[id]) || null;
  const color = () => { const used = new Set(field().map((p) => p.color)); return COLORS.find((c) => !used.has(c)) || COLORS[0]; };

  function fixCpus() {
    while (S.cpus.length < S.opt.cpus) {
      const name = CPU_NAMES.filter((n) => !S.cpus.some((c) => c.name === n));
      S.cpus.push({ id: 'cpu' + S.cpus.length, cpu: true, name: name[Math.floor(Math.random() * name.length)], look: LOOK.random(), skill: 0.4 + Math.random() * 0.55 });
    }
    // people pick their colors first
    const used = new Set(S.players.map((p) => p.color));
    for (const c of S.cpus.slice(0, cpuCount())) { c.color = COLORS.find((q) => !used.has(q)) || COLORS[0]; used.add(c.color); }
  }

  // ---- connection to the local server ----------------------------------------------------------
  function connect() {
    if (!/^https?:$/.test(location.protocol)) { $('join-warn').classList.remove('hidden'); return; }
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=game`);
    ws.binaryType = 'arraybuffer';
    S.ws = ws;
    TVREMOTE.on(ws); // before the game's own listener
    ws.onmessage = (e) => onMessage(e.data);
    ws.onclose = () => {
      if (S.ws !== ws) return;
      S.ws = null;
      for (const p of S.players) if (!p.local) { p.online = false; p.num = 0; }
      changed();
      setTimeout(connect, 2000);
    };
    ws.onerror = () => { $('join-warn').classList.remove('hidden'); };
  }
  function send(p, obj) {
    if (!p.num || !S.ws || S.ws.readyState !== 1) return;
    const body = enc.encode(JSON.stringify(obj)), out = new Uint8Array(body.length + 1);
    out[0] = p.num;
    out.set(body, 1);
    S.ws.send(out);
  }
  function onMessage(data) {
    if (typeof data === 'string') {
      let m;
      try { m = JSON.parse(data); } catch (e) { return; }
      if (m.t === 'hello') { S.urls = m.urls || []; $('join-warn').classList.add('hidden'); drawJoin(); }
      else if (m.t === 'join') join(m);
      else if (m.t === 'leave') leave(m.pad);
      return;
    }
    const u8 = new Uint8Array(data), p = S.players.find((q) => q.num === u8[0]);
    if (!p) return;
    p.seen = performance.now();
    if (!p.online) { p.online = true; changed(); }
    // the controller itself: 'S', stick, buttons held, then how often each was pressed
    if (u8[1] === 0x53 && u8.length >= 7) {
      const i = p.input;
      i.x = SB.clamp((u8[2] - 127) / 127, -1, 1);
      i.jump = !!(u8[3] & 1); i.slide = !!(u8[3] & 2); i.hook = !!(u8[3] & 4);
      i.jumps = u8[4]; i.hooks = u8[5]; i.items = u8[6];
      return;
    }
    let m;
    try { m = JSON.parse(dec.decode(u8.subarray(1))); } catch (e) { return; }
    if (m && typeof m === 'object') fromPhone(p, m);
  }

  const cleanName = (n, fallback) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14) || fallback;
  const newInput = () => ({ x: 0, jump: false, slide: false, hook: false, jumps: 0, items: 0, hooks: 0 });

  function join(m) {
    const elsewhere = PACK.wrongGame(m, ME);
    if (elsewhere) { send({ num: m.pad }, elsewhere); return; }
    let p = m.id && S.players.find((q) => q.id === m.id);
    if (p) Object.assign(p, { num: m.pad, online: true, seen: performance.now() });
    else {
      if (S.players.length >= MAX) { send({ num: m.pad }, { t: 'reject', why: 'full' }); return; }
      const id = m.id || 'pad' + m.pad;
      p = { id, name: cleanName(m.name, 'Player ' + (S.players.length + 1)), num: m.pad, online: true, seen: performance.now(), color: null, look: lookFor(id), input: newInput() };
      const used = new Set(S.players.map((q) => q.color));
      p.color = COLORS.find((c) => !used.has(c));
      S.players.push(p);
      SFX.play('join');
    }
    changed();
  }
  function leave(num) {
    const p = S.players.find((q) => q.num === num);
    if (!p) return;
    p.online = false; p.num = 0; p.input = newInput();
    // a phone that drops in the lobby gets a few seconds to come back
    setTimeout(() => { if (!p.online && S.phase === 'lobby') drop(p); }, 8000);
    changed();
  }
  function drop(p) {
    const i = S.players.indexOf(p);
    if (i < 0) return;
    S.players.splice(i, 1);
    (S.gone = S.gone || {})[p.id] = p;
    changed();
  }
  function removePlayer(id) {
    const p = S.players.find((q) => q.id === id);
    if (!p || S.phase !== 'lobby') return;
    send(p, { t: 'reject', why: 'removed' });
    drop(p);
  }
  setInterval(() => {
    const now = performance.now();
    let any = false;
    for (const p of S.players) {
      if (!p.num) continue;
      send(p, { t: 'hb' });
      const away = now - p.seen > 4000;
      if (away === p.online) { p.online = !away; if (away) p.input = newInput(); any = true; }
    }
    if (any) changed();
  }, 1000);

  function fromPhone(p, m) {
    switch (m.t) {
      case 'hb': return;
      case 'look': p.look = LOOK.clean(m.look); remember(p); tellAll(); return;
      case 'name': p.name = cleanName(m.name, p.name); changed(); return;
    }
    if (p !== host()) return;
    if (m.t === 'opt' && S.phase === 'lobby') setOpt(m);
    else if (m.t === 'start' && S.phase === 'lobby') startMatch();
    else if (m.t === 'again' && S.phase === 'over') startMatch();
    else if (m.t === 'lobby' && S.phase === 'over') toLobby();
  }
  function setOpt(o) {
    const { track, wins, cpus, items } = Object.assign({}, S.opt, o);
    S.opt = cleanOpt({ track, wins, cpus, items });
    store.set('sb-options', S.opt);
    changed();
  }

  // ---- controllers on the big screen ---------------------------------------------------------------
  const EDIT = [['mask', 'Mask'], ['maskC', 'Mask color'], ['crest', 'Ears and horns'], ['eyes', 'Eyes'], ['eyeC', 'Eye color'], ['jaw', 'Jaw'], ['mouth', 'Mouth'], ['skin', 'Skin'], ['hair', 'Hair'], ['hairC', 'Hair color'], ['hat', 'Hat'], ['hatC', 'Hat color'], ['suit', 'Suit'], ['suitC', 'Suit color'], ['suitC2', 'Second color'], ['legs', 'Legs'], ['gloves', 'Gloves and boots'], ['shoes', 'Shoes'], ['build', 'Build'], ['emblem', 'Emblem'], ['num', 'Number'], ['emblemC', 'Emblem color'], ['belt', 'Belt'], ['back', 'Cape and gear'], ['backC', 'Cape color'], ['trail', 'Trail'], ['dance', 'Victory move']];
  function localPads() {
    PADS.racing = S.phase === 'race';
    for (const d of PADS.poll().values()) {
      let p = S.players.find((q) => q.id === d.key);
      if (p) {
        if (p.online !== d.live) { p.online = d.live; changed(); if (!d.live && S.phase === 'lobby') { drop(p); continue; } }
        p.input = d.input;
      }
      const k = d.press;
      if (!d.live || document.querySelector('.pack-modal:not(.hidden)')) continue;
      if (!p) {
        if (k.any && S.players.length < MAX) {
          const used = new Set(S.players.map((q) => q.color));
          p = { id: d.key, local: d, name: d.name, online: true, color: COLORS.find((c) => !used.has(c)), look: lookFor(d.key), input: d.input, edit: 0 };
          S.players.push(p); SFX.play('join'); changed();
        }
        continue;
      }
      if (S.phase === 'over') { if (k.start) startMatch(); else if (k.back) toLobby(); continue; }
      if (S.phase !== 'lobby') continue;
      if (k.start) { startMatch(); continue; }
      if (k.back) { drop(p); continue; }
      const step = (k.right ? 1 : 0) - (k.left ? 1 : 0), go = (k.down ? 1 : 0) - (k.up ? 1 : 0);
      if (go) p.edit = (p.edit + go + EDIT.length) % EDIT.length;
      if (k.swap) p.look = LOOK.random();
      if (step) {
        const [part] = EDIT[p.edit], all = LOOK.PARTS[part], l = { ...p.look };
        const n = all ? all.length : part === 'num' ? 100 : LOOK.COLORS.length, at = all ? all.indexOf(l[part]) : l[part], to = (at + step + n) % n;
        l[part] = all ? all[to] : to;
        p.look = l;
      }
      if (go || step || k.swap) { remember(p); SFX.play('tick'); changed(); }
    }
  }

  // ---- the match ---------------------------------------------------------------------------------------
  function startMatch() {
    fixCpus();
    if (field().length < MIN || !online().length) return;
    S.pts = {}; S.champ = null; S.bag = []; S.trackId = null;
    startRound();
  }
  function nextTrack() {
    if (S.opt.track !== 'any') return S.opt.track;
    if (!S.bag.length) { S.bag = SB.TRACKS.slice().sort(() => Math.random() - 0.5); if (S.bag[0] === S.trackId) S.bag.push(S.bag.shift()); }
    return S.bag.shift();
  }
  function startRound() {
    S.trackId = nextTrack();
    // whoever is ahead starts at the back
    const list = field().slice().sort((a, b) => (S.pts[a.id] || 0) - (S.pts[b.id] || 0) || Math.random() - 0.5);
    S.w = new SB.World(SB.track(S.trackId), list.map((p) => ({ id: p.id })), { seed: Math.floor(Math.random() * 1e9), items: S.opt.items, aspect: innerWidth / innerHeight });
    for (const p of list) { p.bot = p.cpu ? new SB.Bot(Math.floor(Math.random() * 1e9), p.skill) : null; p.told = ''; }
    R.bits.length = 0; R.seen.clear();
    S.phase = 'race'; S.count = 3.3; S.after = 0; S.lastCount = 0;
    MUSIC.hurry(false); MUSIC.play('race');
    document.activeElement.blur();
    changed();
  }
  function inputOf(id, dt) {
    const p = who(id);
    if (!p) return SB.NO_INPUT;
    // a phone that's gone mustn't hold anyone up: the CPU runs for it until it's back
    if (!p.cpu && p.online === !!p.bot) { p.bot = p.online ? null : new SB.Bot(1, 0.5); S.w.runners.find((q) => q.id === id).fresh = true; }
    if (!p.bot) return p.input;
    return p.bot.think(S.w, id, dt);
  }
  function endRound() {
    const id = S.w.winner;
    S.pts[id] = (S.pts[id] || 0) + 1;
    S.champ = S.pts[id] >= S.opt.wins ? id : null;
    if (S.champ) { S.phase = 'over'; MUSIC.play('lobby'); MUSIC.sting('win'); } else { S.phase = 'board'; S.after = 3.6; }
    changed();
  }
  function toLobby() {
    S.phase = 'lobby'; S.w = null; S.champ = null;
    for (const p of S.players.slice()) if (!p.online) drop(p);
    MUSIC.hurry(false); MUSIC.play('lobby');
    changed();
  }

  const USE = { missile: 'missile', serum: 'serum', car: 'car', ball: 'ball', chill: 'chill', claw: 'claw', shock: '' }; // the shockwave's own sound comes with its blast
  function heard(e) {
    R.event(e, who);
    const s = e.type === 'use' ? (USE[e.item] === undefined ? 'use' : USE[e.item]) : e.type;
    if (s && s !== 'win') SFX.play(s);
    if (e.type === 'win') MUSIC.sting('round');
    if (e.type === 'shrink') MUSIC.hurry(true);
    const p = e.id && who(e.id);
    if (p && !p.cpu && (e.type === 'knock' || e.type === 'out' || e.type === 'freeze' || e.type === 'got')) {
      const ms = e.type === 'got' ? 30 : e.type === 'out' ? 260 : 130;
      if (p.local) PADS.rumble(p.id, ms, e.type === 'got' ? 0.3 : 0.9); else send(p, { t: 'buzz', ms });
    }
  }

  // ---- the clock -----------------------------------------------------------------------------------------
  let was = performance.now(), owed = 0, T = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.1, (now - was) / 1000)); // the first frame can be stamped before the script ran
    was = now; T += dt;
    localPads();
    const w = S.w;
    if (S.phase === 'lobby' || !w) { drawLobbyScene(dt); return; }
    const paused = !!document.querySelector('.pack-modal:not(.hidden)');
    if (S.phase === 'race' && S.count > 0 && !paused) {
      S.count -= dt;
      const n = Math.ceil(S.count - 0.3);
      if (n !== S.lastCount && n <= 3) { S.lastCount = n; const c = $('count'); c.classList.remove('hidden'); c.innerHTML = `<b>${n > 0 ? n : 'Go!'}</b>`; SFX.play(n > 0 ? 'count' : 'go'); }
      if (S.count <= 0) setTimeout(() => $('count').classList.add('hidden'), 550);
    }
    if (S.count <= 0.3 && !paused && (S.phase === 'race' || S.phase === 'over' || S.phase === 'board')) {
      owed += dt;
      while (owed >= SB.C.STEP) {
        owed -= SB.C.STEP;
        const input = {};
        for (const r of w.runners) if (!r.out) input[r.id] = w.winner ? { ...inputOf(r.id, SB.C.STEP), x: 0, jump: false, slide: false } : inputOf(r.id, SB.C.STEP);
        w.step(SB.C.STEP, input);
        for (const e of w.events) heard(e);
        w.events.length = 0;
      }
      if (S.phase === 'race' && w.winner) { S.after += dt; if (S.after > 2) endRound(); }
      else if (S.phase === 'board') { S.after -= dt; if (S.after <= 0) startRound(); }
    }
    R.draw(w, who, { t: T, dt: paused ? 0 : dt });
    if (S.phase === 'over') drawChamp();
    tellRunners();
    drawHud();
  }

  // ---- the lobby's scene: the chosen track's sky, and everybody on the start line ------------------------------
  let shown = 0;
  function lobbyTrack() { return S.opt.track === 'any' ? SB.TRACKS[Math.floor(T / 9) % SB.TRACKS.length] : S.opt.track; }
  const spotX = (i, n) => innerWidth * (0.5 + (i - (n - 1) / 2) * Math.min(0.15, 0.9 / n));
  function drawLobbyScene() {
    R.size(); R.use(SB.track(lobbyTrack()));
    const g = R.g, W = R.cv.width, H = R.cv.height, th = SB.THEMES[R.track.theme], k = W / innerWidth;
    g.setTransform(1, 0, 0, 1, 0, 0);
    shown += 0.05;
    R.backdrop(shown, 12);
    const floor = H * 0.9, u = H / 100; // the edge of a roof, seen a little from above
    const face = g.createLinearGradient(0, floor - 3.4 * u, 0, floor + 2 * u); face.addColorStop(0, th.topDark); face.addColorStop(1, LOOK.mix(th.top, '#ffffff', 0.15)); g.fillStyle = face; g.fillRect(0, floor - 3.4 * u, W, 5.4 * u);
    g.strokeStyle = th.topDark; g.lineWidth = 0.35 * u; g.beginPath(); for (let x = 0; x < W; x += 24 * u) { g.moveTo(x + 2.4 * u, floor - 3.4 * u); g.lineTo(x, floor + 2 * u); } g.stroke();
    g.fillStyle = th.stripe; g.fillRect(0, floor + 2 * u, W, 2.8 * u); g.fillStyle = '#26202b'; for (let x = -4 * u; x < W; x += 5 * u) { g.beginPath(); g.moveTo(x + 2.6 * u, floor + 2 * u); g.lineTo(x + 5 * u, floor + 2 * u); g.lineTo(x + 2.4 * u, floor + 4.8 * u); g.lineTo(x, floor + 4.8 * u); g.fill(); }
    g.fillStyle = th.steel; g.fillRect(0, floor + 4.8 * u, W, H); g.fillStyle = LOOK.INK; for (const y of [-3.6, 1.9, 4.7, 6]) g.fillRect(0, floor + y * u, W, 0.35 * u);
    const all = field(), s = H * 0.0027 * Math.min(1, 7.5 / Math.max(5, all.length));
    all.forEach((p, i) => {
      g.save(); g.translate(spotX(i, all.length) * k, floor); g.globalAlpha = p.cpu || p.online ? 1 : 0.4;
      g.scale(s, s);
      const hop = p.look !== p.shown ? (p.shown = p.look, p.hop = T) : p.hop;
      g.fillStyle = '#160c1a50'; g.beginPath(); g.ellipse(0, 1, 34, 4.5, 0, 0, 7); g.fill();
      LOOK.draw(g, p.look, T - (hop || -9) < 0.9 ? 'dance:' + p.look.dance : 'stand', { t: T + i * 0.7, v: 0.15, rim: LOOK.mix(p.color, '#fff4dc', 0.35), thin: 0.42 });
      g.restore();
    });
  }
  function drawChamp() {
    const g = R.g, W = R.cv.width, H = R.cv.height, p = who(S.champ);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0a1a3cd0'; g.fillRect(0, 0, W, H);
    if (!p) return;
    g.save(); g.translate(W * 0.33, H * 0.9);
    g.rotate(T * 0.25);
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = i % 2 ? '#5db8f738' : '#3b7fd020'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-H * 0.2, -H * 1.3); g.lineTo(H * 0.2, -H * 1.3); g.fill(); }
    g.restore();
    g.save(); g.translate(W * 0.33, H * 0.92);
    g.fillStyle = p.color; g.strokeStyle = LOOK.INK; g.lineWidth = H * 0.008; g.beginPath(); g.ellipse(0, 0, H * 0.27, H * 0.045, 0, 0, 7); g.fill(); g.stroke();
    g.scale(H * 0.0058, H * 0.0058);
    LOOK.draw(g, p.look, 'dance:' + p.look.dance, { t: T, v: 0.35, rim: LOOK.mix(p.color, '#fff4dc', 0.35), thin: 0.42 });
    g.restore();
  }

  // ---- what phones see -------------------------------------------------------------------------------------------
  const running = (p) => !!S.w && S.w.runners.some((r) => r.id === p.id);
  function stateFor(p) {
    const h = host();
    return {
      t: 'state', phase: S.phase, name: p.name, color: p.color, look: p.look, host: p === h, hostName: h ? h.name : '', online: field().length, min: MIN,
      run: S.phase !== 'lobby' && running(p), opt: S.opt, tracks: SB.TRACK_NAMES, max: MAX - S.players.length,
      board: S.phase === 'board' || S.phase === 'over' ? standing().map((q) => ({ name: q.name, color: q.color, look: q.look, pts: S.pts[q.id] || 0, me: q === p })) : null,
      champ: S.phase === 'over' && S.champ === p.id,
    };
  }
  function tellAll() { for (const p of S.players) if (p.online && p.num) send(p, stateFor(p)); }
  // in a race: only what changed for that runner
  function tellRunners() {
    if (!S.w) return;
    for (const r of S.w.runners) {
      const p = who(r.id);
      if (!p || !p.num) continue;
      const now = `${r.bomb ? 'boom' : r.item || ''}|${r.out ? 1 : 0}|${S.w.winner === r.id ? 1 : 0}|${r.boxes || 0}`;
      if (now !== p.told) { p.told = now; send(p, { t: 'me', item: r.bomb ? 'boom' : r.item, armed: !!r.bomb, left: r.item === 'boxes' ? r.boxes || 3 : 0, out: r.out, won: S.w.winner === r.id }); }
    }
  }

  // ---- drawing the page --------------------------------------------------------------------------------------------
  function headOn(cv, look, px = 72) {
    cv.width = cv.height = px;
    const g = cv.getContext('2d');
    const q = g.createRadialGradient(px / 2, px * 0.4, 0, px / 2, px / 2, px * 0.6); q.addColorStop(0, '#4aa8ee'); q.addColorStop(1, '#174a92'); g.fillStyle = q; g.fillRect(0, 0, px, px);
    LOOK.bust(g, look, px);
  }
  function itemOn(cv, item, px = 72) {
    cv.width = cv.height = px;
    if (!item) return;
    const g = cv.getContext('2d');
    g.lineJoin = g.lineCap = 'round';
    g.translate(px / 2, px / 2); g.scale(px / 1.35, px / 1.35);
    SB.ITEM_ART[item](g, 0);
  }
  const standing = () => (S.w ? S.w.runners.map((r) => who(r.id)).filter(Boolean) : field()).sort((a, b) => (S.pts[b.id] || 0) - (S.pts[a.id] || 0));

  function drawJoin() {
    const url = PACK.joinUrl(S.urls[0], ME), cv = $('qr'), g = cv.getContext('2d');
    $('join-url').textContent = url.replace(/^http:\/\//, '') || '…';
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    if (!url) return;
    const qr = qrcode(0, 'M');
    qr.addData(url); qr.make();
    const n = qr.getModuleCount(), cell = Math.floor(cv.width / (n + 4)), off = Math.floor((cv.width - cell * n) / 2);
    g.fillStyle = LOOK.INK;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(off + c * cell, off + r * cell, cell, cell);
  }

  function makeTracks() {
    $('tracks').innerHTML = ['any', ...SB.TRACKS].map((id) => `<button class="track" role="radio" data-track="${id}"><canvas width="300" height="150"></canvas>${id === 'any' ? 'Surprise me' : esc(SB.TRACK_NAMES[id])}</button>`).join('');
    for (const b of $('tracks').children) {
      const g = b.firstChild.getContext('2d'), id = b.dataset.track;
      if (id === 'any') { g.fillStyle = '#1c4f96'; g.fillRect(0, 0, 300, 150); g.fillStyle = '#ffc83c'; g.strokeStyle = LOOK.INK; g.lineWidth = 12; g.lineJoin = 'round'; g.font = 'italic 400 130px Bangers, sans-serif'; g.textAlign = 'center'; g.strokeText('?', 146, 122); g.fillText('?', 146, 122); continue; }
      // a corner of the real thing
      const t = SB.track(id), [x0, y0] = { rooftops: [55, 14.5], lair: [51, 42.5], museum: [62, 16.5] }[id], k = 13, sky = SB.Scene.sky(t.theme, 300, 150);
      g.drawImage(sky.sky, 0, 0); for (const [c, , base] of sky.strips) g.drawImage(c, -20, 150 * base);
      g.lineJoin = 'round'; g.save(); g.scale(k, k); g.translate(-x0, -y0);
      for (let y = Math.floor(y0 / 8); y * 8 < y0 + 150 / k; y++) for (let x = Math.floor(x0 / 8); x * 8 < x0 + 300 / k; x++) { g.save(); g.beginPath(); g.rect(x * 8, y * 8, 8.05, 8.05); g.clip(); SB.Scene.chunk(g, t, x * 8, y * 8, 8, SB.SCENE_BITS); g.restore(); }
      g.restore();
    }
  }

  // ---- the race display: a card for each runner, and how far round the track everyone is
  let hudKey = '';
  const TH = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  const RUNNER = '<svg viewBox="0 0 24 24"><path d="M15.500 1.8a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM8.500 6.300l4.700.7c.9.200 1.400.8 1.700 1.500l1 2.200 3.200.7-.5 1.900-4-.8-1.200-1.800-1.300 3.500 3 2.300.8 5.200-2.200.3-.8-4.300-3.700-2.500-1.700 3.300-4.900.6-.3-2.100 3.900-.6 2.900-7.300-2.300.4-1.300 2.700-1.900-.8 1.700-3.700Z" fill="currentColor"/></svg>';
  function drawHud() {
    const w = S.w, on = S.phase === 'race', el = $('hud'), map = $('map');
    el.classList.toggle('hidden', !on); map.classList.toggle('hidden', !on);
    if (!on) { hudKey = ''; return; }
    const order = field().map((p) => w.runners.find((r) => r.id === p.id)).filter(Boolean), key = order.map((r) => r.id + (S.pts[r.id] || 0) + who(r.id).name).join() + S.opt.wins;
    if (key !== hudKey) {
      hudKey = key;
      el.className = 'hud n' + order.length; map.className = 'map' + (order.length > 4 ? ' low' : '');
      el.innerHTML = order.map((r) => { const p = who(r.id); return `<div class="chip" style="--c:${p.color}"><canvas class="face"></canvas><b class="nm">${esc(p.name)}</b><div class="plate"><span class="place"></span><canvas class="it"></canvas></div><div class="bar">${Array.from({ length: S.opt.wins }, (_, i) => `<i class="${i < (S.pts[r.id] || 0) ? 'on' : ''}"></i>`).join('')}</div></div>`; }).join('');
      map.innerHTML = `<div class="lap"><b id="lap"></b><b id="time"></b></div><div class="line-box"><u></u>${order.map((r) => `<i style="color:${who(r.id).color}">${RUNNER}</i>`).join('')}</div>`;
      order.forEach((r, i) => { headOn(el.children[i].querySelector('.face'), who(r.id).look, 132); r.shownItem = null; });
    }
    order.forEach((r, i) => {
      const c = el.children[i], item = r.bomb ? 'boom' : r.item || '', n = w.place(r) - 1, pl = c.querySelector('.place');
      c.classList.toggle('out', r.out);
      if (r.shownItem !== item) { r.shownItem = item; itemOn(c.querySelector('.it'), item); }
      const said = r.out ? 'Out' : TH[n]; if (pl.dataset.was !== said) { pl.dataset.was = said; pl.innerHTML = r.out ? 'Out' : `${n + 1}<sup>${TH[n].slice(1)}</sup>`; pl.classList.toggle('first', !n && !r.out); }
      const m = map.querySelectorAll('.line-box i')[i]; m.style.left = 4 + 92 * (r.prog < 0 ? 0 : ((r.s / w.track.length) % 1 + 1) % 1) + '%'; m.style.display = r.out ? 'none' : '';
    });
    const L = w.leader(), lap = 'Lap ' + Math.max(1, Math.floor((L ? L.prog : 0) / w.track.length) + 1), t = Math.floor(w.t), time = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if ($('lap').textContent !== lap) $('lap').textContent = lap;
    if ($('time').textContent !== time) $('time').textContent = time;
  }

  const rows = (list, fresh) => list.map((p) => `<li class="row"><canvas></canvas><b>${esc(p.name)}</b><span class="cups">${Array.from({ length: S.opt.wins }, (_, i) => `<i class="${i < (S.pts[p.id] || 0) ? 'on' : ''}${fresh === p.id && i === S.pts[p.id] - 1 ? ' new' : ''}"></i>`).join('')}</span></li>`).join('');
  function changed() { fixCpus(); render(); tellAll(); }

  let lineKey = '';
  function render() {
    $('lobby').classList.toggle('hidden', S.phase !== 'lobby');
    $('board').classList.toggle('hidden', S.phase !== 'board');
    $('over').classList.toggle('hidden', S.phase !== 'over');
    if (S.phase !== 'race') $('count').classList.add('hidden');
    if (S.phase === 'board' || S.phase === 'over') {
      const list = standing(), over = S.phase === 'over', el = $(over ? 'o-list' : 'b-list');
      if (over) $('o-name').textContent = (who(S.champ) || {}).name || ''; else $('b-title').textContent = `${(who(S.w.winner) || {}).name || ''} takes it!`;
      el.innerHTML = rows(list, over ? null : S.w.winner);
      list.forEach((p, i) => headOn(el.children[i].firstChild, p.look, 96));
      if (over && !document.activeElement.closest('#end-buttons')) $('end-buttons').firstChild.focus({ preventScroll: true });
    }
    if (S.phase !== 'lobby') return;
    const o = S.opt, all = field(), h = host();
    for (const b of $('tracks').children) b.setAttribute('aria-checked', String(b.dataset.track === o.track));
    $('wins').textContent = o.wins; $('wins-word').textContent = o.wins === 1 ? 'win' : 'wins'; $('cpus').textContent = cpuCount();
    $('wins-less').disabled = o.wins <= 1; $('wins-more').disabled = o.wins >= 9;
    $('cpus-less').disabled = cpuCount() <= 0; $('cpus-more').disabled = cpuCount() >= MAX - S.players.length || o.cpus >= MAX - 1;
    $('items').setAttribute('aria-pressed', String(o.items));
    $('start').disabled = !online().length || all.length < MIN;
    $('hint').textContent = online().length ? (all.length < MIN ? 'You need at least 2 runners. Add a CPU or another player.' : PACK.lobbyHint({ online: all.length, min: MIN, max: MAX, host: h ? h.name : '' })) : 'Waiting for players.';
    const html = all.map((p, i) => `<div class="who${p.cpu ? ' cpu' : p.online ? '' : ' off'}" style="left:${spotX(i, all.length)}px;--c:${p.color}"><span class="pack-seat-name">${esc(p.name)}</span>${p === h ? PACK.CROWN : ''}${p.cpu ? '' : `<button class="pack-remove" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button>`}</div>${p.local ? `<div class="edit" style="left:${spotX(i, all.length)}px">◀ ${EDIT[p.edit][1]} ▶</div>` : ''}`).join('');
    if (html !== lineKey) { lineKey = html; $('line').innerHTML = html; }
  }

  // ---- buttons ---------------------------------------------------------------------------------------------------------
  $('tracks').addEventListener('click', (e) => { const b = e.target.closest('[data-track]'); if (b) setOpt({ track: b.dataset.track }); });
  $('wins-less').addEventListener('click', () => setOpt({ wins: S.opt.wins - 1 }));
  $('wins-more').addEventListener('click', () => setOpt({ wins: S.opt.wins + 1 }));
  $('cpus-less').addEventListener('click', () => setOpt({ cpus: cpuCount() - 1 }));
  $('cpus-more').addEventListener('click', () => setOpt({ cpus: cpuCount() + 1 }));
  $('items').addEventListener('click', () => setOpt({ items: !S.opt.items }));
  $('start').addEventListener('click', startMatch);
  $('line').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) removePlayer(b.dataset.id); });
  addEventListener('resize', () => { lineKey = ''; render(); });

  const ABOUT = { banana: 'Drops behind you. Slippery.', missile: 'Chases the next runner ahead of you.', serum: 'A burst of speed.', claw: 'Grabs the next runner ahead and swaps your places.', boxes: 'Three crates to leave behind you, one at a time.', boom: 'Drop it, then press again to set it off. It can throw you forward too.', shock: 'Shoves everyone near you away, and clears what’s lying about.', chill: 'Freezes runners in front of you.', ball: 'Rolls ahead of you and knocks everyone down.', car: 'Rare. Fast, and nothing can stop you.' };
  for (const k in SB.ITEMS) { const d = document.createElement('div'), c = document.createElement('img'); const cv = document.createElement('canvas'); itemOn(cv, k, 104); c.src = cv.toDataURL(); c.width = c.height = 52; c.alt = ''; const s = document.createElement('span'); s.innerHTML = `<b>${SB.ITEMS[k].name}</b> ${ABOUT[k]}`; d.append(c, s); $('rules').content.querySelector('#item-list').append(d); }

  PACK.bar($('lobby'), { rules: $('rules'), music: true, sounds: { on: () => SFX.on, set(on) { SFX.set(on); if (on) SFX.play('got'); } } });
  PACK.endButtons($('end-buttons'), { again: startMatch, lobby: toLobby });
  PACK.gameBack({ where: () => (S.phase === 'lobby' ? 'lobby' : S.phase === 'over' ? 'end' : 'game'), end: toLobby });

  makeTracks();
  if (document.fonts) Promise.all([document.fonts.load('20px Bangers'), document.fonts.load('700 20px Oswald')]).then(makeTracks).then(render);
  changed();
  MUSIC.play('lobby');
  connect();
  PACK.freshUrls(() => S.ws, () => S.phase === 'lobby');
  requestAnimationFrame(frame);
  window.SB_TV = S;
})();
