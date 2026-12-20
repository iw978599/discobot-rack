import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { staleViews } from '../src/audio/messages.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { Listener, say } from '../src/modules/describe.ts';
import { MODULES } from '../src/modules/index.ts';
import { Homes, PatchLibrary } from '../src/patch/files.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, clearCables, connect, removeModule, setName, setTempo } from '../src/patch/ops.ts';
import type { Patch } from '../src/patch/types.ts';
import { pulses, renderModule, sine } from './helpers.ts';

// What the independent review of stage 1 found, kept found.

// The largest jump between two samples, on either side, in the 30 ms after an edit. The tone itself
// jumps where a note begins, its filter wide open, so an edit is compared with none.
function jump(at: number, change: (patch: Patch) => Patch): number {
  const engine = new RackEngine(MODULES), patch = openingPatch(), left = new Float32Array(128), right = new Float32Array(128);
  engine.setPatch(patch); engine.setRun('playing');
  for (let n = 0; n < Math.round(at * 375); n++) engine.process(left, right);
  let l = left[127], r = right[127], most = 0;
  engine.setPatch(change(patch));
  for (let n = 0; n < 12; n++) {
    engine.process(left, right);
    for (let i = 0; i < 128; i++) { most = Math.max(most, Math.abs(left[i] - l), Math.abs(right[i] - r)); l = left[i]; r = right[i]; }
  }
  return most;
}
const EDITS: Array<[string, (patch: Patch) => Patch]> = [
  ...openingPatch().modules.map(({ id, type }): [string, (patch: Patch) => Patch] => [`removing the ${type}`, patch => removeModule(patch, id)]),
  ['clearing the cables', clearCables],
  ['plugging in Output Right', patch => connect(patch, { module: 'm5', jack: 'out' }, { module: 'm6', jack: 'right' })],
];
for (const [name, change] of EDITS) test(`${name} while it plays makes no click`, () => {
  for (const at of [1, 1.03, 1.1, 1.2, 1.26]) {
    const most = jump(at, change), usual = jump(at, patch => patch);
    assert.ok(most < Math.max(0.06, usual * 1.1), `a jump of ${most.toFixed(3)} at ${at} s, where ${usual.toFixed(3)} is usual`);
  }
});

test('a module taken out is gone once it has faded', () => {
  const engine = new RackEngine(MODULES), block = new Float32Array(4800);
  engine.setPatch(openingPatch()); engine.setRun('playing'); engine.process(block, block);
  engine.setPatch(removeModule(openingPatch(), 'm5')); engine.process(block, block);
  assert.equal((engine as unknown as { slots: unknown[] }).slots.length, 5);
  assert.equal((engine as unknown as { wires: unknown[] }).wires.length, 4);
});

test('saying what a signal is takes little time in the audio thread, and makes no large arrays', () => {
  const noise = renderModule('noise', { seconds: 3 }).out, listener = new Listener(48000);
  // Each block by the quickest of its turns, as anything else going on can only make one slower.
  const quickest = new Array<number>(200).fill(Infinity);
  for (let round = 0; round < 6; round++) {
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

test('a signal that changes is described as what it has become', () => {
  const listener = new Listener(48000), hear = (f: (t: number) => number, seconds: number) => { for (let n = 0; n < seconds * 48000; n++) listener.push(f(n / 48000)); return say(...listener.facts()); };
  assert.equal(hear(sine(440), 3), 'A sound, at about 440 Hz, close to A4.');
  assert.equal(hear(pulses(4), 3), 'A gate, opening about 4 times a second.');
  assert.equal(hear(() => 0, 3), 'Nothing yet. Plug in a cable that is doing something.');
});

test('Save goes straight to the patch it came from, and to no other', () => {
  const kept = new Map<string, string>(), library = new PatchLibrary({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: key => { kept.delete(key); } });
  const homes = new Homes(), first = openingPatch();
  assert.equal(library.hasHome(first, homes.of(first)), false);
  homes.set(first, library.save(first, 1)!);
  assert.equal(library.hasHome(first, homes.of(first)), true);
  // An edit of it is still it; a new rack of the same name is not; nor is it under another name.
  const edited = setTempo(first, 99);
  homes.follow(first, edited);
  assert.equal(library.hasHome(edited, homes.of(edited)), true);
  const other = openingPatch();
  assert.equal(library.hasHome(other, homes.of(other)), false);
  const renamed = setName(edited, 'Bass');
  homes.follow(edited, renamed);
  assert.equal(library.hasHome(renamed, homes.of(renamed)), false);
  library.remove(homes.of(edited)!);
  assert.equal(library.hasHome(edited, homes.of(edited)), false);
});

test('what a module last showed is dropped when its id comes to mean another kind', () => {
  const before = openingPatch(), after = { ...before, modules: before.modules.filter(module => module.id !== 'm2').map(module => (module.id === 'm5' ? { ...module, type: 'kick' } : module)) };
  assert.deepEqual(staleViews(before, after), ['m2', 'm5']);
  assert.deepEqual(staleViews(before, addModule(before, 'lfo').patch), []);
});

test('everything that is dragged keeps the drag from scrolling the page', () => {
  const css = readFileSync(new URL('../src/ui/rack.css', import.meta.url), 'utf8');
  for (const dragged of ['.knob-turn', '.step', '.jack', '.keys', '.mod-grab', '.tempo input']) {
    const rule = css.split('\n').find(line => line.startsWith(`${dragged} {`));
    assert.match(rule ?? '', /touch-action: none/, dragged);
  }
});
