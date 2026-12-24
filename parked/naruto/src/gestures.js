// Pure gesture logic: landmarks in, gesture names out. No DOM, so it runs under node --test.
// Landmark indices follow MediaPipe: 0 wrist, 4 thumb tip, 8 index, 12 middle, 16 ring, 20 pinky.

import { HandTracks, windowFeatures, predict } from './features.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

export const TUNING = {
  pinch: 0.4, // thumb-to-middle distance (in palm lengths) that counts as touching
  release: 0.55, // distance after which they count as apart
  curl: 0.2, // how far the middle finger must drop towards the wrist. Tells a snap from letting go
  snapWindow: 320, // ms allowed between touching and the finger landing
  snapFrames: 3, // ...and at most this many frames in between. A snap is sudden, making a fist is not
  minPinch: 60, // ms the fingers must be touching first
  sealHold: 550, // ms to hold the seal
  sealGap: 0.38, // max index-to-middle tip gap. A peace sign is wider
};

export function shape(world) {
  const palm = dist(world[0], world[9]) || 1e-6;
  const reach = (tip) => dist(world[0], world[tip]) / palm;
  const extended = (tip) => dist(world[0], world[tip]) > dist(world[0], world[tip - 2]) * 1.12;
  return {
    thumbMiddle: dist(world[4], world[12]) / palm,
    indexMiddle: dist(world[8], world[12]) / palm,
    middleReach: reach(12),
    index: extended(8),
    middle: extended(12),
    ring: extended(16),
    pinky: extended(20),
  };
}

export class SnapDetector {
  constructor() { this.hands = new Map(); }

  update(id, s, now) {
    const h = this.hands.get(id) || { since: 0, last: -Infinity, reach: 0, between: 0, ready: false };
    this.hands.set(id, h);
    if (s.thumbMiddle < TUNING.pinch) {
      if (now - h.last > 150) { h.since = now; h.reach = s.middleReach; }
      h.last = now;
      h.between = 0;
      h.reach = Math.max(h.reach * 0.98, s.middleReach);
      h.ready = now - h.since >= TUNING.minPinch;
      return false;
    }
    if (!h.ready) return false;
    if (++h.between > TUNING.snapFrames || now - h.last > TUNING.snapWindow) { h.ready = false; return false; }
    if (s.thumbMiddle > TUNING.release && h.reach - s.middleReach > TUNING.curl) {
      h.ready = false;
      return true;
    }
    return false;
  }

  get ready() { return [...this.hands.values()].some((h) => h.ready); }
}

// One-handed: index and middle up and together, ring and pinky folded.
// Two-handed: both index fingers up with the tips together (tiger seal).
export function isSeal(hands) {
  const up = (h, tip) => h.image[tip].y < h.image[0].y - 0.03;
  const one = hands.some(({ s, image }) =>
    s.index && s.middle && !s.ring && !s.pinky && s.indexMiddle < TUNING.sealGap && up({ image }, 8));
  if (one || hands.length < 2) return one;
  const [a, b] = hands;
  const size = Math.max(dist2(a.image[0], a.image[9]), dist2(b.image[0], b.image[9]));
  const upright = (h) => Math.abs(h.image[5].y - h.image[8].y) > Math.abs(h.image[5].x - h.image[8].x) * 16 / 9;
  return upright(a) && upright(b) && a.s.index && b.s.index && !a.s.pinky && !b.s.pinky && up(a, 8) && up(b, 8) &&
    dist2(a.image[8], b.image[8]) < size * 0.5;
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Gestures {
  constructor() { this.snap = new SnapDetector(); this.sealSince = null; this.sealLast = 0; this.sealFired = false; }

  // hands: [{ id, image: 21 points in 0..1, world: 21 points in metres }]
  update(hands, now) {
    const list = hands.map((h) => ({ ...h, s: shape(h.world) }));
    let event = null;
    for (const h of list) {
      if (this.snap.update(h.id, h.s, now)) event = { name: 'snap', x: h.image[9].x, y: h.image[9].y };
    }
    if (isSeal(list)) {
      this.sealLast = now;
      this.sealSince ??= now;
      if (!this.sealFired && !event && now - this.sealSince >= TUNING.sealHold) {
        this.sealFired = true;
        event = { name: 'crows' };
      }
    } else if (now - this.sealLast > 150) { // ride out a dropped frame or two
      this.sealSince = null;
      this.sealFired = false;
    }
    this.hint = this.sealSince !== null ? 'seal' : hands.length && this.snap.ready ? 'snap-ready' : hands.length ? 'hand' : 'none';
    return event;
  }
}

// Same job as Gestures, but using a model trained on recordings of your own hands.
export const MODEL_TUNING = { snap: 0.6, seal: 0.6, sealHold: 350, cooldown: 700 };

export class ModelGestures {
  constructor(model) { this.model = model; this.tracks = new HandTracks(); this.quietUntil = 0; this.hint = 'none'; }

  update(hands, now, aspect = 16 / 9) {
    let event = null, sealing = false, ready = false;
    for (const t of this.tracks.update(hands, now, aspect)) {
      const [, snap, seal] = predict(this.model, windowFeatures(t, now));
      ready ||= t.history.at(-1).f[0] < TUNING.pinch;
      if (seal > MODEL_TUNING.seal) {
        t.sealLast = now;
        t.sealSince ??= now;
        sealing = true;
        if (!t.sealFired && now - t.sealSince >= MODEL_TUNING.sealHold) { t.sealFired = true; event ??= { name: 'crows' }; }
      } else if (now - (t.sealLast ?? now) > 150) { t.sealSince = undefined; t.sealFired = false; }
      if (snap > MODEL_TUNING.snap) event = { name: 'snap', x: t.at.x, y: t.at.y };
    }
    this.hint = sealing ? 'seal' : ready ? 'snap-ready' : hands.length ? 'hand' : 'none';
    if (!event || now < this.quietUntil) return null;
    this.quietUntil = now + MODEL_TUNING.cooldown;
    return event;
  }
}
