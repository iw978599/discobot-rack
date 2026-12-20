import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import type { Signal } from '../src/engine/types.ts';
import { edges, frequencyOf, peak, pulses, renderModule, rms, sine } from './helpers.ts';

const near = (value: number, wanted: number, within: number) => assert.ok(Math.abs(value - wanted) <= within, `${value} is not within ${within} of ${wanted}`);
const FEED: Record<Signal, (t: number) => number> = { sound: sine(220), pitch: () => 0.5, gate: pulses(4), move: sine(3) };

for (const [key, def] of Object.entries(MODULES)) {
  const inputs = Object.fromEntries(def.inputs.map(jack => [jack.id, FEED[jack.signal]]));
  const all = (pick: 'min' | 'max') => Object.fromEntries(def.knobs.map(knob => [knob.id, knob[pick]]));

  test(`${key}: says what it is, and what every knob and jack does`, () => {
    assert.equal(def.type, key);
    for (const text of [def.name, def.help, def.tryThis]) assert.ok(text.trim().length > 2);
    for (const part of [...def.knobs, ...def.inputs, ...def.outputs]) assert.ok(part.label && part.help.trim().length > 8, `${key}.${part.id} has no help`);
    for (const list of [def.knobs, def.inputs, def.outputs]) assert.equal(new Set(list.map(part => part.id)).size, list.length);
    for (const knob of def.knobs) {
      assert.ok(knob.min < knob.max && knob.default >= knob.min && knob.default <= knob.max, knob.id);
      if (knob.options) assert.deepEqual([knob.min, knob.max, knob.step], [0, knob.options.length - 1, 1]);
      if (knob.curve) assert.ok(knob.min > 0);
    }
  });

  test(`${key}: every input says what a cable into it makes happen`, () => {
    for (const jack of def.inputs) {
      assert.match(jack.does ?? '', /^[A-Z].{15,}\.$/, `${key}.${jack.id}`);
      assert.ok(jack.does!.length <= 80, `${key}.${jack.id} is too long to be brief`);
    }
  });

  test(`${key}: stays in range, and finite with every knob at either end`, () => {
    // With its knobs where they start, so nothing in the jacks that turn them. The engine keeps every jack within 12 volts.
    const still = Object.fromEntries(Object.entries(inputs).filter(([id]) => !id.startsWith('turn-')));
    for (const out of Object.values(renderModule(key, { seconds: 1, inputs: still }))) assert.ok(peak(out) <= 12, `${peak(out)} V`);
    for (const out of Object.values(renderModule(key, { seconds: 1, inputs }))) assert.ok(out.every(Number.isFinite));
    for (const knobs of [all('min'), all('max')])
      for (const out of Object.values(renderModule(key, { seconds: 1, inputs, knobs }))) assert.ok(out.every(Number.isFinite));
  });

  test(`${key}: the same seed gives the same sound`, () => {
    assert.deepEqual(renderModule(key, { seconds: 0.5, inputs }), renderModule(key, { seconds: 0.5, inputs }));
  });

  if (def.checkData) test(`${key}: survives any saved settings`, () => {
    for (const data of [null, 'text', 7, [], {}, { steps: 'x' }, { steps: new Array(100000).fill({ volts: NaN }) }]) {
      const safe = def.checkData!(data);
      assert.deepEqual(def.checkData!(safe), safe);
      assert.ok(JSON.stringify(safe).length < 10000);
      renderModule(key, { seconds: 0.05, data });
    }
  });
}

test('oscillator is in tune', () => {
  near(frequencyOf(renderModule('oscillator', { seconds: 1 }).out), 261.6, 0.5);
  near(frequencyOf(renderModule('oscillator', { seconds: 1, inputs: { pitch: () => 1 } }).out), 523.2, 0.5);
  near(frequencyOf(renderModule('oscillator', { seconds: 1, knobs: { octave: -1, tune: 12 } }).out), 261.6, 0.5);
});

test('filter at 200 Hz takes away a high sound', () => {
  const out = renderModule('filter', { seconds: 1, knobs: { cutoff: 200, peak: 0 }, inputs: { in: sine(5000) } }).out.slice(4800);
  assert.ok(20 * Math.log10(rms(out) / (5 / Math.SQRT2)) < -40);
});

test('filter opens as Move rises', () => {
  const at = (move: number) => rms(renderModule('filter', { seconds: 0.5, knobs: { cutoff: 200, amount: 1 }, inputs: { in: sine(1500), move: () => move } }).out);
  assert.ok(at(5) > at(0) * 10);
});

test('envelope rises to 10 V, holds at sustain and lets go', () => {
  const out = renderModule('envelope', { seconds: 3, knobs: { attack: 10, decay: 100, sustain: 0.4, release: 200 }, inputs: { gate: t => (t < 1 ? 10 : 0) } }).out;
  near(peak(out), 10, 0.001);
  near(out[47000], 4, 0.02);
  assert.ok(out.at(-1)! < 0.01);
});

test('amplifier is silent when Move is at 0 V, and open when nothing is plugged in', () => {
  assert.equal(peak(renderModule('amplifier', { seconds: 0.1, inputs: { in: sine(200), move: () => 0 } }).out), 0);
  near(peak(renderModule('amplifier', { seconds: 0.1, knobs: { level: 1 }, inputs: { in: sine(200) } }).out), 5, 0.01);
});

test('sequencer at 120 BPM plays four eighth notes a second', () => {
  const { gate, pitch } = renderModule('sequencer', { seconds: 2, data: { steps: [0, 1, 2, -1, 0, 1, 2, -1].map(volts => ({ volts, on: true })) } });
  assert.deepEqual(edges(gate).map(t => Math.round(t * 1000)), [0, 250, 500, 750, 1000, 1250, 1500, 1750]);
  assert.deepEqual([0.1, 0.35, 0.6, 0.85].map(t => pitch[t * 48000]), [0, 1, 2, -1]);
});

test('sequencer is quiet when stopped, and follows its Clock when plugged in', () => {
  assert.equal(edges(renderModule('sequencer', { seconds: 1, playing: false }).gate).length, 0);
  assert.equal(edges(renderModule('sequencer', { seconds: 1, playing: false, inputs: { clock: pulses(10) } }).gate).length, 10);
});

test('a step that is off opens no gate and keeps the last pitch', () => {
  const { gate, pitch } = renderModule('sequencer', { seconds: 1, knobs: { steps: 2 }, data: { steps: [{ volts: 1, on: true }, { volts: 2, on: false }] } });
  assert.equal(edges(gate).length, 2);
  assert.equal(pitch[Math.round(0.35 * 48000)], 1);
});
