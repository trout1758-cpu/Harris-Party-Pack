// Harris Party Pack — makes the front of every game box (web/games/<id>/cover.webp).
// Each picture is staged on the game's own page with its own drawing code and models, so a box
// shows the game as it really looks (tools/covers/<id>.js); the title is part of the picture.
// Run it again after a game's looks change:  node tools/covers/shoot.js [only these]   (needs Playwright)
//
// A picture is 900 x 1200 with square corners: the home screen rounds them, and lays the thin
// Harris Party Pack strip over the top 84 px, so nothing that matters goes up there.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const WEB = path.join(__dirname, '../../web');
const W = 900, H = 1200; // taken at twice this and scaled down
const only = process.argv.slice(2);

// what every cover has to hand on its page
const KIT = () => {
  // (nobody to talk to here)
  window.WebSocket = class extends EventTarget { send() {} close() {} };
  window.COVER = {
    // stop the game's own loops and clear the page: a canvas over all of it, at full sharpness
    clear() {
      window.requestAnimationFrame = () => 0;
      document.body.innerHTML = '';
      document.body.style.cssText = 'margin:0;background:#000';
      document.body.className = '';
      return this.canvas();
    },
    canvas(css = '') {
      const c = document.createElement('canvas');
      c.width = innerWidth * 2; c.height = innerHeight * 2;
      c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;${css}`;
      document.body.appendChild(c);
      return c;
    },
    layer(css, html = '') {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;inset:0;${css}`;
      d.innerHTML = html;
      document.body.appendChild(d);
      return d;
    },
    // one line of a title. o: { y, size, font, fill, ink, stroke, deep, deepColor, turn, wide, glow }
    line(text, o) {
      const d = document.createElement('div'), put = (color, stroke, dy) => {
        const s = document.createElement('div');
        s.textContent = text;
        s.style.cssText = `position:absolute;left:0;right:0;top:${dy}px;text-align:center;white-space:pre;color:${color};-webkit-text-stroke:${stroke}px ${color === 'transparent' ? 'transparent' : o.ink};paint-order:stroke fill;`;
        d.appendChild(s);
        return s;
      };
      d.style.cssText = `position:absolute;left:0;right:0;top:${o.y}px;font:${o.weight || 400} ${o.size}px/1 ${o.font};letter-spacing:${o.space || 0}em;transform:rotate(${o.turn || 0}deg) skewX(${o.skew || 0}deg);filter:drop-shadow(0 14px 18px rgba(0,0,0,.55))`;
      // the block it stands on, then the outline, then the face
      for (let i = o.deep || 0; i > 0; i -= 2) { const s = put(o.deepColor || o.ink, o.stroke, i); s.style.webkitTextStroke = `${o.stroke}px ${o.deepColor || o.ink}`; }
      put(o.ink, o.stroke, 0);
      const face = put('#fff', 0, 0);
      face.style.webkitTextStroke = '0';
      face.style.background = o.fill; face.style.webkitBackgroundClip = 'text'; face.style.color = 'transparent';
      document.body.appendChild(d);
      return d;
    },
  };
};

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml' };
(async () => {
  const srv = http.createServer((q, r) => {
    let f = path.join(WEB, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
    if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  const b = await chromium.launch(), shrink = await b.newPage();
  const ids = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && f !== 'shoot.js').map((f) => f.slice(0, -3));
  for (const id of ids) {
    if (only.length && !only.includes(id)) continue;
    const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => { if (!staged) console.error(id, e.stack); }); // (a game's own loop may trip once its page is cleared)
    let staged = false;
    await page.addInitScript(KIT);
    await page.goto(`http://127.0.0.1:${srv.address().port}/games/${id}/?fine`);
    await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load().catch(() => 0))));
    try { staged = true; await require(`./${id}.js`)(page); } catch (e) { console.error(id, e.message); process.exitCode = 1; await page.close(); continue; }
    const png = await page.screenshot();
    await page.close();
    const url = await shrink.evaluate(async ([src, w, h]) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/webp', 0.88);
    }, [`data:image/png;base64,${png.toString('base64')}`, W, H]);
    const out = path.join(WEB, 'games', id, 'cover.webp');
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(id, Math.round(fs.statSync(out).size / 1024), 'KB');
  }
  await b.close(); srv.close();
})();
