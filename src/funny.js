// Emotional damage, the armed goose, and sweating. Drawn here like the rest, no image files.
import { text } from './memes.js';

const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => 1 - (1 - clamp(n)) ** 3;
const fade = (t, length, out = 0.4) => clamp((length - t) / out);
const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const slam = (t) => 1 + 1.6 * (1 - ease(t / 0.18)); // lands from big to normal size

function shapeOf(c, fill, stroke, width, path) {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.stroke(); }
}

// 0,0 between the feet, facing right, about 3 units tall
function goose(c, step, honk) {
  const line = '#23232b', leg = (x, swing) => {
    c.strokeStyle = '#e8801a'; c.lineWidth = 0.12; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x, -0.75); c.lineTo(x + swing, -0.06); c.lineTo(x + swing + 0.3, -0.04); c.stroke();
  };
  leg(-0.2, Math.sin(step) * 0.25);
  leg(0.2, -Math.sin(step) * 0.25);
  shapeOf(c, '#fdfdfb', line, 0.07, () => { // body, with the tail up at the back
    c.moveTo(-1.65, -1.75);
    c.bezierCurveTo(-1.2, -1.6, -0.8, -1.85, 0, -1.75);
    c.bezierCurveTo(1.1, -1.7, 1.15, -0.6, 0.1, -0.6);
    c.bezierCurveTo(-0.9, -0.6, -1.3, -1, -1.65, -1.75);
    c.closePath();
  });
  shapeOf(c, '#fdfdfb', line, 0.07, () => { // neck and head
    c.moveTo(0.25, -1.55);
    c.bezierCurveTo(0.75, -2, 0.35, -2.5, 0.5, -2.85);
    c.bezierCurveTo(0.65, -3.2, 1.2, -3.15, 1.2, -2.75);
    c.bezierCurveTo(1.2, -2.45, 0.9, -2.45, 0.88, -2.2);
    c.bezierCurveTo(0.9, -1.8, 0.95, -1.5, 0.75, -1.2);
  });
  c.beginPath(); c.moveTo(-0.75, -1.4); c.quadraticCurveTo(-0.2, -0.85, 0.35, -1.3); c.strokeStyle = '#b9bcc4'; c.lineWidth = 0.07; c.stroke();
  // Knife, gripped in the beak
  shapeOf(c, '#dfe6ee', line, 0.05, () => { c.moveTo(1.62, -2.72); c.lineTo(1.72, -3.75); c.quadraticCurveTo(2.02, -3.35, 1.92, -2.7); c.closePath(); });
  shapeOf(c, '#5b3620', line, 0.05, () => c.rect(1.62, -2.72, 0.28, 0.55));
  const open = 0.12 * honk;
  shapeOf(c, '#f08a1d', line, 0.05, () => { c.moveTo(1.15, -2.92); c.lineTo(1.95, -2.62 - open); c.lineTo(1.17, -2.68); c.closePath(); });
  shapeOf(c, '#d9730f', line, 0.05, () => { c.moveTo(1.17, -2.68); c.lineTo(1.88, -2.52 + open); c.lineTo(1.1, -2.52); c.closePath(); });
  shapeOf(c, '#111', null, 0, () => c.arc(0.93, -2.86, 0.075, 0, Math.PI * 2));
  c.beginPath(); c.moveTo(0.76, -3.05); c.lineTo(1.08, -2.93); c.strokeStyle = line; c.lineWidth = 0.07; c.stroke(); // angry brow
}

// Tip at the top, round at the bottom, centred on the round part
function droplet(c, x, y, r, tall = 2.2) {
  const shine = c.createLinearGradient(x - r, y, x + r, y);
  shine.addColorStop(0, 'rgba(205,238,255,.95)'); shine.addColorStop(1, 'rgba(70,165,235,.9)');
  shapeOf(c, shine, 'rgba(20,80,140,.75)', r * 0.16, () => {
    c.moveTo(x, y - r * tall);
    c.bezierCurveTo(x + r * 0.35, y - r * 1.2, x + r, y - r * 0.6, x + r, y);
    c.arc(x, y, r, 0, Math.PI);
    c.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.35, y - r * 1.2, x, y - r * tall);
    c.closePath();
  });
  c.fillStyle = 'rgba(255,255,255,.9)';
  c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.1, r * 0.2, r * 0.35, 0.3, 0, Math.PI * 2); c.fill();
}

const NO_FACE = { eyes: [{ x: 0.46, y: 0.4 }, { x: 0.54, y: 0.4 }], width: 0.3 };
let lastFace = null; // your own hand can hide your face for a moment

export const FUNNY = {
  damage: {
    look: (t, L) => ({ bw: 0.55 * clamp((t - 0.1) / 0.1) * fade(t, L), shake: Math.max(0, 1 - Math.abs(t - 0.2) / 0.3), lines: 0.4 * clamp((0.9 - t) / 0.4) }),
    draw(c, w, h, t, L, { fit, hands }) {
      const out = fade(t, L);
      const red = c.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.62);
      red.addColorStop(0, 'rgba(200,0,0,.08)'); red.addColorStop(1, 'rgba(150,0,0,.75)');
      c.globalAlpha = out * clamp(t / 0.1) * (0.75 + 0.25 * Math.sin(t * 9));
      c.fillStyle = red;
      c.fillRect(0, 0, w, h);
      const at = hands[0] ?? { x: 0.5, y: 0.5 };
      ['-100', '-9999', '-404', 'CRITICAL!', '-∞', '-1 dignity'].forEach((hit, i) => { // game damage numbers, flying off you
        const life = (t - 0.3 - i * 0.32) / 1.1;
        if (life <= 0 || life >= 1) return;
        const x = w / 2 + (at.x - 0.5) * w * 0.3 + (rand(i + 3) - 0.5) * fit * 0.6;
        c.globalAlpha = out * Math.min(1, (1 - life) * 3);
        text(c, hit, x, h * (0.5 - 0.35 * ease(life)), h * 0.085 * slam(life * 1.1), { fill: i % 2 ? '#ffd23f' : '#ff4b3a', width: 0.18 });
      });
      if (t > 0.25) {
        c.save();
        c.globalAlpha = out;
        c.translate(w / 2, h * 0.77);
        c.rotate(-0.04);
        const k = slam(t - 0.25);
        c.scale(k, k);
        text(c, 'EMOTIONAL', 0, -h * 0.08, h * 0.15, { fit });
        text(c, 'DAMAGE!', 0, h * 0.08, h * 0.2, { fill: '#ff2d1f', fit });
        c.restore();
      }
      c.globalAlpha = 1;
    },
  },
  goose: {
    look: (t, L) => ({ sepia: 0.25 * clamp(t / 0.4) * fade(t, L), shake: 0.5 * clamp(1 - Math.abs(t - 1.75) / 0.25) }),
    draw(c, w, h, t, L, { fit }) {
      const out = fade(t, L), walk = clamp(t / 1.5), honk = t > 1.6 && t < 2.3 ? Math.abs(Math.sin((t - 1.6) * 9)) : 0;
      const s = h * 0.12, stop = w / 2 - fit * 0.5, x = -s * 3 + (stop + s * 3) * walk, y = h * 0.74 - (walk < 1 ? Math.abs(Math.sin(t * 11)) * h * 0.012 : 0);
      c.save();
      c.globalAlpha = out;
      c.translate(x, y);
      c.rotate(walk < 1 ? Math.sin(t * 11) * 0.05 : -0.06 * honk);
      c.scale(s, s);
      goose(c, walk < 1 ? t * 11 : 0, honk);
      c.restore();
      c.globalAlpha = out * clamp((t - 1.6) / 0.08) * clamp((2.5 - t) / 0.2);
      if (c.globalAlpha > 0) {
        c.save();
        c.translate(stop + s * 0.6, y - s * 4.5);
        c.rotate(0.12);
        text(c, 'HONK!', 0, 0, h * 0.11 * slam(t - 1.6), { fill: '#ffd23f' });
        c.restore();
      }
      c.globalAlpha = out * clamp((t - 2.2) / 0.3);
      text(c, 'PEACE WAS NEVER', w / 2, h * 0.8, h * 0.11, { fit });
      c.globalAlpha = out * clamp((t - 2.7) / 0.15);
      text(c, 'AN OPTION', w / 2, h * 0.91, h * 0.12, { fill: '#ff4b3a', fit });
      c.globalAlpha = 1;
    },
  },
  what: {
    look: () => ({}),
    draw(c, w, h, t, L, { face, fit }) {
      const out = fade(t, L), mid = face ? { x: (face.top.x + face.chin.x) / 2 * w, y: (face.top.y + face.chin.y) / 2 * h } : { x: w / 2, y: h * 0.45 };
      const R = face ? Math.hypot((face.top.x - face.chin.x) * w, (face.top.y - face.chin.y) * h) : h * 0.45;
      for (let i = 0; i < 9; i++) { // question marks popping up round your head
        const life = (t * 0.55 + rand(i)) % 1, a = Math.PI * (1.05 + 0.9 * (i + 0.5) / 9), far = R * (0.95 + 0.3 * life);
        c.save();
        c.globalAlpha = out * clamp(t / 0.3) * Math.min(1, life * 6, (1 - life) * 3);
        c.translate(mid.x + Math.cos(a) * far, mid.y + Math.sin(a) * far);
        c.rotate(Math.sin(t * 3 + i * 2) * 0.35);
        text(c, '?', 0, 0, h * (0.1 + 0.08 * rand(i + 30)), { fill: ['#ffd23f', '#fff', '#3fd0ff'][i % 3], width: 0.16 });
        c.restore();
      }
      const k = slam(t - 0.35);
      if (t > 0.35) {
        c.save();
        c.globalAlpha = out;
        c.translate(w / 2, h * 0.88);
        c.rotate(-0.03);
        c.scale(k, k);
        text(c, 'WAIT, WHAT?', 0, 0, h * 0.14, { fit });
        c.restore();
      }
      c.globalAlpha = 1;
    },
  },
  sweat: {
    look: () => ({}),
    draw(c, w, h, t, L, { face, fit, covered }) {
      if (t < 0.1) lastFace = null;
      const f = lastFace = face ?? lastFace ?? NO_FACE, [a, b] = f.eyes, out = fade(t, L), panic = clamp(t / 2.5);
      // Face space: 0,0 between the eyes, 1 = face width. Hairline is near -0.5, chin near 0.85
      const U = f.width * h;
      if (!covered) { // a GIF over your face does its own sweating
        c.save();
        c.translate((a.x + b.x) / 2 * w, (a.y + b.y) / 2 * h);
        c.rotate(Math.atan2((b.y - a.y) * h, (b.x - a.x) * w));
        c.scale(U, U);
        const edge = (y) => 0.5 * Math.sqrt(Math.max(0.05, 1 - ((y - 0.1) / 0.85) ** 2)); // half width of a face at height y
        for (let i = 0; i < 26; i++) { // beads that swell up on the forehead and cheeks
          const cheek = i % 3 === 0, side = i % 2 ? 1 : -1, grow = ease((t - rand(i) * 1.8) / 0.7);
          if (!grow) continue;
          const y = cheek ? 0.14 + 0.25 * rand(i + 40) : -0.42 + 0.24 * rand(i + 40);
          const x = cheek ? side * (0.24 + 0.12 * rand(i + 80)) : (rand(i + 80) - 0.5) * 1.5 * edge(y);
          c.globalAlpha = out * 0.9;
          droplet(c, x, y, (0.013 + 0.015 * rand(i + 120)) * grow, 1.3);
        }
        for (let i = 0; i < 14; i++) { // runs down the sides of the face, then drips off
          const begin = 0.5 + i * 0.13, speed = 0.45 + 0.35 * rand(i + 7) + 0.3 * panic;
          if (t < begin) continue;
          const k = ((t - begin) * speed) % 1, side = i % 2 ? 1 : -1, y = -0.4 + 1.55 * k ** 1.6;
          const lane = 0.62 + 0.36 * rand(i + 20), x = side * lane * edge(Math.min(y, 0.72)), r = 0.027 + 0.02 * rand(i + 30);
          c.globalAlpha = out * Math.min(1, k * 8, (1 - k) * 5);
          if (y < 0.75) { // wet trail
            c.strokeStyle = 'rgba(190,230,255,.45)'; c.lineWidth = r * 0.9; c.lineCap = 'round';
            c.beginPath();
            for (let q = 0; q <= 6; q++) { const v = y - 0.28 * Math.min(1, k * 3) * (1 - q / 6); c.lineTo(side * lane * edge(v), v); }
            c.stroke();
          }
          droplet(c, x, y, r);
        }
        for (let i = 0; i < 10; i++) { // cartoon drops flung off the head once it gets bad
          const life = ((t - 1.4 - i * 0.12) * 1.1) % 1;
          if (t < 1.4 + i * 0.12) continue;
          const side = i % 2 ? 1 : -1, turn = -0.2 - 0.9 * rand(i + 60), far = 0.62 + 0.45 * life;
          c.globalAlpha = out * Math.min(1, (1 - life) * 2);
          c.save();
          c.translate(side * Math.cos(turn) * far, Math.sin(turn) * far + 0.25 * life * life);
          c.rotate(side * 0.9);
          droplet(c, 0, 0, 0.045 * (1 - life * 0.4));
          c.restore();
        }
        c.restore();
      }
      const shiver = Math.sin(t * 45) * h * 0.003;
      c.globalAlpha = out * clamp((t - 1.2) / 0.3);
      text(c, '*sweats nervously*', w / 2 + shiver, h * 0.88, h * 0.105, { fit });
      c.globalAlpha = 1;
    },
  },
};
