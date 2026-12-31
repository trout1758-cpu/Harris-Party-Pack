// Speedy Bois — CPU runners. They look a little way ahead and press the same buttons people do.
(function (root) {
  'use strict';
  const SB = root.SB = root.SB || {}, T = SB.T;

  class Bot {
    // skill: 0 (clumsy) to 1
    constructor(seed, skill = 0.6) {
      this.rand = SB.rng(seed);
      this.skill = skill;
      this.in = { x: 0, jump: false, slide: false, hook: false, jumps: 0, items: 0, hooks: 0 };
      this.dir = 0; this.jumpFor = 0; this.wait = 0; this.stuck = 0; this.lastS = 0; this.blind = 0; this.useAt = 0; this.back = 0;
    }
    think(w, id, dt) {
      const r = w.runners.find((q) => q.id === id), i = this.in, tr = w.track;
      if (!r || r.out) return i;
      const to = tr.point(r.s + 2.6), far = tr.point(r.s + 5);
      let dir = Math.abs(to.x - r.x) > 0.7 ? Math.sign(to.x - r.x) : Math.abs(far.x - r.x) > 0.7 ? Math.sign(far.x - r.x) : this.dir || 1;
      this.dir = dir;
      this.wait = Math.max(0, this.wait - dt); this.jumpFor = Math.max(0, this.jumpFor - dt); this.blind = Math.max(0, this.blind - dt); this.back = Math.max(0, this.back - dt);
      // stuck: back off a little and jump
      this.stuck = Math.abs(r.prog - this.lastS) > 0.6 ? 0 : this.stuck + dt;
      if (!this.stuck) this.lastS = r.prog;
      if (this.stuck > 1.3 && !r.stun && !r.ice) { this.stuck = 0.5; this.back = 0.28; this.jump(0.3); }
      i.x = (this.back ? -dir : dir) * (0.68 + 0.09 * this.skill);
      // now and then a CPU runner isn't looking
      if (!this.blind && this.rand() < dt * 0.22 * (1 - this.skill)) this.blind = 0.35;

      const hint = (a) => tr.hints.some((h) => h.act === a && r.x > h.x && r.x < h.x + h.w && r.y > h.y && r.y <= h.y + h.h + 0.1);
      i.slide = hint('slide') && r.ground;
      // ---- the grapple
      if (r.hook) {
        i.hook = (r.x - r.hook.x) * r.face < r.hook.len * 0.6;
      } else if (i.hook && this.wait) { /* rope on its way */ } else {
        i.hook = false;
        if (hint('hook') && !this.blind) this.reach = 0.7;
        if (this.reach > 0) {
          this.reach -= dt;
          if (r.ground && !this.wait) { this.jump(0.2); this.wait = 0.12; }
          else if (!r.ground && !this.wait && !r.hookWait) { i.hook = true; i.hooks++; this.wait = 0.1; }
        }
      }
      // ---- jumping
      const v = Math.abs(r.vx), look = 0.9 + v * 0.13;
      if (!i.slide && !r.hook && !this.blind) {
        let need = false, high = false;
        for (let d = 0.6; d <= look; d += 0.4) {
          const tx = Math.floor(r.x + dir * d), ty = Math.floor(r.y - 0.5);
          if (w.solid(tx, ty) && !this.rampTo(w, r, dir, d)) { need = true; if (w.solid(tx, ty - 2)) high = true; break; }
        }
        for (const s of tr.spikes) if (Math.abs(s.y + 1 - r.y) < 2.2 && (dir > 0 ? s.x + s.w > r.x && s.x - r.x < look : s.x < r.x && r.x - s.x - s.w < look)) need = true;
        for (const q of w.things) if ((q.kind === 'banana' || q.kind === 'box') && Math.abs(q.y - r.y) < 1 && (q.x - r.x) * dir > 0 && (q.x - r.x) * dir < look && this.skill > 0.45) need = true;
        // the way goes on higher up, across a gap
        if (r.ground && to.y < r.y - 0.8 && !r.ramp && !this.rampTo(w, r, dir, 2) && !w.solid(Math.floor(r.x + dir * 1.2), Math.floor(r.y + 0.5))) need = high = true;
        if (need && r.ground) this.jump(high ? 0.45 : 0.3);
        else if (!r.ground && !r.wall && r.again && r.vy > 1 && this.skill > 0.4 && to.y < r.y - 1.2) this.jump(0.4); // falling short: once more
        else if (!r.ground && r.wall && r.vy > 0) { // up it if that's the way, otherwise let go and drop
          if (!hint('slide') && (to.y < r.y - 1 || w.lip(r))) this.jump(0.45); else i.x = 0;
        }
      }
      i.jump = this.jumpFor > 0;
      // ---- items
      if ((r.item || r.bomb) && !r.stun && !r.ice) {
        if (!this.useAt) this.useAt = w.t + 0.4 + this.rand() * 2.2;
        if (w.t > this.useAt && this.worth(w, r)) { i.items++; this.useAt = 0; }
      } else this.useAt = 0;
      return i;
    }
    jump(hold) { this.in.jumps++; this.jumpFor = hold; }
    rampTo(w, r, dir, d) {
      for (let k = 0; k <= d + 0.01; k += 0.4) { const x = Math.floor(r.x + dir * k), y = Math.floor(r.y - 0.02); if (SB.RAMP[w.tile(x, y)] || SB.RAMP[w.tile(x, y - 1)]) return true; }
      return false;
    }
    worth(w, r) {
      const others = w.runners.filter((q) => !q.out && q !== r), ahead = others.some((q) => q.prog > r.prog), close = others.some((q) => Math.hypot(q.x - r.x, q.y - r.y) < 6), late = w.t > this.useAt + 5;
      if (r.bomb) return close || late;
      if (r.item === 'banana' || r.item === 'boxes') return r.ground && others.some((q) => q.prog < r.prog && r.prog - q.prog < 14) || late;
      if (r.item === 'shock') return close || late;
      if (r.item === 'missile' || r.item === 'claw' || r.item === 'chill' || r.item === 'ball') return ahead || late;
      return r.ground;
    }
  }
  SB.Bot = Bot;
})(typeof window !== 'undefined' ? window : globalThis);
