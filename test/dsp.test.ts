import test from 'node:test';
import assert from 'node:assert/strict';
import { Noise } from '../src/engine/dsp.ts';
import { voltsToHz } from '../src/engine/types.ts';

test('0 V is C4 and each volt is an octave', () => {
  assert.ok(Math.abs(voltsToHz(0) - 261.6256) < 0.001);
  assert.ok(Math.abs(voltsToHz(-1) - 130.8128) < 0.001);
});

test('noise with the same seed repeats', () => {
  const a = new Noise(7), b = new Noise(7), other = new Noise(8);
  const first = Array.from({ length: 100 }, () => a.next());
  assert.deepEqual(first, Array.from({ length: 100 }, () => b.next()));
  assert.notDeepEqual(first, Array.from({ length: 100 }, () => other.next()));
});
