// Harris Party Pack — the home screen. Tapping a game on the shelf only picks it:
// the big panel changes to that game, and its "Play <game> now" button opens the
// lobby. (With a TV remote, OK on a box jumps to that button.) Phones join in
// the game's lobby, with that game's own QR code.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const GAMES = window.PACK_GAMES || [];
  PACK.isHome = true;

  let picked = 0;
  try { picked = Math.max(0, GAMES.findIndex((g) => g.id === localStorage.getItem('hpp-last'))); } catch (e) { /* none */ }

  // ---- the shelf -------------------------------------------------------------------
  const boxes = $('boxes');
  GAMES.forEach((g, i) => {
    const b = document.createElement('button');
    b.className = 'box';
    b.style.background = g.box.bg;
    b.setAttribute('aria-label', `${g.title}: ${g.kind}`);
    const img = document.createElement('img');
    img.src = g.cover;
    img.alt = '';
    b.append(img);
    b.addEventListener('focus', () => pick(i));
    b.addEventListener('click', () => { pick(i); $('play').focus(); });
    boxes.appendChild(b);
  });
  // room for what's next

  function pick(i) {
    picked = i;
    const g = GAMES[i];
    if (!g) return;
    Array.from(boxes.children).forEach((b, k) => b.classList.toggle('on', k === i));
    $('f-cover').src = g.cover;
    $('f-box').style.background = g.box.bg;
    $('f-box').style.setProperty('--edge', g.box.edge);
    $('f-title').textContent = g.title;
    $('f-title').style.fontFamily = g.box.font;
    $('f-title').style.color = g.box.ink;
    $('f-kind').textContent = g.kind;
    const [lo, hi] = g.players;
    $('f-facts').textContent = `${lo === hi ? lo : `${lo} to ${hi}`} players, about ${g.minutes} minutes, phones as controllers`;
    $('f-about').textContent = g.about;
    $('play').textContent = `Play ${g.title} now`;
    try { localStorage.setItem('hpp-last', g.id); } catch (e) { /* private mode */ }
  }

  function play() {
    const g = GAMES[picked];
    if (g) location.href = `games/${g.id}/`;
  }

  $('play').addEventListener('click', play);
  PACK.bar(document.body); // Settings, in the same place as in every game's lobby
  pick(picked);
  $('play').focus();

  // ---- phones: they wait on the pack's own phone page (/pad/), where the first one is
  // the TV remote, until a game's lobby sends them on to its page
  const enc = new TextEncoder();
  function connect() {
    // two big screens would keep taking the phones from each other: the one in view has them
    if (document.visibilityState !== 'visible') { setTimeout(connect, 2000); return; }
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=game`);
    ws.binaryType = 'arraybuffer';
    TVREMOTE.on(ws);
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t !== 'join' || m.slot === 'home') return;
      const body = enc.encode(JSON.stringify({ t: 'reject', why: 'game', go: '/pad/' }));
      const out = new Uint8Array(body.length + 1);
      out[0] = m.pad;
      out.set(body, 1);
      ws.send(out);
    };
    ws.onclose = () => setTimeout(connect, 2000);
  }
  if (location.protocol.startsWith('http')) connect();
})();
