'use strict';
// Speedy Bois: the race without a screen. CPU runners press the same buttons people do, so
// they also prove that every track can be run.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const JS = path.join(__dirname, '../../web/games/speedybois/js');
for (const f of ['world', 'tracks', 'bot', 'look']) require(path.join(JS, f + '.js'));
const { SB, LOOK } = globalThis;
const DT = SB.C.STEP;
const idle = () => ({ x: 0, jump: false, slide: false, hook: false, jumps: 0, items: 0, hooks: 0 });

// a flat, empty track to try things on
function flat() {
  const t = new (SB.track('rooftops').constructor)('flat', 'Flat', 'city', 200, 40);
  t.dig(2, 5, 196, 25);
  return t.route(1, [60, 30], [190, 30], [190, 8], [10, 8], [10, 30]);
}
function world(ids, track = flat(), o = {}) { return new SB.World(track, ids.map((id) => ({ id })), { seed: 5, ...o }); }
function run(w, secs, inputs = {}) { const seen = []; for (let i = 0; i < secs / DT; i++) { w.step(DT, inputs); seen.push(...w.events.splice(0)); } return seen; }
const spread = (w, ...xs) => xs.forEach((x, i) => { const r = w.runners[i]; r.x = x; r.s = w.track.near(r.x, r.y, null); r.prog = r.s; });
function use(w, i, item) { const r = w.runners[i], inp = idle(); r.item = item; r.fresh = false; r.seen = { jumps: 0, items: 0, hooks: 0 }; inp.items = 1; return { [r.id]: inp }; }

for (const id of SB.TRACKS) {
  test(`${id}: a CPU runner gets round and round it, using the grapple and the slide`, () => {
    const t = SB.track(id), w = world(['a'], t, { items: false }), bot = new SB.Bot(3, 0.9), did = new Set();
    let far = 0, at = 0;
    while (w.t < 60) {
      w.step(DT, { a: bot.think(w, 'a', DT) });
      for (const e of w.events.splice(0)) did.add(e.type);
      const p = w.runners[0].prog;
      if (p > far + 1) { far = p; at = w.t; }
      assert.ok(w.t - at < 5, `stuck at ${w.runners[0].x.toFixed(1)}, ${w.runners[0].y.toFixed(1)}`);
    }
    assert.ok(far > t.length * 1.2, `only ${(far / t.length).toFixed(2)} laps in a minute`);
    for (const e of ['hook', 'slide', 'jump', 'spring', 'boost']) assert.ok(did.has(e), e);
  });
  test(`${id}: every race ends with one winner, and nobody ends up inside a wall`, () => {
    for (let seed = 1; seed <= 8; seed++) {
      const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + (seed % 5)), w = world(ids, SB.track(id), { seed });
      const bots = ids.map((q, i) => new SB.Bot(seed * 9 + i, 0.3 + i * 0.12));
      while (!w.winner && w.t < SB.C.LIMIT + 5) {
        const input = {};
        ids.forEach((q, i) => { input[q] = bots[i].think(w, q, DT); });
        w.step(DT, input);
        for (const r of w.runners) if (!r.out) assert.ok(w.boxFree(r.x, r.y, 0.5, 0.62), `${r.id} in a wall at ${r.x}, ${r.y}`);
      }
      assert.ok(w.winner, 'a winner');
      assert.equal(w.order.length, ids.length - 1);
    }
  });
  test(`${id}: solid ground under the start, and every ? box in the open`, () => {
    const t = SB.track(id), { x, y } = t.start;
    assert.equal(t.at(Math.floor(x), y), SB.T.SOLID);
    for (const c of t.crates) assert.equal(t.at(Math.floor(c.x), Math.floor(c.y)), SB.T.AIR, `${c.x}, ${c.y}`);
    for (const s of t.spikes) for (let i = 0; i < s.w; i++) assert.equal(t.at(s.x + i, s.y + 1), SB.T.SOLID, `spikes at ${s.x}`);
  });
}

test('jumping: held goes much higher than tapped, and there is one more in mid-air, not two', () => {
  const top = (hold, again) => {
    const w = world(['a']), i = idle();
    run(w, 0.1, { a: i });
    let best = 0;
    i.jumps++; i.jump = true;
    for (let k = 0; k < 1.6 / DT; k++) {
      if (k * DT > hold) i.jump = false;
      if (again && (k === 40 || (again > 1 && k === 80))) { i.jumps++; i.jump = true; }
      w.step(DT, { a: i });
      best = Math.max(best, 30 - w.runners[0].y);
    }
    return best;
  };
  const tap = top(0.07), held = top(1), again = top(1, 1), more = top(1, 2);
  assert.ok(held > 4 && held < 5, `held ${held}`);
  assert.ok(tap > 2 && tap < held - 1, `tap ${tap}`);
  assert.ok(again > held + 1.5 && again < held + 3, `again ${again}`);
  assert.ok(Math.abs(more - again) < 0.01, `a third ${more}`);
});

test('the mid-air jump: once after a fall, back again after a floor, a wall or the rope', () => {
  const w = world(['a']), i = idle(), r = w.runners[0];
  const press = () => { i.jumps++; i.jump = true; return run(w, 0.1, { a: i }).filter((e) => e.type === 'airjump').length; };
  run(w, 0.1, { a: i });
  r.y = 10; r.vy = 0; r.ground = false; r.coyote = 0; run(w, 0.3, { a: i });
  assert.equal(press(), 1); assert.ok(r.vy < 0);
  run(w, 0.4, { a: i }); assert.equal(press(), 0);
  run(w, 2, { a: i }); assert.ok(r.ground);
  r.y = 10; r.vy = 0; r.ground = false; r.coyote = 0; run(w, 0.3, { a: i });
  assert.equal(press(), 1);
  r.hook = { x: r.x, y: r.y - 4, len: 4 }; i.hook = false; run(w, 0.3, { a: i });
  assert.equal(press(), 1);
});

test('pressing jump never spoils a spring: before, on or after it, beside a wall or not', () => {
  const peak = (at, x) => {
    const t = flat(); t.spring(60, 30, 34); if (x) t.fill(62, 8, 3, 22);
    const w = world(['a'], t), i = idle(), r = w.runners[0];
    w.step(DT, { a: i }); r.x = x || 61; r.y = 28; r.ground = false; r.vy = 0;
    if (x) i.x = 1;
    let best = 0, sprung = -1;
    for (let k = 0; k < 2 / DT && !(r.vy > 0 && sprung >= 0); k++) {
      if (sprung < 0 && r.vy < -20) sprung = k;
      if (at < 0 ? sprung < 0 && r.y > 29 && !i.jumps : sprung >= 0 && k - sprung === at) { i.jumps++; i.jump = true; }
      w.step(DT, { a: i }); best = Math.max(best, 30 - r.y);
    }
    assert.ok(i.jumps || at > 100, 'pressed');
    return best;
  };
  const clean = peak(200);
  for (const x of [0, 61.6]) for (const at of x ? [0, 5, 20, 40] : [-1, 0, 5, 20, 40]) assert.ok(peak(at, x) > clean - 0.4, `press ${at} x ${x}: ${peak(at, x)} of ${clean}`);
});

test('holding into a wall slows the fall, and jump kicks off it, up and away', () => {
  const at = (x, press) => {
    const t = flat(); t.fill(70, 5, 6, 25);
    const w = world(['a'], t), i = idle(), r = w.runners[0];
    w.step(DT, { a: i }); r.x = 69.6; r.y = 10; r.vy = 0; r.ground = false; i.x = x;
    run(w, 0.6, { a: i });
    const fell = r.y - 10, pose = r.pose, y = r.y;
    if (!press) return { fell, pose };
    i.x = press.x; run(w, press.wait || 0, { a: i }); i.jumps++; i.jump = true;
    const seen = run(w, 0.3, { a: i });
    return { up: y - r.y, away: 69.6 - r.x, seen: seen.map((e) => e.type) };
  };
  const free = at(0), held = at(1);
  assert.ok(held.fell < 2.5 && free.fell > held.fell * 2.5, `${held.fell} ${free.fell}`);
  assert.equal(held.pose, 'wall');
  for (const p of [{ x: 1 }, { x: 0 }, { x: -1, wait: 0.06 }]) {
    const k = at(1, p);
    assert.ok(k.seen.includes('walljump') && k.up > 2.5 && k.away > 1.5, JSON.stringify([p, k]));
  }
});

test('a wall jump works near the top of a wall too, and from wall to wall up a shaft', () => {
  const t = flat(); t.fill(70, 27, 6, 3);
  const w = world(['a'], t), i = idle(), r = w.runners[0];
  w.step(DT, { a: i }); r.x = 69.6; r.y = 28.8; r.ground = false; r.coyote = 0; r.vy = 0; i.x = 1; run(w, 0.05, { a: i });
  i.jumps++; i.jump = true;
  assert.ok(run(w, 0.1, { a: i }).some((e) => e.type === 'walljump') && r.vx < 0);
  const s = flat(); s.fill(60, 6, 4, 24).fill(70, 6, 4, 24);
  const v = world(['a'], s), j = idle(), q = v.runners[0];
  v.step(DT, { a: j }); q.x = 69.6; q.y = 29.9;
  let n = 0;
  for (let k = 0; k < 4 / DT; k++) { if (q.wall && !q.ground && q.vy > -4) { j.jumps++; j.jump = true; j.x = -q.wall; n++; } else if (q.ground) { j.x = 1; j.jumps++; j.jump = true; } v.step(DT, { a: j }); if (q.y < 12) break; }
  assert.ok(q.y < 12, `got to ${q.y} in ${n}`);
});

test('the feel measured from the original: run-up, jump height and time in the air', () => {
  const w = world(['a'], flat()), i = idle(), r = w.runners[0];
  w.step(DT, { a: i }); i.x = 1;
  run(w, 0.35, { a: i }); assert.ok(r.vx > 8 && r.vx < 10.5, `after 0.35 s: ${r.vx}`);
  run(w, 0.65, { a: i }); assert.ok(r.vx > 12 && r.vx <= 12.6, `after 1 s: ${r.vx}`);
  const y = r.y; let best = 0, t = 0;
  i.jumps++; i.jump = true;
  do { w.step(DT, { a: i }); best = Math.max(best, y - r.y); t += DT; } while (!r.ground && t < 3);
  assert.ok(best > 3.8 && best < 4.6 && t > 0.95 && t < 1.15, `${best} high, ${t} s`);
});

test('only walls marked white can be jumped off: tall ones yes, steps and platform ends no', () => {
  const t = flat(); t.fill(70, 5, 6, 25).fill(40, 20, 6, 1);
  assert.ok(t.grips(70, 12, -1) && t.grips(75, 12, 1) && !t.grips(70, 12, 1) && !t.grips(40, 20, -1));
  const w = world(['a'], t), i = idle(), r = w.runners[0];
  w.step(DT, { a: i }); r.x = 39.6; r.y = 21.2; r.vy = 3; r.ground = false; r.coyote = 0; i.x = 1; i.jumps++; i.jump = true;
  assert.ok(!run(w, 0.1, { a: i }).some((e) => e.type === 'walljump'));
});

test('a drop onto a downhill turns into speed, uphill slows you, and speed lasts in the air', () => {
  const drop = (dir, h) => { const t = flat(); t.ramp(70, 30, 20, -1); const w = world(['a'], t), i = idle(), r = w.runners[0]; w.step(DT, { a: i }); r.ground = false; r.coyote = 0; r.x = dir > 0 ? 72 : 88; r.y = (dir > 0 ? 12 : 28) - h; r.vy = 0; r.vx = dir * 8; r.face = dir; i.x = dir; let v = 0; for (let k = 0; k < 1.5 / DT; k++) { const g = r.ground; w.step(DT, { a: i }); if (!g && r.ground) { v = Math.abs(r.vx); break; } } return v; };
  assert.ok(drop(1, 5) > drop(1, 1) + 3, `${drop(1, 5)} ${drop(1, 1)}`);
  assert.ok(drop(-1, 6) <= SB.C.RUN + 0.1, 'none of it uphill');
  const after = (air) => { const w = world(['a']), i = idle(), r = w.runners[0]; w.step(DT, { a: i }); if (air) { r.y = 12; r.ground = false; r.coyote = 0; } r.vx = 19; i.x = 1; run(w, 0.5, { a: i }); return r.vx; };
  assert.ok(after(true) > 18 && after(false) < 16);
});

test('a faster runner swings faster, and lets go with that speed', () => {
  const out = (v) => { const t = flat(); t.fill(55, 22, 60, 1, SB.T.HOOK); const w = world(['a'], t), i = idle(), r = w.runners[0]; w.step(DT, { a: i }); r.y = 28; r.ground = false; r.vx = v; r.vy = 0; i.hook = true; i.hooks++; run(w, 0.3, { a: i }); i.hook = false; run(w, 0.05, { a: i }); assert.ok(!r.hook); return Math.hypot(r.vx, r.vy); };
  assert.ok(out(20) > out(8) + 1.5, `${out(20)} ${out(8)}`);
});

test('sliding fits where standing doesn’t, and you can’t stand up under a low roof', () => {
  const t = flat(); t.fill(70, 20, 6, 9); // one tile of room at y 29
  const w = world(['a'], t), i = idle(); i.x = 1;
  run(w, 2, { a: i });
  assert.ok(w.runners[0].x < 70);
  i.x = -1; run(w, 0.6, { a: i }); i.x = 1; run(w, 0.4, { a: i }); i.slide = true;
  while (w.runners[0].x < 72 && w.t < 6) run(w, DT, { a: i });
  i.slide = false; run(w, 0.05, { a: i });
  assert.ok(w.runners[0].x >= 72 && w.runners[0].low, 'still low under the roof');
  run(w, 2.5, { a: i });
  assert.ok(w.runners[0].x > 76 && !w.runners[0].low, 'out the other side, standing');
});

test('the grapple only holds on marked ceilings', () => {
  for (const kind of [SB.T.SOLID, SB.T.HOOK]) {
    const t = flat(); t.fill(55, 22, 40, 1, kind);
    const w = world(['a'], t), i = idle();
    run(w, 0.1, { a: i });
    i.hook = true; i.hooks++;
    run(w, 0.05, { a: i });
    assert.equal(!!w.runners[0].hook, kind === SB.T.HOOK);
    i.hook = false; run(w, 0.02, { a: i });
    assert.equal(w.runners[0].hook, null);
  }
});

test('leaving the screen puts you out; the one in front never is', () => {
  const w = world(['a', 'b']);
  spread(w, 100, 60);
  const seen = run(w, 0.5);
  assert.deepEqual(w.order, ['b']);
  assert.equal(w.winner, 'a');
  assert.ok(seen.some((e) => e.type === 'win'));
});

test('after the first one is out the frame closes in, and nobody can hide in it for ever', () => {
  const w = world(['a', 'b', 'c']);
  spread(w, 100, 88, 60);
  run(w, 1);
  assert.deepEqual(w.order, ['c']);
  const before = w.frame().w;
  run(w, 10);
  assert.ok(w.frame().w < before * 0.9);
  assert.ok(w.winner === null);
  run(w, 45);
  assert.equal(w.winner, 'a');
});

test('items do what they say', () => {
  const on = (item, xs, secs = 1.5) => { const w = world(xs.map((_, i) => 'abcdef'[i])); spread(w, ...xs); const inp = use(w, 0, item); return { w, seen: run(w, secs, inp) }; };
  const knocked = (r) => r.seen.filter((e) => e.type === 'knock').map((e) => `${e.id} ${e.why}`);

  assert.deepEqual(knocked(on('missile', [60, 68, 75])), ['b missile'], 'the missile gets the next one ahead');
  assert.deepEqual(knocked(on('ball', [60, 66, 72])), ['b ball', 'c ball'], 'the ball gets everyone');
  assert.deepEqual(knocked(on('banana', [60, 59.1])), ['b banana'], 'the peel lands behind');

  let r = on('claw', [60, 70], 0.5);
  assert.ok(r.w.runners[0].x > 69 && r.w.runners[1].x < 61, 'claw swaps places');
  assert.equal(r.w.leader().id, 'a');
  { // but a slide ducks under it
    const w = world(['a', 'b']); spread(w, 60, 70); const inp = use(w, 0, 'claw'); inp.b = { ...idle(), slide: true };
    const seen = run(w, 0.6, inp);
    assert.ok(seen.some((e) => e.type === 'dodge') && !seen.some((e) => e.type === 'swap'));
  }
  r = on('chill', [60, 66, 55], 0.3);
  assert.deepEqual(r.w.runners.map((q) => q.ice > 0), [false, true, false], 'only what’s in front freezes');
  r = on('shock', [60, 62, 75], 0.2);
  assert.ok(r.w.runners[1].vx > 5 && r.w.runners[2].vx === 0 && !knocked(r).length, 'the shock shoves, and only nearby');
  { // three boxes, one press each
    const w = world(['a', 'b']); spread(w, 60, 70); const inp = use(w, 0, 'boxes');
    for (let n = 1; n <= 3; n++) { inp.a.items = n; run(w, 0.4, inp); assert.equal(w.things.filter((q) => q.kind === 'box').length, n); }
    assert.equal(w.runners[0].item, null);
  }
  { // the bomb waits for a second press
    const w = world(['a', 'b']); spread(w, 60, 63); const inp = use(w, 0, 'boom');
    assert.ok(!run(w, 1, inp).some((e) => e.type === 'boom'));
    inp.a.items = 2;
    assert.ok(run(w, 0.1, inp).some((e) => e.type === 'boom'));
    assert.ok(w.runners[1].vx > 5);
  }
  { // nothing knocks over a car
    const w = world(['a', 'b']); spread(w, 60, 64); const inp = use(w, 0, 'ball'); w.runners[1].car = 3;
    assert.ok(!run(w, 1, inp).some((e) => e.type === 'knock'));
  }
});

test('the better items go to whoever is behind', () => {
  const w = world(['a', 'b']); spread(w, 90, 80);
  const got = (r) => { const n = {}; for (let i = 0; i < 2000; i++) { const k = w.deal(r); n[k] = (n[k] || 0) + 1; } return n; };
  const front = got(w.runners[0]), back = got(w.runners[1]);
  assert.ok(!front.missile && !front.car && !front.claw);
  assert.ok(back.missile > 200 && back.car > 20);
  assert.ok(front.banana > back.banana);
});

test('a look from a phone is checked part by part', () => {
  assert.deepEqual(LOOK.clean(null), LOOK.clean({}));
  const l = LOOK.clean({ mask: 'ninja', hat: '<img>', skin: 999, suitC: 3, num: -4, extra: 1 });
  assert.equal(l.mask, 'ninja'); assert.equal(l.hat, 'none'); assert.equal(l.skin, LOOK.DEFAULT.skin); assert.equal(l.suitC, 3); assert.equal(l.num, 7);
  assert.ok(!('extra' in l));
  for (let i = 0; i < 200; i++) { const r = LOOK.random(); assert.deepEqual(LOOK.clean(r), r); }
});

test('a Switch controller: every button does its job', () => {
  const win = {};
  vm.runInNewContext(fs.readFileSync(path.join(JS, 'pads.js'), 'utf8'), { window: win, addEventListener() {}, performance, navigator: {} });
  const id = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';
  const pad = (down, axes = [0, 0, 0, 0]) => win.PADS.read({ id, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: 0 })) });
  assert.equal(win.PADS.family(id), 'Switch');
  assert.ok(pad([0]).jump && pad([2]).hook && pad([7]).hook && pad([1]).item && pad([3]).item && pad([6]).slide && pad([9]).start);
  assert.equal(pad([14]).x, -1);
  assert.equal(pad([], [0.1, 0, 0, 0]).x, 0, 'a stick at rest stays at rest');
  assert.equal(pad([], [0.9, 0, 0, 0]).x, 0.9);
});
