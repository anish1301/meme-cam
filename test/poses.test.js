import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Poses } from '../src/poses.js';

const A = 16 / 9;
// Hand built in palm lengths, y up, wrist at 0. `folded` lists curled fingertips. turn rotates it.
function hand(cx, cy, { folded = [], thumb = true, turn = 0 } = {}) {
  const p = Array.from({ length: 21 }, () => [0, 0]);
  const cols = { 8: 0.25, 12: 0, 16: -0.25, 20: -0.45 };
  for (const [tip, x] of Object.entries(cols)) {
    p[tip - 3] = [x, 1]; p[tip - 2] = [x, 1.4]; p[tip] = [x, folded.includes(+tip) ? 0.7 : 1.85];
  }
  p[2] = [0.4, 0.4]; p[4] = thumb ? [1, 0.9] : [0, 0.8];
  const c = Math.cos(turn), s = Math.sin(turn), r = p.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  return { image: r.map(([x, y]) => ({ x: cx + x * 0.1 / A, y: cy - y * 0.1 })), world: r.map(([x, y]) => ({ x: x * 0.09, y: -y * 0.09, z: 0 })) };
}
const face = (shapes = {}) => ({ x: 0.5, y: 0.35, size: 0.3, top: { x: 0.5, y: 0.2 }, chin: { x: 0.5, y: 0.5 }, eyes: [{ x: 0.46, y: 0.32 }, { x: 0.54, y: 0.32 }], shapes: { jawOpen: 0, browInnerUp: 0, eyeWideLeft: 0, eyeWideRight: 0, eyeBlinkLeft: 0, eyeBlinkRight: 0, ...shapes } });
const run = (ms, make) => {
  const g = new Poses(), out = [];
  for (let t = 0; t < ms; t += 33) { const [h, f = face()] = make(t); const e = g.update(h, f, 1000 + t, A); if (e) out.push(e.name); }
  return out;
};
const L = [12, 16, 20];

test('both open hands beside the face: cinema, once', () => assert.deepEqual(run(2000, () => [[hand(0.25, 0.6), hand(0.75, 0.6)]]), ['cinema']));
test('one raised hand does nothing', () => assert.deepEqual(run(2000, () => [[hand(0.25, 0.6)]]), []));
test('alternating pumps: 6 7', () => assert.ok(run(2500, (t) => { const y = Math.sin(t / 110) * 0.07; return [[hand(0.3, 0.7 + y, { turn: 1.5 }), hand(0.7, 0.7 - y, { turn: -1.5 })]]; }).every((n) => n === 'sixseven') && run(2500, (t) => { const y = Math.sin(t / 110) * 0.07; return [[hand(0.3, 0.7 + y, { turn: 1.5 }), hand(0.7, 0.7 - y, { turn: -1.5 })]]; }).length));
test('hands moving together is not 6 7', () => assert.deepEqual(run(2500, (t) => { const y = Math.sin(t / 110) * 0.07; return [[hand(0.3, 0.7 + y, { turn: 1.5 }), hand(0.7, 0.7 + y, { turn: -1.5 })]]; }), []));
test('L under the chin: glasses', () => assert.deepEqual(run(1500, () => [[hand(0.5, 0.65, { folded: L })]]), ['glasses']));
test('L away from the face does nothing', () => assert.deepEqual(run(1500, () => [[hand(0.15, 0.95, { folded: L })]]), []));
test('pointing sideways: to be continued', () => assert.deepEqual(run(1500, () => [[hand(0.8, 0.8, { folded: L, thumb: false, turn: Math.PI / 2 })]]), ['continued']));
test('pointing up below the face does nothing', () => assert.deepEqual(run(1500, () => [[hand(0.8, 0.95, { folded: L, thumb: false })]]), []));
test('wide mouth and raised brows: shock', () => assert.deepEqual(run(1500, () => [[], face({ jawOpen: 0.7, browInnerUp: 0.6 })]), ['shock']));
test('talking is not shock', () => assert.deepEqual(run(1500, (t) => [[], face({ jawOpen: 0.3 + 0.3 * Math.sin(t / 60), browInnerUp: 0.1 })]), []));
test('index finger raised to the face: chakra', () => assert.deepEqual(run(1500, () => [[hand(0.75, 0.65, { folded: L, thumb: false })]]), ['chakra']));
test('two raised fingers is not the chakra', () => assert.deepEqual(run(1500, () => [[hand(0.75, 0.65, { folded: [16, 20], thumb: false })]]), []));

// Fist with the thumb straight up
const thumbUp = (cx, cy) => { const g = hand(cx, cy, { folded: [8, 12, 16, 20] }); [[3, 0.55, 1.4], [4, 0.55, 1.95]].forEach(([i, x, y]) => { g.image[i] = { x: cx + x * 0.1 / A, y: cy - y * 0.1 }; g.world[i] = { x: x * 0.09, y: -y * 0.09, z: 0 }; }); return g; };
const peace = (cx, cy) => { const g = hand(cx, cy, { folded: [16, 20], thumb: false }); g.image[8].x += 0.05 / A; g.world[8].x += 0.045; return g; };
const half = (side) => { const g = hand(0.5 + side * 0.09, 0.75); const put = (i, x, y) => { g.image[i] = { x, y }; }; put(5, 0.5 + side * 0.05, 0.62); put(8, 0.5 + side * 0.008, 0.6); put(4, 0.5 + side * 0.008, 0.72); return g; };
const only = (hands) => run(1500, () => [hands]);
test('one thumb up: noice', () => assert.deepEqual(only([thumbUp(0.8, 0.8)]), ['noice']));
test('two thumbs up: thug life only', () => assert.deepEqual(only([thumbUp(0.25, 0.8), thumbUp(0.75, 0.8)]), ['thug']));
test('second thumb a moment later still gives thug life', () => assert.deepEqual(run(1800, (t) => [t < 300 ? [thumbUp(0.25, 0.8)] : [thumbUp(0.25, 0.8), thumbUp(0.75, 0.8)]]), ['thug']));
test('plain fist does nothing', () => assert.deepEqual(only([hand(0.8, 0.8, { folded: [8, 12, 16, 20], thumb: false })]), []));
test('spread victory sign: victory', () => assert.deepEqual(only([peace(0.8, 0.8)]), ['victory']));
test('hand heart: heart', () => assert.deepEqual(only([half(-1), half(1)]), ['heart']));
const thumbDown = (cx, cy) => { const g = thumbUp(cx, cy); for (const i of [3, 4]) { const y = i === 3 ? -0.1 : -0.65; g.image[i] = { x: cx + 0.055 / A, y: cy - (y + 0.7) * 0.1 }; } g.image[5].y = g.image[6].y = cy - 0.12; g.image[4].y = cy + 0.03; g.image[3].y = cy - 0.02; return g; };
test('one thumb down: emotional damage', () => assert.deepEqual(only([thumbDown(0.8, 0.8)]), ['damage']));
test('one thumb up and one down is not emotional damage', () => assert.ok(!only([thumbUp(0.25, 0.8), thumbDown(0.75, 0.8)]).includes('damage')));
test('two victory signs: goose only', () => assert.deepEqual(only([peace(0.25, 0.8), peace(0.75, 0.8)]), ['goose']));
test('second victory sign a moment later still gives the goose', () => assert.deepEqual(run(1800, (t) => [t < 300 ? [peace(0.25, 0.8)] : [peace(0.25, 0.8), peace(0.75, 0.8)]]), ['goose']));
for (const side of [1, -1]) test(`flat hand across the forehead (${side}): sweat`, () => assert.deepEqual(only([hand(0.5 + side * 0.07, 0.21, { turn: side * Math.PI / 2 })]), ['sweat']));
test('flat hand sideways at the chest does nothing', () => assert.deepEqual(only([hand(0.6, 0.8, { turn: Math.PI / 2 })]), []));
test('open hand raised beside the head is not sweat', () => assert.deepEqual(only([hand(0.7, 0.3)]), []));
// Open hand pointing outwards on its own side of the body, tipped so the palm faces up (or down)
const asking = (side, { y = 0.7, up = true, x = 0.5 + side * 0.25 } = {}) => {
  const g = hand(0, 0, { turn: Math.PI / 2 }), k = up ? 1 : -1;
  const world = g.world.map((p) => ({ x: p.x * -side, y: p.z * k, z: -p.y * k })).map((p, i) => ({ ...p, x: g.world[i].x * -side }));
  return { world, image: world.map((p) => ({ x: x + p.x * 1.1 / A, y: y + p.y * 1.1 })) };
};
for (const side of [-1, 1]) {
  test(`palm up (${side}): what`, () => assert.deepEqual(only([asking(side)]), ['what']));
  test(`palm down (${side}) does nothing`, () => assert.deepEqual(only([asking(side, { up: false })]), []));
}
test('both palms up and still: what, once', () => assert.deepEqual(run(2500, () => [[asking(-1), asking(1)]]), ['what']));
test('second palm a moment later: what, once', () => assert.deepEqual(run(2500, (t) => [t < 300 ? [asking(-1)] : [asking(-1), asking(1)]]), ['what']));
for (const speed of [90, 110, 150]) test(`palms up and pumping (${speed}): 6 7, never what`, () => {
  const got = run(3500, (t) => { const d = Math.sin(t / speed) * 0.07; return [[asking(-1, { y: 0.7 + d }), asking(1, { y: 0.7 - d })]]; });
  assert.ok(got.length && got.every((n) => n === 'sixseven'), got.join());
});
// Two pointing hands. `lift` moves the level one up or down along the upright one
const cross = (lift = 0, flip = 1) => [
  hand(0.5 - 0.025 / A, 0.8, { folded: L, thumb: false }),
  hand(0.5 + flip * 0.15 / A, 0.66 - lift, { folded: L, thumb: false, turn: flip * Math.PI / 2 }),
];
test('crossed index fingers: number code only', () => { for (const f of [1, -1]) assert.deepEqual(only(cross(0, f)), ['code']); });
test('a long plus with tracking gaps switches once', () => assert.deepEqual(run(4000, (t) => [t % 1000 > 500 ? [] : cross()]), ['code']));
test('two separate pluses switch twice', () => assert.deepEqual(run(4000, (t) => [t > 1000 && t < 2500 ? [] : cross()]), ['code', 'code']));
test('two pointing hands that do not cross do nothing', () => assert.deepEqual(only([hand(0.25, 0.7, { folded: L, thumb: false }), hand(0.8, 0.7, { folded: L, thumb: false, turn: Math.PI / 2 })]), []));
test('two raised fingers side by side do nothing', () => assert.deepEqual(only([hand(0.45, 0.7, { folded: L, thumb: false }), hand(0.55, 0.7, { folded: L, thumb: false })]), []));
