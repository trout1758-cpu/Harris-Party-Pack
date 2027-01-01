// Cut It Out!: the title glued together from the game's own word tiles, over a finished note.
'use strict';
module.exports = (page) => page.evaluate(() => {
  const kraft = getComputedStyle(document.body).background;
  COVER.clear().remove();
  document.body.style.background = kraft;
  const add = (el, css) => { el.style.cssText += css; document.body.appendChild(el); return el; };
  let id = 5;
  const note = (rows, css) => { const n = NOTE.make(rows.map((r) => r.map((w) => ({ id: (id += 7), w })))); add(n, `position:absolute;transform-origin:50% 50%;${css}`); NOTE.fit(n); };
  note([[], ['my', 'goat'], [], ['knows'], ['everything'], []], 'left:-90px;top:40px;transform:rotate(-13deg) scale(1.25)');
  note([[], [], [], [], [], []], 'left:520px;top:120px;transform:rotate(11deg) scale(1.3)');
  note([[], ['return', 'the'], ['garden', 'gnome'], ['or', 'else', '!'], [], []], 'left:225px;top:895px;transform:rotate(-4deg) scale(1.75)');
  // the title, a letter to a tile
  const looks = [3, 2, 4, 9, 11, 5, 1, 6, 0];
  let i = 0;
  const word = (text, x, y, size) => {
    for (const ch of text) {
      const t = document.createElement('span');
      t.className = `tile lk${looks[i % looks.length]}`;
      t.textContent = ch;
      add(t, `position:absolute;left:${x}px;top:${y + [0, 16, -8, 10][i % 4]}px;height:auto;padding:.08em .15em .04em;line-height:1;font-size:${size}px;transform:rotate(${[-6, 4, -3, 7, -5, 3, -4, 6][i % 8]}deg);box-shadow:0 14px 26px #0007, 0 2px 0 #0003`);
      x += t.offsetWidth + 2; i++;
    }
  };
  word('CUT', 70, 128, 222);
  word('IT', 545, 322, 222);
  word('OUT!', 62, 538, 222);
});
