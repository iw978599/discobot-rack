import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { describeSignal, say } from '../src/modules/describe.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { RATE, frequencyOf, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

const signal = (seconds: number, f: (t: number) => number) => Float32Array.from({ length: seconds * RATE }, (_, i) => f(i / RATE));
const said = (f: (t: number) => number) => describeSignal(signal(2, f), RATE);

test('a cable with nothing on it', () => assert.equal(said(() => 0), 'Nothing yet. Plug in a cable that is doing something.'));
test('a gate', () => assert.equal(said(pulses(2)), 'A gate, opening about 2 times a second.'));
test('a gate once a second', () => assert.equal(said(pulses(1)), 'A gate, opening about once a second.'));
test('a held gate', () => assert.equal(said(() => 10), 'A gate, held open.'));
test('a steady voltage', () => assert.equal(said(() => 0.25), 'A steady 0.25 volts. As a pitch, that is D#4.'));
test('a sound', () => assert.equal(said(sine(261.63)), 'A sound, at about 262 Hz, close to C4.'));
test('a hiss has no note', () => {
  assert.equal(describeSignal(renderModule('noise', { seconds: 2 }).out, RATE), 'A sound with no clear note in it, like hiss.');
});
test('a tune', () => assert.equal(said(t => [0, 0.25, 0.5, 0.25][Math.floor(t * 4) % 4]), 'A tune: the voltage steps between notes.'));
test('a slow movement', () => assert.equal(said(sine(1)), 'A slow movement, between -5 and 5 volts.'));
test('a moment of signal is enough to say something', () => assert.match(describeSignal(new Float32Array(1), RATE), /^Nothing yet/));

test("Translator passes its signal on untouched, and says what it is", () => {
  const { same } = renderModule('translator', { seconds: 1, inputs: { in: sine(440) } });
  assert.deepEqual(same, signal(1, sine(440)));
  const engine = new RackEngine(MODULES);
  engine.setPatch({ ...openingPatch(), modules: [{ id: 'c', type: 'clock', row: 0, knobs: {} }, { id: 't', type: 'translator', row: 0, knobs: {} }],
    cables: [{ id: 'x', from: { module: 'c', jack: 'out' }, to: { module: 't', jack: 'in' } }], tempo: 120 });
  engine.setRun('playing');
  const block = new Float32Array(48000);
  for (let n = 0; n < 3; n++) engine.process(block, block);
  const view = new Float32Array(1024), length = engine.view('t', view);
  assert.equal(say(view[length - 3], view[length - 2], view[length - 1]), 'A gate, opening about 2 times a second.');
  engine.watchCable('x');
  for (let n = 0; n < 3; n++) engine.process(block, block);
  assert.equal(say(...engine.watchedFacts()), 'A gate, opening about 2 times a second.');
});

// Where the sound's power lies: the pitches with a tenth of it below, and a tenth above.
function spread(a: Float32Array): number {
  const powers: Array<[number, number]> = [];
  for (let octave = -1.2; octave <= 1.2; octave += 0.02) {
    const turn = 2 * Math.PI * 261.6256 * 2 ** octave / RATE;
    let re = 0, im = 0;
    for (let i = 0; i < a.length; i++) { re += a[i] * Math.cos(turn * i); im += a[i] * Math.sin(turn * i); }
    powers.push([octave, re * re + im * im]);
  }
  const total = powers.reduce((sum, [, p]) => sum + p, 0);
  let sum = 0, low = 0, high = 0;
  for (const [octave, p] of powers) { if (sum < total * 0.1) low = octave; if (sum < total * 0.9) high = octave; sum += p; }
  return high - low;
}

test('Flock gathers onto the note when Follow is up', () => {
  const { left } = renderModule('flock', { seconds: 3, knobs: { follow: 1 }, inputs: { pitch: () => 1 } });
  const cents = 1200 * Math.log2(frequencyOf(left.slice(2 * RATE)) / 523.251);
  assert.ok(Math.abs(cents) < 5, `${cents} cents`);
});

test('Flock swarms when Follow is down', () => {
  const { left } = renderModule('flock', { seconds: 2, knobs: { follow: 0, spread: 1 } });
  assert.ok(spread(left.slice(RATE, RATE * 1.4)) >= 0.5);
});

test('Flock is heard on both sides, differently', () => {
  const { left, right } = renderModule('flock', { seconds: 1 });
  assert.ok(rms(left) > 0.5 && rms(right) > 0.5);
  assert.ok(rms(left.map((v, i) => v - right[i])) > 0.2);
});

test('Scope shows A from where it rises', () => {
  const def = MODULES.scope, processor = def.create({ sampleRate: RATE, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
  const view = new Float32Array(1024), knobs = Float64Array.from(def.knobs, knob => knob.default), wave = sine(200), hit = trigger(0);
  for (let i = 0; i < RATE; i++) processor.process(Float64Array.of(wave(i / RATE), hit(i / RATE)), new Float64Array(0), knobs, Uint8Array.of(1, 1));
  assert.equal(processor.view!(view), 512);
  assert.ok(Math.abs(view[0]) < 0.6 && view[3] > view[0]);
});
