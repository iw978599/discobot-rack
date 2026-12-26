import test from 'node:test';
import assert from 'node:assert/strict';
import { MidiSend, type MidiSent } from '../src/audio/midiSend.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect } from '../src/patch/ops.ts';
import { RATE } from './helpers.ts';

type Given = Partial<Record<'pitch' | 'gate' | 'velocity' | 'move', (t: number) => number>>;
// Everything it sends, as [seconds, status, note or control, value].
function sends(seconds: number, given: Given, turned: Record<string, number> = {}): number[][] {
  const def = MODULES['midi-out'], made = def.create({ sampleRate: RATE, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } }), sent = made.sent!, all: number[][] = [];
  const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length), knobs = Float64Array.from(def.knobs, knob => turned[knob.id] ?? knob.default), connected = Uint8Array.from(def.inputs, jack => Number(jack.id in given));
  for (let n = 0; n < seconds * RATE; n++) {
    def.inputs.forEach((jack, at) => { inputs[at] = given[jack.id as keyof Given]?.(n / RATE) ?? 0; });
    made.process(inputs, outputs, knobs, connected);
    if (n % 128 === 127) { for (let i = 0; i < sent.count; i++) all.push([(n - 127 + sent.at[i]) / RATE, ...sent.bytes.slice(i * 3, i * 3 + 3)]); sent.count = sent.now = 0; }
  }
  return all;
}
const said = (all: number[][]) => all.map(([, ...bytes]) => bytes);
const between = (from: number, to: number) => (t: number) => (t >= from && t < to ? 10 : 0);

test('a gate is a note, at its pitch, on its channel, when it opens and shuts', () => {
  const all = sends(0.5, { pitch: () => 9 / 12, gate: between(0.1, 0.3), velocity: () => 5 }, { channel: 2 });
  assert.deepEqual(said(all), [[0x91, 69, 64], [0x81, 69, 0]]);
  assert.ok(Math.abs(all[0][0] - 0.101) < 0.001 && Math.abs(all[1][0] - 0.3) < 0.001, `${all[0][0]} ${all[1][0]}`);
});
test('a pitch that lands just after its gate is the one that is played, and a very short gate still plays', () => {
  assert.deepEqual(said(sends(0.2, { pitch: t => (t < 0.0505 ? 0 : 1), gate: between(0.05, 0.1) })), [[0x90, 72, 102], [0x80, 72, 0]]);
  assert.deepEqual(said(sends(0.2, { gate: between(0.05, 0.0504) })), [[0x90, 60, 102], [0x80, 60, 0]]);
});
test('a new pitch under an open gate joins on, once it has settled', () => {
  assert.deepEqual(said(sends(0.3, { pitch: t => Math.max(0, Math.min(1, (t - 0.1) / 0.02)), gate: () => 10 })), [[0x90, 60, 102], [0x90, 72, 102], [0x80, 60, 0]]);
});
test('Move is a control, sent when it changes and not too often', () => {
  assert.deepEqual(said(sends(0.5, { move: () => 10 }, { control: 74 })), [[0xb0, 74, 127]]);
  const all = sends(1, { move: t => t * 10 }); assert.ok(all.length > 60 && all.length <= 100, `${all.length}`);
  assert.deepEqual(sends(0.5, {}), []);
});
test('notes stay notes however wild the volts', () => { for (const pitch of [-50, 50]) for (const [status, note, value] of said(sends(0.2, { pitch: () => pitch, gate: between(0, 0.1), velocity: () => pitch }))) assert.ok(status >= 0x80 && note <= 127 && value <= 127); });

test('the engine hands over what was sent, and by whom, and nothing twice', () => {
  const { patch, id } = addModule(openingPatch(), 'midi-out'), sequencer = patch.modules.find(module => module.type === 'sequencer')!.id, engine = new RackEngine(MODULES, RATE), got: Array<[string, number, number[]]> = [], block = new Float32Array(128);
  engine.setPatch(connect(connect(patch, { module: sequencer, jack: 'pitch' }, { module: id, jack: 'pitch' }), { module: sequencer, jack: 'gate' }, { module: id, jack: 'gate' })); engine.setRun('playing');
  for (let n = 0; n < 750; n++) { engine.process(block, block); engine.collect((module, at, bytes) => { assert.ok(at >= 0 && at < 128); got.push([module, n * 128 + at, bytes]); }); }
  const starts = got.filter(([, , [status]]) => status === 0x90); assert.ok(starts.length > 4 && got.every(([module]) => module === id));
  engine.collect(() => assert.fail('there was nothing left'));
});
test('no note is left ringing when the rack stops, or its module or its way out goes', () => {
  const one = (module: string, ...bytes: number[]): MidiSent => ({ module, frame: 0, bytes }), midi = new MidiSend(), first: number[][] = [], second: number[][] = [];
  midi.send(one('a', 0x90, 1, 9), 0); midi.quiet();
  midi.use({ send: bytes => { first.push(bytes); } }); midi.send(one('a', 0x90, 60, 9), 0); midi.send(one('b', 0x91, 62, 9), 0); midi.send(one('a', 0x80, 60, 0), 0); midi.send(one('a', 0x90, 64, 9), 0);
  midi.quiet(new Set(['b'])); assert.deepEqual(first.splice(0).slice(4), [[0x80, 64, 0]]);
  midi.use({ send: bytes => { second.push(bytes); } }); assert.deepEqual(first, [[0x81, 62, 0]]); midi.quiet(); assert.deepEqual(second, []);
  midi.use({ send: () => { throw new Error('unplugged'); } }); midi.send(one('a', 0x90, 60, 9), 0); midi.quiet();
});
