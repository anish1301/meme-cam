import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.OffscreenCanvas ??= class { getContext() { return {}; } };
const { compare, Fit } = await import('../src/background.js');
const difference = (...a) => compare(...a)?.difference ?? null;

const room = (shift = 0, gain = 1) => Uint8ClampedArray.from({ length: 64 * 36 * 4 }, (_, i) => {
  const x = (i >> 2) % 64 + shift, y = (i >> 2) / 64 | 0;
  return i % 4 === 3 ? 255 : ((x >> 3) + (y >> 3)) % 2 ? 150 * gain : 60 * gain;
});
const mask = (person) => ({ w: 256, h: 144, data: Uint8Array.from({ length: 256 * 144 }, (_, i) => person(i % 256, i / 256 | 0) ? 255 : 0) });
const middle = mask((x) => x > 90 && x < 170);

test('same room fits', () => assert.ok(difference(room(), room(), middle) < 1));
test('brighter room still fits', () => assert.ok(difference(room(0, 1.3), room(), middle) < 3));
test('moved camera does not fit', () => assert.ok(difference(room(3), room(), middle) > 12));
test('no opinion when you fill the frame', () => assert.equal(difference(room(3), room(), mask(() => true)), null));
test('one bad check does not switch it off', () => {
  const f = new Fit();
  assert.deepEqual([1, 50, 1, 50, 50, 50].map((d) => f.check(d)), [true, true, true, true, true, false]);
});
test('a shadow on part of the wall does not darken the whole room', () => {
  const live = room();
  for (let i = 0; i < live.length; i++) if (i % 4 < 3 && (i >> 2) % 64 < 20) live[i] *= 0.6;
  assert.deepEqual(compare(live, room(), middle).gain, [1, 1, 1]);
});
