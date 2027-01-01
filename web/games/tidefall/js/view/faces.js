// Forgotten Island — the two faces of a tile, drawn on a canvas: its picture with a stone rim, its name
// on a strip along the bottom, and a sign in the corner for what is there (a treasure, the
// helipad, or the adventurer who starts there). Flooded: the same place under blue water.
const { TILES, TREASURES } = window.TILES;
const SIZE = 640, SIGN = 156;

const pics = new Map();
export function picture(src) {
  if (!pics.has(src)) pics.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
  return pics.get(src);
}
const HERE = new URL('../../', import.meta.url);
const art = (tile) => (TILES[tile].art ? picture(new URL(`art/${TILES[tile].art}.jpg`, HERE).href) : Promise.resolve(null));
const pic = (name) => picture(new URL(`pad/pics/${name}.webp`, HERE).href);

function rounded(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }

// a place with no picture yet: plain sand, its name's first letter, and a note that says so
function blank(x, name) {
  const g = x.createLinearGradient(0, 0, 0, SIZE);
  g.addColorStop(0, '#cdb98e'); g.addColorStop(1, '#a58d62');
  x.fillStyle = g; x.fillRect(0, 0, SIZE, SIZE);
  x.strokeStyle = '#ffffff22'; x.lineWidth = 18;
  for (let i = -SIZE; i < SIZE; i += 74) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + SIZE, SIZE); x.stroke(); }
  x.textAlign = 'center'; x.fillStyle = '#5a452699';
  x.font = "400 250px Bungee, Rubik, sans-serif"; x.fillText(name[0], SIZE / 2, 390);
  x.font = '600 34px Rubik, sans-serif'; x.fillStyle = '#4a3819'; x.fillText('Picture to come', SIZE / 2, 470);
}

// -> [dry canvas, flooded canvas]
export async function faces(tile) {
  const t = TILES[tile], [img, sign] = await Promise.all([art(tile), t.treasure ? pic(t.treasure) : t.pad ? pic('lift') : t.start ? pic(t.start) : null]);
  const also = t.pad && t.start ? await pic(t.start) : null;
  await document.fonts.load('600 40px Rubik').catch(() => {});
  return [false, true].map((wet) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const x = c.getContext('2d');
    if (img) x.drawImage(img, 0, 0, SIZE, SIZE); else blank(x, t.name);
    if (wet) {
      // drained of color, then deep blue, with bands of light as on the floor of a pool
      x.globalCompositeOperation = 'saturation'; x.fillStyle = '#3b6b80'; x.globalAlpha = 0.7; x.fillRect(0, 0, SIZE, SIZE);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#7cc8ec'; x.globalAlpha = 1; x.fillRect(0, 0, SIZE, SIZE);
      x.globalCompositeOperation = 'source-over'; x.fillStyle = '#2f94c8'; x.globalAlpha = 0.42; x.fillRect(0, 0, SIZE, SIZE); x.globalAlpha = 1;
      x.globalCompositeOperation = 'screen'; x.lineWidth = 5; x.strokeStyle = '#7fe0ff55';
      for (let k = 0; k < 15; k++) { x.beginPath(); for (let i = 0; i <= SIZE; i += 16) { const y = k * 48 - 20 + Math.sin(i * 0.021 + k * 1.7) * 15 + Math.sin(i * 0.052 + k) * 8; if (i) x.lineTo(i, y); else x.moveTo(i, y); } x.stroke(); }
      x.globalCompositeOperation = 'source-over';
    }
    // the rim
    const role = t.start && window.RULES.ROLES[t.start];
    const rim = t.treasure ? TREASURES[t.treasure].color : t.pad ? '#e0632c' : role ? (wet && role.trim) || role.color : '#8d8371';
    x.lineWidth = 26; x.strokeStyle = wet ? '#0f4a6b' : '#e9dcc0'; rounded(x, 8, 8, SIZE - 16, SIZE - 16, 56); x.stroke();
    x.lineWidth = 9; x.strokeStyle = rim; rounded(x, 25, 25, SIZE - 50, SIZE - 50, 42); x.stroke();
    // the name
    let size = 56;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    do { x.font = `600 ${size}px Rubik, sans-serif`; size--; } while (x.measureText(t.name).width > SIZE - 90);
    rounded(x, 24, SIZE - 114, SIZE - 48, 90, [0, 0, 40, 40]); x.fillStyle = wet ? '#0b3550ee' : '#2a2118e6'; x.fill();
    x.fillStyle = wet ? '#c9efff' : '#fff3d8'; x.fillText(t.name, SIZE / 2, SIZE - 67);
    // the signs
    const put = (im, cx, cy, back = wet ? '#123f5a' : '#fbf1d9') => {
      x.beginPath(); x.arc(cx, cy, SIGN / 2, 0, 7); x.fillStyle = back; x.fill(); x.lineWidth = 8; x.strokeStyle = rim; x.stroke();
      x.save(); if (wet) x.globalAlpha = 0.85; x.drawImage(im, cx - SIGN * 0.4, cy - SIGN * 0.4, SIGN * 0.8, SIGN * 0.8); x.restore();
    };
    // (a white pawn on dark, a black one on light)
    if (sign) put(sign, SIZE - 112, 112, t.start === 'messenger' ? '#123f5a' : t.start === 'diver' ? (wet ? '#a9cede' : '#fbf1d9') : undefined);
    if (also) put(also, 112, 112);
    return c;
  });
}
