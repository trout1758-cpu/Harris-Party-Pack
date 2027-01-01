// Forgotten Island — draws its box on the home shelf from the Watchtower tile's picture: 900 by 1200, top 84 px left clear
// for the pack's strip.  node tools/tidefall/cover.js cover.png   (needs Playwright), then save it as web/games/tidefall/cover.webp
const { chromium } = require('playwright'); const fs = require('fs'); const G = require('path').join(__dirname, '../../web');
(async () => {
  const b64 = (f) => fs.readFileSync(f).toString('base64'), font = (n) => `data:font/woff2;base64,${b64(n)}`;
  const F = fs.readdirSync(G + '/shared/fonts'); const bungee = F.find((f) => /^bungee.*woff2/i.test(f)), rubik = F.find((f) => /^rubik.*woff2/i.test(f));
  const wave = (y, amp, len, ph) => { let d = `M-20 ${y}`; for (let x = -20; x <= 920; x += 6) d += `L${x} ${(y + Math.sin((x / len) * 6.283 + ph) * amp + Math.sin((x / len) * 14 + ph * 2) * amp * 0.35).toFixed(1)}`; return d; };
  const Y = 965, top = wave(Y, 13, 330, 0.6);
  const html = `<style>@font-face{font-family:Bungee;src:url(${font(G + '/shared/fonts/' + bungee)})}@font-face{font-family:Rubik;font-weight:100 900;src:url(${font(G + '/shared/fonts/' + rubik)})}body{margin:0}</style>
  <svg width="900" height="1200" viewBox="0 0 900 1200" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs>
  <clipPath id="wet"><path d="${top}V1220H-20Z"/></clipPath><clipPath id="dry"><path d="${top}V-20H-20Z"/></clipPath>
  <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fa3b8" stop-opacity=".62"/><stop offset=".45" stop-color="#0d5f86" stop-opacity=".86"/><stop offset="1" stop-color="#04233d" stop-opacity=".97"/></linearGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04182a" stop-opacity="0"/><stop offset="1" stop-color="#04182a" stop-opacity=".72"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe6"/><stop offset=".55" stop-color="#ffdc7a"/><stop offset="1" stop-color="#f09a2c"/></linearGradient>
  <linearGradient id="aqua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9fbff"/><stop offset="1" stop-color="#4fc3d8"/></linearGradient>
  <filter id="soft" x="-5%" y="-20%" width="110%" height="150%"><feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#02101c" flood-opacity=".8"/></filter>
  <filter id="wob"><feTurbulence type="fractalNoise" baseFrequency=".006 .035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter></defs>
  <image id="art" href="data:image/jpeg;base64,${b64(G + '/games/tidefall/art/watchtower.jpg')}" x="-310" y="0" width="1210" height="1210"/>
  <rect y="620" width="900" height="380" fill="url(#shade)"/>
  <g clip-path="url(#wet)"><image href="data:image/jpeg;base64,${b64(G + '/games/tidefall/art/watchtower.jpg')}" x="-310" y="0" width="1210" height="1210" filter="url(#wob)"/><rect y="940" width="900" height="270" fill="url(#sea)"/></g>
  ${[0, 1].map((w) => `<g clip-path="url(#${w ? 'wet' : 'dry'})">${[['FORGOTTEN', 812, 800, 112, 1.3], ['ISLAND', 1012, 740, 180, 1.2]].map(([t, y, len, size, tall]) => `<g transform="translate(450 ${y}) scale(1 ${tall})" font-family="Bungee" font-size="${size}" text-anchor="middle" filter="url(#${w ? 'wob' : 'soft'})"><text textLength="${len}" lengthAdjust="spacingAndGlyphs" stroke="#06263f" stroke-width="26" stroke-linejoin="round" ${w ? 'opacity=".75"' : ''}>${t}</text><text textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="url(#${w ? 'aqua' : 'gold'})">${t}</text></g>`).join('')}</g>`).join('')}
  <path d="${top}" fill="none" stroke="#eafcff" stroke-width="7" stroke-linecap="round" opacity=".95"/><path d="${wave(Y + 15, 11, 330, 0.75)}" fill="none" stroke="#bff3fa" stroke-width="3" opacity=".55"/>
  <text x="450" y="1096" font-family="Rubik" font-weight="700" font-size="39" fill="#eafcff" text-anchor="middle">Save the treasures. Beat the sea.</text>
  <text x="450" y="1150" font-family="Rubik" font-weight="600" font-size="28" fill="#9fe0ec" text-anchor="middle">Co-op for 2 to 4 players</text></svg>`;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 1200 } }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500); await p.screenshot({ path: process.argv[2] || 'cover.png' }); await b.close();
})();
