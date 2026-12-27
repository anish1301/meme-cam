// A sound for every meme, made from scratch with Web Audio. No recordings, no copied tunes.
// Only you hear them: they play on this computer and are never mixed into your microphone.

const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const note = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI number to Hz
const hiss = new WeakMap(); // two seconds of noise per context, reused by every sound

function noiseIn(c) {
  if (!hiss.has(c)) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    hiss.set(c, b);
  }
  return hiss.get(c);
}

// The building blocks. Times are seconds from the start of the meme. d: Infinity plays until stopped
export function kit(c, out, t0) {
  const sources = [];
  const shaped = (src, { t = 0, d, v = 0.3, a = 0.005, hold = false }, last = src) => {
    const g = c.createGain(), from = t0 + t;
    g.gain.setValueAtTime(0, from);
    g.gain.linearRampToValueAtTime(v, from + a);
    if (d !== Infinity) {
      if (hold) g.gain.setValueAtTime(v, from + Math.max(a, d * 0.75));
      g.gain.exponentialRampToValueAtTime(0.0005, from + Math.max(a + 0.01, d));
    }
    last.connect(g).connect(out);
    src.start(from);
    if (d !== Infinity) src.stop(from + d + 0.05);
    sources.push(src);
  };
  const filter = (type, f, q, to, from, d) => {
    const n = c.createBiquadFilter();
    n.type = type; n.Q.value = q;
    n.frequency.setValueAtTime(f, from);
    if (to) n.frequency.exponentialRampToValueAtTime(to, from + d);
    return n;
  };
  const k = {
    // cut: low-pass for a softer tone. wobble: [Hz, depth in cents]
    tone({ f, to, type = 'sine', cut, wobble, ...o }) {
      const src = c.createOscillator(), from = t0 + (o.t ?? 0);
      src.type = type;
      src.frequency.setValueAtTime(f, from);
      if (to) src.frequency.exponentialRampToValueAtTime(to, from + o.d);
      if (wobble) {
        const lfo = c.createOscillator(), depth = c.createGain();
        lfo.frequency.value = wobble[0]; depth.gain.value = wobble[1];
        lfo.connect(depth).connect(src.detune);
        lfo.start(from);
        if (o.d !== Infinity) lfo.stop(from + o.d + 0.05);
        sources.push(lfo);
      }
      shaped(src, o, cut ? src.connect(filter('lowpass', cut, 0.7, 0, from)) : src);
    },
    noise({ f = 1000, to, q = 1, type = 'bandpass', ...o }) {
      const src = c.createBufferSource(), from = t0 + (o.t ?? 0);
      src.buffer = noiseIn(c);
      src.loop = true;
      shaped(src, o, src.connect(filter(type, f, q, to, from, o.d)));
    },
    kick: (t, v = 0.7) => k.tone({ t, f: 150, to: 42, d: 0.28, v }),
    boom(t, v = 0.8, d = 1.1) { k.tone({ t, f: 110, to: 32, d, v }); k.tone({ t, f: 220, to: 55, d: d * 0.35, v: v * 0.35, type: 'triangle' }); k.noise({ t, d: 0.12, f: 300, type: 'lowpass', v: v * 0.5 }); },
    snare(t, v = 0.3) { k.noise({ t, d: 0.16, f: 1900, q: 0.6, v }); k.tone({ t, f: 210, to: 140, d: 0.09, v: v * 0.6, type: 'triangle' }); },
    hat: (t, v = 0.09) => k.noise({ t, d: 0.045, f: 8000, type: 'highpass', v }),
    chord: (notes, o) => notes.forEach((n) => k.tone({ ...o, f: note(n), v: o.v / notes.length })),
    bell(t, n, v = 0.16, d = 1.1) { k.tone({ t, f: note(n), d, v }); k.tone({ t, f: note(n) * 2.76, d: d * 0.4, v: v * 0.3 }); },
    brass(t, notes, d, v = 0.4) { k.chord(notes, { t, d, v, type: 'sawtooth', cut: 1900, a: 0.025, hold: true }); },
    pluck: (t, n, v = 0.2, d = 0.7) => k.tone({ t, f: note(n), d, v, type: 'triangle' }),
    stop(at) { for (const s of sources) try { s.stop(at); } catch { /* never started */ } },
  };
  return k;
}

const caw = (k, t, pitch, v) => {
  k.tone({ t, f: 720 * pitch, to: 430 * pitch, d: 0.26, v, type: 'sawtooth', cut: 1900, a: 0.02, hold: true, wobble: [70, 170] });
  k.noise({ t, d: 0.24, f: 1400 * pitch, q: 3, v: v * 1.1, a: 0.02 });
};
const honk = (k, t, d) => {
  k.tone({ t, f: 330, to: 270, d, v: 0.22, type: 'sawtooth', cut: 1500, a: 0.015, hold: true, wobble: [28, 60] });
  k.tone({ t, f: 495, to: 400, d, v: 0.12, type: 'square', cut: 1800, a: 0.015, hold: true });
};
const groove = (k, from, beats, step, bass) => {
  for (let i = 0; i < beats; i++) {
    const t = from + i * step;
    if (i % 4 === 0 || i % 8 === 3) k.kick(t, 0.55);
    if (i % 4 === 2) k.snare(t, 0.22);
    k.hat(t); k.hat(t + step / 2, 0.05);
    k.tone({ t, f: note(bass[i % bass.length]), d: step * 0.9, v: 0.26, type: 'triangle', hold: true });
  }
};

// Each gets the kit. The vanishing ones also get true when you are coming back.
export const SOUNDS = {
  code(k) { // booting up
    for (let i = 0; i < 16; i++) k.tone({ t: i * 0.055, f: 500 + 1500 * rand(i + 2), d: 0.045, v: 0.12, type: 'square', cut: 3000 });
    k.tone({ f: 60, to: 240, d: 1, v: 0.25, type: 'sawtooth', cut: 500, a: 0.2, hold: true });
    k.boom(0.95, 0.5, 1);
    k.bell(0.95, 81, 0.12, 1.2);
  },
  snap(k, back) {
    if (back) {
      k.noise({ d: 2.3, f: 250, to: 3500, q: 0.8, v: 0.25, a: 1.6 });
      [57, 64, 69, 76].forEach((n, i) => k.bell(1.7 + i * 0.09, n, 0.12));
      return;
    }
    k.noise({ d: 0.05, f: 2600, q: 1.2, v: 0.9, a: 0.001 });
    k.tone({ f: 1500, to: 500, d: 0.05, v: 0.4, a: 0.001 });
    k.boom(0.12, 0.45, 1.6);
    k.noise({ t: 0.3, d: 4, f: 3200, to: 350, q: 0.7, v: 0.22, a: 0.9 });
    k.chord([45, 52, 57, 60], { t: 0.3, d: 3.8, v: 0.22, a: 0.8 });
  },
  crows(k, back) {
    const n = back ? 5 : 11, span = back ? 1.5 : 2.6;
    for (let i = 0; i < n; i++) caw(k, 0.05 + span * (i + rand(i) * 0.7) / n, 0.8 + 0.5 * rand(i + 9), 0.13);
    for (let i = 0; i < span * 13; i++) k.noise({ t: i / 13 + rand(i) * 0.03, d: 0.07, f: 500 + 400 * rand(i + 5), q: 0.7, v: 0.2 * (1 - i / span / 16) });
    k.tone({ f: back ? 48 : 75, to: back ? 75 : 45, d: span, v: 0.35, a: 0.1 });
  },
  chakra(k) { // hums for as long as the finger is up
    k.chord([49, 56, 61], { d: 2.6, v: 0.4, type: 'sawtooth', cut: 700, a: 0.7, hold: true });
    [73, 80, 85].forEach((n, i) => k.bell(0.5 + i * 0.12, n, 0.14, 2));
    k.tone({ t: 0.3, f: note(49), d: Infinity, v: 0.16, a: 0.8, wobble: [5, 12] });
    k.tone({ t: 0.3, f: note(56), d: Infinity, v: 0.09, a: 1, wobble: [7, 20] });
    k.tone({ t: 0.3, f: note(73), d: Infinity, v: 0.035, a: 1, wobble: [9, 60] });
    k.noise({ t: 0.3, d: Infinity, f: 2400, q: 6, v: 0.09, a: 1 });
  },
  cinema(k) {
    k.boom(0, 0.6, 1.8);
    k.chord([38, 50, 57, 62, 65], { d: 2, v: 0.5, type: 'sawtooth', cut: 1100, a: 0.5, hold: true });
    k.chord([34, 50, 58, 62, 65], { t: 1.8, d: 1.1, v: 0.5, type: 'sawtooth', cut: 1400, a: 0.2, hold: true });
    k.boom(2.8, 0.5, 1.5);
    k.chord([38, 50, 57, 62, 66, 74], { t: 2.8, d: 1.7, v: 0.6, type: 'sawtooth', cut: 2000, a: 0.12, hold: true });
  },
  sixseven(k) { // one bounce each time the numbers swap
    for (let i = 0; i < 11; i++) {
      const t = (Math.PI / 2 + i * Math.PI) / 9, up = i % 2;
      k.tone({ t, f: up ? 330 : 220, to: up ? 620 : 410, d: 0.2, v: 0.35, type: 'triangle' });
      k.kick(t, 0.4);
      k.hat(t + Math.PI / 18);
    }
  },
  glasses(k) {
    k.tone({ f: 1300, to: 300, d: 1.45, v: 0.13, type: 'square', cut: 1500, hold: true });
    k.boom(1.5, 0.5, 0.6);
    groove(k, 1.75, 16, 0.22, [40, 40, 52, 40, 43, 43, 45, 47]);
    [[0, 64], [2, 67], [3, 71], [6, 69], [8, 64], [10, 67], [11, 74], [14, 71]].forEach(([i, n]) => k.tone({ t: 1.75 + i * 0.22, f: note(n), d: 0.2, v: 0.09, type: 'square', cut: 2400, hold: true }));
  },
  continued(k) {
    k.noise({ d: 0.1, f: 700, to: 2600, q: 4, v: 0.7 });
    k.noise({ t: 0.1, d: 0.2, f: 2600, to: 350, q: 4, v: 0.7 });
    [57, 64, 69, 72, 71, 67, 64, 60, 62, 65, 69, 74, 72, 69, 65].forEach((n, i) => k.pluck(0.45 + i * 0.2, n, 0.22, 0.9));
    [45, 45, 38].forEach((n, i) => k.pluck(0.45 + i * 1.6 * 0.75, n, 0.3, 1.3));
    k.brass(3.5, [45, 57, 60, 64], 1.2, 0.35);
  },
  shock(k) { [0, 0.18, 0.42].forEach((t, i) => k.boom(t, 0.4 + i * 0.22, i === 2 ? 1.9 : 0.3)); },
  noice(k) {
    k.tone({ t: 0.1, f: 280, to: 1100, d: 0.09, v: 0.45 });
    k.kick(0.14, 0.5);
    [72, 76, 79, 84, 88].forEach((n, i) => k.bell(0.22 + i * 0.07, n, 0.16, 1.4));
  },
  thug(k) {
    [0.2, 0.9, 1.6].forEach((t) => { k.tone({ t, f: 900, to: 250, d: 0.55, v: 0.07, type: 'square', cut: 1300 }); k.boom(t + 0.55, 0.4, 0.3); });
    for (let i = 0; i < 3; i++) k.bell(2.17 + i * 0.06, 91 + i * 3, 0.07, 0.4); // the chain
    k.noise({ t: 2.4, d: 0.45, f: 3000, to: 1200, v: 0.18, a: 0.1 }); // the smoke
    groove(k, 2.9, 10, 0.25, [33, 33, 45, 33, 36, 36, 31, 31]);
    [81, 80, 76, 81, 84].forEach((n, i) => k.tone({ t: 2.9 + i * 0.5, f: note(n), d: 0.45, v: 0.07, hold: true, wobble: [6, 25] }));
    k.boom(5.4, 0.55, 1.4);
    [[5.4, [48, 55, 60, 64], 0.4], [5.85, [50, 57, 62, 65], 0.4], [6.3, [53, 60, 65, 69], 0.4], [6.75, [48, 55, 60, 67, 72], 2.4]].forEach(([t, n, d]) => k.brass(t, n, d, 0.45));
    k.kick(6.3, 0.5); k.kick(6.75, 0.6);
  },
  victory(k) {
    [[0.1, [60, 64], 0.16], [0.3, [60, 64], 0.16], [0.5, [64, 67], 0.16], [0.7, [67, 72], 0.5], [1.25, [65, 69], 0.2], [1.5, [67, 72, 76, 79], 2.2]].forEach(([t, n, d]) => { k.brass(t, n, d, 0.42); k.snare(t, 0.16); });
    k.boom(1.5, 0.5, 1.4);
    for (let i = 0; i < 40; i++) k.noise({ t: 1.6 + i * 0.06, d: 0.09, f: 900 + 900 * rand(i), q: 0.8, v: 0.14 * (1 - i / 44) }); // applause
  },
  heart(k) {
    [72, 76, 79, 83, 81, 79, 76, 74, 77, 81, 84, 83, 79].forEach((n, i) => k.bell(0.1 + i * 0.32, n, 0.17, 1.5));
    [[0, [48, 55, 64]], [1.28, [45, 52, 60]], [2.56, [41, 53, 57]], [3.5, [48, 55, 64]]].forEach(([t, n]) => k.chord(n, { t, d: 1.5, v: 0.28, a: 0.15 }));
    for (let i = 0; i < 6; i++) { k.kick(0.1 + i * 0.785, 0.3); k.kick(0.3 + i * 0.785, 0.2); }
  },
  damage(k) {
    k.boom(0.05, 0.9, 1);
    k.noise({ t: 0.05, d: 0.25, f: 1500, to: 300, q: 0.6, v: 0.5 });
    for (let i = 0; i < 6; i++) { k.tone({ t: 0.3 + i * 0.32, f: 750 - i * 70, to: 260, d: 0.13, v: 0.16, type: 'square', cut: 2200 }); k.kick(0.3 + i * 0.32, 0.25); }
    [58, 57, 56].forEach((n, i) => k.brass(1 + i * 0.4, [n, n - 12], 0.34, 0.32)); // sad trombone
    k.tone({ t: 2.2, f: note(55), to: note(52), d: 1.2, v: 0.2, type: 'sawtooth', cut: 1300, hold: true, wobble: [6, 70] });
  },
  goose(k) {
    for (let i = 1; i <= 5; i++) { k.noise({ t: i * Math.PI / 11, d: 0.06, f: 420, q: 1.5, v: 0.6 }); k.pluck(i * Math.PI / 11, i % 2 ? 45 : 48, 0.18, 0.2); }
    honk(k, 1.6, 0.3);
    honk(k, 1.96, 0.38);
    k.brass(2.4, [44, 47, 50], 0.25, 0.35);
    k.boom(2.75, 0.7, 1.8);
    k.brass(2.75, [38, 44, 50, 53], 1.8, 0.45);
    k.tone({ t: 2.75, f: 3100, to: 4300, d: 0.9, v: 0.05 }); // the knife
  },
  what(k) { // everything stops, then a puzzled "hmm?"
    k.noise({ d: 0.1, f: 700, to: 2600, q: 4, v: 0.7 });
    k.noise({ t: 0.1, d: 0.16, f: 2600, to: 400, q: 4, v: 0.7 });
    k.kick(0.35, 0.6);
    for (const t of [0.7, 3.3]) { k.tone({ t, f: 190, to: 175, d: 0.24, v: 0.25, type: 'sawtooth', cut: 700, a: 0.04, hold: true }); k.tone({ t: t + 0.26, f: 180, to: 330, d: 0.4, v: 0.3, type: 'sawtooth', cut: 900, a: 0.04, hold: true }); }
    [57, 60, 63, 62, 57, 60, 66, 65, 57, 60, 63, 69].forEach((n, i) => k.pluck(1.5 + i * 0.3 + (i > 5 ? 0.6 : 0), n, 0.24, 0.3)); // tiptoeing
  },
  sweat(k) {
    for (let t = 0.1, gap = 0.85; t < 6.4; t += gap, gap = Math.max(0.36, gap * 0.92)) { k.kick(t, 0.5); k.kick(t + 0.14, 0.32); }
    k.tone({ t: 0.6, f: note(76), to: note(82), d: 6, v: 0.05, type: 'sawtooth', cut: 2500, a: 1.5, hold: true, wobble: [11, 45] });
    k.tone({ t: 0.6, f: note(77), to: note(83), d: 6, v: 0.04, type: 'sawtooth', cut: 2500, a: 1.5, hold: true, wobble: [12, 45] });
    for (let i = 0; i < 11; i++) k.tone({ t: 1.2 + i * 0.47 + rand(i) * 0.2, f: 700 + 500 * rand(i + 4), to: 1900, d: 0.07, v: 0.16 }); // drips
  },
};

// The shared way out: a volume and a limiter, so stacked sounds can't clip
export function master(c) {
  const g = c.createGain(), limit = c.createDynamicsCompressor();
  g.gain.value = 0.6;
  limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.15;
  g.connect(limit).connect(c.destination);
  return g;
}

// Plays along with an engine. Returns { on }, which can be flipped at any time.
export function addSound(engine) {
  let c = null, out = null, playing = null, turn = 0, wanted = true;
  const stop = () => {
    turn++;
    if (!playing) return;
    const { bus, k, watch } = playing, now = c.currentTime;
    playing = null;
    clearInterval(watch);
    bus.gain.setTargetAtTime(0, now, 0.05);
    k.stop(now + 0.4);
    setTimeout(() => bus.disconnect(), 600);
  };
  const play = async (name, back) => {
    const mine = ++turn;
    c ??= new AudioContext();
    out ??= master(c);
    // Chrome keeps a page silent until you click on it. Skip the sound then, rather than play it late
    if (c.state !== 'running') await Promise.race([c.resume(), new Promise((done) => setTimeout(done, 250))]);
    if (c.state !== 'running' || mine !== turn) return;
    const bus = c.createGain(), k = kit(c, bus, c.currentTime + 0.01);
    bus.connect(out);
    SOUNDS[name](k, back);
    // The camera can stop in the middle of a meme, and no more frames means nobody says stop
    const watch = setInterval(() => { if (performance.now() - engine.last > 1500) stop(); }, 500);
    playing = { bus, k, watch };
  };
  engine.onEffect = (fx) => {
    stop();
    if (fx && wanted && SOUNDS[fx.name]) play(fx.name, fx.phase === 'in').catch((e) => console.warn('Meme Cam: no sound', e));
  };
  return { get on() { return wanted; }, set on(v) { wanted = v; if (!v) stop(); } };
}
