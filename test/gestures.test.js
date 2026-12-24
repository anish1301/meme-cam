import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gestures } from '../src/gestures.js';

// Hand pointing up, wrist at the origin, palm length 1. Only the joints the detector reads matter.
function hand({ thumb = [0.7, 0.8], index = 1.9, middle = [0, 2], ring = 1.8, pinky = 1.6, gap = 0.25 } = {}) {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i, x, y) => { p[i] = { x, y: -y, z: 0 }; };
  set(9, 0, 1); set(4, ...thumb);
  set(6, gap, 1.4); set(8, gap, index);
  set(10, 0, 1.4); set(12, ...middle);
  set(14, -0.25, 1.35); set(16, -0.25, ring);
  set(18, -0.45, 1.2); set(20, -0.45, pinky);
  return { id: 'Right', world: p, image: p.map((q) => ({ x: 0.5 + q.x / 10, y: 0.8 + q.y / 10 })) };
}
const run = (steps) => {
  const g = new Gestures(), out = [];
  let now = 1000;
  for (const [ms, h] of steps) for (let t = 0; t < ms; t += 33) { const e = g.update(h ? [h] : [], now += 33); if (e) out.push(e.name); }
  return out;
};
const pinch = hand({ thumb: [0.2, 1.5], middle: [0.1, 1.6] });
const landed = hand({ thumb: [0.5, 1.4], middle: [0.15, 0.7] });
const seal = hand({ ring: 0.7, pinky: 0.7 });

test('snap fires once', () => assert.deepEqual(run([[200, pinch], [300, landed]]), ['snap']));
test('snap survives a few blurred frames', () => assert.deepEqual(run([[200, pinch], [130, null], [100, landed]]), ['snap']));
test('letting go of a pinch is not a snap', () => assert.deepEqual(run([[200, pinch], [300, hand()]]), []));
test('slowly making a fist is not a snap', () => {
  const lerp = (k) => hand({ thumb: [0.2 + 0.3 * k, 1.5 - 0.1 * k], middle: [0.1 + 0.05 * k, 1.6 - 0.9 * k] });
  assert.deepEqual(run([[200, pinch], ...Array.from({ length: 25 }, (_, i) => [33, lerp(i / 24)]), [300, landed]]), []);
});
test('seal fires once however long it is held', () => assert.deepEqual(run([[2000, seal]]), ['crows']));
test('seal can be repeated after letting go', () => assert.deepEqual(run([[800, seal], [400, hand()], [800, seal]]), ['crows', 'crows']));
test('a brief seal is ignored', () => assert.deepEqual(run([[300, seal], [300, hand()]]), []));
test('peace sign is not a seal', () => assert.deepEqual(run([[1500, hand({ ring: 0.7, pinky: 0.7, gap: 0.7 })]]), []));
test('open hand is not a seal', () => assert.deepEqual(run([[1500, hand()]]), []));

// The new memes must never fire while you are snapping or making the crow seal
test('snap and seal trigger no other meme', async () => {
  const { Poses } = await import('../src/poses.js');
  for (const steps of [[pinch, landed], [seal]]) {
    const p = new Poses(), got = [];
    let now = 0;
    for (const h of steps) for (let t = 0; t < 900; t += 33) { const e = p.update([h], null, now += 33); if (e) got.push(e.name); }
    assert.deepEqual(got, []);
  }
});
