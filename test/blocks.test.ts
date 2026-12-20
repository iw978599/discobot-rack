import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { samplePatch } from '../src/patch/build.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect, disconnect, removeModule, setKnob } from '../src/patch/ops.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import type { Patch } from '../src/patch/types.ts';
import { renderModule, sine } from './helpers.ts';

// The engine runs each module for many samples before the next. Given one sample at a time it has to go
// round them all on every sample, which is what the sound is meant to be: both must give the same numbers.

type Act = (engine: RackEngine) => void;
const LENGTH = 128 * 150;
function render(size: number, patch: Patch, acts: Record<number, Act> = {}): Float32Array[] {
  const engine = new RackEngine(MODULES), sound = [new Float32Array(LENGTH), new Float32Array(LENGTH)], lane = new Float32Array(LENGTH);
  engine.setPatch(patch); engine.setRun('playing');
  const left = new Float32Array(size), right = new Float32Array(size);
  for (let at = 0; at + size <= LENGTH; at += size) {
    acts[at]?.(engine);
    engine.process(left, right);
    sound[0].set(left, at); sound[1].set(right, at);
    if (engine.returns[0]) lane.set(engine.returns[0].left.subarray(0, size), at);
  }
  return [...sound, lane];
}
function same(patch: Patch, acts: Record<number, Act> = {}, sizes = [128]) {
  const one = render(1, patch, acts);
  for (const size of sizes) render(size, patch, acts).forEach((sound, side) => {
    const at = sound.subarray(0, LENGTH - LENGTH % size).findIndex((value, n) => value !== one[side][n]);
    assert.equal(at, -1, `${size} at a time differs at sample ${at}: ${sound[at]} and not ${one[side][at]}`);
  });
  assert.ok(one.some(sound => sound.some(value => value !== 0)), 'there was something to hear');
}

for (const entry of SAMPLES) test(`${entry.name}: a block at a time is the same as a sample at a time`, () => same(samplePatch(entry)));

test('modules patched in a ring take turns, whatever the length of the block', () => {
  const loop = connect(openingPatch(), { module: 'm3', jack: 'out' }, { module: 'm3', jack: 'move' });
  same(connect(connect(loop, { module: 'm5', jack: 'out' }, { module: 'm2', jack: 'shape' }), { module: 'm3', jack: 'out' }, { module: 'm1', jack: 'reset' }), {}, [128, 300, 50]);
});

test('edits while it plays fade the same', () => {
  const open = openingPatch(), ring = connect(open, { module: 'm3', jack: 'out' }, { module: 'm3', jack: 'move' });
  const to = (patch: Patch): Act => engine => engine.setPatch(patch);
  same(open, { [128 * 20]: to(ring), [128 * 40]: to(disconnect(ring, ring.cables[2].id)), [128 * 60]: to(setKnob(ring, 'm3', 'cutoff', 300)), [128 * 80]: to(removeModule(ring, 'm4')), [128 * 81]: to(open), [128 * 120]: engine => engine.setRun('stopped') });
});

test("Discobot's notes, tempo and stops fall on their own samples", () => {
  const lane = addModule(openingPatch(), 'discobot-lane', 0), drums = addModule(lane.patch, 'discobot-drums', 0), kick = addModule(drums.patch, 'kick', 0);
  const cables = [[lane.id, 'pitch', 'm2', 'pitch'], [lane.id, 'gate', 'm4', 'gate'], ['m5', 'out', lane.id, 'left'], [drums.id, 'kick', kick.id, 'trigger'], [kick.id, 'out', 'm6', 'left']];
  const patch = cables.reduce((now, [a, b, c, d]) => connect(now, { module: a, jack: b }, { module: c, jack: d }), kick.patch);
  same(patch, {
    0: engine => {
      engine.setHeld({ 'synth:1': 'play', drums: 'listen' });
      engine.setSync({ bpm: 133, frame: 1001, beat: 0 });
      for (let n = 0; n < 9; n++) {
        const frame = 1001 + n * 1777;
        engine.event({ kind: 'on', source: 'synth:1', frame, id: n, volts: n / 12, velocity: 1 });
        engine.event({ kind: 'drum', source: 'drums', frame: frame + 31, id: n, drum: 'kick', velocity: 0.8 });
        engine.event({ kind: 'off', source: 'synth:1', frame: frame + 900, id: n });
      }
    },
    [128 * 60]: engine => engine.setSync({ bpm: 90, frame: 128 * 60 + 77, beat: 0.4 }),
    [128 * 100]: engine => engine.stopNotes(null, 128 * 100 + 9),
  });
});

test('an output with nothing plugged into it still lights its lamp, and one with a cable is worked out in full', () => {
  const run = (heard: number) => {
    const def = MODULES.amplifier, processor = def.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
    const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length), knobs = Float64Array.from(def.knobs, knob => knob.default), connected = new Uint8Array(inputs.length);
    connected[0] = 1;
    processor.wired!(connected, new Uint8Array(outputs.length).fill(heard));
    const follow = def.outputs.findIndex(jack => jack.id === 'follow'), given = new Float32Array(9600), tone = sine(220);
    for (let n = 0; n < given.length; n++) { inputs[0] = tone(n / 48000); processor.process(inputs, outputs, knobs, connected); given[n] = outputs[follow]; }
    return given;
  };
  const full = renderModule('amplifier', { seconds: 0.2, inputs: { in: sine(220) } }).follow;
  assert.deepEqual(run(1), full);
  run(0).forEach((value, n) => { if (n > 480) assert.ok(Math.abs(value - full[n]) < 0.6, `${value} V and not ${full[n]}`); });
});
