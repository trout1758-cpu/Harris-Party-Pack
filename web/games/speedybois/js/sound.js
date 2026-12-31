// Speedy Bois — the sound effects, made from scratch with Web Audio.
//   SFX.play(name, { v })   SFX.on / SFX.set(bool): remembered on this screen
(function () {
  'use strict';
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, out = null, noise = null;
  const last = {};
  const level = () => (SFX.on ? 0.55 * (get('hpp-volume') === null ? 0.8 : +get('hpp-volume') || 0) : 0);
  function wake() {
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      const c = ctx.createDynamicsCompressor();
      out.connect(c).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  // a note that slides from f to f2
  function tone(type, f, f2, len, v, at = 0) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(type, f, f2, len, v, q = 1, at = 0) {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.8); s.stop(t + len + 0.02);
  }
  const MAKE = {
    jump() { tone('triangle', 240, 470, 0.12, 0.17); hiss('bandpass', 900, 1700, 0.1, 0.07, 2); },
    airjump() { tone('square', 380, 820, 0.12, 0.09); hiss('bandpass', 1400, 2600, 0.08, 0.16); },
    walljump() { tone('square', 300, 640, 0.12, 0.1); hiss('bandpass', 900, 500, 0.06, 0.2); },
    land() { hiss('lowpass', 500, 120, 0.09, 0.32); },
    slide() { hiss('bandpass', 1800, 700, 0.28, 0.14, 2); },
    hook() { tone('triangle', 1300, 700, 0.07, 0.24); hiss('highpass', 3000, 5000, 0.05, 0.12); },
    hookmiss() { hiss('bandpass', 1400, 2600, 0.08, 0.07, 3); },
    unhook() { hiss('bandpass', 700, 1700, 0.14, 0.13, 2); },
    boost() { hiss('bandpass', 500, 3200, 0.3, 0.25, 1.5); tone('sawtooth', 180, 620, 0.25, 0.07); },
    spring() { tone('sine', 170, 900, 0.32, 0.35); tone('sine', 260, 1300, 0.26, 0.12, 0.04); },
    knock() { tone('square', 320, 70, 0.3, 0.17); hiss('lowpass', 1600, 200, 0.18, 0.5); tone('sine', 900, 500, 0.4, 0.1, 0.1); },
    bump() { tone('triangle', 150, 60, 0.1, 0.3); },
    got() { [587, 698, 880].forEach((f, i) => tone('triangle', f, f, 0.12, 0.15, i * 0.05)); },
    crate() { tone('square', 880, 990, 0.06, 0.05); },
    use() { hiss('bandpass', 700, 1500, 0.1, 0.18, 2); tone('triangle', 500, 340, 0.1, 0.16); },
    missile() { hiss('bandpass', 600, 2600, 0.6, 0.5, 1.4); tone('sawtooth', 210, 90, 0.35, 0.12); for (const a of [0, 0.12, 0.24]) tone('square', 1480, 1480, 0.05, 0.06, a); },
    serum() { tone('sine', 220, 1100, 0.35, 0.2); hiss('bandpass', 400, 4000, 0.5, 0.35, 1.2); tone('sawtooth', 120, 700, 0.45, 0.09); },
    car() { tone('sawtooth', 70, 190, 0.7, 0.2); tone('sawtooth', 105, 285, 0.7, 0.12); hiss('bandpass', 1500, 2600, 0.35, 0.22, 5); },
    ball() { tone('sine', 90, 70, 0.7, 0.4); hiss('lowpass', 260, 180, 0.7, 0.35); tone('triangle', 640, 610, 0.12, 0.1); },
    chill() { hiss('highpass', 5200, 2600, 0.9, 0.12); [1900, 2400, 2900].forEach((f, i) => tone('sine', f, f * 0.96, 0.4, 0.05, i * 0.07)); },
    freeze() { [2600, 3300, 2100].forEach((f, i) => tone('triangle', f, f * 0.7, 0.2, 0.09, i * 0.04)); },
    claw() { hiss('highpass', 2600, 5200, 0.12, 0.16); tone('triangle', 420, 1700, 0.2, 0.22); tone('square', 1900, 1500, 0.05, 0.08, 0.02); },
    swap() { tone('sine', 1400, 300, 0.16, 0.24); tone('sine', 300, 1400, 0.16, 0.2, 0.1); },
    dodge() { hiss('bandpass', 2000, 900, 0.12, 0.2, 2); },
    boom() { hiss('lowpass', 2600, 60, 0.7, 1.1); tone('sine', 150, 32, 0.6, 0.7); },
    shock() { tone('sine', 95, 38, 0.55, 0.6); tone('sawtooth', 900, 120, 0.35, 0.1); hiss('bandpass', 2400, 300, 0.4, 0.4, 1.2); },
    pop() { tone('sine', 520, 160, 0.09, 0.2); },
    gate() { tone('square', 140, 70, 0.14, 0.18); hiss('lowpass', 900, 200, 0.12, 0.3); },
    out() { tone('square', 620, 80, 0.55, 0.15); tone('sawtooth', 410, 55, 0.55, 0.09, 0.04); hiss('lowpass', 1200, 90, 0.4, 0.5, 1, 0.1); },
    shrink() { for (const a of [0, 0.26, 0.52]) tone('square', 740, 740, 0.13, 0.1, a); },
    count() { tone('square', 440, 440, 0.16, 0.13); },
    go() { tone('square', 880, 880, 0.45, 0.13); tone('square', 1320, 1320, 0.45, 0.06); },
    join() { tone('triangle', 440, 440, 0.09, 0.2); tone('triangle', 660, 660, 0.14, 0.2, 0.08); },
    tick() { tone('triangle', 900, 900, 0.04, 0.12); },
  };
  const SFX = window.SFX = {
    on: get('sb-sounds') !== 'off',
    set(on) { SFX.on = !!on; try { localStorage.setItem('sb-sounds', on ? 'on' : 'off'); } catch (e) { /* private mode */ } },
    play(name) {
      if (!SFX.on || !ctx || ctx.state !== 'running' || !MAKE[name]) return;
      const now = ctx.currentTime;
      if (now - (last[name] || -1) < 0.045) return; // six feet landing at once is one thud
      last[name] = now;
      out.gain.value = level();
      MAKE[name]();
    },
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, wake, true);
  setTimeout(wake, 0);
})();
