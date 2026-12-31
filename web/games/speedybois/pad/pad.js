// Speedy Bois — a player's phone. Between races it's the closet where your runner is made
// (kept on this phone, so it's yours in every game); in a race it's the controller, always
// laid out sideways even when the phone's rotation is locked.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const KEY = 'sb-look2';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { ws: null, joined: false, rejected: false, lastMsg: 0, st: null, me: {}, look: saved(), tab: 'mask', phase: '' };
  function saved() { try { const v = JSON.parse(PHONE.store.get(KEY)); return v ? LOOK.clean(v) : null; } catch (e) { return null; } }

  // ---- connection ---------------------------------------------------------------------------------
  function connect() {
    if (S.rejected || !S.joined) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?${PHONE.query('speedybois')}`);
    ws.binaryType = 'arraybuffer';
    S.ws = ws;
    ws.onopen = () => { S.lastMsg = performance.now(); if (S.look) send({ t: 'look', look: S.look }); sendPad(); };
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
      if (S.joined && !S.rejected) $('offline').classList.remove('hidden');
      setTimeout(connect, 1000);
    };
  }
  const send = (obj) => { if (S.ws && S.ws.readyState === 1) S.ws.send(enc.encode(JSON.stringify(obj))); };

  function onMessage(m) {
    if (m.t === 'hb') return;
    if (m.t === 'state') { take(m); return; }
    if (m.t === 'me') { S.me = m; drawPad(); return; }
    if (m.t === 'buzz') { buzz(m.ms); return; }
    if (PHONE.follow(m)) { S.rejected = true; return; }
    if (m.t === 'reject') {
      S.rejected = true;
      const [title, text] = m.why === 'removed' ? PHONE.REMOVED : m.why === 'full' ? ['The race is full', 'All 6 spots are taken.'] : ['Can’t join', 'The game didn’t let this phone in.'];
      $('note-title').textContent = title;
      $('note-text').textContent = text;
      $('note-retry').textContent = m.why === 'removed' ? 'Join again' : 'Try again';
      $('note-msg').classList.remove('hidden');
      if (S.ws) S.ws.close();
    }
  }
  const buzz = (ms) => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* not yet */ } };

  function take(st) {
    S.st = st;
    if (!S.look) { S.look = LOOK.clean(st.look); keep(); }
    document.documentElement.style.setProperty('--me', st.color);
    const phase = st.phase === 'over' ? 'after' : st.run ? 'pad' : 'maker';
    if (phase !== S.phase) {
      S.phase = phase;
      for (const id of ['join', 'maker', 'pad', 'after']) $(id).classList.toggle('hidden', id !== phase);
      letGoAll();
      if (phase === 'pad') { S.me = {}; if (window.PartyPad && PartyPad.landscape) PartyPad.landscape(); headOn($('pad-face'), S.look, 92); lay(); }
      if (phase === 'maker') { tabs(); drawer(); }
    }
    if (phase === 'maker') drawMaker();
    if (phase === 'pad') { $('pad-name').textContent = st.name; if (st.phase === 'board') S.me = {}; drawPad(); }
    if (phase === 'after') drawAfter();
  }

  // ---- the closet --------------------------------------------------------------------------------------
  const TABS = {
    mask: ['Mask', ['mask', 'maskC', 'crest', 'eyes', 'eyeC']], face: ['Face', ['jaw', 'mouth', 'skin']], hair: ['Hair', ['hair', 'hairC']], hat: ['Hat', ['hat', 'hatC']],
    suit: ['Suit', ['suit', 'suitC', 'suitC2', 'legs', 'gloves', 'shoes', 'build']], emblem: ['Emblem', ['emblem', 'num', 'emblemC', 'belt']], back: ['Cape', ['back', 'backC']], more: ['Moves', ['trail', 'dance']],
  };
  const TITLES = { mask: 'Mask', maskC: 'Color', crest: 'Ears and horns', eyes: 'Eyes', eyeC: 'Eye color', jaw: 'Jaw', mouth: 'Mouth', skin: 'Skin', hair: 'Hair', hairC: 'Color', hat: 'Hat', hatC: 'Color', suit: 'Suit', suitC: 'Color', suitC2: 'Second color', legs: 'Legs', gloves: 'Gloves and boots', shoes: 'Shoes', build: 'Build', emblem: 'Emblem', num: 'Number', emblemC: 'Emblem and belt color', belt: 'Belt', back: 'Cape and gear', backC: 'Color', trail: 'Speed trail', dance: 'Victory move' };
  function keep() { PHONE.store.set(KEY, JSON.stringify(S.look)); }
  let sayAt = 0;
  function changeLook(part, v) {
    S.look = LOOK.clean({ ...S.look, [part]: v });
    if (part === 'dance' || part === 'trail') S.show = performance.now();
    keep();
    clearTimeout(sayAt);
    sayAt = setTimeout(() => send({ t: 'look', look: S.look }), 60);
    buzz(8);
  }
  function tabs() {
    const list = Object.entries(TABS).map(([k, v]) => [k, v[0]]);
    if (S.st.host && S.st.phase === 'lobby') list.push(['race', 'Race']);
    if (!list.some((t) => t[0] === S.tab)) S.tab = 'mask';
    const html = list.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === S.tab}">${n}</button>`).join('');
    if (html !== tabs.was) { tabs.was = html; $('tabs').innerHTML = html; }
  }
  function drawer() {
    const top = drawer.tab === S.tab ? $('drawer').scrollTop : 0;
    drawer.tab = S.tab;
    if (S.tab === 'race') { drawRace(); return; }
    const l = S.look;
    $('drawer').innerHTML = TABS[S.tab][1].filter((k) => k !== 'num' || l.emblem === 'number').map((k) => {
      if (k === 'num') return `<section><h3>Number</h3><div class="num"><input id="num" inputmode="numeric" maxlength="2" value="${l.num}" aria-label="Number"></div></section>`;
      if (LOOK.TINTS[k] !== undefined) return `<section><h3>${TITLES[k]}</h3><div class="dots">${LOOK.COLORS.map((c, i) => `<button class="dot" data-part="${k}" data-v="${i}" style="--c:${c}" aria-pressed="${l[k] === i}" aria-label="Color ${i + 1}"></button>`).join('')}</div></section>`;
      return `<section><h3>${TITLES[k]}</h3><div class="picks">${LOOK.PARTS[k].map((v) => `<button class="pick" data-part="${k}" data-v="${v}" aria-pressed="${l[k] === v}" aria-label="${v}"><canvas width="136" height="136"></canvas></button>`).join('')}</div></section>`;
    }).join('');
    for (const b of $('drawer').querySelectorAll('.pick')) thumb(b.firstChild, b.dataset.part, b.dataset.v);
    $('drawer').scrollTop = top;
  }
  function thumb(cv, part, v) {
    const g = cv.getContext('2d'), l = { ...S.look, [part]: v };
    if (part === 'shoes') { g.save(); g.translate(58, 122); g.scale(3.4, 3.4); LOOK.draw(g, { ...l, back: 'none' }, 'stand', { t: 0.2 }); g.restore(); return; }
    g.save();
    if (part === 'trail') { trailPic(g, v); g.restore(); return; }
    if (['mask', 'eyes', 'mouth', 'jaw', 'crest', 'hair', 'hat'].includes(part)) {
      if (part === 'hair' || part === 'crest') l.hat = 'none'; // a hat would hide what's being picked
      if (part === 'mouth' && (l.mask === 'full' || l.mask === 'ninja')) l.mask = 'domino';
      if (part === 'eyes' && (l.mask === 'visor' || l.mask === 'goggles')) l.mask = 'domino';
      if (part === 'jaw') l.mask = l.mask === 'full' ? 'full' : 'domino';
      const s = part === 'eyes' || part === 'mouth' ? 2 : part === 'hat' || part === 'crest' ? 1.35 : 1.6;
      g.translate(66, part === 'hat' || part === 'crest' ? 88 : part === 'eyes' || part === 'mouth' ? 68 : 76); g.scale(s, s);
      LOOK.head(g, l, { t: 0.1, rim: '#ffffff60', thin: 0.5 });
    } else {
      const top = part === 'suit' || part === 'emblem' || part === 'belt', s = part === 'emblem' ? 3 : top ? 2 : part === 'back' ? 0.95 : v === 'flip' ? 0.8 : v === 'fist' ? 0.92 : 1.05;
      g.translate(part === 'back' ? 92 : 64, part === 'emblem' ? 284 : top ? 206 : 128); g.scale(s, s);
      if (top) { l.back = 'none'; }
      LOOK.draw(g, l, part === 'dance' ? 'dance:' + v : top ? 'dance:fist' : part === 'back' ? 'run' : 'stand', { t: part === 'dance' ? 0.33 : top ? 0.66 : 0.2, run: 1.1, v: part === 'back' ? 0.8 : 0, rim: '#ffffff60', thin: 0.5 });
    }
    g.restore();
  }
  function trailPic(g, v) {
    if (v === 'streaks' || v === 'ribbon') {
      const q = g.createLinearGradient(120, 0, 10, 0); q.addColorStop(0, v === 'ribbon' ? '#e8506a' : '#d8f6ff'); q.addColorStop(1, '#ffffff00'); g.strokeStyle = q; g.lineCap = 'round';
      if (v === 'ribbon') { g.lineWidth = 20; g.beginPath(); g.moveTo(118, 58); g.bezierCurveTo(86, 30, 60, 106, 14, 74); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); } else for (let i = 0; i < 6; i++) { g.lineWidth = 4 + (i % 3) * 3; g.beginPath(); g.moveTo(120, 22 + i * 18); g.lineTo(22 + ((i * 37) % 40), 22 + i * 18); g.stroke(); }
      return;
    }
    const c = { smoke: '#b9bccb', fire: '#ff8a2b', lightning: '#8fe9ff', shadow: '#12101f', stars: '#ffd84d', cash: '#6fbf76', cards: '#f8f3e6', feathers: '#1d1f30' }[v];
    for (const [x, y, r] of [[36, 90, 0.6], [68, 56, 1], [100, 94, 0.75]]) {
      g.save(); g.translate(x, y); g.scale(r * 26, r * 26); g.fillStyle = c; g.strokeStyle = LOOK.INK; g.lineWidth = 0.14; g.lineJoin = 'round'; g.beginPath();
      if (v === 'stars') for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? 0.45 : 1; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
      else if (v === 'feathers') g.ellipse(0, 0, 1.2, 0.35, -0.7, 0, 7);
      else if (v === 'cash') g.roundRect(-1, -0.5, 2, 1, 0.1);
      else if (v === 'cards') g.roundRect(-0.6, -0.85, 1.2, 1.7, 0.15);
      else if (v === 'fire') { g.moveTo(0, -1.2); g.bezierCurveTo(1.3, 0, 0.8, 1, 0, 1); g.bezierCurveTo(-0.9, 1, -1, 0.1, -0.4, -0.3); }
      else if (v === 'lightning') for (const [a, b] of [[0.3, -1.1], [-0.6, 0.2], [0, 0.2], [-0.3, 1.1], [0.6, -0.25], [0, -0.25]]) g.lineTo(a, b);
      else if (v === 'shadow') { g.restore(); g.save(); g.translate(x, y + r * 34); g.scale(r * 0.72, r * 0.72); LOOK.draw(g, S.look, 'run', { run: 1.1, v: 1, flat: c }); g.restore(); continue; }
      else { g.arc(-0.35, 0.15, 0.55, 0, 7); g.arc(0.35, 0.05, 0.65, 0, 7); g.fill(); g.restore(); continue; }
      g.closePath(); g.fill(); g.stroke();
      if (v === 'cards') { g.fillStyle = '#cf2430'; g.beginPath(); g.moveTo(0, -0.4); g.lineTo(0.3, 0); g.lineTo(0, 0.4); g.lineTo(-0.3, 0); g.fill(); }
      g.restore();
    }
  }
  function drawRace() {
    const o = S.st.opt, cpus = Math.min(o.cpus, S.st.max);
    const words = (k, list, v) => `<div class="words" role="radiogroup">${list.map(([id, n]) => `<button role="radio" data-opt="${k}" data-v="${id}" aria-checked="${id === v}">${esc(n)}</button>`).join('')}</div>`;
    const step = (k, n, v, a, b) => `<div class="step">${n}<div><button data-step="${k}" data-v="${v - 1}" ${v <= a ? 'disabled' : ''} aria-label="Fewer">−</button><span>${v}</span><button data-step="${k}" data-v="${v + 1}" ${v >= b ? 'disabled' : ''} aria-label="More">+</button></div></div>`;
    $('drawer').innerHTML = `<section><h3>Track</h3>${words('track', [['any', 'Surprise me'], ...Object.entries(S.st.tracks)], o.track)}</section><section>${step('wins', 'Wins', o.wins, 1, 9)}</section><section>${step('cpus', 'CPU runners', cpus, 0, Math.min(5, S.st.max))}</section><section><div class="words"><button data-items aria-pressed="${o.items}">Items ${o.items ? 'on' : 'off'}</button></div></section>`;
  }
  function drawMaker() {
    const st = S.st;
    tabs();
    if (S.tab === 'race') drawRace();
    const name = esc(st.name) + (st.host ? ' ' + PHONE.CROWN : '');
    if ($('my-name').dataset.was !== name) { $('my-name').dataset.was = name; $('my-name').innerHTML = name; }
    const lobby = st.phase === 'lobby';
    $('start').classList.toggle('hidden', !(st.host && lobby));
    $('start').disabled = st.online < st.min;
    $('wait-text').textContent = !lobby ? 'You’re in from the next round.' : st.host ? (st.online < st.min ? 'Add a CPU runner under Race, or wait for a friend.' : '') : PHONE.waitText({ host: false, hostName: st.hostName });
  }
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; tabs(); drawer(); });
  $('drawer').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.part) {
      const k = b.dataset.part, tint = LOOK.TINTS[k] !== undefined;
      changeLook(k, tint ? +b.dataset.v : b.dataset.v);
      if (k === 'emblem') { drawer(); return; }
      for (const q of b.parentElement.children) q.setAttribute('aria-pressed', String(q === b));
      // a new color shows on every picture in the drawer
      for (const q of $('drawer').querySelectorAll('.pick')) { q.firstChild.width = 136; thumb(q.firstChild, q.dataset.part, q.dataset.v); }
    } else if (b.dataset.opt) send({ t: 'opt', [b.dataset.opt]: b.dataset.v });
    else if (b.dataset.step) send({ t: 'opt', [b.dataset.step]: +b.dataset.v });
    else if (b.dataset.items !== undefined) send({ t: 'opt', items: !S.st.opt.items });
  });
  $('drawer').addEventListener('input', (e) => { if (e.target.id !== 'num') return; e.target.value = e.target.value.replace(/\D/g, ''); if (e.target.value) changeLook('num', +e.target.value); });
  $('dice').addEventListener('click', () => { S.look = LOOK.random(); changeLook('num', S.look.num); drawer(); });
  $('start').addEventListener('click', () => send({ t: 'start' }));
  $('my-name').addEventListener('click', () => { $('my-name').classList.add('hidden'); $('rename-form').classList.remove('hidden'); $('rename').value = S.st.name; $('rename').focus(); });
  $('rename-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('rename').value.trim();
    if (n) { PHONE.setName(n); send({ t: 'name', name: n }); }
    $('rename').blur(); $('rename-form').classList.add('hidden'); $('my-name').classList.remove('hidden');
  });

  function headOn(cv, look, px) { cv.width = cv.height = px; const g = cv.getContext('2d'); g.fillStyle = '#2f86d2'; g.fillRect(0, 0, px, px); LOOK.bust(g, look, px); }

  // your runner, big, trying it all on
  function animate(now) {
    requestAnimationFrame(animate);
    if (S.phase !== 'maker' || !S.look) return;
    const cv = $('me'), r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'), t = now / 1000, s = Math.min(h / 138, w / 120);
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * 0.95);
    g.fillStyle = '#0b0c1660'; g.beginPath(); g.ellipse(0, 0, s * 34, s * 5, 0, 0, 7); g.fill();
    g.scale(s, s);
    const dance = S.tab === 'more' || now - (S.show || -9e9) < 1800, run = S.tab === 'back';
    LOOK.draw(g, S.look, dance ? 'dance:' + S.look.dance : run ? 'run' : 'stand', { t, run: t * 11, v: run ? 0.8 : 0.1, rim: '#fff4dc', thin: 0.42 });
    g.restore();
  }
  requestAnimationFrame(animate);

  // ---- the controller ------------------------------------------------------------------------------------------
  // The touches are read here rather than by the buttons, so a thumb can roll from one to the next.
  const pad = { x: 0, held: { jump: false, slide: false, hook: false, item: false }, n: { jump: 0, hook: 0, item: 0 } };
  const fingers = new Map(); // finger -> { stick: { x, y } } or { key }
  const RIM = 58;
  let W = 0, H = 0, turned = false, sentAt = 0, stickDirty = false;
  function lay() {
    turned = innerHeight > innerWidth;
    W = turned ? innerHeight : innerWidth; H = turned ? innerWidth : innerHeight;
    $('turn').classList.toggle('turned', turned);
    // the TV remote's tab sits on the phone's right edge: keep the buttons clear of it
    document.documentElement.style.setProperty('--rm', REMOTE.mine ? '30px' : '0px');
    const k = $('keys');
    k.style.paddingRight = REMOTE.mine && !turned ? '30px' : '0';
    k.style.paddingTop = REMOTE.mine && turned ? '30px' : '0';
  }
  const local = (e) => (turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
  function keyAt(p) {
    // the whole right side answers, gaps included
    const el = $('keys'), x = (p.x - el.offsetLeft) / el.offsetWidth, y = p.y / H;
    const item = el.querySelector('.item'), right = x * el.offsetWidth > item.offsetLeft - el.offsetLeft + item.offsetWidth + 2 || false;
    const low = y * H > item.offsetTop + item.offsetHeight + 2;
    return low ? (right ? 'jump' : 'slide') : right ? 'hook' : 'item';
  }
  function press(k, on) {
    if (pad.held[k] === on) return;
    pad.held[k] = on;
    $('keys').querySelector(`[data-k=${k}]`).classList.toggle('down', on);
    if (on) { if (k in pad.n) pad.n[k] = (pad.n[k] + 1) & 255; buzz(9); }
    sendPad();
  }
  const isHeld = (k) => [...fingers.values()].some((f) => f.key === k);
  function drawStick(f) {
    const ring = $('ring'), knob = $('knob');
    if (f) { ring.style.left = f.x + 'px'; ring.style.top = f.y + 'px'; knob.style.transform = `translate(${f.dx}px, ${f.dy}px)`; } else { ring.style.left = ''; ring.style.top = ''; knob.style.transform = ''; }
  }
  function down(e) {
    e.preventDefault();
    full();
    const p = local(e), side = $('stick-side').offsetWidth;
    if (p.x < side) {
      if ([...fingers.values()].some((f) => f.stick)) return;
      fingers.set(e.pointerId, { stick: { x: p.x, y: p.y, dx: 0, dy: 0 } });
      drawStick(fingers.get(e.pointerId).stick);
    } else { const k = keyAt(p); fingers.set(e.pointerId, { key: k }); press(k, true); }
    try { $('pad').setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
  }
  function move(e) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    const p = local(e);
    if (f.stick) {
      const s = f.stick;
      let dx = p.x - s.x, dy = p.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > RIM) { s.x += dx * (1 - RIM / d); s.y += dy * (1 - RIM / d); dx *= RIM / d; dy *= RIM / d; } // it follows a thumb that goes too far
      s.dx = dx; s.dy = dy;
      drawStick(s);
      const x = Math.abs(dx) < 9 ? 0 : SB.clamp(dx / (RIM * 0.62), -1, 1);
      if (x !== pad.x) { pad.x = x; stickDirty = true; }
    } else if (p.x > $('stick-side').offsetWidth) {
      const k = keyAt(p);
      if (k !== f.key) { const old = f.key; f.key = k; if (!isHeld(old)) press(old, false); press(k, true); }
    }
  }
  function up(e) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (f.stick) { pad.x = 0; drawStick(null); sendPad(); } else if (!isHeld(f.key)) press(f.key, false);
  }
  function letGoAll() { fingers.clear(); pad.x = 0; for (const k in pad.held) press(k, false); drawStick(null); sendPad(); }
  $('pad').addEventListener('pointerdown', down);
  $('pad').addEventListener('pointermove', move);
  for (const ev of ['pointerup', 'pointercancel']) $('pad').addEventListener(ev, up);
  for (const ev of ['touchstart', 'touchmove']) $('pad').addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  addEventListener('resize', () => { lay(); if (S.phase === 'pad') letGoAll(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGoAll(); });
  REMOTE.onchange = lay;

  // 'S', the stick, what's held, and how many times each has been pressed: a tap can't get lost
  function sendPad() {
    stickDirty = false;
    if (!S.ws || S.ws.readyState !== 1) return;
    const h = pad.held;
    S.ws.send(new Uint8Array([0x53, Math.round(127 + pad.x * 127), (h.jump ? 1 : 0) | (h.slide ? 2 : 0) | (h.hook ? 4 : 0), pad.n.jump, pad.n.hook, pad.n.item]));
    sentAt = performance.now();
  }
  setInterval(() => { if (stickDirty) sendPad(); }, 16);
  setInterval(() => {
    if (!S.ws || S.ws.readyState !== 1) return;
    if (performance.now() - sentAt > (S.phase === 'pad' ? 120 : 900)) sendPad();
    if (performance.now() - S.lastMsg > 4500) S.ws.close();
  }, 100);

  let itemWas = '';
  function drawPad() {
    const m = S.me, key = (m.item || '') + (m.left || '');
    $('out').classList.toggle('hidden', !m.out);
    if (key === itemWas) return;
    itemWas = key;
    const box = $('keys').querySelector('.item'), cv = $('pad-item'), px = 208;
    box.classList.toggle('full', !!m.item);
    box.lastElementChild.textContent = !m.item ? 'Item' : m.armed ? 'Boom!' : m.left ? `${SB.ITEMS[m.item].name} ×${m.left}` : SB.ITEMS[m.item].name;
    if (!m.item) return;
    cv.width = cv.height = px;
    const g = cv.getContext('2d');
    g.lineJoin = g.lineCap = 'round'; g.translate(px / 2, px / 2); g.scale(px / 1.35, px / 1.35);
    SB.ITEM_ART[m.item](g, 0);
  }
  let tried = false;
  function full() {
    if (tried || window.PartyPad) return;
    tried = true;
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  }

  // ---- afterwards ------------------------------------------------------------------------------------------------
  function drawAfter() {
    const st = S.st, first = st.board[0];
    $('a-title').textContent = st.champ ? 'You win!' : `${first ? first.name : ''} wins!`;
    $('a-list').innerHTML = st.board.map((p) => `<li class="${p.me ? 'me' : ''}"><canvas></canvas><span>${esc(p.name)}</span><b>${p.pts}</b></li>`).join('');
    st.board.forEach((p, i) => headOn($('a-list').children[i].firstChild, p.look, 88));
    $('a-host').classList.toggle('hidden', !st.host);
    $('a-wait').textContent = st.host ? '' : PHONE.waitText({ host: false, hostName: st.hostName });
  }
  $('again').addEventListener('click', () => send({ t: 'again' }));
  $('lobby').addEventListener('click', () => send({ t: 'lobby' }));

  // ---- joining ----------------------------------------------------------------------------------------------------
  function go() { S.joined = true; S.rejected = false; connect(); }
  $('name').value = PHONE.name();
  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('name').value.trim();
    if (!n) return;
    PHONE.setName(n);
    $('name').blur();
    go();
  });
  $('note-retry').addEventListener('click', () => { $('note-msg').classList.add('hidden'); S.phase = ''; go(); });
  lay();
  if (PHONE.name()) go();
  window.SB_PAD = S;
})();
