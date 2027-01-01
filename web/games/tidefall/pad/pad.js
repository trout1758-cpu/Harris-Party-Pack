// Forgotten Island — a player's phone, laid out like Settlers' (settlers/pad/pad.js): your treasure cards
// always across the top, the middle is what you can do now, End turn alone at the bottom. The big
// screen sends how things stand once it has finished showing them, so the phone never gets ahead.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const { ROLES, LEVELS, LIMIT } = window.RULES, { TILES, TREASURES, KINDS } = window.TILES;
  const S = { ws: null, joined: false, rejected: false, lastMsg: 0, st: null, watching: false, sheet: null, to: null, who: [], sent: '', wasMine: false, hand: null };

  // ---- connection ------------------------------------------------------------------
  function connect() {
    if (S.rejected || !S.joined) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?${PHONE.query('tidefall')}`);
    ws.binaryType = 'arraybuffer';
    S.ws = ws;
    ws.onopen = () => { S.lastMsg = performance.now(); sameVersion(); };
    REMOTE.on(ws);
    ws.onmessage = (e) => {
      S.lastMsg = performance.now();
      $('offline').classList.add('hidden');
      let m;
      try { m = JSON.parse(typeof e.data === 'string' ? e.data : dec.decode(new Uint8Array(e.data))); } catch (err) { return; }
      onMessage(m);
    };
    ws.onclose = () => {
      if (S.ws !== ws) return;
      S.ws = null;
      if (!S.rejected) $('offline').classList.remove('hidden');
      setTimeout(connect, 1500);
    };
  }
  // the pack was updated while this page was open: load the page again so the two match
  let version = null;
  function sameVersion() {
    fetch('/build.json', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null)).then((v) => {
      if (v && version && v !== version) location.reload();
      version = version || v;
    }).catch(() => { /* asked again the next time it connects */ });
  }
  const send = (obj) => { if (S.ws && S.ws.readyState === 1) S.ws.send(enc.encode(JSON.stringify(obj))); };
  setInterval(() => {
    if (!S.ws || S.ws.readyState !== 1) return;
    send({ t: 'hb' });
    if (performance.now() - S.lastMsg > 4500) S.ws.close();
  }, 1000);

  function onMessage(m) {
    if (m.t === 'state') { S.st = m; S.sent = ''; render(); return; }
    if (m.t === 'snap') { buzz(8); return; }
    if (PHONE.follow(m)) { S.rejected = true; return; }
    if (m.t === 'reject') {
      S.rejected = true;
      const removed = m.why === 'removed';
      $('msg-title').textContent = removed ? PHONE.REMOVED[0] : 'Can’t join';
      $('msg-text').textContent = removed ? PHONE.REMOVED[1] : 'The game didn’t let this phone in.';
      show('msg');
      if (S.ws) S.ws.close();
    }
  }
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no buzz */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (el, html) => { if (el.kept === html) return; el.innerHTML = html; el.kept = html; };
  function show(name) {
    for (const s of ['join', 'wait', 'ask', 'watch', 'msg', 'game']) $(s).classList.toggle('hidden', s !== name);
    document.body.classList.toggle('in-lobby', name !== 'game');
  }

  // ---- what's on the screen ----------------------------------------------------------
  const pic = (name) => CARDS.pic(name);
  const count = (hand, k) => hand.filter((x) => x === k).length;
  const nav = (title) => `<div class="nav"><button class="back-btn" data-do="home" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>${title}</h2></div>`;
  const nameOf = (i) => esc(S.st.players[i].name);
  const place = (tile, st) => `${esc(TILES[tile].name)}${st === 'flood' ? ' (flooded)' : ''}`;

  function render() {
    const st = S.st;
    if (!st || S.rejected) return;
    if (st.phase === 'lobby') { S.hand = null; S.watching = false; S.sheet = null; renderLobby(st); return; }
    if (st.you < 0) {
      if (st.claim && st.claim.length && !S.watching) {
        show('ask');
        fill($('ask-list'), st.claim.map((c) => `<button class="big" data-claim="${c.seat}"><span class="dot" style="background:${c.color}"></span> ${esc(c.name)}${c.cpu ? ' (CPU)' : ''}</button>`).join(''));
      } else show('watch');
      return;
    }
    $('isles').classList.add('hidden');
    show('game');
    renderGame(st);
  }

  function renderLobby(st) {
    show('wait');
    const me = st.you >= 0 ? st.players[st.you] : null;
    $('you-dot').style.background = me ? me.color : '#0000';
    $('you-text').innerHTML = me ? `You're in as <b>${esc(me.name)}</b>` : 'All 4 seats are taken. You can watch.';
    $('rename-form').classList.toggle('hidden', !me);
    if (me && document.activeElement !== $('rename')) $('rename').value = me.name;
    // who to be: one each, and whoever doesn't pick gets one at random
    $('wait-roles').classList.toggle('hidden', !me);
    if (me) {
      const by = (k) => st.players.find((p) => p.role === k);
      fill($('wait-roles'), `<div class="roles" role="group" aria-label="Your adventurer">${Object.keys(ROLES).map((k) => { const p = by(k), mine = p === me; return `<button data-role="${k}" aria-pressed="${!!mine}" ${p && !mine ? 'disabled' : ''}><img src="${pic(k)}" alt="">${ROLES[k].name}${p && !mine ? `<small>${esc(p.name)}</small>` : ''}</button>`; }).join('')}</div>
        <div class="role-now"><p>${me.role ? ROLES[me.role].text : 'Pick who you want to be.'}</p><button data-role="" aria-pressed="${!me.role}">Random</button></div>`);
    }
    const host = st.players.findIndex((p) => !p.cpu && p.online && p.name === st.hostName);
    fill($('wait-seats'), st.players.map((p, i) => `<li><span class="dot" style="background:${p.color}"></span>${esc(p.name)}${i === host ? PHONE.CROWN : ''}${p.cpu ? '<small>CPU</small>' : !p.online ? '<small>reconnecting</small>' : p.role ? `<small>${ROLES[p.role].name}</small>` : ''}</li>`).join(''));
    $('wait-levels').classList.toggle('hidden', !st.leader);
    fill($('wait-levels'), LEVELS.map((l, i) => `<button data-level="${i}" class="${i === st.level ? 'on' : ''}">${l}</button>`).join(''));
    $('wait-isle').classList.toggle('hidden', !st.leader);
    fill($('wait-isle'), `${ISLES.svg(st.isle)}${ISLES.list[st.isle].name}`);
    fill($('isle-grid'), ISLES.list.map((s, i) => `<button data-isle="${i}" class="${i === st.isle ? 'on' : ''}">${ISLES.svg(i)}${s.name}</button>`).join(''));
    if (!st.leader) $('isles').classList.add('hidden');
    const online = st.players.filter((p) => p.online).length;
    $('wait-text').textContent = PHONE.waitText({ host: st.leader, hostName: st.hostName, online, min: st.min });
    $('wait-start').classList.toggle('hidden', !st.leader);
    $('wait-start').disabled = online < st.min;
  }

  function renderGame(st) {
    const you = st.you, me = st.players[you], hand = st.hands[you], mine = st.turn === you && !st.over;
    document.body.style.setProperty('--me', ROLES[st.roles[st.you]].trim || me.color);
    document.body.classList.toggle('my-turn', mine);
    $('me-dot').style.background = me.color;
    $('me-name').textContent = me.name;
    $('status').textContent = st.over ? '' : mine ? 'Your turn' : `${st.players[st.turn].name}’s turn`;
    if (mine && !S.wasMine) buzz(60);
    if (mine !== S.wasMine) { S.wasMine = mine; S.sheet = null; }
    fill($('hand'), KINDS.map((k) => { const n = count(hand, k), got = st.claimed[k] !== null; const can = n && mine && !st.pick && st.can.takers.length; return `<${can ? 'button data-do="give"' : 'div'} class="card tc-${k} ${got ? 'got' : n ? '' : 'none'}" data-kind="${k}" aria-label="${TREASURES[k].name}: ${got ? 'claimed' : n}"><img src="${pic(k)}" alt=""><small>${TREASURES[k].short}</small>${n ? `<span class="num">${n}</span>` : ''}</${can ? 'button' : 'div'}>`; }).join(''));
    const special = ['lift', 'wall'].filter((k) => hand.includes(k)).map((k) => `<button class="good tc-${k}" data-do="card-${k}"><img src="${pic(k)}" alt="">${CARDS.INFO[k].name}${count(hand, k) > 1 ? ` ×${count(hand, k)}` : ''}</button>`).join('');
    const acts = mine && st.step === 'act' ? `<span class="good">Actions <span class="pips" aria-label="${st.left} left">${[0, 1, 2].map((i) => `<i class="${i < st.left ? 'on' : ''}"></i>`).join('')}</span></span>` : '';
    fill($('goods'), `<span class="good">${hand.length} of ${LIMIT} cards</span>${special}${acts}`);

    passing(hand);

    const aiming = st.tv && !!st.pick && !st.over;
    $('touch').classList.toggle('hidden', !aiming);
    $('body').classList.toggle('touching', aiming);
    touch.aiming = aiming;
    if (aiming) { drawTouch(st); return; }
    const [mid, foot] = screen(st, you, hand, mine);
    if ($('mid').kept !== mid) { fill($('mid'), mid); $('mid').scrollTop = 0; }
    fill($('foot'), foot);
    $('mid').classList.toggle('home', !S.sheet && !st.pick);
  }

  // cards come in from the board over the top of the phone, and leave the same way
  function passing(hand) {
    const was = S.hand;
    S.hand = hand.slice();
    if (!was || document.hidden) return;
    let i = 0;
    for (const k of [...KINDS, 'lift', 'wall']) {
      const d = count(hand, k) - count(was, k);
      for (let n = 0; n < Math.abs(d); n++) cross(k, d > 0, i++ * 160);
    }
  }
  function cross(kind, coming, delay) {
    const slot = document.querySelector(`#hand [data-kind="${kind}"], #goods [data-do="card-${kind}"]`) || $('goods'), r = slot.getBoundingClientRect(), f = document.createElement('div');
    f.className = 'crossing'; f.innerHTML = CARDS.html(kind);
    document.body.appendChild(f);
    const out = `translate(${innerWidth / 2}px, -170px) rotate(${coming ? -14 : 10}deg) scale(1)`, mid = `translate(${innerWidth / 2}px, ${innerHeight * 0.42}px) scale(1.25)`, home = `translate(${r.left + r.width / 2}px, ${r.top + r.height / 2}px) scale(.45)`;
    const steps = coming ? [{ transform: out }, { transform: mid, offset: 0.42, easing: 'ease-in-out' }, { transform: mid, offset: 0.66, easing: 'ease-in' }, { transform: home }] : [{ transform: home, easing: 'ease-out' }, { transform: `translate(${innerWidth / 2}px, ${innerHeight * 0.3}px) scale(1)`, offset: 0.45, easing: 'ease-in' }, { transform: out }];
    const a = f.animate(steps, { duration: coming ? 1250 : 700, delay, fill: 'both', easing: 'ease-out' });
    a.onfinish = () => { f.remove(); if (coming) { buzz(20); slot.animate([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], 260); } };
  }

  // the middle of the screen and the foot
  function screen(st, you, hand, mine) {
    if (st.over) return [overScreen(st), ''];
    if (st.pick) return placing(st);
    if (st.can.escape) return [`<div class="showcard">${CARDS.html('lift')}<h3>Everyone is on Cloudbreak Terrace, with all four treasures.</h3></div>`, '<button class="big" data-do="escape">Fly everyone home</button>'];
    const s = S.sheet;
    if (s === 'role' && hand.length <= LIMIT) return [nav('Adventurer') + `<div class="rolecard"><img src="${pic(st.roles[you])}" alt=""><h2>${ROLES[st.roles[you]].name}</h2><p>${ROLES[st.roles[you]].text}</p></div>`, ''];
    if (s === 'card-wall' && hand.includes('wall')) return [nav('Seawall') + `<div class="showcard">${CARDS.html('wall')}${st.can.wall ? '' : '<p class="lead2">No tile is flooded.</p>'}</div>`, `<button class="big" data-do="pick-wall" ${st.can.wall ? '' : 'disabled'}>Play this card</button>`];
    if (s === 'card-lift' && hand.includes('lift')) return liftScreen(st);
    if (hand.length > LIMIT) return [discardScreen(st, hand), ''];
    if (st.swim.length) return [waiting(`Waiting for ${st.swim.map(nameOf).join(' and ')} to swim to safety.`), ''];
    if (st.full >= 0) return [waiting(`Waiting for ${nameOf(st.full)} to discard a card.`), ''];
    if (!mine) return [waiting(''), ''];
    if (st.step === 'draw') return [pile('', st.draws, 'Draw a treasure card', 'draw'), back(st)];
    if (st.step === 'flood') return [pile('sea', st.floods, 'Turn over a flood card', 'flood'), ''];
    if (s === 'give' && st.can.takers.length) return giveScreen(st, hand);
    if (s === 'guide' && st.can.guide.length) return [nav('Guide') + '<p class="lead2">Who do you want to guide?</p>' + people(st, st.can.guide, { act: 'guide' }), ''];
    return home(st, you);
  }
  const who = (st) => { const r = ROLES[st.roles[st.you]]; return `<button class="mine" data-do="role"><img src="${pic(st.roles[st.you])}" alt=""><span><b>${r.name}</b>${r.text}</span></button>`; };
  const waiting = (text) => `${text ? `<p class="lead2">${text}</p>` : ''}${people(S.st, S.st.players.map((_, i) => i).filter((i) => i !== S.st.you), {})}${who(S.st)}`;

  function home(st, you) {
    const c = st.can, here = st.on[you], t = TILES[here].treasure, pick = t && st.claimed[t] === null ? t : null;
    const tile = (id, art, label, on, cls = '') => `<button class="tile ${on ? '' : 'off'}" data-do="${id}" ${on ? '' : 'disabled'}><span class="art">${art}</span><b class="${cls}">${label}</b></button>`;
    const tiles = [
      tile('pick-move', `<img src="${pic(st.roles[you])}" alt="">`, 'Move', c.move),
      tile('pick-shore', `<img src="${pic('wall')}" alt="">`, 'Shore up', c.shore),
      tile('give', `<img src="pics/give.webp" alt="">`, 'Give', c.takers.length),
      c.claim || st.roles[you] !== 'navigator' ? tile('treasure', `<img src="${pic(c.claim || pick || KINDS.find((k) => st.claimed[k] === null) || 'stone')}" alt="">`, 'Claim', c.claim) : tile('guide', `<img src="pics/guide.webp" alt="">`, 'Guide', c.guide.length),
    ];
    return [`<div class="tiles">${tiles.join('')}</div>${who(st)}`, `${c.undo ? '<div class="row">' : ''}${back(st)}<button class="big" data-do="stop">End turn</button>${c.undo ? '</div>' : ''}`];
  }

  const back = (st) => (st.can.undo ? '<button class="big quiet" data-do="undo">Undo</button>' : '');
  const pile = (cls, n, title, act) => `<div class="piles"><h3>${title}</h3><button class="pile ${cls}" data-do="${act}" aria-label="${title}">${'<span></span>'.repeat(Math.min(4, n))}<em>${n}</em></button><p>${n} to go</p></div>`;
  // everybody's place and cards. o: { act, on: chosen seats }
  function people(st, list, o) {
    return `<div class="people">${list.map((i) => {
      const p = st.players[i], h = st.hands[i], tag = o.act ? 'button' : 'div', kinds = [...KINDS, 'lift', 'wall'].filter((k) => h.includes(k));
      return `<${tag} class="person" style="--p:${ROLES[st.roles[i]].trim || p.color}" ${o.act ? `data-${o.act}="${i}" aria-pressed="${!!(o.on && o.on.includes(i))}"` : ''}><img src="${pic(st.roles[i])}" alt=""><span><b>${esc(p.name)}</b> <small style="display:inline">${ROLES[st.roles[i]].name}</small></span><span class="where">${place(st.on[i], st.wet[i])}</span>${o.act === 'lift' ? '' : `<span class="cards">${kinds.map((k) => CARDS.mini(k, count(h, k))).join('') || '<small>No cards</small>'}</span>`}</${tag}>`;
    }).join('')}</div>`;
  }

  function giveScreen(st, hand) {
    const to = st.can.takers.includes(S.to) ? S.to : st.can.takers.length === 1 ? st.can.takers[0] : null;
    S.to = to;
    const kinds = KINDS.filter((k) => hand.includes(k));
    return [`${nav('Give')}${people(st, st.can.takers, { act: 'to', on: [to] })}<div class="pickcards">${kinds.map((k) => `<button data-give="${k}" ${to === null ? 'disabled' : ''}>${CARDS.html(k)}</button>`).join('')}</div>`, ''];
  }
  function discardScreen(st, hand) {
    const over = hand.length - LIMIT, kinds = [...new Set(hand)];
    return `<p class="lead2">You can hold ${LIMIT} cards. Discard ${over}${kinds.some((k) => k === 'lift' || k === 'wall') ? ', or play a special card' : ''}.</p><div class="pickcards">${kinds.map((k) => `<button data-discard="${k}">${CARDS.html(k)}</button>`).join('')}</div>`
      + (hand.includes('wall') && st.can.wall ? '<button class="big quiet" data-do="card-wall">Play Seawall</button>' : '') + (hand.includes('lift') ? '<button class="big quiet" data-do="card-lift">Play Airlift</button>' : '');
  }
  // the Airlift: who flies (all from one tile), then where to on the board
  function liftScreen(st) {
    S.who = S.who.filter((i) => st.at[i] === st.at[S.who[0]]);
    return [`${nav('Airlift')}<p class="lead2">Who is flying? They all leave from the same tile.</p>${people(st, st.players.map((_, i) => i), { act: 'lift', on: S.who })}`, `<button class="big" data-do="pick-lift" ${S.who.length ? '' : 'disabled'}>Choose where to</button>`];
  }

  const PLACING = {
    move: ['Move', 'Tap a glowing tile.'], shore: ['Shore up', 'Tap a glowing tile.'], guide: ['Guide', 'Tap a glowing tile.'], swim: ['Swim for it', 'Your tile sank. Tap a glowing tile.'],
    lift: ['Airlift', 'Tap a glowing tile.'], wall: ['Seawall', 'Tap any glowing tile.'],
  };
  const QUICK = ['move', 'shore', 'guide']; // done as soon as the tile is tapped
  function placing(st) {
    const p = st.pick, [title, how] = PLACING[p.kind], art = p.kind === 'shore' || p.kind === 'wall' ? 'wall' : p.kind === 'lift' ? 'lift' : st.roles[p.who[0]];
    const hint = p.most > 1 && p.n < p.most ? `${how} You can shore up 2.` : how;
    return [`<div class="box place"><div class="art"><img src="${pic(art)}" alt=""></div><h3>${p.kind === 'guide' ? `Guide ${nameOf(p.who[0])}` : title}</h3><p class="spot">${p.n ? p.tiles.map((t, i) => place(t, p.wet[i])).join(' and ') : hint}</p></div>`,
      `<div class="row">${p.kind === 'swim' ? '' : '<button class="big quiet" data-do="cancel">Cancel</button>'}${QUICK.includes(p.kind) && !p.n ? '' : `<button class="big" id="p-confirm" data-do="confirm" ${p.n ? '' : 'disabled'}>Confirm</button>`}</div>`];
  }

  function overScreen(st) {
    const why = { escape: 'All four treasures, and everybody home.', tide: 'The sea rose over the whole island.', pad: 'Cloudbreak Terrace sank.', treasure: st.over.kind ? `${TREASURES[st.over.kind].name} is lost to the sea.` : '', drown: st.over.seat !== undefined ? `${nameOf(st.over.seat)} had nowhere left to swim to.` : '' }[st.over.why];
    return `<div class="over"><h2>${st.over.win ? 'You made it!' : 'The island is lost'}</h2><p class="lead">${why}</p><div class="haul">${KINDS.map((k) => `<img class="${st.claimed[k] === null ? 'no' : ''}" src="${pic(k)}" alt="${TREASURES[k].name}">`).join('')}</div>${st.leader ? '<button class="big" data-do="again">Play again</button><button class="big quiet" data-do="lobby">Back to lobby</button>' : `<p class="lead">Waiting for ${esc(st.hostName || 'the host')}.</p>`}</div>`;
  }

  // ---- steering, when nobody can touch the board -----------------------------------------
  const touch = TOUCH.create({ el: $('touchpad'), piece: $('touch-art'), send });
  function drawTouch(st) {
    const p = st.pick;
    const art = p.kind === 'shore' || p.kind === 'wall' ? 'wall' : p.kind === 'lift' ? 'lift' : st.roles[p.who[0]];
    fill($('touch-head'), `<h3>${p.kind === 'guide' ? `Guide ${nameOf(p.who[0])}` : PLACING[p.kind][0]}</h3>${p.n ? `<p class="lead2" style="margin:0">${p.tiles.map((t, i) => place(t, p.wet[i])).join(' and ')}</p>` : ''}`);
    fill($('touch-art'), `<span class="art"><img src="${pic(art)}" alt=""></span>`);
    const done = p.most > 1 && p.n ? '<button class="big" data-do="confirm">Shore up</button>' : '';
    fill($('touch-foot'), `<div class="row">${p.kind === 'swim' ? '' : '<button class="big quiet" data-do="cancel">Cancel</button>'}<button class="big ${done ? 'quiet' : ''}" data-do="place">${p.most > 1 ? (p.n ? 'Choose another' : 'Choose') : 'Place'}</button>${done}</div>`);
  }

  // ---- presses ------------------------------------------------------------------------------
  // (one press, one message: the same one again waits until the game has answered)
  function tell(m) { const k = JSON.stringify(m); if (S.sent === k) return; S.sent = k; setTimeout(() => { if (S.sent === k) S.sent = ''; }, 1500); buzz(15); send(m); }
  function go(sheet) { S.sheet = sheet; render(); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, st = S.st;
    if (d.level !== undefined) { send({ t: 'level', n: +d.level }); return; }
    if (d.role !== undefined) { buzz(15); send({ t: 'role', role: d.role || null }); return; }
    if (d.isle !== undefined) { send({ t: 'isle', n: +d.isle }); $('isles').classList.add('hidden'); return; }
    if (b.id === 'wait-isle' || b.id === 'isles-close') { $('isles').classList.toggle('hidden', b.id !== 'wait-isle'); return; }
    if (d.claim !== undefined) { send({ t: 'claim', seat: +d.claim }); return; }
    if (d.to !== undefined) { S.to = +d.to; render(); return; }
    if (d.give) { tell({ t: 'give', to: S.to, kind: d.give }); S.sheet = null; return; }
    if (d.discard) { tell({ t: 'discard', kind: d.discard }); return; }
    if (d.guide !== undefined) { S.sheet = null; tell({ t: 'pick', kind: 'guide', who: [+d.guide] }); return; }
    if (d.lift !== undefined) {
      const i = +d.lift;
      S.who = S.who.includes(i) ? S.who.filter((x) => x !== i) : (S.who.length && st.at[S.who[0]] === st.at[i] ? S.who : []).concat(i);
      render(); return;
    }
    switch (d.do) {
      case 'home': go(null); return;
      case 'role': case 'give': case 'guide': go(d.do); return;
      case 'card-wall': go('card-wall'); return;
      case 'card-lift': S.who = [st.you]; go('card-lift'); return;
      case 'pick-lift': S.sheet = null; tell({ t: 'pick', kind: 'lift', who: S.who }); return;
      case 'pick-wall': S.sheet = null; tell({ t: 'pick', kind: 'wall' }); return;
      case 'pick-move': tell({ t: 'pick', kind: 'move' }); return;
      case 'pick-shore': tell({ t: 'pick', kind: 'shore' }); return;
      case 'place': if (st.pick) tell({ t: 'place', piece: st.pick.kind, step: st.pick.step, n: st.pick.n }); return;
      case 'cancel': case 'confirm': case 'treasure': case 'stop': case 'draw': case 'flood': case 'escape': case 'undo': case 'again': case 'lobby': tell({ t: d.do }); return;
      default:
    }
  });

  // ---- joining, names, how to play -------------------------------------------------------------
  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('name').value.trim();
    if (!n) return;
    PHONE.setName(n);
    S.joined = true;
    connect();
  });
  $('rename-form').addEventListener('submit', (e) => { e.preventDefault(); const n = $('rename').value.trim(); if (n) { PHONE.setName(n); send({ t: 'name', name: n }); $('rename').blur(); } });
  $('wait-start').addEventListener('click', () => send({ t: 'start' }));
  $('ask-none').addEventListener('click', () => { S.watching = true; render(); });
  $('msg-retry').addEventListener('click', () => { S.rejected = false; S.joined = true; connect(); });
  // the same rules as on the big screen (index.html)
  let rules = null;
  $('help').addEventListener('click', async () => {
    const open = $('book').classList.contains('hidden');
    if (open && !rules) {
      try {
        const doc = new DOMParser().parseFromString(await (await fetch('../index.html')).text(), 'text/html');
        rules = doc.getElementById('rules').innerHTML;
      } catch (err) { return; }
      $('book').innerHTML = `<div><h2>How to play</h2>${rules}</div>`;
      $('book').querySelector('#rules-roles').innerHTML = Object.values(ROLES).map((r) => `<li><b>${r.name}:</b> ${r.text}</li>`).join('');
    }
    $('book').classList.toggle('hidden', !open);
    $('help').textContent = open ? '✕' : '?';
    $('help').setAttribute('aria-expanded', String(open));
  });
  $('name').value = PHONE.name();
  document.body.classList.add('in-lobby');
  if (PHONE.name() || PHONE.app) { S.joined = true; connect(); }
})();
