import test from 'node:test';
import assert from 'node:assert/strict';
import { cableLength, tidy } from '../src/patch/tidy.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { samplePatch } from '../src/patch/build.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect, defOf } from '../src/patch/ops.ts';
import { pack, suggestFace } from '../src/patch/making.ts';
import type { Patch } from '../src/patch/types.ts';
import './helpers.ts';

const ROOM = 1255;
const sample = (id: string) => samplePatch(SAMPLES.find(entry => entry.id === id)!);
// The same rack with everything thrown about, up to five to a row.
function scrambled(patch: Patch, seed: number): Patch {
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const modules = patch.modules.map(module => ({ module, at: chance() })).sort((a, b) => a.at - b.at).map(({ module }, n) => ({ ...module, row: Math.floor(n / 5) }));
  return { ...patch, modules, cables: [...patch.cables].reverse() };
}
const rows = (patch: Patch) => { const list: string[][] = []; for (const module of patch.modules) (list[module.row] ??= []).push(module.id); return list; };
const widthOf = (patch: Patch, row: string[]) => row.reduce((sum, id) => sum + defOf(patch.modules.find(module => module.id === id))!.width + 3, 0);

test('a simple voice reads from left to right, on one row', () => {
  const patch = tidy(scrambled(openingPatch(), 3), ROOM), [row, ...rest] = rows(patch), at = (type: string) => row.indexOf(patch.modules.find(module => module.type === type)!.id);
  assert.equal(rest.length, patch.modules.reduce((sum, module) => sum + defOf(module)!.width + 3, 0) > ROOM ? 1 : 0);
  const order = patch.modules.map(module => module.type);
  for (const [first, then] of [['sequencer', 'oscillator'], ['oscillator', 'filter'], ['filter', 'amplifier'], ['amplifier', 'output'], ['envelope', 'amplifier']]) assert.ok(order.indexOf(first) < order.indexOf(then), `${first} is before ${then}: ${order}`);
  assert.ok(at('sequencer') >= 0);
});

for (const entry of SAMPLES) test(`${entry.name}: thrown about and tidied, nothing is lost, rows fit, and cables are far shorter`, () => {
  const made = samplePatch(entry), mess = scrambled(made, 11), tidied = tidy(mess, ROOM);
  const sorted = (patch: Patch) => [...patch.modules].sort((a, b) => a.id.localeCompare(b.id)).map(({ row: _row, ...module }) => module);
  assert.deepEqual(sorted(tidied), sorted(made));
  assert.deepEqual(tidied.cables, mess.cables);
  for (const row of rows(tidied)) { assert.ok(row.length > 0, 'no row is left out'); assert.ok(row.length === 1 || widthOf(tidied, row) <= ROOM, `${widthOf(tidied, row)} wide`); }
  const before = [1, 2, 3, 4, 5].reduce((sum, seed) => sum + cableLength(scrambled(made, seed)), 0) / 5;
  // There is little to gain in a rack of six.
  assert.ok(cableLength(tidied) < before * (made.modules.length > 6 ? 0.8 : 0.95), `${Math.round(cableLength(tidied))} from ${Math.round(before)}`);
  // As good as the one laid out by hand, or near it.
  assert.ok(cableLength(tidied) < cableLength(made) * 1.25, `${Math.round(cableLength(tidied))}, by hand ${Math.round(cableLength(made))}`);
});

test('where things were makes no difference, and tidying twice changes nothing', () => {
  for (const id of ['little-band', 'clockwork-planets', 'tide-pool']) {
    const one = tidy(sample(id), ROOM);
    assert.deepEqual(rows(tidy(scrambled(sample(id), 5), ROOM)), rows(one));
    assert.equal(tidy(one, ROOM), one, 'the same patch, so there is nothing to undo');
  }
});

test('each voice keeps together, with what they share before them and the mix after', () => {
  const patch = tidy(scrambled(sample('little-band'), 9), ROOM), order = patch.modules.map(module => module.id);
  for (const voice of [['kickSteps', 'kick'], ['hatSteps', 'hat'], ['bassSeq', 'bass', 'bassEnv', 'bassFilter'], ['leadSeq', 'lead', 'leadEnv', 'leadAmp', 'echo']]) {
    const places = voice.map(id => order.indexOf(id)).sort((a, b) => a - b);
    assert.equal(places.at(-1)! - places[0], voice.length - 1, `${voice} are apart in ${order}`);
  }
  assert.deepEqual(order.slice(-2), ['mix', 'out']);
  const planets = tidy(sample('clockwork-planets'), ROOM).modules.map(module => module.id);
  assert.ok(planets.indexOf('orbit') < Math.min(...['metal', 'string', 'wood'].map(id => planets.indexOf(id))), String(planets));
});

test('what is plugged into nothing goes to the end', () => {
  const patch = addModule(addModule(openingPatch(), 'lfo', 0).patch, 'reverb', 0).patch, loose = patch.modules.slice(-2).map(module => module.id);
  const mixed = { ...patch, modules: [...patch.modules.slice(-2), ...patch.modules.slice(0, -2)] };
  assert.deepEqual(tidy(mixed, ROOM).modules.slice(-2).map(module => module.id).sort(), loose.sort());
});

test('a rack that feeds itself, an empty one, and one with no Output are tidied too', () => {
  const loop = connect(openingPatch(), { module: 'm3', jack: 'out' }, { module: 'm3', jack: 'move' }), round = connect(loop, { module: 'm5', jack: 'out' }, { module: 'm2', jack: 'shape' });
  assert.equal(tidy(round, ROOM).modules.length, 6);
  const none = { ...openingPatch(), modules: [], cables: [] };
  assert.equal(tidy(none, ROOM), none);
  const silent = { ...openingPatch(), modules: openingPatch().modules.slice(0, 5), cables: openingPatch().cables.filter(cable => cable.to.module !== 'm6') };
  assert.equal(tidy(silent, ROOM).modules.length, 5);
});

test('on a narrow screen there are more rows, and no more than fits on each', () => {
  const patch = tidy(sample('little-band'), 700);
  for (const row of rows(patch)) assert.ok(row.length === 1 || widthOf(patch, row) <= 700);
});

test("modules of the player's own, and ones we do not have, are tidied like any other", () => {
  const ids = ['m2', 'm3'], made = pack(openingPatch(), ids, { ...suggestFace(openingPatch(), ids), name: 'X' }).patch;
  const odd = { ...made, modules: [...made.modules, { id: 'zz', type: 'from-the-future', row: 4, knobs: {} }] };
  assert.equal(tidy(odd, ROOM).modules.length, odd.modules.length);
});

test('it sounds exactly the same', () => {
  const play = (patch: Patch) => { const engine = new RackEngine(MODULES), left = new Float32Array(48000), right = new Float32Array(48000); engine.setPatch(patch); engine.setRun('playing'); engine.process(left, right); return left; };
  const patch = sample('little-band');
  assert.deepEqual(play(tidy(patch, ROOM)), play(patch));
});

test('even the largest rack is tidied before anyone notices', () => {
  let patch = openingPatch();
  const types = ['oscillator', 'filter', 'lfo', 'delay', 'mixer', 'envelope'];
  while (patch.modules.length < 200) {
    const added = addModule(patch, types[patch.modules.length % types.length]), def = defOf(added.patch.modules.at(-1))!, from = patch.modules[(patch.modules.length * 7) % patch.modules.length], out = defOf(from)!.outputs[0];
    patch = out ? connect(added.patch, { module: from.id, jack: out.id }, { module: added.id, jack: def.inputs[0].id }) : added.patch;
  }
  let best = Infinity;
  for (let n = 0; n < 3; n++) { const started = performance.now(); tidy(patch, ROOM); best = Math.min(best, performance.now() - started); }
  assert.ok(best < 400, `${best.toFixed(0)} ms`);
});
