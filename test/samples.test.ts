import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import { emptyFor, perform, progress, samplePatch, wordsFor } from '../src/patch/build.ts';
import { addModule, connect, setKnob } from '../src/patch/ops.ts';
import { readPatch } from '../src/patch/sanitize.ts';
import type { Patch } from '../src/patch/types.ts';
import { peak, rms } from './helpers.ts';

function play(patch: Patch, seconds: number) {
  const engine = new RackEngine(MODULES), left = new Float32Array(seconds * 48000), right = new Float32Array(left.length);
  engine.setPatch(patch); engine.setRun('playing');
  for (let at = 0; at < left.length; at += 128) engine.process(left.subarray(at, at + 128), right.subarray(at, at + 128));
  return { left, right };
}

test('there is a handful of samples, each showing something different', () => {
  assert.ok(SAMPLES.length >= 6 && SAMPLES.length <= 16);
  for (const list of [SAMPLES.map(sample => sample.id), SAMPLES.map(sample => sample.name), SAMPLES.map(sample => sample.about)]) assert.equal(new Set(list).size, SAMPLES.length);
});

test('every module that makes something of its own is in a sample', () => {
  const used = new Set(SAMPLES.flatMap(sample => samplePatch(sample).modules.map(module => module.type)));
  for (const def of Object.values(MODULES)) if ((def.port || def.job === 'ours') && def.type !== 'translator') assert.ok(used.has(def.type), def.type);
});

for (const sample of SAMPLES) {
  const patch = samplePatch(sample);

  test(`${sample.name}: is a proper rack that sounds, at a sensible level`, () => {
    const read = readPatch(JSON.parse(JSON.stringify(patch)));
    assert.ok(read.ok);
    assert.deepEqual([read.patch.cables.length, read.missing], [patch.cables.length, []]);
    const { left, right } = play(patch, 12), loud = Math.max(rms(left), rms(right));
    assert.ok(loud > 0.03 && loud < 0.5, `loudness ${loud.toFixed(3)}`);
    assert.ok(peak(left) <= 1 && peak(right) <= 1);
    // It goes on sounding, not only at the start.
    assert.ok(rms(left.slice(-4 * 48000)) > 0.01);
  });

  test(`${sample.name}: every module is cabled to something, and no row is too long to see`, () => {
    for (const module of patch.modules) assert.ok(patch.cables.some(cable => cable.from.module === module.id || cable.to.module === module.id), module.id);
    for (const row of new Set(patch.modules.map(module => module.row))) {
      const wide = patch.modules.filter(module => module.row === row).reduce((sum, module) => sum + MODULES[module.type].width + 3, 0);
      assert.ok(wide <= 1290, `row ${row} is ${wide} wide`);
    }
  });

  test(`${sample.name}: each step of the tutorial changes something, says why, and is then done`, () => {
    let now = emptyFor(sample);
    assert.ok(sample.steps.length >= 3 && sample.steps.length <= 12);
    sample.steps.forEach((step, at) => {
      assert.ok(step.title && step.why.length > 30, step.title);
      assert.ok(step.actions.length <= 9, `${step.title} asks for too much at once`);
      assert.ok(progress(now, sample, at).some(part => !part.done), `${step.title} is done before it is begun`);
      const next = perform(now, sample, at);
      assert.notEqual(next, now);
      assert.ok(progress(next, sample, at).every(part => part.done), step.title);
      for (const part of progress(next, sample, at)) assert.match(part.words, /^(Add|Plug|Turn|Set|Put)\b.*\.$/);
      now = next;
    });
    assert.deepEqual(now, patch);
  });
}

// The first sample starts with a Sequencer and an Oscillator whatever else changes.
const first = SAMPLES[0];

test('a step done by hand counts, and the rest of it can still be done for you', () => {
  let patch = emptyFor(first);
  const adds = first.steps[0].actions.filter(action => action.kind === 'add');
  // By hand, so under ids of the rack's own choosing.
  for (const action of adds) patch = addModule(patch, action.type).patch;
  const part = progress(patch, first, 0);
  assert.ok(part.filter(entry => entry.action.kind === 'add').every(entry => entry.done));
  const done = perform(patch, first, 0);
  assert.equal(done.modules.length, adds.length, 'nothing is added twice');
  let all = done;
  for (let at = 1; at < first.steps.length; at++) all = perform(all, first, at);
  assert.equal(all.modules.length, samplePatch(first).modules.length);
  assert.equal(all.cables.length, samplePatch(first).cables.length);
  assert.ok(rms(play(all, 4).left) > 0.02);
});

test('a knob turned near enough by hand is done, and one far off is not', () => {
  // The filter's Cutoff, which the first sample turns down.
  const at = first.steps.findIndex(step => step.actions.some(action => action.kind === 'turn' && action.knob === 'cutoff'));
  assert.ok(at >= 0);
  let patch = emptyFor(first);
  for (let n = 0; n <= at; n++) patch = perform(patch, first, n);
  const turn = first.steps[at].actions.find(action => action.kind === 'turn')!;
  assert.ok(turn.kind === 'turn');
  const def = MODULES[patch.modules.find(module => module.id === turn.name)!.type].knobs.find(knob => knob.id === turn.knob)!;
  const state = (value: number) => progress(setKnob(patch, turn.name, turn.knob, value), first, at).find(part => part.action === turn)!.done;
  assert.equal(state(turn.value * 1.02), true);
  assert.equal(state(turn.value > (def.min + def.max) / 2 ? def.min : def.max), false);
});

test('a wrong cable is not the right one', () => {
  const at = first.steps.findIndex(step => step.actions.some(action => action.kind === 'plug')), plug = first.steps[at].actions.find(action => action.kind === 'plug')!;
  assert.ok(plug.kind === 'plug');
  let patch = emptyFor(first);
  for (let n = 0; n <= at; n++) patch = perform(patch, first, n);
  const other = addModule(patch, 'noise');
  const wrong = connect(other.patch, { module: other.id, jack: 'out' }, { module: plug.to[0], jack: plug.to[1] });
  assert.equal(progress(wrong, first, at).find(part => part.action === plug)!.done, false);
});

test('what to do is said in the names that are on the panels', () => {
  const words = first.steps.flatMap(step => step.actions.map(action => wordsFor(first, action)));
  assert.ok(words.includes('Add an Oscillator.'));
  assert.ok(words.some(line => /^Plug Sequencer Pitch into Oscillator Pitch\.$/.test(line)), words.join('\n'));
});
