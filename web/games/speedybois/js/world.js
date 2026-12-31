// Speedy Bois — the race itself: runners, the track, items, the camera and who's out.
// No screen and no sound in here, so the tests can run whole races.
//   const w = new SB.World(track, runners, { seed });  w.step(dt, inputs);  w.events
// Units are tiles and seconds; y points down; a runner's x, y is the middle of the feet.
(function (root) {
  'use strict';
  const SB = root.SB = root.SB || {};

  // ---- tiles: what each is, and how high its floor is at its left and right edge -------
  const T = SB.T = { AIR: 0, SOLID: 1, HOOK: 2, LEDGE: 3, UP: 4, DOWN: 5, UP1: 6, UP2: 7, DN1: 8, DN2: 9, GATE: 10 };
  const RAMP = SB.RAMP = { 4: [0, 1], 5: [1, 0], 6: [0, 0.5], 7: [0.5, 1], 8: [1, 0.5], 9: [0.5, 0] };

  const C = SB.C = {
    STEP: 1 / 120, HW: 0.38, TALL: 1.6, LOW: 0.78,
    // the first two rows are measured from footage of SpeedRunners, frame by frame (docs/games/speedybois.md)
    G: 30, FALL: 23, RUN: 12.5, ACC: 26, PUSH: 11, AIR: 24, BRAKE: 50,
    JUMP: 16.2, AGAIN: 13, WALLX: 9.5, WALLY: 15.8, WALLFALL: 2,
    BOOST: 19, SPRING: 24.2, SERUM: 17.5, CAR: 18,
    HOOK: 13, SWING: 15,
    STUN: 1.0, SAFE: 1.3,
    VIEW: 34, SHRINK_AT: 40, SHRINK_FOR: 40, SMALLEST: 0.24, LIMIT: 120,
  };

  // ---- items ------------------------------------------------------------------------------
  // w: how often a runner in front / at the back gets it
  SB.ITEMS = {
    banana: { name: 'Banana Peel', w: [5, 1] },
    missile: { name: 'Homing Missile', w: [0, 5] },
    serum: { name: 'Turbo Serum', w: [2, 4] },
    claw: { name: 'Swap Claw', w: [0, 3] },
    boxes: { name: 'Decoy Crates', w: [2.5, 0.5] },
    boom: { name: 'Remote Bomb', w: [3, 2] },
    shock: { name: 'Shockwave', w: [3, 2] },
    chill: { name: 'Freeze Ray', w: [0.5, 3] },
    ball: { name: 'Wrecking Ball', w: [0.5, 3] },
    car: { name: 'Getaway Car', w: [0, 1.2] },
  };

  SB.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const clamp = SB.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toward = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
  SB.NO_INPUT = { x: 0, jump: false, slide: false, hook: false, jumps: 0, items: 0, hooks: 0 };

  class World {
    constructor(track, runners, o = {}) {
      this.track = track;
      this.rand = SB.rng(o.seed || 1);
      this.itemsOn = o.items !== false;
      this.t = 0;
      this.events = [];
      this.things = [];       // items lying, flying or rolling about
      this.nextId = 1;
      this.gates = track.gates.map((g) => ({ ...g, shut: false, until: 0 }));
      this.crates = track.crates.map((c) => ({ ...c, back: 0 }));
      this.order = [];        // knocked out, first one first
      this.winner = null;
      this.aspect = o.aspect || 16 / 9;
      this.shrinkFrom = null;
      const s = track.start;
      this.runners = runners.map((r, i) => ({
        id: r.id, i,
        x: s.x - i * 0.55 * s.dir, y: s.y, vx: 0, vy: 0, face: s.dir,
        ground: true, ramp: 0, low: false, wall: 0, grip: 0, gripAt: 0, coyote: 0, buffer: 0, lock: 0, cut: false, again: true,
        hook: null, miss: null, hookWait: 0,
        stun: 0, safe: 0, ice: 0, serum: 0, car: 0, tripped: '',
        item: null, bomb: null, itemWait: 0,
        seen: { jumps: 0, items: 0, hooks: 0 }, fresh: true,
        s: 0, prog: 0, out: false, off: 0, pose: 'stand',
      }));
      for (const r of this.runners) { r.s = track.near(r.x, r.y, null); if (r.s > track.length / 2) r.prog = r.s - track.length; else r.prog = r.s; }
      this.cam = { x: s.x + 3 * s.dir, y: s.y - 4, f: 1 };
      this.follow(1);
    }

    say(type, r, more) { this.events.push(Object.assign({ type, id: r ? r.id : null, x: r ? r.x : 0, y: r ? r.y : 0 }, more)); }
    alive() { return this.runners.filter((r) => !r.out); }
    leader() { let b = null; for (const r of this.runners) if (!r.out && (!b || r.prog > b.prog)) b = r; return b; }
    place(r) { let n = 1; for (const q of this.runners) if (q !== r && !q.out && q.prog > r.prog) n++; return n; }

    // ---- the track underfoot ------------------------------------------------------------
    tile(x, y) {
      const t = this.track.at(x, y);
      if (t !== T.GATE) return t;
      for (const g of this.gates) if (g.shut && x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h) return T.SOLID;
      return T.AIR;
    }
    solid(x, y) { const t = this.tile(x, y); return t === T.SOLID || t === T.HOOK; }
    // is there a floor ramp at this tile? its height above the tile's bottom at x
    rampAt(x, y) { const r = RAMP[this.tile(Math.floor(x), y)]; if (!r) return null; const f = x - Math.floor(x); return r[0] + (r[1] - r[0]) * f; }
    boxFree(x, y, h, step = 0) {
      const l = Math.floor(x - C.HW), rr = Math.floor(x + C.HW - 1e-6), t = Math.floor(y - h + 1e-6), b = Math.floor(y - step - 1e-6);
      for (let i = l; i <= rr; i++) for (let j = t; j <= b; j++) if (this.solid(i, j)) return false;
      return true;
    }
    // the floor under a box that is at y or falls to y2: its height, or null
    floor(x, y, y2, drop) {
      let best = null, ramp = 0;
      const j0 = Math.floor(y - 0.6), j1 = Math.floor(y2);
      for (let j = j0; j <= j1; j++) {
        const h = this.rampAt(x, j);
        if (h === null) continue;
        const fy = j + 1 - h;
        if (fy <= y2 + 1e-6 && fy >= y - 0.62 && (best === null || fy < best)) { best = fy; const q = RAMP[this.tile(Math.floor(x), j)]; ramp = q[1] - q[0]; }
      }
      const l = Math.floor(x - C.HW), rr = Math.floor(x + C.HW - 1e-6);
      for (let j = Math.floor(y + 1e-6 - 0.02); j <= Math.floor(y2); j++) {
        if (j < y - 0.05) continue;
        for (let i = l; i <= rr; i++) {
          const t = this.tile(i, j);
          if (t === T.SOLID || t === T.HOOK || (t === T.LEDGE && !drop)) { if (best === null || j < best) { best = j; ramp = 0; } }
        }
        if (best !== null) break;
      }
      this.rampFound = ramp;
      return best;
    }

    height(r) { return r.low ? C.LOW : C.TALL; }

    // ---- one step -------------------------------------------------------------------------
    step(dt, inputs) {
      this.t += dt;
      for (const g of this.gates) if (g.shut && this.t > g.until) { g.shut = false; this.events.push({ type: 'gate', x: g.x, y: g.y, shut: false }); }
      for (const c of this.crates) if (c.back && this.t >= c.back) c.back = 0;
      for (const r of this.runners) if (!r.out) this.move(r, inputs[r.id] || SB.NO_INPUT, dt);
      this.stepThings(dt);
      for (const r of this.runners) {
        if (r.out) continue;
        const s = this.track.near(r.x, r.y, r.s), L = this.track.length;
        let d = s - r.s;
        if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
        r.prog += d; r.s = s;
      }
      this.follow(dt);
      this.knockOut(dt);
    }

    move(r, inp, dt) {
      if (r.fresh) { r.seen = { jumps: inp.jumps, items: inp.items, hooks: inp.hooks }; r.fresh = false; }
      const press = (k) => { const n = inp[k] !== r.seen[k]; r.seen[k] = inp[k]; return n; };
      const jumpNow = press('jumps'), itemNow = press('items'), hookNow = press('hooks');
      for (const k of ['stun', 'safe', 'ice', 'serum', 'car', 'lock', 'grip', 'coyote', 'buffer', 'hookWait', 'itemWait']) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
      if (r.miss && (r.miss.t -= dt) <= 0) r.miss = null;
      const can = !r.stun && !r.ice;
      const x = can ? clamp(inp.x || 0, -1, 1) : 0;
      if (jumpNow) r.buffer = 0.13;
      if (can && itemNow) this.useItem(r);

      // ---- low: sliding, or squeezed under something
      const wantLow = can && !!inp.slide && !r.hook && !r.car;
      if (wantLow && !r.low) { r.low = true; if (r.ground && Math.abs(r.vx) > 4) this.say('slide', r); }
      else if (r.low && !wantLow && this.boxFree(r.x, r.y, C.TALL, r.ramp ? 0.6 : 0)) r.low = false;

      // ---- grapple
      if (hookNow && can && !r.hook && !r.hookWait && !r.car) this.throwHook(r);
      if (r.hook && (!inp.hook || !can)) this.letGo(r);

      if (r.hook) this.swing(r, dt); else {
        // ---- speed
        const top = r.car ? C.CAR : r.serum ? C.SERUM : C.RUN;
        if (r.car) { if (Math.abs(x) > 0.3) r.face = Math.sign(x); r.vx = toward(r.vx, r.face * top, 90 * dt); }
        else if (r.lock) { /* just off a wall */ }
        else if (r.low && r.ground) {
          // a slide keeps its speed and dies slowly; under a low roof you can still crawl
          const pull = r.ramp ? -r.ramp * 26 : 0;
          r.vx += pull * dt;
          r.vx = toward(r.vx, 0, (r.ramp && Math.sign(pull) === Math.sign(r.vx) ? 0 : 5) * dt);
          if (Math.abs(x) > 0.3 && r.vx * Math.sign(x) < 5) r.vx = toward(r.vx, Math.sign(x) * 5, C.ACC * dt);
          r.vx = clamp(r.vx, -22, 22);
        } else if (Math.abs(x) > 0.15) {
          const go = Math.sign(x), up = r.ground && r.ramp * go > 0 ? Math.abs(r.ramp) : 0, want = go * top * Math.min(1, Math.abs(x) * 1.35) * (1 - 0.2 * up);
          r.face = go;
          if (r.vx * go < 0) r.vx = toward(r.vx, 0, (r.ground ? C.BRAKE : C.AIR * 2.3) * dt);
          else if (Math.abs(r.vx) > Math.abs(want)) r.vx = toward(r.vx, want, (r.ground ? (up ? 16 : 8) : 0.8) * dt);
          else r.vx = toward(r.vx, want, (Math.abs(r.vx) > 9 ? C.PUSH : r.ground ? C.ACC : C.AIR) * (r.serum ? 1.7 : 1) * dt); // quick off the mark, then the last bit builds up
          if (r.ground && r.ramp && r.ramp * go < 0 && Math.abs(r.vx) < 19) r.vx += go * 17 * Math.abs(r.ramp) * dt; // downhill
        } else r.vx = toward(r.vx, 0, (r.ice ? 3 : r.stun ? 14 : r.ground ? C.BRAKE * 0.6 : 6) * dt);

        // ---- jumping
        // Off a floor or a wall, both of which forgive a press that's a moment late, and then once more in
        // mid-air. A floor, a wall marked white or the rope gives that second one back.
        const hold = r.hold = !!r.wall && !r.ground && [0.3, 0.9, 1.4].some((h) => this.track.grips(Math.floor(r.x + r.wall * 0.7), Math.floor(r.y - h), -r.wall)); // on one of the walls marked white
        if (r.ground || hold) r.again = true;
        if (r.ground) { r.coyote = 0.1; r.grip = 0; } else if (hold) { r.grip = 0.13; r.gripAt = r.wall; }
        if (can && r.buffer) {
          if (r.ground || r.coyote) { if (!r.low || this.boxFree(r.x, r.y, C.TALL, r.ramp ? 0.6 : 0)) this.leap(r, C.JUMP, 'jump'); }
          else if (r.wall && x * r.wall > 0.3 && this.lip(r)) this.leap(r, 10.5, 'jump'); // shoulders over the edge: up and over it
          else if (r.grip && !r.car && r.vy > -C.WALLY) { r.vx = -r.gripAt * C.WALLX; r.face = -r.gripAt; r.lock = 0.16; this.leap(r, C.WALLY, 'walljump'); } // going up faster than that already, off a spring: leave it be
          else if (r.again && !r.grip && !r.car && r.vy > -C.AGAIN && !(r.vy > 0 && this.floor(r.x, r.y, r.y + r.vy * 0.12 + 0.2, false) !== null)) { // about to land: that press is for the floor
            const cut = r.cut || r.vy > 0;
            r.again = false; if (Math.abs(x) > 0.3) r.face = Math.sign(x);
            this.leap(r, C.AGAIN, 'airjump'); r.cut = cut; // never slower than you were rising
          }
        }
        if (r.cut && r.vy < -5 && !inp.jump) r.vy += C.G * 1.4 * dt;
        r.vy = Math.min(C.FALL + (inp.slide && !r.ground ? 6 : 0), r.vy + C.G * (inp.slide && !r.ground && can ? 1.7 : 1) * dt);
        if (hold && !r.ground && r.vy > C.WALLFALL && can && !inp.slide && x * r.wall > 0.3) r.vy = toward(r.vy, C.WALLFALL, 170 * dt); // holding on to a wall
        this.slideBox(r, dt);
      }
      this.touch(r, can);
      r.pose = this.poseOf(r, x);
    }

    // the wall beside a runner ends no higher than the shoulders
    lip(r) { const x = Math.floor(r.x + r.wall * 0.7), y = Math.floor(r.y - 1.4); return !this.solid(x, y) && !this.solid(x, y - 1); }
    leap(r, v, type) { r.vy = -v; r.ground = false; r.coyote = 0; r.grip = 0; r.buffer = 0; r.ramp = 0; r.cut = true; if (r.low && this.boxFree(r.x, r.y, C.TALL)) r.low = false; this.say(type, r); }

    slideBox(r, dt) {
      const h = this.height(r);
      // sideways
      const nx = r.x + r.vx * dt, onRamp = r.ground && (r.ramp || this.nearRamp(r));
      const step = onRamp ? 0.62 : 0.02;
      r.wall = 0;
      if (this.boxFree(nx, r.y, h, step)) r.x = nx;
      else {
        const d = Math.sign(r.vx);
        const edge = d > 0 ? Math.floor(nx + C.HW) - C.HW - 1e-4 : Math.floor(nx - C.HW) + 1 + C.HW + 1e-4;
        if (Math.abs(edge - r.x) < 0.5 && this.boxFree(edge, r.y, h, step)) r.x = edge;
        if (Math.abs(r.vx) > 9 && r.ground) this.say('bump', r);
        r.vx = 0;
        if (r.car) r.face = d;
        r.wall = d;
      }
      if (!r.wall && !r.ground) for (const d of [1, -1]) if (!this.boxFree(r.x + d * 0.06, r.y - 0.2, Math.min(h, 1) - 0.2)) r.wall = d;
      // up and down
      if (r.vy < 0) {
        const ny = r.y + r.vy * dt;
        if (this.boxFree(r.x, ny, h, 0.3)) { r.y = ny; } else { r.y = Math.min(r.y, Math.ceil(ny - h - 1e-6) + h + 1e-4); r.vy = 0; }
        r.ground = false; r.ramp = 0;
        return;
      }
      const was = r.ground, stick = was ? 0.12 + Math.abs(r.vx) * dt * 1.2 : 0;
      const ny = r.y + r.vy * dt;
      const f = this.floor(r.x, r.y, Math.max(ny, r.y + stick), false);
      if (f !== null) {
        if (!was && r.vy > 8) this.say('land', r, { v: r.vy });
        const back = this.boxFree(r.x, f, h, this.rampFound ? 0.62 : 0.02);
        if (back || f >= r.y) r.y = f;
        else { r.x -= r.vx * dt; r.vx = 0; }
        // coming down on a slope that falls away the way you're going: the drop turns into speed
        const rp = this.rampFound;
        if (!was && rp && rp * r.face < 0 && r.vx * r.face > -1) r.vx = r.face * Math.max(Math.abs(r.vx), Math.min(23, (Math.abs(r.vx) + Math.abs(rp) * r.vy) / (1 + rp * rp)));
        r.vy = 0; r.ground = true; r.ramp = rp;
      } else { r.y = ny; r.ground = false; r.ramp = 0; }
    }
    nearRamp(r) { const j = Math.floor(r.y - 0.02); for (const dx of [-0.5, 0, 0.5]) for (const dj of [0, 1]) if (RAMP[this.tile(Math.floor(r.x + dx), j + dj)]) return true; return false; }

    // ---- the grapple: up and forward, and it only holds on hook ceilings ----------------------
    throwHook(r) {
      const x0 = r.x, y0 = r.y - 1.1;
      let miss = null;
      for (const a of [45, 52, 38, 60, 30, 70]) {
        const dx = Math.cos(a * Math.PI / 180) * r.face, dy = -Math.sin(a * Math.PI / 180);
        for (let d = 0.6; d <= C.HOOK; d += 0.08) {
          const x = x0 + dx * d, y = y0 + dy * d, t = this.tile(Math.floor(x), Math.floor(y));
          if (t === T.HOOK) {
            const len = Math.hypot(x - r.x, y - (r.y - 0.9));
            r.hook = { x, y: Math.floor(y) + 1, len: Math.max(2.2, len) };
            r.low = false;
            const go = Math.max(Math.min(24, Math.hypot(r.vx, Math.max(0, r.vy) * 0.8)), C.SWING); // the faster in, the faster round
            r.vx = r.face * go; r.vy = Math.min(r.vy, 6);
            r.ground = false;
            this.say('hook', r, { hx: x, hy: y });
            return;
          }
          if (t === T.SOLID) { if (!miss) miss = { x, y }; break; }
        }
        if (!miss) miss = { x: x0 + dx * C.HOOK * 0.7, y: y0 + dy * C.HOOK * 0.7 };
      }
      r.miss = { ...miss, t: 0.16 };
      r.hookWait = 0.28;
      this.say('hookmiss', r);
    }
    letGo(r) {
      if (!r.hook) return;
      r.hook = null; r.again = true; r.hookWait = 0.1; r.coyote = 0; r.grip = 0; r.cut = false;
      if (r.vy < 0) r.vy = Math.max(-13, r.vy);
      this.say('unhook', r);
    }
    swing(r, dt) {
      const h = r.hook;
      r.vy += 26 * dt;
      h.len = Math.max(2.2, h.len - 2.2 * dt); // reels in a little
      let nx = r.x + r.vx * dt, ny = r.y - 0.9 + r.vy * dt;
      const dx = nx - h.x, dy = ny - h.y, d = Math.hypot(dx, dy) || 1;
      if (d > h.len) {
        const ux = dx / d, uy = dy / d;
        nx = h.x + ux * h.len; ny = h.y + uy * h.len;
        const out = r.vx * ux + r.vy * uy;
        if (out > 0) { const sp = Math.hypot(r.vx, r.vy); r.vx -= out * ux; r.vy -= out * uy; const s2 = Math.hypot(r.vx, r.vy) || 1; const keep = Math.max(s2, Math.min(sp, s2 * 1.04)); r.vx *= keep / s2; r.vy *= keep / s2; }
      }
      ny += 0.9;
      if (Math.abs(r.vx) > 1) r.face = Math.sign(r.vx);
      if (!this.boxFree(nx, ny, C.TALL)) {
        // skim the floor, or bump and let go
        if (this.boxFree(nx, r.y, C.TALL)) { r.x = nx; r.vy = Math.min(0, r.vy); if (r.hook.len > 2.4) r.hook.len -= 0.05; }
        else { r.vx *= 0.2; this.letGo(r); }
        return;
      }
      r.x = nx; r.y = ny; r.ground = false; r.wall = 0;
      if (ny - 0.9 < h.y + 0.4) this.letGo(r);
    }

    // ---- what a runner touches ------------------------------------------------------------------
    touch(r, can) {
      const h = this.height(r), top = r.y - h;
      const hits = (o) => r.x + C.HW > o.x && r.x - C.HW < o.x + o.w && r.y > o.y && top < o.y + o.h;
      for (const s of this.track.spikes) if (!r.safe && !r.car && hits({ x: s.x + 0.1, y: s.y + 0.45, w: s.w - 0.2, h: 0.55 })) { this.knock(r, 'spikes'); r.vy = -7; r.ground = false; }
      for (const b of this.track.boosts) if (r.ground && hits({ x: b.x, y: b.y + 0.4, w: b.w, h: 0.7 })) { if (Math.abs(r.vx) < C.BOOST - 0.5 || r.vx * b.dir < 0) this.say('boost', r); r.vx = b.dir * Math.max(C.BOOST, r.vx * b.dir); r.face = b.dir; }
      for (const b of this.track.springs) if (r.vy >= 0 && r.ground && hits({ x: b.x, y: b.y + 0.4, w: b.w, h: 0.7 })) { r.vy = -(b.v || C.SPRING); r.ground = false; r.ramp = 0; r.cut = false; r.coyote = 0; r.grip = 0; if (b.vx !== undefined) r.vx = b.vx; b.hit = this.t; this.say('spring', r); }
      for (const g of this.gates) if (!g.shut && hits(g.pad)) {
        const box = { x: g.x, y: g.y, w: g.w, h: g.h };
        if (this.runners.some((q) => !q.out && q.x + 0.5 > box.x && q.x - 0.5 < box.x + box.w && q.y > box.y && q.y - 1.6 < box.y + box.h)) continue;
        g.shut = true; g.until = this.t + g.secs; this.say('gate', r, { shut: true });
      }
      if (this.itemsOn) for (const c of this.crates) if (!c.back && hits({ x: c.x - 0.75, y: c.y - 0.75, w: 1.5, h: 1.5 })) {
        c.back = this.t + 0.45;
        if (!r.item && !r.bomb && !r.car) { r.item = this.deal(r); this.say('got', r, { item: r.item }); } else this.say('crate', r);
      }
    }

    deal(r) {
      const n = this.alive().length, back = n > 1 ? (this.place(r) - 1) / (n - 1) : 0.5;
      const list = Object.entries(SB.ITEMS).map(([k, v]) => [k, v.w[0] + (v.w[1] - v.w[0]) * back]);
      let at = this.rand() * list.reduce((a, q) => a + q[1], 0);
      for (const [k, w] of list) if ((at -= w) <= 0) return k;
      return 'banana';
    }

    knock(r, why, by) {
      if (r.out || r.safe || r.car || r.stun) return false;
      this.letGo(r);
      r.stun = C.STUN; r.safe = C.STUN + C.SAFE; r.ice = 0; r.serum = 0; r.tripped = why;
      r.vx *= 0.45;
      this.say('knock', r, { why, by: by || null });
      return true;
    }

    // ---- using an item ------------------------------------------------------------------------------
    // the nearest runner ahead (or, for the leader, nobody)
    ahead(r) { let b = null; for (const q of this.runners) if (!q.out && q !== r && q.prog > r.prog && (!b || q.prog < b.prog)) b = q; return b; }

    useItem(r) {
      if (r.bomb) { const b = r.bomb; r.bomb = null; if (this.things.includes(b)) this.explode(b); return; }
      const k = r.item;
      if (!k || r.itemWait) return;
      const add = (o) => { const t = Object.assign({ n: this.nextId++, by: r.id, born: this.t, x: r.x, y: r.y, vx: 0, vy: 0 }, o); this.things.push(t); return t; };
      r.itemWait = 0.25;
      if (k === 'boxes') {
        r.boxes = r.boxes || 3;
        add({ kind: 'box', x: r.x - r.face * 0.9, y: r.y - 0.1, vx: r.vx * 0.15 });
        if (--r.boxes > 0) { this.say('use', r, { item: k }); return; }
      }
      r.item = null; r.boxes = 0;
      this.say('use', r, { item: k });
      if (k === 'banana') add({ kind: 'banana', x: r.x - r.face * 0.9, y: r.y - 0.2, vx: -r.face * 2, vy: -5 });
      else if (k === 'missile') { const q = this.ahead(r); add({ kind: 'missile', x: r.x + r.face * 0.8, y: r.y - 1.4, a: r.face > 0 ? -0.35 : Math.PI + 0.35, at: q ? q.id : null, dir: r.face, s: r.s, life: 5 }); }
      else if (k === 'serum') r.serum = 2.4, r.vx = r.face * Math.max(Math.abs(r.vx), C.SERUM);
      else if (k === 'claw') { const q = this.ahead(r); if (q && q.prog - r.prog < 34) add({ kind: 'claw', y: r.y - 1, at: q.id, life: 1.4 }); else add({ kind: 'claw', y: r.y - 1, at: null, vx: r.face * 26, vy: -6, life: 0.4 }); }
      else if (k === 'boom') r.bomb = add({ kind: 'boom', y: r.y - 0.1, life: 9 });
      else if (k === 'shock') this.blast(r.x, r.y - 0.8, 6.5, r, 'shock');
      else if (k === 'chill') add({ kind: 'chill', dir: r.face, life: 1.1 });
      else if (k === 'ball') add({ kind: 'ball', x: r.x + r.face * 1.1, y: r.y - 0.05, vx: r.face * Math.max(19, Math.abs(r.vx) + 6), dir: r.face, life: 4 });
      else if (k === 'car') { this.letGo(r); r.car = 3; r.low = false; r.vx = r.face * C.CAR; }
    }

    // a push with no stun; also clears what's lying around
    blast(x, y, R, by, kind) {
      this.events.push({ type: kind === 'shock' ? 'shock' : 'boom', x, y, id: by ? by.id : null });
      for (const q of this.runners) {
        if (q.out || q.car || (kind === 'shock' && q === by)) continue;
        const dx = q.x - x, dy = q.y - 0.8 - y, d = Math.hypot(dx, dy);
        if (d > R) continue;
        const k = 1 - d / R * 0.5, u = d < 0.3 ? q.face : dx / d;
        this.letGo(q);
        q.vx = u * 21 * k + (q === by ? q.face * 4 : 0); q.vy = Math.min(-9 * k, (dy / (d || 1)) * 14 * k); q.ground = false; q.cut = false; q.lock = Math.max(q.lock, 0.22);
      }
      for (const t of this.things) if (t.by !== undefined && Math.hypot(t.x - x, t.y - y) < R && t.kind !== 'boom' && !(kind === 'shock' && t.kind === 'chill')) { t.dead = true; this.events.push({ type: 'pop', x: t.x, y: t.y, kind: t.kind }); }
    }
    explode(b) { b.dead = true; const r = this.runners.find((q) => q.id === b.by); if (r && r.bomb === b) r.bomb = null; this.blast(b.x, b.y - 0.4, 5.5, r, 'boom'); this.things = this.things.filter((t) => !t.dead); }

    stepThings(dt) {
      const near = (t, r, w, h) => Math.abs(t.x - r.x) < w && t.y > r.y - this.height(r) - h && t.y < r.y + h;
      const get = (id) => this.runners.find((r) => r.id === id);
      const open = (x, y) => !this.solid(Math.floor(x), Math.floor(y));
      for (const t of this.things) {
        if (t.dead) continue;
        const age = this.t - t.born;
        if (t.life !== undefined && age > t.life) { if (t.kind === 'boom') this.explode(t); else { t.dead = true; if (t.kind !== 'chill') this.events.push({ type: 'pop', x: t.x, y: t.y, kind: t.kind }); } continue; }
        if (t.kind === 'banana' || t.kind === 'box' || t.kind === 'boom' || t.kind === 'ball') {
          t.vy = Math.min(24, t.vy + C.G * dt);
          const nx = t.x + t.vx * dt, side = Math.sign(t.vx) * 0.35;
          if (!open(nx + side, t.y - 0.75)) { if (t.kind === 'ball') { t.dead = true; this.events.push({ type: 'pop', x: t.x, y: t.y, kind: 'ball' }); continue; } t.vx = 0; } else t.x = nx;
          const f = t.vy >= 0 ? this.floor(t.x, t.y, Math.max(t.y + t.vy * dt, t.y + (t.rest ? 0.25 : 0)), false) : null;
          if (f !== null) { t.y = f; t.vy = 0; t.rest = true; if (t.kind !== 'ball') t.vx = toward(t.vx, 0, 30 * dt); else if (this.rampFound) t.vx = clamp(t.vx - this.rampFound * 12 * dt, -26, 26); } else { t.y += t.vy * dt; t.rest = false; }
        }
        if (t.kind === 'banana' || t.kind === 'box') {
          for (const r of this.runners) {
            if (r.out || t.dead || (r.id === t.by && age < 0.5) || !near(t, r, 0.7, 0.25)) continue;
            if (r.car) t.dead = true;
            else if (this.knock(r, t.kind, t.by)) t.dead = true;
            if (t.dead) this.events.push({ type: 'pop', x: t.x, y: t.y, kind: t.kind });
          }
        } else if (t.kind === 'ball') {
          for (const r of this.runners) if (!r.out && r.id !== t.by && near(t, r, 0.9, 0.5)) this.knock(r, 'ball', t.by);
          for (const q of this.things) if (q.kind === 'box' && Math.hypot(q.x - t.x, q.y - t.y) < 1.1) { q.dead = true; this.events.push({ type: 'pop', x: q.x, y: q.y, kind: 'box' }); }
        } else if (t.kind === 'missile') this.fly(t, get(t.at), dt, near, open);
        else if (t.kind === 'claw') {
          const r = get(t.by), q = get(t.at);
          if (!r || r.out) { t.dead = true; continue; }
          if (!q) { t.x += t.vx * dt; t.y += t.vy * dt; continue; }
          if (q.out) { t.dead = true; continue; }
          const dx = q.x - t.x, dy = q.y - 0.8 - t.y, d = Math.hypot(dx, dy), go = 42 * dt;
          if (d <= go + 0.4) {
            t.dead = true;
            if (q.low || q.safe || q.car) { this.say('dodge', q); continue; } // sliding ducks under it
            this.swap(r, q);
          } else { t.x += dx / d * go; t.y += dy / d * go; }
        } else if (t.kind === 'chill') {
          const r = get(t.by);
          if (!r || r.out || r.stun) { t.dead = true; continue; }
          t.x = r.x; t.y = r.y - 1; t.dir = r.face;
          let len = 1; while (len < 12 && open(t.x + t.dir * len, t.y)) len += 0.5;
          t.len = len;
          for (const q of this.runners) {
            const d = (q.x - t.x) * t.dir;
            if (q === r || q.out || q.ice || q.safe || q.car || q.stun || d < 0 || d > len || t.y < q.y - this.height(q) - 0.35 || t.y > q.y + 0.35) continue;
            this.letGo(q); q.ice = 1.7; q.safe = 1.7 + C.SAFE; this.say('freeze', q, { by: r.id });
          }
        }
      }
      this.things = this.things.filter((t) => !t.dead);
    }

    swap(a, b) {
      this.letGo(a); this.letGo(b);
      for (const k of ['x', 'y', 'vx', 'vy', 'face', 'ground', 'ramp', 'low', 's', 'prog']) { const v = a[k]; a[k] = b[k]; b[k] = v; }
      for (const r of [a, b]) { r.wall = 0; r.safe = Math.max(r.safe, 0.5); }
      this.say('swap', a, { with: b.id, x2: b.x, y2: b.y });
    }

    // the missile follows the track, then goes straight for its runner when it can see them
    fly(t, q, dt, near, open) {
      const tr = this.track;
      if (!q || q.out) { let b = null; for (const r of this.runners) if (!r.out && r.id !== t.by && (!b || Math.hypot(r.x - t.x, r.y - t.y) < Math.hypot(b.x - t.x, b.y - t.y))) b = r; q = b; t.at = b ? b.id : null; }
      if (!q) { t.dead = true; return; }
      t.s = tr.near(t.x, t.y, t.s);
      let gx = q.x, gy = q.y - 0.8;
      const d = Math.hypot(gx - t.x, gy - t.y);
      let sees = d < 9;
      for (let i = 1; sees && i < d * 2; i++) if (!open(t.x + (gx - t.x) * i / (d * 2), t.y + (gy - t.y) * i / (d * 2))) sees = false;
      if (!sees) { const p = tr.point(t.s + 3.2); gx = p.x; gy = p.y - 1.3; }
      const want = Math.atan2(gy - t.y, gx - t.x);
      let turn = Math.atan2(Math.sin(want - t.a), Math.cos(want - t.a));
      t.a += clamp(turn, -5.2 * dt, 5.2 * dt);
      const v = 19;
      let nx = t.x + Math.cos(t.a) * v * dt, ny = t.y + Math.sin(t.a) * v * dt;
      t.stuck = 0;
      if (!open(nx, ny)) { // walls: slide along them; only a missile that sees its runner can crash
        if (sees) { t.dead = true; this.events.push({ type: 'pop', x: t.x, y: t.y, kind: 'missile' }); return; }
        if (open(nx, t.y)) ny = t.y; else if (open(t.x, ny)) nx = t.x; else { nx = t.x; ny = t.y; }
        t.a += clamp(turn, -9 * dt, 9 * dt);
      }
      t.x = nx; t.y = ny;
      for (const r of this.runners) if (!r.out && r.id !== t.by && near(t, r, 0.75, 0.35)) { if (r.safe && !r.car) continue; t.dead = true; this.knock(r, 'missile', t.by); this.events.push({ type: 'pop', x: t.x, y: t.y, kind: 'missile' }); return; }
    }

    // ---- the camera and the closing frame --------------------------------------------------------------
    get viewW() { return C.VIEW; }
    get viewH() { return C.VIEW / this.aspect; }
    follow(dt) {
      const L = this.leader();
      if (!L) return;
      if (this.shrinkFrom === null && (this.t > C.SHRINK_AT || (this.order.length && this.alive().length > 1))) { this.shrinkFrom = this.t; this.events.push({ type: 'shrink' }); }
      const cam = this.cam;
      if (this.shrinkFrom !== null && this.alive().length > 1) cam.f = Math.max(C.SMALLEST, 1 - (1 - C.SMALLEST) * (this.t - this.shrinkFrom) / C.SHRINK_FOR);
      // sit between everyone, as long as the leader keeps room to see ahead
      const W = this.viewW * cam.f, H = this.viewH * cam.f;
      let x0 = L.x, x1 = L.x, y0 = L.y, y1 = L.y;
      for (const r of this.runners) if (!r.out) { x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x); y0 = Math.min(y0, r.y); y1 = Math.max(y1, r.y); }
      const p = this.track.point(L.s + 5), q = this.track.point(L.s), n = Math.hypot(p.x - q.x, p.y - q.y) || 1;
      const lead = 4 * cam.f, tx = (x0 + x1) / 2 + (p.x - q.x) / n * lead, ty = (y0 + y1) / 2 - 1.2 + (p.y - q.y) / n * lead * 0.6;
      const gx = clamp(tx, L.x - W * 0.27, L.x + W * 0.27), gy = clamp(ty, L.y - 0.8 - H * 0.25, L.y - 0.8 + H * 0.25);
      const k = dt >= 1 ? 1 : 1 - Math.exp(-5.5 * dt);
      cam.x += (gx - cam.x) * k; cam.y += (gy - cam.y) * k;
      // the leader is never off the screen
      cam.x = clamp(cam.x, L.x - W * 0.42, L.x + W * 0.42);
      cam.y = clamp(cam.y, L.y - 0.8 - H * 0.36, L.y - 0.8 + H * 0.36);
      const vw = this.viewW, vh = this.viewH, t = this.track;
      if (t.w > vw) cam.vx = clamp(cam.x, vw / 2, t.w - vw / 2); else cam.vx = t.w / 2;
      if (t.h > vh) cam.vy = clamp(cam.y, vh / 2, t.h - vh / 2); else cam.vy = t.h / 2;
    }
    // what counts as on the screen: the whole view, or the closing frame inside it
    frame() {
      const c = this.cam, vw = this.viewW, vh = this.viewH, w = vw * c.f, h = vh * c.f;
      const cx = clamp(c.x, c.vx - (vw - w) / 2, c.vx + (vw - w) / 2), cy = clamp(c.y, c.vy - (vh - h) / 2, c.vy + (vh - h) / 2);
      return { x: cx - w / 2, y: cy - h / 2, w, h };
    }
    knockOut(dt) {
      if (this.winner) return;
      const f = this.frame(), lead = this.leader();
      const gone = [];
      for (const r of this.runners) {
        if (r.out || r === lead) { r.off = 0; continue; }
        const off = r.x + C.HW < f.x || r.x - C.HW > f.x + f.w || r.y < f.y || r.y - this.height(r) > f.y + f.h;
        r.off = off ? r.off + dt : 0;
        // springs throw the leader up fast, so below and above the screen there's a moment to catch up
        const side = r.x + C.HW < f.x || r.x - C.HW > f.x + f.w;
        if (r.off > (side ? 0.12 : 0.12 + 0.75 * Math.max(0, this.cam.f * 1.3 - 0.3))) gone.push(r);
      }
      if (this.t > C.LIMIT) for (const r of this.runners) if (!r.out && r !== lead && !gone.includes(r)) gone.push(r);
      gone.sort((a, b) => a.prog - b.prog);
      for (const r of gone) { this.letGo(r); r.out = true; r.outAt = this.t; this.order.push(r.id); this.say('out', r); }
      const left = this.alive();
      if (left.length === 1 && this.runners.length > 1) { this.winner = left[0].id; this.say('win', left[0]); }
    }

    poseOf(r, x) {
      if (r.ice) return 'ice';
      if (r.stun) return 'butt';
      if (r.car) return 'car';
      if (r.hook) return 'swing';
      if (r.low) return r.ground ? 'slide' : 'tuck';
      if (!r.ground) return r.hold && r.wall && r.vy > 0 && x * r.wall > 0.3 ? 'wall' : r.vy < 0 ? 'jump' : 'fall';
      return Math.abs(r.vx) > 0.6 ? 'run' : 'stand';
    }
  }
  SB.World = World;
})(typeof window !== 'undefined' ? window : globalThis);
