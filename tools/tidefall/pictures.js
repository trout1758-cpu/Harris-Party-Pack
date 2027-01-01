// Forgotten Island — makes the pictures on the cards and the phones' buttons (web/games/tidefall/pad/pics/):
// the board's own models (js/view/figures.js) on a clear background, nothing round them.
// Run it again after changing a model:  node tools/tidefall/pictures.js [only these]   (needs Playwright)
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const GAMES = path.join(__dirname, '../../web/games'), OUT = path.join(GAMES, 'tidefall/pad/pics');
const only = process.argv.slice(2);
const PAGE = `<!DOCTYPE html><style>body{margin:0;background:none}</style><canvas id="c" width="420" height="420"></canvas><script src="/tidefall/js/tiles.js"></script><script src="/tidefall/js/isles.js"></script><script src="/tidefall/js/rules.js"></script><script type="module">
import * as THREE from '/settlers/js/vendor/three.module.min.js';
import * as F from '/tidefall/js/view/figures.js';
const R = window.RULES, SHOTS = { lift: [F.helicopter, 38, 14], wall: [F.seawall, -24, 16], tide: [F.wave, -14, 8], give: [F.fan, -10, 8], guide: [F.compass, -18, 6] };
for (const k of R.KINDS) SHOTS[k] = [() => F.treasure(k), k === 'torch' ? -12 : -22, 9];
for (const [k, r] of Object.entries(R.ROLES)) SHOTS[k] = [() => F.pawn(r.color), -18, 14];
window.names = Object.keys(SHOTS);
const gl = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), alpha: true, antialias: true, preserveDrawingBuffer: true });
gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15; gl.shadowMap.enabled = true;
window.shoot = async (name) => {
  const [make, turn, down] = SHOTS[name], scene = new THREE.Scene(), o = make();
  await new Promise((ok) => setTimeout(ok)); // (its treasures step in)
  scene.add(o, new THREE.HemisphereLight('#e8f4ff', '#a08c6c', 1.5));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.6); sun.position.set(-2, 3.4, 2.6); sun.castShadow = true; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2 }); scene.add(sun);
  o.rotation.y = turn * Math.PI / 180; o.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
  // as large as it can be: fitted to the corners the camera sees
  const cam = new THREE.PerspectiveCamera(18, 1, 0.1, 50), a = down * Math.PI / 180, pts = [];
  o.traverse((m) => { if (m.isMesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); } });
  let look = s.center.clone(), d = s.radius / Math.sin(9 * Math.PI / 180);
  for (let i = 0; i < 8; i++) {
    cam.position.copy(look).add(new THREE.Vector3(0, Math.sin(a) * d, Math.cos(a) * d)); cam.lookAt(look); cam.updateMatrixWorld();
    const b = new THREE.Box2(); for (const p of pts) { const q = p.clone().project(cam); b.expandByPoint(new THREE.Vector2(q.x, q.y)); }
    const c = b.getCenter(new THREE.Vector2()), z = b.getSize(new THREE.Vector2()), k = d * Math.tan(9 * Math.PI / 180);
    look.add(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(c.x * k)).add(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(c.y * k));
    d *= Math.max(z.x, z.y) / 1.9;
  }
  gl.render(scene, cam);
  return gl.domElement.toDataURL('image/webp', 0.86);
};
F.ready.then(() => { window.ready = true; });
</script>`;
const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
(async () => {
  const srv = http.createServer((q, r) => {
    if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end(PAGE); return; }
    const f = path.join(GAMES, path.normalize(q.url.split('?')[0]));
    if (!f.startsWith(GAMES) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  const b = await chromium.launch(), page = await b.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`);
  await page.waitForFunction('window.ready', null, { timeout: 20000 });
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of await page.evaluate('window.names')) if (!only.length || only.includes(n)) fs.writeFileSync(path.join(OUT, `${n}.webp`), Buffer.from((await page.evaluate((x) => window.shoot(x), n)).split(',')[1], 'base64'));
  await b.close(); srv.close();
})();
