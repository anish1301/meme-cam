import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS } from '../src/sound.js';
import { EFFECTS } from '../src/effects.js';

test('every meme has a sound, and every sound a meme', () => assert.deepEqual(Object.keys(SOUNDS).sort(), EFFECTS.map((e) => e.id).sort()));
