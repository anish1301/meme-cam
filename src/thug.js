// Thug life: shades, cap, gold chain and a smoke drop onto you one by one. Chunky pixel art, all drawn here.
import { text } from './memes.js';

const clamp = (n) => Math.max(0, Math.min(1, n));
const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const steps = (n, k = 12) => Math.floor(clamp(n) * k) / k; // low-frame-rate movement, like the originals
const AT = { shades: 0.2, cap: 0.9, chain: 1.6, smoke: 2.3, words: 2.9, passed: 5.4 }; // seconds
const DROP = 0.6;

const LENS = ['XXoXoXXXXX', 'XXXoXoXXXX', '.XXXXXXXX.', '..XXXXXX..'];
const SHADES = ['X'.repeat(28), ...LENS.map((l) => `..${l}....${l}..`)];

const px = (c, s, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x * s, y * s, w * s * 1.02, h * s * 1.02); };

// Snapback, 0,0 at the middle of its bottom edge, about 28 pixels wide
function cap(c, s) {
  for (let y = 0; y < 11; y++) {
    const half = Math.round(12 * Math.sqrt(1 - ((10.5 - y) / 11.5) ** 2));
    px(c, s, -half - 1, y - 14, half * 2 + 2, 1, '#000');
    px(c, s, -half, y - 14, half * 2, 1, y < 3 ? '#34343c' : '#1d1d22');
  }
  px(c, s, -1, -15, 2, 1, '#000');
  for (const x of [-6, 5]) px(c, s, x, -12, 1, 8, '#101013');
  c.fillStyle = '#fff';
  c.font = `900 ${s * 5}px Impact, "Arial Black", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('THUG', 0, -7.3 * s, 13 * s);
  px(c, s, -14, -3, 28, 1, '#c9a227');
  px(c, s, -15, -2, 30, 2, '#000');
  px(c, s, -14, -2, 28, 1, '#3a3a42');
  px(c, s, -13, 0, 26, 1, '#000');
}

// Gold links hanging from both sides of the neck, with a dollar medallion
function chain(c, s, swing) {
  const link = (x, y) => { px(c, s, x - 1.5, y - 1.5, 3, 3, '#6b4700'); px(c, s, x - 1, y - 1, 2, 2, '#f5c228'); px(c, s, x - 1, y - 1, 1, 1, '#fff3b0'); };
  const n = 17;
  for (let i = 0; i <= n; i++) {
    const k = i / n * 2 - 1;
    link(Math.round(k * 13 + swing * (1 - k * k) * 2), Math.round((1 - k * k) * 17));
  }
  c.save();
  c.translate(swing * 2 * s, 23 * s);
  for (let y = -6; y <= 6; y++) {
    const half = Math.round(Math.sqrt(6.5 ** 2 - y * y));
    px(c, s, -half - 1, y, half * 2 + 2, 1, '#6b4700');
    px(c, s, -half, y, half * 2, 1, y < -2 ? '#ffe27a' : '#e8ae1c');
  }
  c.fillStyle = '#5a3a00';
  c.font = `900 ${s * 11}px "Arial Black", Impact, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('$', 0, s * 0.8);
  c.restore();
}

function rollUp(c, s, t) { // from the lips outwards along +x
  px(c, s, 0, -1.5, 14, 3, '#000');
  px(c, s, 0, -1, 4, 2, '#d99a4e');
  px(c, s, 4, -1, 8, 2, '#f4f1ea');
  px(c, s, 12, -1, 2, 2, Math.sin(t * 6) > 0 ? '#ff6a1a' : '#ffb03a');
}

export const THUG = {
  thug: {
    look: (t, L) => ({ sepia: 0.3 * clamp((t - AT.words) / 0.4) * clamp((L - t) / 0.4) }),
    draw(c, w, h, t, L, { face, fit }) {
      const f = face ?? { eyes: [{ x: 0.46, y: 0.4 }, { x: 0.54, y: 0.4 }], top: { x: 0.5, y: 0.28 }, chin: { x: 0.5, y: 0.6 }, lips: [{ x: 0.47, y: 0.52 }, { x: 0.53, y: 0.52 }], width: 0.24 };
      const P = (p) => [p.x * w, p.y * h], [ax, ay] = P(f.eyes[0]), [bx, by] = P(f.eyes[1]);
      const roll = Math.atan2(by - ay, bx - ax), U = f.width * h, out = clamp((L - t) / 0.4);
      const [tx, ty] = P(f.top), [cx, cy] = P(f.chin), [lx, ly] = P(f.lips[1]);
      const up = [Math.sin(roll), -Math.cos(roll)];
      c.globalAlpha = out;
      // Runs `paint` at a spot, falling in from the top of the picture
      const drop = (from, x, y, turn, paint) => {
        if (t < from) return;
        const k = steps((t - from) / DROP);
        c.save(); c.translate(x, y * k - (1 - k) * h * 0.15); c.rotate(turn); paint(); c.restore();
      };
      drop(AT.chain, cx, cy + U * 0.16, roll * 0.3, () => chain(c, U / 27, Math.sin(t * 2.2) * 0.8));
      drop(AT.cap, tx + up[0] * U * 0.02, ty + up[1] * U * 0.02, roll, () => cap(c, U * 1.28 / 28));
      const cell = Math.hypot(bx - ax, by - ay) * 0.82 / 14;
      drop(AT.shades, (ax + bx) / 2, (ay + by) / 2, roll, () => SHADES.forEach((row, y) => [...row].forEach((p, x) => { if (p !== '.') px(c, cell, x - 14, y - 2.2, 1, 1, p === 'o' ? '#fff' : '#000'); })));

      if (t > AT.smoke) { // slides in from the side to the corner of the mouth
        const s = U / 30, turn = roll + 0.22, x = lx - U * 0.05 + (1 - steps((t - AT.smoke) / 0.4)) * w * 0.4, len = 14 * s;
        c.save(); c.translate(x, ly); c.rotate(turn); rollUp(c, s, t); c.restore();
        const ex = x + Math.cos(turn) * len, ey = ly + Math.sin(turn) * len;
        for (let i = 0; i < 16; i++) {
          const life = (t * 0.45 + i / 16) % 1;
          if (t - AT.smoke - 0.4 < life / 0.45) continue;
          const size = Math.round(1.5 + life * 5) * s, sx = ex + Math.sin(life * 7 + i * 0.4) * U * 0.13 * life + life * U * 0.12, sy = ey - life * U * 1.25;
          c.fillStyle = `rgba(${225 + 25 * rand(i) | 0},228,235,${0.5 * (1 - life)})`;
          c.fillRect(Math.round((sx - size / 2) / s) * s, Math.round((sy - size / 2) / s) * s, size, size);
        }
      }
      if (t > AT.words && t < AT.passed) {
        const k = steps((t - AT.words) / 0.25, 5);
        c.save();
        c.translate(w / 2, h * 0.84);
        c.scale(2 - k, 2 - k);
        c.globalAlpha = k * out * clamp((AT.passed - t) / 0.3);
        let size = h * 0.16;
        const set = () => { c.font = `${size}px "Old English Text MT", Luminari, Impact, fantasy`; };
        set();
        size *= Math.min(1, fit / (c.measureText('THUG LIFE').width * 1.08));
        set();
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.lineWidth = size * 0.16; c.strokeStyle = '#000'; c.strokeText('THUG LIFE', 0, 0);
        c.fillStyle = '#fff'; c.fillText('THUG LIFE', 0, 0);
        c.restore();
      }
      if (t > AT.passed) { // GTA ending, with everything still on
        const k = clamp((t - AT.passed) / 0.3), zoom = 1.5 - 0.5 * k;
        c.save();
        c.translate(w / 2, h * 0.75);
        c.scale(zoom, zoom);
        c.globalAlpha = k * out;
        text(c, 'MISSION PASSED!', 0, 0, h * 0.14, { style: 'italic', fill: '#e8a317', width: 0.16, fit });
        c.restore();
        c.globalAlpha = clamp((t - AT.passed - 0.6) / 0.3) * out;
        text(c, 'RESPECT ++', w / 2, h * 0.88, h * 0.1, { style: 'italic', width: 0.16, fit });
      }
      c.globalAlpha = 1;
    },
  },
};
