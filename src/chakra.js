// Sudarshana Chakra: a spinning golden disc on your raised index finger.
// The light behind you (halo, rays, glow) is DIVINE_FS in shaders.js.
const TAU = Math.PI * 2;
const clamp = (n) => Math.max(0, Math.min(1, n));
const smooth = (n) => { const k = clamp(n); return k * k * (3 - 2 * k); };
const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
export const strength = (t, L) => smooth(t / 0.7) * smooth((L - t) / 0.6);

const HOLE = 0.13; // the finger goes through here
let disc = null;

// The disc itself never changes, so draw it once, large, and spin the picture
function forge() {
  const S = 1024, c = new OffscreenCanvas(S, S).getContext('2d');
  c.translate(S / 2, S / 2);
  c.scale(S / 2.04, S / 2.04);
  c.lineJoin = 'round';
  const gold = c.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  [[0, '#fff3b8'], [0.3, '#e9ac2c'], [0.55, '#ffdf7a'], [0.75, '#c47f12'], [0.88, '#ffe48a'], [1, '#fff6cf']].forEach(([k, v]) => gold.addColorStop(k, v));
  const ring = (r1, r2, fill) => { c.beginPath(); c.arc(0, 0, r2, 0, TAU); c.arc(0, 0, r1, 0, TAU, true); c.fillStyle = fill; c.fill(); };
  const line = (r, w, color) => { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.lineWidth = w; c.strokeStyle = color; c.stroke(); };

  // 108 swept blades around the edge
  c.fillStyle = gold;
  c.beginPath();
  for (let i = 0; i < 108; i++) {
    const a = i / 108 * TAU, s = TAU / 108, tip = i % 9 === 0 ? 1 : 0.95;
    c.lineTo(Math.cos(a) * 0.85, Math.sin(a) * 0.85);
    c.lineTo(Math.cos(a + s * 1.1) * tip, Math.sin(a + s * 1.1) * tip);
  }
  c.closePath();
  c.arc(0, 0, 0.8, 0, TAU, true);
  c.fill();
  ring(0.72, 0.87, gold);
  line(0.87, 0.012, '#7a4300'); line(0.72, 0.014, '#7a4300'); line(0.795, 0.006, '#8a5208');
  for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; c.beginPath(); c.arc(Math.cos(a) * 0.795, Math.sin(a) * 0.795, 0.02, 0, TAU); c.fillStyle = i % 3 ? '#fffbe0' : '#d2261c'; c.fill(); }
  // Sixteen flame-shaped spokes
  for (let i = 0; i < 16; i++) {
    c.save();
    c.rotate(i / 16 * TAU);
    const wide = i % 2 ? 0.045 : 0.075;
    c.beginPath(); c.moveTo(0.26, 0); c.bezierCurveTo(0.38, -wide * 1.6, 0.52, -wide * 0.3, 0.735, -wide * 0.55); c.lineTo(0.735, wide * 0.55); c.bezierCurveTo(0.55, wide * 1.3, 0.4, wide * 0.6, 0.26, 0); c.closePath();
    c.fillStyle = gold; c.fill();
    c.lineWidth = 0.008; c.strokeStyle = '#7a4300'; c.stroke();
    c.restore();
  }
  // Lotus hub
  for (const [n, r, w, turn] of [[12, 0.38, 0.075, 0], [12, 0.31, 0.06, 0.5]]) for (let i = 0; i < n; i++) {
    c.save();
    c.rotate((i + turn) / n * TAU);
    c.beginPath(); c.moveTo(0.14, 0); c.quadraticCurveTo(r * 0.7, -w * 1.3, r, 0); c.quadraticCurveTo(r * 0.7, w * 1.3, 0.14, 0);
    c.fillStyle = gold; c.fill(); c.lineWidth = 0.008; c.strokeStyle = '#8a4b00'; c.stroke();
    c.restore();
  }
  ring(HOLE, 0.2, gold);
  line(0.2, 0.012, '#7a4300'); line(HOLE, 0.014, '#7a4300');
  return c.canvas;
}

function glow(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

// Cuts your hand out of the disc, so the disc sits behind it with your fingertip at the centre
function handInFront(c, w, h, { points: p, size }) {
  const path = (ids) => { c.beginPath(); ids.forEach((i) => c.lineTo(p[i].x * w, p[i].y * h)); };
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.globalAlpha = 1;
  c.strokeStyle = c.fillStyle = '#000';
  c.lineCap = c.lineJoin = 'round';
  c.shadowColor = '#000';
  c.shadowBlur = size * h * 0.05; // soft edge
  c.lineWidth = size * h * 0.2;
  path([5, 6, 7, 8]); c.stroke();
  c.lineWidth = size * h * 0.26;
  for (const ids of [[1, 2, 3, 4], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]) { path(ids); c.stroke(); }
  path([0, 1, 5, 9, 13, 17]); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

export const CHAKRA = {
  chakra: {
    scene: 'divine',
    look: () => ({}),
    draw(c, w, h, t, L, { finger }) {
      disc ??= forge();
      const k = strength(t, L), at = finger ?? { x: 0.72, y: 0.42, size: 0.15 };
      if (k <= 0) return;
      const R = Math.max(0.12, Math.min(0.22, at.size * 1.15)) * h * (0.3 + 0.7 * k);
      const x = at.x * w, y = at.y * h - (1 - smooth(t / 0.6)) * h * 0.5; // comes down from above
      const spin = t * 13;

      // Slow golden motes rising around you
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 38; i++) {
        const life = (t * (0.07 + 0.09 * rand(i)) + rand(i + 50)) % 1, s = h * (0.0025 + 0.005 * rand(i + 9));
        const px = (rand(i + 20) + Math.sin(t * 0.8 + i) * 0.015) * w, py = (1.05 - life * 1.1) * h;
        const a = Math.sin(life * Math.PI) * (0.5 + 0.5 * Math.sin(t * 5 + i * 2)) * k;
        glow(c, px, py, s * 3, [[0, `rgba(255,232,160,${a})`], [0.3, `rgba(255,190,70,${a * 0.45})`], [1, 'rgba(255,160,30,0)']]);
      }

      c.save();
      c.translate(x, y);
      c.globalAlpha = k;
      glow(c, 0, 0, R * 2.7, [[0, 'rgba(255,205,95,.6)'], [0.36, 'rgba(255,160,40,.32)'], [1, 'rgba(255,120,0,0)']]);
      // Tongues of fire swept back by the spin
      for (let i = 0; i < 30; i++) {
        const a = i / 30 * TAU + spin * 0.35, len = R * (0.16 + 0.24 * rand(i + Math.floor(t * 16) * 7)), b = a - 0.3;
        c.beginPath();
        c.moveTo(Math.cos(a + 0.09) * R * 0.93, Math.sin(a + 0.09) * R * 0.93);
        c.quadraticCurveTo(Math.cos(a) * (R + len * 0.6), Math.sin(a) * (R + len * 0.6), Math.cos(b) * (R + len), Math.sin(b) * (R + len));
        c.quadraticCurveTo(Math.cos(a - 0.12) * (R + len * 0.2), Math.sin(a - 0.12) * (R + len * 0.2), Math.cos(a - 0.1) * R * 0.93, Math.sin(a - 0.1) * R * 0.93);
        c.fillStyle = i % 2 ? 'rgba(255,140,25,.55)' : 'rgba(255,214,110,.5)';
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      c.rotate(-0.12);
      c.scale(1, 0.94); // a touch of tilt
      for (const [lag, alpha] of [[0, 1], [0.035, 0.45], [0.07, 0.25]]) { // motion blur
        c.save(); c.globalAlpha = k * alpha; c.rotate(spin - lag); c.drawImage(disc, -R * 1.02, -R * 1.02, R * 2.04, R * 2.04); c.restore();
      }
      // Highlights stay put while the disc turns under them, which is what makes it look like metal
      c.globalCompositeOperation = 'lighter';
      const shine = c.createConicGradient(-0.9, 0, 0);
      [[0, 0.55], [0.09, 0], [0.42, 0], [0.5, 0.4], [0.58, 0], [0.91, 0], [1, 0.55]].forEach(([p, a]) => shine.addColorStop(p, `rgba(255,248,215,${a})`));
      c.beginPath(); c.arc(0, 0, R * 0.95, 0, TAU); c.arc(0, 0, R * 0.7, 0, TAU, true);
      c.fillStyle = shine; c.fill();
      c.restore();

      if (finger && t > 0.55) handInFront(c, w, h, finger);

      // Sparks thrown off the edge
      c.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const cycle = t * 1.7 + rand(i), n = Math.floor(cycle), life = cycle - n, a = rand(i + n * 31) * TAU;
        const d = R * life * (0.8 + rand(i + 70)), tx = -Math.sin(a), ty = Math.cos(a);
        const px = x + Math.cos(a) * R + tx * d, py = y + Math.sin(a) * R + ty * d + life * life * R * 0.6, tail = R * 0.12 * (1 - life);
        c.strokeStyle = `rgba(255,${200 + 50 * (1 - life) | 0},${120 * (1 - life) + 40 | 0},${(1 - life) * k})`;
        c.lineWidth = R * 0.02 * (1 - life * 0.6);
        c.beginPath(); c.moveTo(px, py); c.lineTo(px - tx * tail, py - ty * tail); c.stroke();
      }
      // Flash as it lands on the finger
      const flash = clamp(1 - Math.abs(t - 0.62) / 0.22);
      if (flash) glow(c, x, y, R * 4, [[0, `rgba(255,250,225,${flash})`], [0.25, `rgba(255,220,130,${flash * 0.5})`], [1, 'rgba(255,190,60,0)']]);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    },
  },
};
