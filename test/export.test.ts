import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, type Receiver } from '../src/audio/messages.ts';
import { Recording } from '../src/audio/recording.ts';
import { framesFor, renderRack } from '../src/audio/render.ts';
import { encodeWav, wavName } from '../src/audio/wav.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { samplePatch } from '../src/patch/build.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect, setTempo } from '../src/patch/ops.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import { peak, rms } from './helpers.ts';

const sample = (id: string) => samplePatch(SAMPLES.find(entry => entry.id === id)!);

test('an export is as long as its bars, to the sample', () => {
  assert.equal(framesFor(4, 120), 8 * 48000);
  const { left, right } = renderRack(setTempo(openingPatch(), 120), { bars: 2, ringOut: false });
  assert.deepEqual([left.length, right.length], [4 * 48000, 4 * 48000]);
  assert.ok(rms(left) > 0.02 && peak(left) <= 1);
});

test('the same rack exports the same sound every time', () => {
  for (const patch of [openingPatch(), sample('random-garden')]) assert.deepEqual(renderRack(patch, { bars: 1, ringOut: true }).left, renderRack(patch, { bars: 1, ringOut: true }).left);
});

test('left to ring out, it ends once it is quiet, and not before', () => {
  const patch = sample('glass-bells'), bars = framesFor(1, patch.tempo), { left } = renderRack(patch, { bars: 1, ringOut: true });
  assert.ok(left.length > bars + 4800, 'something rings on');
  assert.ok(left.length < bars + 8 * 48000);
  assert.ok(peak(left.slice(-480)) < 0.002);
});

test('a sound that never ends is faded out, without a click', () => {
  const { left } = renderRack(sample('the-sea'), { bars: 1, ringOut: true });
  assert.ok(peak(left.slice(-24)) < 0.002);
  assert.ok(rms(left.slice(-3 * 48000, -2.5 * 48000)) > 0.005, 'it is still there when the fade begins');
  // Cut at the bar it would click, so there is a short fade there too.
  assert.ok(Math.abs(renderRack(sample('the-sea'), { bars: 1, ringOut: false }).left.at(-1)!) < 0.002);
});

test('it says how far it has got, and can be called off', () => {
  const seen: number[] = [];
  renderRack(openingPatch(), { bars: 4, ringOut: false, onProgress: share => { seen.push(share); } });
  assert.ok(seen.length > 4 && seen.every((share, at) => at === 0 || share >= seen[at - 1]) && seen.at(-1) === 1);
  assert.throws(() => renderRack(openingPatch(), { bars: 32, ringOut: false, onProgress: share => share < 0.1 }), /called off/);
});

test('a rack that is only played by hand exports silence, and says so', () => {
  let { patch, id } = addModule({ ...openingPatch(), modules: [], cables: [] }, 'keyboard');
  const tone = addModule(patch, 'oscillator'), amp = addModule(tone.patch, 'amplifier'), out = addModule(amp.patch, 'output');
  patch = connect(connect(connect(out.patch, { module: tone.id, jack: 'out' }, { module: amp.id, jack: 'in' }), { module: id, jack: 'gate' }, { module: amp.id, jack: 'move' }), { module: amp.id, jack: 'out' }, { module: out.id, jack: 'left' });
  assert.equal(renderRack(patch, { bars: 1, ringOut: true }).silent, true);
  assert.equal(renderRack(openingPatch(), { bars: 1, ringOut: true }).silent, false);
});

test('the WAV is 16 bit stereo that says what it is, and keeps within its range', () => {
  const view = new DataView(encodeWav([Int16Array.of(0, 32767, -32767)], 48000)), word = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map(n => view.getUint8(at + n)));
  assert.deepEqual([word(0), word(8), word(36)], ['RIFF', 'WAVE', 'data']);
  const { left, right } = { left: Float32Array.of(0, 0.5, 2, NaN), right: Float32Array.of(0, -0.5, -2, 0) };
  const recording = new Recording(48000);
  recording.add(left, right);
  const wav = new DataView(recording.wav());
  assert.deepEqual([wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true), wav.getUint32(40, true)], [2, 48000, 16, 16]);
  assert.deepEqual(Array.from({ length: 8 }, (_, n) => wav.getInt16(44 + n * 2, true)), [0, 0, 16384, -16383, 32767, -32767, 0, 0]);
});

test('a recording is put together from its pieces, and stops at its limit', () => {
  const recording = new Recording(1000, 2), piece = new Float32Array(300).fill(0.25);
  for (let n = 0; n < 6; n++) assert.equal(recording.add(piece, piece), n < 6);
  assert.equal(recording.seconds, 1.8);
  assert.equal(recording.add(piece, piece), false);
  assert.equal(recording.seconds, 2);
  assert.equal(recording.add(piece, piece), false);
  assert.equal(new DataView(recording.wav()).getUint32(40, true), 2000 * 4);
});

test('recording is turned on and off in the audio thread', () => {
  const receiver: Receiver = { engine: new RackEngine(MODULES), visible: [] };
  handle(receiver, { type: 'record', on: true });
  assert.equal(receiver.recording, true);
  handle(receiver, { type: 'record', on: false });
  assert.equal(receiver.recording, false);
});

test('a file is named after its patch', () => {
  assert.deepEqual([wavName('Wobble bass'), wavName('a/b:c'), wavName('..')], ['Wobble bass.wav', 'a b c.wav', 'My rack.wav']);
});
