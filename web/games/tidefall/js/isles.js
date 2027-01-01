// Forgotten Island — the shapes the island can have, 24 tiles each, and where everything goes round one
// so that it always fits the screen. No page code, so it can be tested.
//   ISLES.list[i]   { name, cells: [[column, row]], w, h, next, round }
//                   next, round: the cells beside each, without and with the corners
//   ISLES.svg(i)    a little drawing of it
//   ISLES.fit(i, { aspect, tv, height })   see below; height: the screen's, in pixels
(function (root) {
  'use strict';
  const SHAPES = [
    ['The Diamond', '..##../.####./######/######/.####./..##..'],
    ['The Raft', '######/######/######/######'],
    ['The Well', '#####/#####/##.##/#####/#####'],
    ['The Anvil', '..###../#######/.#####./..###../..###../..###..'],
    ['The Trident', '...##.../...##.../#..##..#/########/.######./...##...'],
    ['Twin Hills', '.##..##./########/########/.##..##.'],
    ['The Landslide', '.##..../####.../######./.######/...####/....##.'],
    ['The Mask', '######/#.##.#/######/.####./.####.'],
    ['The Causeway', '###...####/##########/####...###'],
    ['The Boomerang', '...###.../..#####../.###.###./###...###/##.....##'],
    ['The Lagoon', '..###../.##.##./##...##/#.....#/##...##/.##.##./..###..'],
    ['The Sieve', '.#####/##.##./######/.##.##/#####.'],
    ['Crossroads', '##...##/.#####./..###../..###../.#####./##...##'],
    ['The Crane', '..##.../.####../######./#...##./#...##./....##./...####'],
    ['The Totem', '.####./..##../.####./..##../######/.####./..##..'],
    ['The Claw', '#.#.#./#.#.#./######/..####/.####./..####'],
    ['The Rowboat', '########/##.##.##/.##..##./.######.'],
    ['The Umbrella', '..###../.#####./.#.#.#./...#.../.#####./#######'],
    ['Two Harbors', '####../###.../####.#/#.####/...###/..####'],
    ['The Ledge', '###.../###.../######/..####/..####/..####'],
    ['The Turtle', '.#..#./##..##/.####./.####./.####./##..##/.#..#.'],
    ['The Horseshoe', '#.....#/#.....#/#.....#/##...##/#######/#######'],
    ['The Swordfish', '....#..../.####..../###.####./.####.###/....####./....#....'],
    ['The Staircase', '####...../.####..../..####.../...####../....####./.....####'],
  ];
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]], CORNERS = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  const list = SHAPES.map(([name, drawn]) => {
    const rows = drawn.split('/'), cells = [];
    rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') cells.push([x, y]); }));
    const at = new Map(cells.map(([x, y], i) => [`${x},${y}`, i]));
    const beside = (ways) => cells.map(([x, y]) => ways.map(([dx, dy]) => at.get(`${x + dx},${y + dy}`)).filter((c) => c !== undefined));
    return { name, cells, w: rows[0].length, h: rows.length, next: beside(SIDES), round: beside(SIDES.concat(CORNERS)) };
  });
  const svg = (i) => {
    const s = list[i], n = Math.max(s.w, s.h * 1.25, 7);
    return `<svg viewBox="${(s.w - n) / 2} ${(s.h - n * 0.8) / 2} ${n} ${n * 0.8}" aria-hidden="true">${s.cells.map(([x, y]) => `<rect x="${x + 0.06}" y="${y + 0.06}" width=".88" height=".88" rx=".16"/>`).join('')}</svg>`;
  };

  // The view never moves, so the island is made to fit it. All in the board's units (a tile is
  // PITCH of them), [0, 0] in the middle of the screen, x right and z down.
  //   -> { k: the island's size (1: as big as it gets on a tablet; a TV has more room), raft: how far to each side the decks
  //        lie, stands: where the four treasures stand, each [x, z] in tiles from the middle }
  const PITCH = 1.44, RAFT_Z = 3.9, STAND = 0.46; // (STAND: a treasure's rock, in tiles)
  function fit(i, { aspect = 1.6, tv = false, height = 800, most = 2 } = {}) {
    const { cells, w, h } = list[i], mid = cells.map(([x, y]) => [x - (w - 1) / 2, y - (h - 1) / 2]);
    const high = 5.87 * Math.max(1, 1.6 / aspect); // from the middle of the screen to its top
    const raft = tv ? high * aspect - 2 : 6.9;
    // a raft takes this much room; on a tablet it turns to whoever's turn it is
    const inner = raft - 1.4, top = RAFT_Z - (tv ? 0.9 : 1.4);
    // on a TV the name tags stand down both sides
    const wide = tv ? high * aspect * 0.59 : 7.35;
    const clear = (k) => mid.every(([x, z]) => (Math.abs(x) + 0.5) * PITCH * k <= wide && ((Math.abs(x) + 0.5) * PITCH * k <= inner || (z + 0.5) * PITCH * k <= top));
    // (on a tablet there's a name tag at the top and one at the bottom, 105 pixels each)
    const tall = tv ? 5.2 * (high / 5.87) : high * (1 - 210 / height);
    let k = Math.min(most, tv ? 1.2 : 1, tall / (h / 2) / PITCH);
    while (k > 0.5 && !clear(k)) k -= 0.01;
    if (!i && k > 0.99) return { k, raft, stands: [[-2.12, -2.12], [2.12, -2.12], [2.12, 2.12], [-2.12, 2.12]] };
    // the treasures go as near their corner as there's open water for them
    const u = PITCH * k, stands = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const want = [sx * (w / 2 - 0.4), sz * (h / 2 - 0.4)];
      let best = null, least = Infinity;
      for (let x = -1; x <= 6; x += 0.1) for (let z = 0; z <= 4; z += 0.1) {
        const p = [sx * x, sz * z], X = x * u, Z = p[1] * u;
        if (X > wide - (tv ? 0.65 * k : 0.35) || Math.abs(Z) > Math.min(tv ? 5 : 3.75, tall - 0.55 * k) || (X > inner - 0.6 && Z > top - 0.6) || (!tv && p[0] * u < -5.6 && Z < -2.2)) continue;
        if (stands.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.15)) continue;
        const d = Math.min(...mid.map(([a, b]) => Math.hypot(Math.max(0, Math.abs(a - p[0]) - 0.455), Math.max(0, Math.abs(b - p[1]) - 0.455))));
        if (d < 0.3) continue;
        const cost = Math.hypot(p[0] - want[0], p[1] - want[1]) + Math.max(0, STAND - d) * 4;
        if (cost < least - 1e-9) { least = cost; best = p; }
      }
      if (!best && k > 0.6) return fit(i, { aspect, tv, height, most: k - 0.02 }); // no room for it: a smaller island
      stands.push(best || want);
    }
    return { k, raft, stands };
  }

  const ISLES = { list, svg, fit, PITCH, RAFT_Z };
  if (typeof module === 'object' && module.exports) module.exports = ISLES;
  else root.ISLES = ISLES;
})(this);
