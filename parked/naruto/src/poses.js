// Triggers for the memes that aren't snap or seal. Pure logic, like gestures.js.
import { shape } from './gestures.js';

// ms each pose must be held. If two match at once, the first one listed wins.
const HOLD = {
  clones: 300, cinema: 450, log: 450, kamui: 450, glasses: 500, continued: 600, chidori: 600, shock: 250,
};
const FIST = 350, OPENING = 700, OPEN = 350; // rasengan: fist held, time to open, open held
const EYES_SHUT = 800, EYES_OPENING = 700; // sharingan
const SWINGS = 4; // direction changes that make a "6 7"
const SWING_SIZE = 0.07; // of the frame height
const SWING_WINDOW = 2200;

const near = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

function describe({ image, world }, aspect) {
  const s = shape(world), size = near(image[0], image[9], aspect) || 1e-6;
  const w = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z);
  return {
    ...s, image, size,
    fist: !s.index && !s.middle && !s.ring && !s.pinky,
    pair: s.index && s.middle && !s.ring && !s.pinky,
    dir: { x: (image[8].x - image[5].x) * aspect, y: image[8].y - image[5].y },
    down: image[12].y - image[0].y > size * 1.2,
    thumbOut: w(4, 17) > w(2, 17) * 1.2,
    open: s.index && s.middle && s.ring && s.pinky,
    onlyIndex: s.index && !s.middle && !s.ring && !s.pinky,
    up: image[0].y - image[12].y > size * 1.2,
    sideways: Math.abs(image[8].x - image[5].x) * aspect > Math.max(size * 0.45, 2 * Math.abs(image[8].y - image[5].y)),
  };
}

// face: null or { x, y, size, chin: {x, y}, shapes: { jawOpen, ... } }
export function readPoses(hands, face, aspect) {
  const list = hands.map((h) => describe(h, aspect)).sort((a, b) => a.image[9].x - b.image[9].x);
  const [a, b] = list;
  const atChin = (h) => face && near(h.image[5], face.chin, aspect) < face.size * 0.6 && h.image[5].y > face.y;
  const v = face?.shapes ?? {}, one = list.length === 1 && a, two = list.length === 2;
  const eyeTouch = (h) => face && h.onlyIndex && face.eyes.some((e) => near(h.image[8], e, aspect) < face.size * 0.28);
  const close = (k) => two && near(a.image[9], b.image[9], aspect) < Math.max(a.size, b.size) * k;
  const level = (h) => Math.abs(h.dir.x) > Math.abs(h.dir.y);
  return {
    list,
    crossing: two && a.pair && b.pair, // may become clones, so hold off on the crow seal
    clones: close(2.2) && a.pair && b.pair && level(a) !== level(b),
    log: close(1.1) && a.up && b.up && a.index && b.index && a.pinky && b.pinky,
    kamui: list.some(eyeTouch),
    fist: one && one.fist,
    palm: one && one.open && !one.down,
    chidori: !!one && one.open && one.down,
    cinema: two && a.open && b.open && a.up && b.up && (b.image[9].x - a.image[9].x) * aspect > 0.25 &&
      (!face || (a.image[9].x < face.x && b.image[9].x > face.x)),
    glasses: list.some((h) => h.onlyIndex && h.thumbOut && atChin(h)),
    continued: list.some((h) => h.onlyIndex && h.sideways && !atChin(h) && !eyeTouch(h)),
    shock: v.jawOpen > 0.5 && (v.browInnerUp > 0.35 || (v.eyeWideLeft + v.eyeWideRight) / 2 > 0.3),
  };
}

export class Poses {
  constructor() { this.held = {}; this.swings = []; this.dir = 0; this.edge = null; this.seen = 0; this.crossing = -Infinity; this.ras = {}; this.eyes = {}; }

  update(hands, face, now, aspect = 16 / 9) {
    const p = readPoses(hands, face, aspect);
    if (p.crossing) this.crossing = now;
    let event = this.sixSeven(p.list, now) ? 'sixseven' : this.fistToPalm(p, now) ? 'rasengan' : this.eyesFlash(face, now) ? 'sharingan' : null;
    for (const name of Object.keys(HOLD)) {
      const h = this.held[name] ??= { since: null, last: 0, fired: false };
      if (p[name]) {
        h.last = now;
        h.since ??= now;
        if (!h.fired && now - h.since >= HOLD[name]) { h.fired = true; event ??= name; }
      } else if (now - h.last > 200) { h.since = null; h.fired = false; }
    }
    return event && { name: event };
  }

  fistToPalm(p, now) {
    const r = this.ras;
    if (p.fist) { r.since ??= now; r.palm = null; if (now - r.since >= FIST) r.ready = now; return false; }
    if (now - (r.ready ?? -Infinity) > OPENING + OPEN) { this.ras = {}; return false; }
    if (!p.palm) { r.palm = null; return false; }
    r.palm ??= now;
    if (now - r.palm < OPEN) return false;
    this.ras = {};
    return true;
  }

  // Opening wide afterwards matters: looking down at the keyboard also reads as closed eyes
  eyesFlash(face, now) {
    const e = this.eyes, v = face?.shapes;
    if (!v) { this.eyes = {}; return false; }
    if (Math.min(v.eyeBlinkLeft ?? 0, v.eyeBlinkRight ?? 0) > 0.5) {
      e.since ??= now;
      if (now - e.since >= EYES_SHUT) e.ready = now;
      return false;
    }
    e.since = undefined;
    if (now - (e.ready ?? -Infinity) > EYES_OPENING) return false;
    if (Math.max((v.eyeWideLeft + v.eyeWideRight) / 2, v.browInnerUp) < 0.25) return false;
    this.eyes = {};
    return true;
  }

  // Watches the height difference between the hands swing back and forth
  sixSeven(list, now) {
    if (list.length !== 2 || !list.every((h) => h.index && h.middle)) {
      if (now - this.seen > 300) { this.swings = []; this.dir = 0; this.edge = null; }
      return false;
    }
    this.seen = now;
    const gap = list[0].image[9].y - list[1].image[9].y;
    this.edge ??= gap;
    const moved = gap - this.edge;
    if (this.dir === 0 ? Math.abs(moved) > SWING_SIZE : moved * this.dir < -SWING_SIZE) {
      this.dir = Math.sign(moved);
      this.edge = gap;
      this.swings.push(now);
    } else if (moved * this.dir > 0) this.edge = gap;
    this.swings = this.swings.filter((t) => now - t < SWING_WINDOW);
    if (this.swings.length < SWINGS) return false;
    this.swings = [];
    return true;
  }
}
