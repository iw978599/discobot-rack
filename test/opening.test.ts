import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { peak, rms } from './helpers.ts';

function play(seconds: number, change = (p: ReturnType<typeof openingPatch>) => p) {
  const engine = new RackEngine(MODULES), left = new Float32Array(seconds * 48000), right = new Float32Array(left.length);
  engine.setPatch(change(openingPatch()));
  engine.setRun('playing');
  for (let at = 0; at < left.length; at += 128) engine.process(left.subarray(at, at + 128), right.subarray(at, at + 128));
  return left;
}

test('the opening patch is the six basic modules, cabled to real jacks', () => {
  const patch = openingPatch();
  assert.deepEqual(patch.modules.map(module => module.type), ['sequencer', 'oscillator', 'filter', 'envelope', 'amplifier', 'output']);
  assert.equal(patch.cables.length, 7);
  for (const { from, to } of patch.cables) {
    const typeOf = (id: string) => patch.modules.find(module => module.id === id)!.type;
    assert.ok(MODULES[typeOf(from.module)].outputs.some(jack => jack.id === from.jack));
    assert.ok(MODULES[typeOf(to.module)].inputs.some(jack => jack.id === to.jack));
  }
});

test('the opening patch makes sound as soon as it plays', () => {
  const left = play(4);
  assert.ok(rms(left) > 0.03, `${rms(left)}`);
  assert.ok(peak(left) <= 1);
});

test("the Output module's Volume turns it down to nothing", () => {
  const left = play(1, patch => { patch.modules.find(module => module.type === 'output')!.knobs.volume = 0; return patch; });
  assert.equal(peak(left), 0);
});
