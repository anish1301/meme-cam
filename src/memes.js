// The memes that decorate you rather than hide you. Everything is drawn here, no image files.
// draw() works in viewer space: x runs left to right as the person watching sees it.
const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => 1 - (1 - clamp(n)) ** 3;
const fade = (t, length, out = 0.4) => clamp((length - t) / out);
const HEAVY = 'Impact, "Haettenschweiler", "Arial Black", sans-serif';

// Call apps trim the sides of your video to fit their tiles, so words stay inside the middle square
export const safeWidth = (w, h) => Math.min(w * 0.88, h * 0.9);

export function text(c, str, x, y, size, { style = '', font = HEAVY, fill = '#fff', stroke = '#000', width = 0.12, spacing = 0, fit = Infinity } = {}) {
  const set = () => { c.font = `${style} ${size}px ${font}`; c.letterSpacing = `${spacing}px`; };
  set();
  const wide = c.measureText(str).width + (stroke ? size * width : 0);
  if (wide > fit) { size *= fit / wide; spacing *= fit / wide; set(); }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (stroke) { c.lineWidth = size * width; c.strokeStyle = stroke; c.strokeText(str, x, y); }
  c.fillStyle = fill;
  c.fillText(str, x, y);
}

const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const bounce = (t) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(t * 16)); // overshoots, then settles

function sparkle(c, x, y, r, turn) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * 0.16 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  c.closePath();
  c.fillStyle = '#fff';
  c.shadowColor = '#ffd76a';
  c.shadowBlur = r * 0.5;
  c.fill();
  c.restore();
}

function heart(c, x, y, r, turn, fill) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(r, r);
  c.beginPath();
  c.moveTo(0, 0.95);
  c.bezierCurveTo(-1.5, -0.1, -0.85, -1.15, 0, -0.45);
  c.bezierCurveTo(0.85, -1.15, 1.5, -0.1, 0, 0.95);
  c.fillStyle = fill;
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.45)';
  c.beginPath(); c.ellipse(-0.48, -0.38, 0.2, 0.12, -0.7, 0, Math.PI * 2); c.fill();
  c.restore();
}

const LENS = ['XXoXoXXXXX', 'XXXoXoXXXX', '.XXXXXXXX.', '..XXXXXX..'];
const SHADES = ['X'.repeat(28), ...LENS.map((l) => `..${l}....${l}..`)];

export const MEMES = {
  cinema: {
    look: (t, L) => { const k = clamp(t / 0.35) * fade(t, L); return { bw: k, zoom: 1 + 0.05 * ease(t / L) * k }; },
    draw(c, w, h, t, L) {
      const k = ease(t / 0.5) * fade(t, L), bar = h * 0.075 * k;
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, bar);
      c.fillRect(0, h - bar, w, bar);
      c.globalAlpha = clamp((t - 0.6) / 0.5) * fade(t, L);
      text(c, 'ABSOLUTE CINEMA', w / 2, h * 0.76, h * 0.12, { fit: safeWidth(w, h), font: 'Didot, "Bodoni 72", Georgia, serif', width: 0.05, spacing: h * 0.012 });
      c.globalAlpha = 1;
    },
  },
  sixseven: {
    look: () => ({}),
    draw(c, w, h, t, L, { hands }) {
      const pop = ease(t / 0.25) * fade(t, L, 0.25), beat = Math.sin(t * 9);
      if (!pop) return;
      [['6', -1, '#ffd23f'], ['7', 1, '#3fd0ff']].forEach(([digit, side, fill], i) => {
        const at = hands[i] ?? { x: 0.5 + side * 0.25, y: 0.6 };
        c.save();
        c.translate(at.x * w, Math.max(h * 0.2, at.y * h - h * 0.26 + beat * side * h * 0.05));
        c.rotate(side * 0.12 + beat * 0.12);
        c.scale(pop, pop);
        text(c, digit, 0, 0, h * 0.34, { fill });
        c.restore();
      });
    },
  },
  glasses: {
    look: () => ({}),
    draw(c, w, h, t, L, { eyes }) {
      const [a, b] = eyes ?? [{ x: 0.44, y: 0.4 }, { x: 0.56, y: 0.4 }];
      const ax = a.x * w, ay = a.y * h, bx = b.x * w, by = b.y * h;
      const cell = Math.hypot(bx - ax, by - ay) * 0.82 / 14, drop = clamp(t / 1.5);
      const out = fade(t, L);
      c.save();
      c.globalAlpha = out;
      // Falls in steps, like the low-frame-rate original
      c.translate((ax + bx) / 2, (ay + by) / 2 * (Math.floor(drop * 14) / 14) - (drop < 1 ? cell * 4 : 0));
      c.rotate(Math.atan2(by - ay, bx - ax));
      SHADES.forEach((row, y) => [...row].forEach((p, x) => {
        if (p === '.') return;
        c.fillStyle = p === 'o' ? '#fff' : '#000';
        c.fillRect((x - 14) * cell, (y - 2.2) * cell, cell * 1.04, cell * 1.04);
      }));
      c.restore();
      if (t > 1.7) { c.globalAlpha = out; text(c, 'DEAL WITH IT', w / 2, h * 0.78, h * 0.13, { fit: safeWidth(w, h) }); c.globalAlpha = 1; }
    },
  },
  continued: {
    freeze: true,
    look: (t, L) => ({ sepia: clamp(t / 0.25) * fade(t, L, 0.2), zoom: 1 + 0.05 * ease(t / L) }),
    draw(c, w, h, t, L) {
      const s = safeWidth(w, h) / 640, len = 560 * s, x = (w - safeWidth(w, h)) / 2 - (1 - ease((t - 0.35) / 0.45)) * (w / 2 + len), y = h * 0.8, half = 34 * s;
      c.save();
      c.globalAlpha = fade(t, L, 0.2);
      c.translate(x, y);
      c.beginPath();
      [[0, 0], [90, -62], [90, -34], [560, -34], [540, 0], [560, 34], [90, 34], [90, 62]].forEach(([px, py]) => c.lineTo(px * s, py * s));
      c.closePath();
      c.fillStyle = '#e9d9b0';
      c.strokeStyle = '#1c130b';
      c.lineWidth = 7 * s;
      c.lineJoin = 'round';
      c.stroke();
      c.fill();
      text(c, 'TO BE CONTINUED', 312 * s, 3 * s, half * 1.3, { style: 'italic 900', font: 'Georgia, serif', fill: '#1c130b', stroke: null });
      c.restore();
    },
  },
  shock: {
    look(t, L) {
      const k = fade(t, L, 0.25);
      const steps = t < 0.18 ? 1.25 : t < 0.42 ? 1.6 : 2.1; // three hard punches in
      return { zoom: 1 + (steps - 1) * k, lines: clamp((t - 0.3) / 0.15) * k, shake: Math.max(0, 1 - Math.abs(t - 0.5) / 0.35) };
    },
    draw() {},
  },
  noice: {
    look: (t, L) => ({ lines: 0.55 * clamp((t - 0.15) / 0.1) * fade(t, L), shake: 0.5 * clamp(1 - Math.abs(t - 0.22) / 0.2) }),
    draw(c, w, h, t, L, { hands }) {
      const k = bounce(t - 0.12), out = fade(t, L, 0.3), at = [...hands].sort((a, b) => (a.thumb.y - a.y) - (b.thumb.y - b.y))[0]?.thumb; // the hand with its thumb up
      c.globalAlpha = out;
      if (at) [[0, 0, 0.11, 0.25], [0.09, -0.07, 0.05, 0.45], [-0.08, -0.09, 0.06, 0.6]].forEach(([dx, dy, r, from]) => {
        const s = Math.sin(clamp((t - from) / 0.9) * Math.PI);
        if (s > 0) sparkle(c, at.x * w + dx * h, at.y * h + dy * h, r * h * s, t * 1.5);
      });
      if (k > 0) {
        c.save();
        c.translate(w / 2, h * 0.76);
        c.rotate(-0.06);
        c.scale(k, k);
        text(c, 'NOICE', 0, 0, h * 0.24, { fill: '#ffd23f', fit: safeWidth(w, h) });
        c.restore();
      }
      c.globalAlpha = 1;
    },
  },
  victory: {
    look: () => ({}),
    draw(c, w, h, t, L) {
      const out = fade(t, L), k = bounce(t - 0.2), fit = safeWidth(w, h);
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, 'rgba(20,90,255,.5)'); sky.addColorStop(0.45, 'rgba(40,140,255,.08)'); sky.addColorStop(1, 'rgba(10,50,200,.5)');
      c.globalAlpha = clamp(t / 0.3) * out;
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { // confetti
        const y = (t * (0.28 + 0.3 * rand(i)) - 0.6 * rand(i + 200)) * h * 1.3;
        if (y < 0) continue;
        c.save();
        c.translate((rand(i + 400) + Math.sin(t * 2 + i) * 0.02) * w, y);
        c.rotate(t * 3 * (rand(i) - 0.5) + i);
        c.scale(1, Math.cos(t * 6 + i));
        c.fillStyle = ['#ffd23f', '#3fd0ff', '#ffffff', '#ff5d8f', '#8cff66'][i % 5];
        c.fillRect(-h * 0.009, -h * 0.005, h * 0.018, h * 0.01);
        c.restore();
      }
      if (k > 0) {
        c.save();
        c.translate(w / 2, h * 0.7);
        c.rotate(-0.04);
        c.scale(k, k);
        text(c, '#1', 0, -h * 0.16, h * 0.13, { style: 'italic', fill: '#ffd23f', stroke: '#0b2a7a' });
        text(c, 'VICTORY ROYALE', 0, 0, h * 0.17, { style: 'italic', stroke: '#0b2a7a', width: 0.16, fit });
        c.restore();
      }
      c.globalAlpha = 1;
    },
  },
  heart: {
    look: () => ({}),
    draw(c, w, h, t, L, { hands }) {
      const out = fade(t, L), [a, b] = hands;
      const x = (a && b ? (a.x + b.x) / 2 : 0.5) * w, y = (a && b ? (a.y + b.y) / 2 : 0.6) * h;
      const blush = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.65);
      blush.addColorStop(0, 'rgba(255,90,150,0)'); blush.addColorStop(1, 'rgba(255,60,130,.55)');
      c.globalAlpha = clamp(t / 0.4) * out;
      c.fillStyle = blush;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 34; i++) { // drift up from your hands
        const life = (t - i * 0.09) / (1.8 + rand(i));
        if (life < 0 || life > 1) continue;
        const side = (rand(i + 60) - 0.5) * w * 0.75 * ease(life) + Math.sin(t * 3 + i) * h * 0.02;
        c.globalAlpha = out * Math.min(1, (1 - life) * 2.5) * 0.95;
        heart(c, x + side, y - life * h * 0.85, h * (0.018 + 0.035 * rand(i + 90)) * Math.min(1, life * 6), Math.sin(t * 2 + i) * 0.35, ['#ff3b6b', '#ff7aa8', '#e11d48'][i % 3]);
      }
      c.globalAlpha = out;
      const beat = 1 + 0.12 * Math.max(0, Math.sin(t * 8)) ** 3;
      heart(c, x, y, h * 0.11 * bounce(t) * beat, 0, '#ff2f62');
      c.globalAlpha = clamp((t - 0.7) / 0.4) * out;
      text(c, 'I LOVE YOU 3000', w / 2, h * 0.84, h * 0.11, { fill: '#fff', stroke: '#a3123f', width: 0.16, fit: safeWidth(w, h) });
      c.globalAlpha = 1;
    },
  },
};
