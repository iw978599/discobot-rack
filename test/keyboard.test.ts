import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { keyAt } from '../src/modules/keyboard.ts';
import { HeldKeys } from '../src/ui/heldKeys.ts';
import { findModules } from '../src/ui/findModules.ts';
import { edges, renderModule } from './helpers.ts';

const on = (at: number, volts: number, velocity?: number) => ({ at, message: { type: 'on', volts, ...(velocity === undefined ? {} : { velocity }) } });
const off = (at: number, volts: number) => ({ at, message: { type: 'off', volts } });
const at = (a: Float32Array, seconds: number) => a[Math.round(seconds * 48000)];

test('the newest key sounds, and letting it go returns to the one before', () => {
  const { pitch, gate } = renderModule('keyboard', { seconds: 1, messages: [on(0.1, 0), on(0.3, 1), off(0.5, 1), off(0.7, 0)] });
  assert.deepEqual([0.2, 0.4, 0.6, 0.8].map(t => at(pitch, t)), [0, 1, 0, 0]);
  assert.deepEqual([0.05, 0.2, 0.4, 0.6, 0.8].map(t => at(gate, t)), [0, 10, 10, 10, 0]);
  // The new key starts the envelope again; going back to the old one does not.
  assert.equal(edges(gate).length, 2);
});

test('letting go of an older key changes nothing', () => {
  const { pitch, gate } = renderModule('keyboard', { seconds: 1, messages: [on(0.1, 0), on(0.3, 1), off(0.5, 0)] });
  assert.deepEqual([at(pitch, 0.6), at(gate, 0.6)], [1, 10]);
});

test('everything can be let go at once', () => {
  const { gate } = renderModule('keyboard', { seconds: 1, messages: [on(0.1, 0), on(0.2, 1), { at: 0.5, message: { type: 'allOff' } }] });
  assert.equal(at(gate, 0.6), 0);
});

test('Octave, Glide and how hard a key is hit', () => {
  const play = (knobs: Record<string, number>, velocity?: number) => renderModule('keyboard', { seconds: 1, knobs, messages: [on(0, 0), on(0.5, 1, velocity)] });
  assert.equal(at(play({ octave: -1 }).pitch, 0.2), -1);
  const gliding = at(play({ glide: 0.5 }).pitch, 0.55);
  assert.ok(gliding > 0.05 && gliding < 0.95, String(gliding));
  assert.equal(at(play({}, 0.5).velocity, 0.6), 5);
});

test('a message that makes no sense is ignored', () => {
  for (const message of [null, 'on', { type: 'on' }, { type: 'on', volts: NaN }, { type: 'off' }]) {
    assert.equal(at(renderModule('keyboard', { seconds: 0.1, messages: [{ at: 0, message }] }).gate, 0.05), 0);
  }
});

test('held computer keys: one message each way, and all let go together', () => {
  const held = new HeldKeys();
  assert.deepEqual(held.down('KeyA'), [{ type: 'on', volts: 0 }]);
  assert.deepEqual(held.down('KeyA'), []);
  assert.deepEqual(held.down('KeyQ'), []);
  assert.deepEqual(held.down('KeyW'), [{ type: 'on', volts: 1 / 12 }]);
  assert.deepEqual(held.down('KeyK'), [{ type: 'on', volts: 1 }]);
  assert.deepEqual(held.up('KeyW'), [{ type: 'off', volts: 1 / 12 }]);
  assert.deepEqual(held.up('KeyW'), []);
  assert.deepEqual(held.releaseAll(), [{ type: 'off', volts: 0 }, { type: 'off', volts: 1 }]);
  assert.deepEqual(held.releaseAll(), []);
});

test('the drawn keys are found where they are drawn', () => {
  assert.deepEqual([keyAt(0.02, 0.9), keyAt(0.98, 0.9), keyAt(0.125, 0.2), keyAt(0.12, 0.9)], [0, 12, 1, 0]);
});

test('modules are found by name and by what they do', () => {
  const found = (text: string) => findModules(Object.values(MODULES), text).map(def => def.type);
  assert.ok(found('echo').includes('delay'));
  assert.ok(found('wobble').includes('lfo'));
  assert.equal(found('FILTER')[0], 'filter');
  assert.equal(found('').length, Object.keys(MODULES).length);
  assert.deepEqual(found('zzzz'), []);
});
