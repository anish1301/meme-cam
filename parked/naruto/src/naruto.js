// The jutsu that play over the live picture. Crows and Kamui live in shaders.js. All drawn in code.
import { CLONES, CLONES_END } from './shaders.js';

const TAU = Math.PI * 2;
const clamp = (n) => Math.max(0, Math.min(1, n));
const smooth = (n) => { const k = clamp(n); return k * k * (3 - 2 * k); };
const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const fade = (t, L, s = 0.4) => clamp((L - t) / s);

function glow(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

// A burst of ninja smoke. age in seconds, r is its full radius
function smoke(c, x, y, r, age, seed = 0) {
  if (age < 0 || age > 1.1) return;
  const grow = 1 - (1 - clamp(age / 0.45)) ** 3, gone = 1 - smooth((age - 0.3) / 0.8);
  for (let i = 0; i < 16; i++) {
    const a = rand(seed + i) * TAU, d = Math.sqrt(rand(seed + i + 40)) * r * 0.75 * grow;
    const s = r * (0.3 + 0.25 * rand(seed + i + 80)) * (0.45 + 0.55 * grow), v = 205 + 50 * rand(seed + i + 120) | 0;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d - age * r * 0.3;
    glow(c, px, py, s, [[0, `rgba(${v},${v},${v + 4 > 255 ? 255 : v + 4},${0.95 * gone})`], [0.6, `rgba(${v - 12},${v - 12},${v - 6},${0.7 * gone})`], [1, `rgba(${v - 20},${v - 20},${v - 14},0)`]]);
  }
}

// One eye, radius 1, centred on 0,0. morph 0 = three tomoe, 1 = pinwheel
function sharingan(c, turn, morph) {
  const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  g.addColorStop(0, '#ff2a1c'); g.addColorStop(0.6, '#d00a10'); g.addColorStop(1, '#6a0006');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
  c.strokeStyle = '#0a0002';
  c.lineWidth = 0.13;
  c.beginPath(); c.arc(0, 0, 0.97, 0, TAU); c.stroke();
  c.fillStyle = '#0a0002';
  c.save();
  c.rotate(turn);
  c.globalAlpha *= 1 - morph;
  c.lineWidth = 0.05;
  c.beginPath(); c.arc(0, 0, 0.58, 0, TAU); c.stroke();
  for (let i = 0; i < 3; i++) {
    c.save();
    c.rotate(i * TAU / 3);
    c.translate(0, -0.58);
    c.beginPath(); c.arc(0, 0, 0.17, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-0.17, 0); c.quadraticCurveTo(-0.16, -0.3, 0.2, -0.33); c.quadraticCurveTo(0.0, -0.2, 0.12, -0.08); c.fill();
    c.restore();
  }
  c.restore();
  c.save();
  c.rotate(turn * 0.6);
  c.globalAlpha *= morph;
  for (let i = 0; i < 3; i++) {
    c.rotate(TAU / 3);
    c.beginPath(); c.moveTo(-0.2, -0.1); c.quadraticCurveTo(-0.32, -0.62, 0.28, -0.9); c.quadraticCurveTo(0.12, -0.5, 0.26, -0.05); c.fill();
  }
  c.restore();
  c.beginPath(); c.arc(0, 0, 0.2, 0, TAU); c.fill();
  c.fillStyle = '#ffffffb0';
  c.beginPath(); c.arc(-0.34, -0.36, 0.11, 0, TAU); c.fill();
}

const hold = (hands, w, h, x = 0.68, y = 0.6) => {
  const p = hands[0] ?? { x, y, size: 0.16 };
  return { x: p.x * w, y: p.y * h, r: Math.max(p.size, 0.09) * h };
};

function bolt(c, x1, y1, x2, y2, seed, rough) {
  const n = 9, len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  c.beginPath();
  c.moveTo(x1, y1);
  for (let i = 1; i <= n; i++) {
    const k = i / n, off = i === n ? 0 : (rand(seed + i * 3.3) - 0.5) * len * rough;
    c.lineTo(x1 + (x2 - x1) * k + nx * off, y1 + (y2 - y1) * k + ny * off);
  }
  c.stroke();
}

function drawLog(c, h) { // standing log, base at 0,0
  const W = h * 0.17, H = h * 0.62, e = W * 0.3;
  const g = c.createLinearGradient(-W, 0, W, 0);
  g.addColorStop(0, '#4b2f1a'); g.addColorStop(0.35, '#8a5c34'); g.addColorStop(0.6, '#7a4f2b'); g.addColorStop(1, '#38210f');
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-W, -H); c.lineTo(-W, 0); c.ellipse(0, 0, W, e, 0, Math.PI, 0, true); c.lineTo(W, -H); c.fill();
  c.strokeStyle = '#2c190b90';
  c.lineWidth = h * 0.005;
  c.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = (rand(i) * 1.8 - 0.9) * W, y = -rand(i + 50) * H * 0.9, l = (0.06 + rand(i + 90) * 0.16) * H;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (rand(i + 7) - 0.5) * W * 0.2, y + l / 2, x, Math.min(y + l, 0)); c.stroke();
  }
  c.fillStyle = '#6d4526';
  c.beginPath(); c.moveTo(W * 0.8, -H * 0.62); c.lineTo(W * 1.6, -H * 0.8); c.lineTo(W * 1.72, -H * 0.72); c.lineTo(W * 0.9, -H * 0.48); c.fill();
  c.fillStyle = '#d9b27c';
  c.beginPath(); c.ellipse(W * 1.66, -H * 0.76, W * 0.07, W * 0.13, -0.5, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(0, -H, W, e, 0, 0, TAU); c.fill();
  c.strokeStyle = '#9a6b3c';
  for (const k of [0.8, 0.58, 0.36, 0.15]) { c.beginPath(); c.ellipse(W * 0.03, -H, W * k, e * k, 0, 0, TAU); c.stroke(); }
}

const LOG_OUT = 4.2;

export const NARUTO = {
  sharingan: {
    look(t, L, { face }) {
      const close = Math.max(1.5, Math.min(6, 2.3 / (face?.size ?? 0.8))); // eyes fill the frame
      const [a, b] = face?.eyes ?? [];
      const k = smooth((t - 0.1) / 0.35) * (1 - smooth((t - 3.6) / 0.6));
      return { zoom: 1 + (close - 1) * k, focus: a && { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, tint: [0.5, 0.1, 0.12, clamp(t / 0.3) * fade(t, L, 0.6) * 0.6] };
    },
    draw(c, w, h, t, L, { lids }) {
      const on = clamp((t - 0.15) / 0.35) * fade(t, L, 0.6), morph = smooth((t - 2.3) / 0.4);
      const turn = t * 1.2 + 9 * smooth((t - 0.2) / 1.2) + 12 * smooth((t - 2) / 0.9);
      for (const { edge, iris } of lids) {
        const x = iris.x * w, y = iris.y * h, r = iris.r * h * 1.3;
        // Eyelids drawn as a clip, so the eye blinks and squints with you
        const open = Math.hypot((edge[4].x - edge[12].x) * w, (edge[4].y - edge[12].y) * h);
        c.save();
        c.globalAlpha = on;
        if (open > r * 0.35) {
          c.save();
          c.beginPath();
          edge.forEach((p) => c.lineTo(p.x * w, p.y * h));
          c.clip();
          c.translate(x, y);
          c.scale(r, r);
          sharingan(c, turn, morph);
          c.restore();
          c.globalCompositeOperation = 'lighter';
          glow(c, x, y, r * 3.2, [[0, 'rgba(255,20,10,.22)'], [1, 'rgba(255,0,0,0)']]);
        }
        c.restore();
      }
      // Film bars while close in
      const bar = h * 0.13 * smooth((t - 0.1) / 0.35) * (1 - smooth((t - 3.6) / 0.6));
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, bar);
      c.fillRect(0, h - bar, w, bar);
    },
  },
  clones: {
    base: () => 'clones',
    look: () => ({}),
    draw(c, w, h, t, L, { face, mirror }) {
      const fx = face ? face.x - 0.5 : 0, fy = face?.y ?? 0.4;
      CLONES.forEach(([dx, s, at], i) => {
        const x = (0.5 + (mirror ? -dx : dx) + fx * s) * w, y = (1 + (fy - 1) * s) * h;
        for (const start of [at, CLONES_END - 0.1 + i * 0.02]) {
          smoke(c, x, y + h * 0.06, h * 0.24 * s, t - start, i * 9);
          smoke(c, x, y + h * 0.36 * s, h * 0.3 * s, t - start, i * 9 + 200);
        }
      });
    },
  },
  rasengan: {
    look: (t, L) => ({ tint: [0.5, 0.72, 1.05, 0.8 * clamp(t / 0.6) * fade(t, L)], shake: 0.1 * clamp((t - 1) / 1) * fade(t, L) }),
    draw(c, w, h, t, L, { hands }) {
      const p = hold(hands, w, h), k = smooth(t / 1.3) * fade(t, L, 0.3), R = p.r * 1.15 * k * (1 + Math.sin(t * 31) * 0.02);
      if (R < 1) return;
      c.save();
      c.translate(p.x, p.y);
      c.globalCompositeOperation = 'lighter';
      glow(c, 0, 0, R * 2.6, [[0, 'rgba(70,160,255,.6)'], [0.4, 'rgba(50,130,255,.28)'], [1, 'rgba(20,80,255,0)']]);
      c.lineCap = 'round';
      for (let i = 0; i < 7; i++) { // wind around it
        const a = t * (5 + i * 0.7) + i * 1.9, r = R * (1.2 + 0.13 * i);
        c.strokeStyle = `rgba(190,230,255,${0.45 - i * 0.045})`;
        c.lineWidth = R * 0.035;
        c.beginPath(); c.ellipse(0, 0, r, r * (0.35 + 0.1 * (i % 4)), i * 0.9, a, a + 1.5); c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
      glow(c, 0, 0, R, [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(214,241,255,.98)'], [0.55, 'rgba(92,178,255,.9)'], [0.86, 'rgba(34,106,235,.85)'], [1, 'rgba(150,215,255,.75)']]);
      c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) { // spinning chakra shell
        const tilt = rand(i) * Math.PI, a = t * (9 + rand(i + 9) * 9) * (i % 2 ? 1 : -1) + i, r = R * (0.35 + 0.62 * rand(i + 20));
        c.strokeStyle = `rgba(215,240,255,${0.25 + 0.4 * rand(i + 30)})`;
        c.lineWidth = R * (0.02 + 0.035 * rand(i + 40));
        c.beginPath(); c.ellipse(0, 0, r, r * (0.2 + 0.7 * rand(i + 50)), tilt, a, a + 1.6); c.stroke();
      }
      c.restore();
    },
  },
  chidori: {
    look: (t, L) => { const f = 0.75 + 0.25 * rand(Math.floor(t * 20)); return { tint: [0.45, 0.62, 1.1, 0.95 * f * clamp(t / 0.4) * fade(t, L)], shake: 0.22 * clamp(t / 0.6) * fade(t, L) }; },
    draw(c, w, h, t, L, { hands }) {
      const p = hold(hands, w, h, 0.68, 0.62), k = smooth(t / 0.7) * fade(t, L, 0.3), R = p.r * 1.5 * k, tick = Math.floor(t * 24);
      if (R < 1) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, p.x, p.y, R * 2.3, [[0, 'rgba(120,180,255,.75)'], [0.35, 'rgba(70,120,255,.35)'], [1, 'rgba(40,60,255,0)']]);
      glow(c, p.x, p.y, R * (0.6 + 0.12 * rand(tick)), [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(205,228,255,.85)'], [1, 'rgba(110,160,255,0)']]);
      c.lineCap = c.lineJoin = 'round';
      for (let i = 0; i < 15; i++) {
        const s = tick * 31 + i * 17, a = rand(s) * TAU, r = R * (1 + 2.1 * rand(s + 1) ** 2);
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, mx = p.x + Math.cos(a) * r * 0.55, my = p.y + Math.sin(a) * r * 0.55;
        for (const [color, width] of [['rgba(80,130,255,.45)', 0.13], ['rgba(170,205,255,.9)', 0.05], ['#fff', 0.02]]) {
          c.strokeStyle = color;
          c.lineWidth = R * width;
          bolt(c, p.x, p.y, x, y, s, 0.3);
          if (i % 3 === 0) bolt(c, mx, my, mx + Math.cos(a + 0.9) * r * 0.5, my + Math.sin(a + 0.9) * r * 0.5, s + 5, 0.35);
        }
      }
      c.restore();
    },
  },
  log: {
    base: (t) => (t > 0.18 && t < LOG_OUT + 0.18 ? 'hidden' : null),
    look: () => ({}),
    draw(c, w, h, t, L, { face }) {
      const x = (face?.x ?? 0.5) * w, y = (face?.y ?? 0.45) * h;
      if (t > 0.3 && t < LOG_OUT + 0.18) {
        const f = t - 0.3, fall = 0.42, floor = h * 0.99;
        const up = f < fall ? (1 - (f / fall) ** 2) * h * 0.75 : Math.abs(Math.sin((f - fall) * 7)) * Math.exp(-(f - fall) * 4) * h * 0.12;
        c.save();
        c.translate(x, floor - up);
        c.rotate(f < fall ? 0.12 : Math.sin((f - fall) * 9) * Math.exp(-(f - fall) * 2.2) * 0.13);
        drawLog(c, h);
        c.restore();
      }
      for (const at of [0, LOG_OUT]) {
        smoke(c, x, y, h * 0.36, t - at, 11);
        smoke(c, x - h * 0.16, y + h * 0.36, h * 0.42, t - at - 0.03, 55);
        smoke(c, x + h * 0.18, y + h * 0.36, h * 0.42, t - at - 0.05, 99);
      }
    },
  },
};
