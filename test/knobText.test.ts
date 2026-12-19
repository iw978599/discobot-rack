import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { positionOf, readKnob, showKnob, valueAt } from '../src/ui/knobText.ts';

const knob = (type: string, id: string) => MODULES[type].knobs.find(entry => entry.id === id)!;
const cutoff = knob('filter', 'cutoff'), attack = knob('envelope', 'attack'), shape = knob('oscillator', 'shape');
const amount = knob('filter', 'amount'), speed = knob('sequencer', 'speed'), steps = knob('sequencer', 'steps'), tune = knob('oscillator', 'tune');

test('knob values are shown the way a person would say them', () => {
  assert.deepEqual([showKnob(cutoff, 600), showKnob(cutoff, 1250), showKnob(attack, 5), showKnob(attack, 2500)], ['600 Hz', '1.25 kHz', '5 ms', '2.5 s']);
  assert.deepEqual([showKnob(shape, 0.7), showKnob(amount, -0.5), showKnob(amount, 0.5)], ['70', '-50', '+50']);
  assert.deepEqual([showKnob(speed, 1), showKnob(steps, 8), showKnob(tune, 0.07)], ['1/8', '8', '+0.07 st']);
});

test('what is typed is understood', () => {
  assert.deepEqual([readKnob(cutoff, '1.5k'), readKnob(cutoff, '1500 hz'), readKnob(cutoff, '2 kHz')], [1500, 1500, 2000]);
  assert.deepEqual([readKnob(attack, '2 s'), readKnob(attack, '20 ms'), readKnob(attack, '20')], [2000, 20, 20]);
  assert.deepEqual([readKnob(shape, '70'), readKnob(amount, '-50%'), readKnob(speed, '1/16')], [0.7, -0.5, 2]);
  assert.deepEqual([readKnob(cutoff, 'loud'), readKnob(speed, 'fast'), readKnob(shape, '')], [null, null, null]);
});

test('what is shown can be typed back in', () => {
  for (const def of Object.values(MODULES)) for (const entry of def.knobs) for (const at of [0, 0.31, 0.77, 1]) {
    const value = valueAt(entry, at), back = readKnob(entry, showKnob(entry, value));
    assert.ok(back !== null && Math.abs(back - value) <= Math.max(entry.step, Math.abs(value) * 0.006), `${def.type} ${entry.id}: ${value} came back as ${back}`);
  }
});

test('a knob covers its whole range, and an exponential one gives low values room', () => {
  for (const def of Object.values(MODULES)) for (const entry of def.knobs) {
    assert.deepEqual([valueAt(entry, 0), valueAt(entry, 1)], [entry.min, entry.max]);
    assert.ok(Math.abs(positionOf(entry, entry.default) - positionOf(entry, valueAt(entry, positionOf(entry, entry.default)))) < 0.01);
  }
  assert.ok(valueAt(cutoff, 0.5) < 1000);
});
