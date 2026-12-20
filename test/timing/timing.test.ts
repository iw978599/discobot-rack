import test from 'node:test';
import assert from 'node:assert/strict';
import { Listener, say } from '../../src/modules/describe.ts';
import { openingPatch } from '../../src/patch/opening.ts';
import { addModule, connect, defOf } from '../../src/patch/ops.ts';
import { tidy } from '../../src/patch/tidy.ts';
import { renderModule } from '../helpers.ts';

// What must be quick. These run by themselves once every other test is done (package.json): the other
// files run side by side, and would take the processor from under them.

test('saying what a signal is takes little time in the audio thread, and makes no large arrays', () => {
  const noise = renderModule('noise', { seconds: 3 }).out, listener = new Listener(48000);
  // Each block by the quickest of its turns, as anything else going on can only make one slower.
  const quickest = new Array<number>(200).fill(Infinity);
  for (let round = 0; round < 12; round++) {
    for (let at = 0; at < 24000; at += 120) {
      const started = performance.now();
      for (let n = 0; n < 120; n++) listener.push(noise[(round * 24000 + at + n) % noise.length]);
      listener.facts();
      if (round > 1) quickest[at / 120] = Math.min(quickest[at / 120], performance.now() - started);
    }
  }
  const worst = Math.max(...quickest);
  assert.ok(worst < 0.4, `${worst.toFixed(2)} ms`);
  assert.equal(say(...listener.facts()), 'A sound with no clear note in it, like hiss.');
});

test('even the largest rack is tidied before anyone notices', () => {
  let patch = openingPatch();
  const types = ['oscillator', 'filter', 'lfo', 'delay', 'mixer', 'envelope'];
  while (patch.modules.length < 200) {
    const added = addModule(patch, types[patch.modules.length % types.length]), def = defOf(added.patch.modules.at(-1))!, from = patch.modules[(patch.modules.length * 7) % patch.modules.length], out = defOf(from)!.outputs[0];
    patch = out ? connect(added.patch, { module: from.id, jack: out.id }, { module: added.id, jack: def.inputs[0].id }) : added.patch;
  }
  let best = Infinity;
  for (let n = 0; n < 4; n++) { const started = performance.now(); tidy(patch, 1255); best = Math.min(best, performance.now() - started); }
  assert.ok(best < 400, `${best.toFixed(0)} ms`);
});
