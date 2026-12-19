import test from 'node:test';
import assert from 'node:assert/strict';
import { crossings, edges, mean, peak, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

const near = (value: number, wanted: number, within: number) => assert.ok(Math.abs(value - wanted) <= within, `${value} is not within ${within} of ${wanted}`);
const at = (a: Float32Array, seconds: number) => a[Math.round(seconds * 48000)];
const part = (a: Float32Array, from: number, to: number) => a.slice(Math.round(from * 48000), Math.round(to * 48000));
const click = (t: number) => (t < 0.0005 ? 5 : 0);

test('noise is centred on 0 V', () => {
  const { out } = renderModule('noise', { seconds: 2 });
  near(mean(out), 0, 0.1);
  assert.ok(rms(out) > 0.5);
});

for (const drum of ['kick', 'snare', 'hat']) test(`${drum} is silent until it is hit, and again once it has rung`, () => {
  const { out } = renderModule(drum, { seconds: 4, inputs: { trigger: trigger(0.5) } });
  assert.equal(peak(part(out, 0, 0.5)), 0);
  assert.ok(peak(part(out, 0.5, 0.7)) > 1);
  assert.ok(peak(part(out, 3.5, 4)) < 0.001);
});

test('a drum hit with a low Accent is quieter', () => {
  const hit = (accent: number) => peak(renderModule('kick', { seconds: 0.5, inputs: { trigger: trigger(), accent: () => accent } }).out);
  assert.ok(hit(3) < hit(10) * 0.7);
});

test('hat rings longer when Open is held', () => {
  const ring = (open: number) => rms(part(renderModule('hat', { seconds: 0.5, inputs: { trigger: trigger(), open: () => open } }).out, 0.15, 0.4));
  assert.ok(ring(10) > ring(0) * 5);
});

test('wavefolder adds folds as Fold goes up', () => {
  const folds = (fold: number) => crossings(renderModule('wavefolder', { seconds: 0.5, knobs: { fold }, inputs: { in: sine(100) } }).out).length;
  assert.ok(folds(1) > folds(0) * 2);
});

test('drive makes nothing out of nothing, and a quiet sound louder', () => {
  assert.equal(peak(renderModule('drive', { seconds: 0.1, inputs: { in: () => 0 } }).out), 0);
  const loud = (amount: number) => rms(renderModule('drive', { seconds: 0.2, knobs: { amount }, inputs: { in: sine(200, 1) } }).out);
  assert.ok(loud(1) > loud(0) * 1.5);
});

test('mixer adds its inputs at their levels', () => {
  near(at(renderModule('mixer', { seconds: 0.1, knobs: { level1: 0.5, level2: 0.5 }, inputs: { in1: () => 1, in2: () => 1 } }).out, 0.05), 1, 1e-6);
});

test('panner is even in the middle and empties the other side', () => {
  const middle = renderModule('panner', { seconds: 0.1, knobs: { pan: 0 }, inputs: { in: sine(200) } });
  near(peak(middle.left), peak(middle.right), 1e-6);
  const hard = renderModule('panner', { seconds: 0.1, knobs: { pan: -1 }, inputs: { in: sine(200) } });
  assert.ok(peak(hard.right) < 1e-6 && peak(hard.left) > 4);
});

test('delay at 1/4 and 120 BPM repeats after half a second', () => {
  const { out } = renderModule('delay', { seconds: 1, knobs: { time: 3, mix: 1 }, inputs: { in: click } });
  const first = out.findIndex(v => Math.abs(v) > 1) / 48000;
  near(first, 0.5, 0.001);
});

test('reverb rings on and then dies away', () => {
  const { left } = renderModule('reverb', { seconds: 20, knobs: { mix: 1 }, inputs: { in: click } });
  assert.ok(peak(part(left, 0.45, 0.55)) > 0.001);
  assert.ok(peak(part(left, 19.5, 20)) < 0.001);
});

test('chorus differs between left and right', () => {
  const { left, right } = renderModule('chorus', { seconds: 0.5, inputs: { in: sine(300) } });
  assert.ok(rms(left.map((v, i) => v - right[i])) > 0.1);
});

test('lfo at 2 Hz goes round twice a second, between -5 and 5 V', () => {
  const { out } = renderModule('lfo', { seconds: 4.1, knobs: { rate: 2 } });
  near(crossings(out).length, 8, 0);
  near(peak(out), 5, 0.01);
});

test('sample and hold keeps what it caught until the next trigger', () => {
  const { out } = renderModule('sample-hold', { seconds: 1, inputs: { in: t => t * 5, trigger: pulses(4) } });
  near(at(out, 0.3), 1.25, 0.01);
  assert.equal(at(out, 0.3), at(out, 0.49));
  const random = renderModule('sample-hold', { seconds: 4, inputs: { trigger: pulses(8) } }).out;
  assert.ok(new Set(random).size > 20 && peak(random) <= 5);
});

test('attenuator turns a signal over and shifts it', () => {
  near(at(renderModule('attenuator', { seconds: 0.1, knobs: { amount: -0.5, offset: 1 }, inputs: { in: () => 4 } }).out, 0.05), -1, 1e-6);
});

test('clock keeps the tempo, and says when it starts', () => {
  const { out, reset } = renderModule('clock', { seconds: 2 });
  assert.deepEqual(edges(out).map(t => Math.round(t * 1000)), [0, 500, 1000, 1500]);
  assert.equal(edges(reset).length, 1);
  assert.equal(edges(renderModule('clock', { seconds: 1, playing: false }).out).length, 0);
});

test('clock Swing makes every other pulse late', () => {
  const times = edges(renderModule('clock', { seconds: 1.9, knobs: { speed: 3, swing: 1 } }).out);
  assert.ok(times[1] - times[0] > times[2] - times[1]);
  near(times[2] - times[0], 0.5, 0.001);
});

test('euclid spreads 3 hits over 8 steps as x..x..x.', () => {
  const { out } = renderModule('euclid', { seconds: 1, knobs: { steps: 8, hits: 3, turn: 0 }, inputs: { clock: pulses(8) } });
  assert.deepEqual(edges(out).map(t => Math.round(t * 8)), [0, 3, 6]);
  assert.equal(edges(renderModule('euclid', { seconds: 0.99, knobs: { steps: 8, hits: 8 } }).out).length, 8);
});

test('divider counts pulses down', () => {
  const out = renderModule('divider', { seconds: 1, inputs: { clock: pulses(24) } });
  assert.deepEqual([out.by2, out.by3, out.by4, out.by8].map(gate => edges(gate).length), [12, 8, 6, 3]);
});

test('quantizer gives only notes of its scale', () => {
  near(at(renderModule('quantizer', { seconds: 0.1, knobs: { scale: 0 }, inputs: { in: () => 0.08 } }).pitch, 0.05), 0, 1e-6);
  const { pitch, changed } = renderModule('quantizer', { seconds: 2, knobs: { root: 2, scale: 0 }, inputs: { in: t => t * 2 - 2 } });
  const notes = new Set([...pitch].map(v => ((Math.round(v * 12) % 12) + 12) % 12));
  assert.deepEqual([...notes].sort((a, b) => a - b), [1, 2, 4, 6, 7, 9, 11]);
  assert.ok(edges(changed).length >= 27);
});
