// Turns tracked hands into numbers for the gesture model. The live detector, the trainer and the
// evaluator all use this file, so the model always sees the same thing it was trained on.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

export const STEPS = 12; // moments looked at, newest first
export const STEP_MS = 40;
const FORGET_MS = 400; // how long a hand can disappear (blur) and still be the same hand

export function frameFeatures(image, world, aspect) {
  const palm = dist(world[0], world[9]) || 1e-6;
  const d = (a, b) => dist(world[a], world[b]) / palm;
  const flat = (a, b) => Math.hypot((image[a].x - image[b].x) * aspect, image[a].y - image[b].y);
  const flatPalm = Math.max(flat(0, 9), 0.02);
  return [
    d(4, 12), d(8, 12), d(4, 8), // thumb-middle, index-middle, thumb-index
    d(0, 8), d(0, 12), d(0, 16), d(0, 20), // how far each finger reaches
    d(4, 5), d(12, 2), // thumb to index knuckle, middle tip to thumb base
    Math.min(flat(4, 12) / flatPalm, 4), // thumb-middle as the camera sees it
    Math.max(-3, Math.min(3, (image[0].y - image[8].y) / flatPalm)), // index pointing up
  ];
}
export const FRAME_SIZE = 11;
export const INPUT_SIZE = STEPS * (FRAME_SIZE + 1);

// Follows hands by position. Left/right labels can flip on a blurry frame, so they aren't used.
export class HandTracks {
  constructor() { this.tracks = []; this.next = 0; }

  // hands: [{ image, world }]. Returns the tracks seen in this frame.
  update(hands, now, aspect) {
    this.tracks = this.tracks.filter((t) => now - t.last <= FORGET_MS);
    const free = new Set(this.tracks), seen = [];
    for (const { image, world } of hands) {
      const at = image[9];
      let best = null, gap = 0.3;
      for (const t of free) {
        const g = Math.hypot((t.at.x - at.x) * aspect, t.at.y - at.y);
        if (g < gap) { gap = g; best = t; }
      }
      if (best) free.delete(best);
      else this.tracks.push(best = { id: this.next++, history: [] });
      best.at = at;
      best.last = now;
      best.history.push({ t: now, f: frameFeatures(image, world, aspect) });
      while (best.history[0].t < now - STEPS * STEP_MS - 100) best.history.shift();
      seen.push(best);
    }
    return seen;
  }
}

// The last half second at even time steps, whatever the frame rate.
export function windowFeatures(track, now) {
  const h = track.history, out = [];
  let i = h.length - 1;
  for (let k = 0; k < STEPS; k++) {
    const t = now - k * STEP_MS;
    while (i > 0 && h[i].t > t) i--;
    const a = h[i], b = h[Math.min(i + 1, h.length - 1)];
    const w = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
    for (let j = 0; j < FRAME_SIZE; j++) out.push(a.f[j] + (b.f[j] - a.f[j]) * w);
    out.push(Math.min(Math.abs(t - a.t), Math.abs(t - b.t)) < 60 ? 1 : 0); // really seen, or guessed?
  }
  return out;
}

// Small neural network exported by tools/train.py. Returns [nothing, snap, seal] adding up to 1.
export function predict(model, x) {
  let v = x.map((n, i) => Math.max(-6, Math.min(6, (n - model.mean[i]) / model.std[i])));
  model.layers.forEach(({ w, b }, l) => {
    v = b.map((bias, j) => { let s = bias; for (let i = 0; i < v.length; i++) s += v[i] * w[i][j]; return s; });
    if (l < model.layers.length - 1) v = v.map(Math.tanh);
  });
  const top = Math.max(...v), e = v.map((n) => Math.exp(n - top)), sum = e.reduce((a, b) => a + b);
  return e.map((n) => n / sum);
}
