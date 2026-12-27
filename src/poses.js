// Triggers for the memes that aren't snap or seal. Pure logic, like gestures.js.
import { shape } from './gestures.js';

// ms each pose must be held. If two match at once, the first one listed wins.
const HOLD = { code: 400, heart: 350, thug: 350, goose: 350, victory: 500, noice: 600, damage: 500, sweat: 500, what: 550, whatBoth: 900, cinema: 450, chakra: 450, glasses: 500, continued: 600, shock: 250 };
// Crossed fingers hide each other, so the tracker may lose the plus for a moment. Don't count that as letting go
const LET_GO = { code: 800 };
const SWINGS = 4; // direction changes that make a "6 7"
const SWING_SIZE = 0.07; // of the frame height
const SWING_WINDOW = 2200;

const STILL = 0.035; // how far the hands may drift, in frame heights, and still be asking "what?" rather than doing 6 7

// How far the palm faces up: 1 straight up, 0 sideways or at the camera, -1 down.
// Which hand it is comes from its side of the body. The picture is not mirrored, so your right hand is on the left
function palmUp(world, rightHand) {
  const v = (i) => ['x', 'y', 'z'].map((k) => (world[i][k] || 0) - (world[0][k] || 0)), a = v(5), b = v(17);
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return -n[1] / (Math.hypot(...n) || 1e-6) * (rightHand ? 1 : -1);
}

// How squarely the palm faces the camera, judged from the picture alone: 0.62 to 0.68 for flat hands in photos, near 0 edge on
export function faceOn(image, aspect) {
  const v = (i) => [(image[i].x - image[0].x) * aspect, image[i].y - image[0].y], a = v(5), b = v(17), m = v(9);
  const scale = Math.max(Math.hypot(...m), Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3) || 1e-6;
  return Math.abs(a[0] * b[1] - a[1] * b[0]) / scale ** 2;
}

// One index finger upright, the other level, crossing between knuckle and tip
function isPlus(a, b, aspect) {
  const line = ({ image: p }) => ({ x: p[5].x * aspect, y: p[5].y, dx: (p[8].x - p[5].x) * aspect, dy: p[8].y - p[5].y });
  const p = line(a), q = line(b), upright = (l) => -l.dy > 1.4 * Math.abs(l.dx), level = (l) => Math.abs(l.dx) > 1.4 * Math.abs(l.dy);
  if (!(upright(p) && level(q)) && !(upright(q) && level(p))) return false;
  const det = p.dx * q.dy - p.dy * q.dx, x = q.x - p.x, y = q.y - p.y;
  const along = [(x * q.dy - y * q.dx) / det, (x * p.dy - y * p.dx) / det]; // where they cross: 0 knuckle, 1 tip
  return along.every((k) => k > 0 && k < 1.15);
}

const near = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

function describe({ image, world }, aspect) {
  const s = shape(world), size = near(image[0], image[9], aspect) || 1e-6;
  const w = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z);
  return {
    ...s, image, world, size,
    thumbOut: w(4, 17) > w(2, 17) * 1.2,
    // Thumb clear of the hand and pointing up. The start of a snap has the thumb on the middle finger, so it can't match
    thumbsUp: !s.index && !s.middle && !s.ring && !s.pinky && s.thumbMiddle > 0.6 &&
      image[4].y < Math.min(image[5].y, image[6].y) - size * 0.3 && image[4].y < image[3].y,
    thumbsDown: !s.index && !s.middle && !s.ring && !s.pinky && s.thumbMiddle > 0.6 &&
      image[4].y > Math.max(image[5].y, image[6].y) + size * 0.3 && image[4].y > image[3].y,
    flat: s.index && s.middle && s.ring && Math.abs(image[12].x - image[0].x) * aspect > Math.abs(image[12].y - image[0].y) * 1.2,
    // A real victory sign measures about 0.43. The crow seal needs under 0.38 (sealGap), so both can't match at once
    victory: s.index && s.middle && !s.ring && !s.pinky && s.indexMiddle > 0.4 && image[0].y - image[12].y > size * 1.2,
    open: s.index && s.middle && s.ring && s.pinky,
    // Fingers level rather than up or down. Depth is a rough guess, so palmUp alone is fooled by flat hands
    level: Math.abs(world[9].y - world[0].y) < w(9, 0) * 0.6,
    onlyIndex: s.index && !s.middle && !s.ring && !s.pinky,
    up: image[0].y - image[12].y > size * 1.2,
    raised: image[5].y - image[8].y > Math.max(size * 0.45, Math.abs(image[8].x - image[5].x) * aspect * 1.3),
    sideways: Math.abs(image[8].x - image[5].x) * aspect > Math.max(size * 0.45, 2 * Math.abs(image[8].y - image[5].y)),
  };
}

// face: null or { x, y, size, chin: {x, y}, shapes: { jawOpen, ... } }
export function readPoses(hands, face, aspect) {
  const list = hands.map((h) => describe(h, aspect)).sort((a, b) => a.image[9].x - b.image[9].x);
  const [a, b] = list;
  const atChin = (h) => face && near(h.image[5], face.chin, aspect) < face.size * 0.6 && h.image[5].y > face.y;
  const atBrow = (h) => face && h.image[9].y < face.y - face.size * 0.15 &&
    Math.min(near(h.image[9], face.top, aspect), near(h.image[12], face.top, aspect)) < face.size * 0.45;
  const asking = (h, rightHand) => h.open && h.level && faceOn(h.image, aspect) < 0.5 && palmUp(h.world, rightHand) > 0.55 && !atBrow(h);
  const v = face?.shapes ?? {};
  const thumbs = list.filter((h) => h.thumbsUp).length;
  const meet = (tip) => near(a.image[tip], b.image[tip], aspect) < Math.max(a.size, b.size) * 0.6;
  // Both hands pointing is a plus, or about to be one, so the one-finger moves wait
  const pointing = list.length === 2 && a.onlyIndex && b.onlyIndex, code = pointing && isPlus(a, b, aspect);
  const heart = !code && list.length === 2 && meet(8) && meet(4) && near(a.image[5], b.image[5], aspect) > Math.max(a.size, b.size) * 0.6 &&
    (a.image[4].y + b.image[4].y - a.image[8].y - b.image[8].y) / 2 > Math.max(a.size, b.size) * 0.4;
  return {
    list,
    code,
    noice: thumbs === 1,
    thug: thumbs === 2,
    damage: thumbs === 0 && list.some((h) => h.thumbsDown),
    victory: list.filter((h) => h.victory).length === 1,
    goose: list.length === 2 && a.victory && b.victory,
    sweat: list.some((h) => h.flat && atBrow(h)),
    what: list.length === 1 && asking(a, a.image[9].x < (face?.x ?? 0.5)),
    whatBoth: list.length === 2 && asking(a, true) && asking(b, false),
    // Index tips meet at the top, thumb tips meet at the bottom, hands apart in between
    heart,
    cinema: list.length === 2 && !heart && a.open && b.open && a.up && b.up && (b.image[9].x - a.image[9].x) * aspect > 0.25 &&
      (!face || (a.image[9].x < face.x && b.image[9].x > face.x)),
    finger: list.find((h) => h.onlyIndex && h.raised && !atChin(h)),
    chakra: !pointing && list.some((h) => h.onlyIndex && h.raised && !atChin(h) && (!face || h.image[8].y < face.chin.y + face.size * 0.3)),
    glasses: !pointing && list.some((h) => h.onlyIndex && h.thumbOut && atChin(h)),
    continued: !pointing && list.some((h) => h.onlyIndex && h.sideways && !atChin(h)),
    shock: v.jawOpen > 0.5 && (v.browInnerUp > 0.35 || (v.eyeWideLeft + v.eyeWideRight) / 2 > 0.3),
  };
}

export class Poses {
  constructor() { this.held = {}; this.swings = []; this.dir = 0; this.edge = null; this.seen = 0; this.rest = {}; }

  update(hands, face, now, aspect = 16 / 9) {
    const p = readPoses(hands, face, aspect);
    this.finger = p.finger; // the raised one, if any
    this.plus = p.code;
    p.what &&= this.still('what', p.list, now);
    p.whatBoth &&= this.still('whatBoth', p.list, now);
    let event = this.sixSeven(p.list, now) ? 'sixseven' : null;
    for (const name of Object.keys(HOLD)) {
      const h = this.held[name] ??= { since: null, last: 0, fired: false };
      if (p[name]) {
        h.last = now;
        h.since ??= now;
        if (!h.fired && now - h.since >= HOLD[name]) { h.fired = true; event ??= name; }
      } else if (now - h.last > (LET_GO[name] ?? 200)) { h.since = null; h.fired = false; }
    }
    return event && { name: event === 'whatBoth' ? 'what' : event };
  }

  // False while the hands move up or down, which also starts the hold again
  still(name, list, now) {
    const y = list.map((h) => h.image[9].y), was = this.rest[name];
    if (was && now - was.at < 300 && y.every((n, i) => Math.abs(n - was.y[i]) < STILL)) { was.at = now; return true; }
    this.rest[name] = { y, at: now };
    if (was && this.held[name]) this.held[name].since = null;
    return false;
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
