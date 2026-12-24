// The memes that decorate you rather than hide you. Everything is drawn here, no image files.
// draw() works in viewer space: x runs left to right as the person watching sees it.
const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => 1 - (1 - clamp(n)) ** 3;
const fade = (t, length, out = 0.4) => clamp((length - t) / out);
const HEAVY = 'Impact, "Haettenschweiler", "Arial Black", sans-serif';

function text(c, str, x, y, size, { style = '', font = HEAVY, fill = '#fff', stroke = '#000', width = 0.12, spacing = 0 } = {}) {
  c.font = `${style} ${size}px ${font}`;
  c.letterSpacing = `${spacing}px`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (stroke) { c.lineWidth = size * width; c.strokeStyle = stroke; c.strokeText(str, x, y); }
  c.fillStyle = fill;
  c.fillText(str, x, y);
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
      text(c, 'ABSOLUTE CINEMA', w / 2, h * 0.83, h * 0.12, { font: 'Didot, "Bodoni 72", Georgia, serif', width: 0.05, spacing: h * 0.012 });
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
      if (t > 1.7) { c.globalAlpha = out; text(c, 'DEAL WITH IT', w / 2, h * 0.88, h * 0.13); c.globalAlpha = 1; }
    },
  },
  continued: {
    freeze: true,
    look: (t, L) => ({ sepia: clamp(t / 0.25) * fade(t, L, 0.2), zoom: 1 + 0.05 * ease(t / L) }),
    draw(c, w, h, t, L) {
      const s = h / 720, len = 560 * s, x = 40 * s - (1 - ease((t - 0.35) / 0.45)) * (len + 80 * s), y = h * 0.86, half = 34 * s;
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
};
