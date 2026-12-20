import test from 'node:test';
import assert from 'node:assert/strict';
import { History } from '../src/patch/history.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, clearCables, connect, disconnect, duplicateModule, moveModule, removeModule, setData, setKnob, setTempo, setVolume } from '../src/patch/ops.ts';
import { readPatch } from '../src/patch/sanitize.ts';
import type { Patch } from '../src/patch/types.ts';

const read = (value: unknown) => { const result = readPatch(value); assert.ok(result.ok, JSON.stringify(result)); return result; };
const refused = (value: unknown) => { const result = readPatch(value); return result.ok ? 'accepted' : result.reason; };
const rows = (p: Patch) => [...new Set(p.modules.map(m => m.row))].sort().map(row => p.modules.filter(m => m.row === row).map(m => m.id).join(' '));
const by = (p: Patch, id: string) => p.modules.find(m => m.id === id)!;

test('a new module goes at the end of the last row, with an id of its own and nothing plugged in', () => {
  const before = openingPatch(), { patch, id } = addModule(before, 'lfo');
  assert.equal(patch.modules.at(-1)!.id, id);
  assert.equal(new Set(patch.modules.map(m => m.id)).size, 7);
  assert.equal(patch.cables.length, 7);
  assert.equal(before.modules.length, 6);
});

test('a module of a type there is not is not added', () => {
  const p = openingPatch();
  assert.equal(addModule(p, 'mystery').patch, p);
});

test('removing a module takes its cables', () => {
  const p = removeModule(openingPatch(), 'm4');
  assert.equal(p.modules.length, 5);
  assert.deepEqual(p.cables.map(c => c.id), ['c1', 'c3', 'c4', 'c7']);
});

test('a copy sits next to the original with its settings but no cables', () => {
  const { patch, id } = duplicateModule(setKnob(openingPatch(), 'm3', 'cutoff', 999), 'm3');
  assert.deepEqual(patch.modules.map(m => m.id).indexOf(id), 3);
  assert.equal(by(patch, id).knobs.cutoff, 999);
  assert.equal(patch.cables.length, 7);
});

test('modules move within and between rows, and empty rows close up', () => {
  let p = moveModule(openingPatch(), 'm1', 0, 2);
  assert.deepEqual(rows(p), ['m2 m3 m1 m5 m6', 'm4']);
  p = moveModule(p, 'm1', 1, 0);
  assert.deepEqual(rows(p), ['m2 m3 m5 m6', 'm1 m4']);
  p = moveModule(moveModule(p, 'm1', 0, 99), 'm4', 0, 2);
  assert.deepEqual(rows(p), ['m2 m3 m4 m5 m6 m1']);
  for (const id of ['m2', 'm3', 'm4', 'm5', 'm6']) p = moveModule(p, id, 3, 99);
  assert.equal(Math.max(...p.modules.map(m => m.row)), rows(p).length - 1);
});

test('knobs are kept in range, and a setting that changes nothing is the same patch', () => {
  const p = openingPatch();
  assert.equal(by(setKnob(p, 'm3', 'cutoff', 1e9), 'm3').knobs.cutoff, 18000);
  assert.equal(setKnob(p, 'm3', 'cutoff', NaN), p);
  assert.equal(setKnob(p, 'm3', 'nothing', 1), p);
  const set = setKnob(p, 'm3', 'cutoff', 500);
  assert.equal(setKnob(set, 'm3', 'cutoff', 500), set);
});

test('settings that are not knobs are made safe', () => {
  const p = setData(openingPatch(), 'm1', { steps: [{ volts: 99, on: false }] });
  const { steps } = by(p, 'm1').data as { steps: Array<{ volts: number; on: boolean }> };
  assert.deepEqual([steps.length, steps[0].volts, steps[0].on], [8, 2, false]);
});

test('an input takes one cable: a new one replaces it', () => {
  const p = connect(addModule(openingPatch(), 'lfo').patch, { module: 'm1', jack: 'gate' }, { module: 'm3', jack: 'move' });
  const into = p.cables.filter(c => c.to.module === 'm3' && c.to.jack === 'move');
  assert.equal(into.length, 1);
  assert.equal(into[0].from.module, 'm1');
  assert.equal(p.cables.length, 7);
});

test('a cable to a jack that is not there, or that is there already, changes nothing', () => {
  const p = openingPatch();
  assert.equal(connect(p, { module: 'm1', jack: 'nope' }, { module: 'm3', jack: 'move' }), p);
  assert.equal(connect(p, { module: 'm1', jack: 'pitch' }, { module: 'm2', jack: 'pitch' }), p);
});

test('cables come out one at a time or all at once', () => {
  assert.equal(disconnect(openingPatch(), 'c1').cables.length, 6);
  assert.equal(clearCables(openingPatch()).cables.length, 0);
});

test('tempo and volume keep to their ranges', () => {
  assert.deepEqual([setTempo(openingPatch(), 5).tempo, setTempo(openingPatch(), 999).tempo], [20, 400]);
  assert.deepEqual([setVolume(openingPatch(), -1).volume, setVolume(openingPatch(), 2).volume], [0, 1]);
});

test('one undo brings back a removed module and all its cables', () => {
  const start = openingPatch(), history = new History(start);
  history.push(removeModule(start, 'm3'), undefined, 0);
  assert.deepEqual(history.undo(), start);
  assert.equal(history.canUndo, false);
  assert.equal(history.redo().modules.length, 5);
});

test('a knob turned through fifty values is one step back', () => {
  const start = openingPatch(), history = new History(start);
  for (let n = 1; n <= 50; n++) history.push(setKnob(history.current, 'm3', 'cutoff', 600 + n), 'm3.cutoff', n * 20);
  assert.equal(by(history.current, 'm3').knobs.cutoff, 650);
  assert.deepEqual(history.undo(), start);
});

test('a pause, or another knob, starts a new step', () => {
  const history = new History(openingPatch());
  history.push(setKnob(history.current, 'm3', 'cutoff', 700), 'a', 0);
  history.push(setKnob(history.current, 'm3', 'cutoff', 800), 'a', 2000);
  history.push(setKnob(history.current, 'm3', 'peak', 0.9), 'b', 2010);
  assert.equal(by(history.undo(), 'm3').knobs.peak, 0.3);
  assert.equal(by(history.undo(), 'm3').knobs.cutoff, 700);
});

test('a new edit forgets what was undone, and pushing the same patch is no step', () => {
  const history = new History(openingPatch());
  history.push(history.current);
  assert.equal(history.canUndo, false);
  history.push(setTempo(history.current, 90));
  history.undo();
  history.push(setTempo(history.current, 100));
  assert.equal(history.canRedo, false);
});

test('a hundred steps are kept', () => {
  const history = new History(openingPatch());
  for (let n = 0; n < 150; n++) history.push(setTempo(history.current, 100 + n));
  let steps = 0;
  while (history.canUndo) { history.undo(); steps++; }
  assert.equal(steps, 100);
});

test('a saved rack reads back the same', () => {
  const once = read(JSON.parse(JSON.stringify(openingPatch())));
  assert.deepEqual(once.missing, []);
  assert.deepEqual(read(JSON.parse(JSON.stringify(once.patch))).patch, once.patch);
  assert.deepEqual(once.patch.cables, openingPatch().cables);
});

test('what is not a rack is refused, with the reason', () => {
  for (const value of [null, 'text', 7, [], {}, { version: 1 }, { version: 1, modules: 'x', cables: [] }]) assert.equal(refused(value), 'This is not a rack patch.');
  assert.equal(refused({ ...openingPatch(), version: 2 }), 'This patch was made by a newer version of the rack.');
  assert.equal(refused({ ...openingPatch(), modules: Array.from({ length: 201 }, (_, n) => ({ id: `x${n}`, type: 'lfo', row: 0, knobs: {} })) }), 'This patch is too large.');
  assert.equal(refused({ ...openingPatch(), name: 'x'.repeat(2_000_001) }), 'This patch is too large.');
});

test('bad settings become good ones', () => {
  const p = openingPatch() as any;
  p.modules[2].knobs = { cutoff: NaN, peak: 'loud', amount: 50, junk: 1 };
  p.modules[1].row = -4; p.modules[4].row = 1e9;
  p.tempo = 'fast'; p.volume = Infinity;
  p.cables.push({ id: 'bad', from: { module: 'm1', jack: 'nope' }, to: { module: 'm2', jack: 'pitch' } }, null, { id: 'c1' },
    { id: 'again', from: { module: 'm4', jack: 'out' }, to: { module: 'm2', jack: 'pitch' } });
  p.modules.push(null, { id: 'm1', type: 'lfo' }, { type: 'lfo' });
  const { patch } = read(p);
  assert.deepEqual(by(patch, 'm3').knobs, { cutoff: 600, peak: 0.3, amount: 1, drive: 0 });
  assert.equal(patch.modules.length, 6);
  assert.equal(patch.cables.length, 7);
  assert.ok(patch.tempo >= 20 && patch.volume >= 0 && patch.volume <= 1);
  assert.equal(Math.max(...patch.modules.map(m => m.row)), rows(patch).length - 1);
});

test('a module this version does not have is kept, with its settings and cables', () => {
  const p = openingPatch();
  p.modules.push({ id: 'z', type: 'time-machine', row: 0, knobs: { year: 1985 }, data: { a: [1] } });
  p.cables.push({ id: 'cz', from: { module: 'z', jack: 'flux' }, to: { module: 'm3', jack: 'extra' } }, { id: 'cy', from: { module: 'z', jack: 'flux' }, to: { module: 'm6', jack: 'right' } });
  const first = read(p), again = read(JSON.parse(JSON.stringify(first.patch)));
  assert.deepEqual(again.missing, ['time-machine']);
  assert.deepEqual(by(again.patch, 'z'), p.modules[6]);
  assert.ok(again.patch.cables.some(c => c.id === 'cy'));
});

test('names that mean something to JavaScript are only names', () => {
  const p = openingPatch();
  p.modules.push({ id: '__proto__', type: 'constructor', row: 0, knobs: {} });
  assert.deepEqual(read(p).missing, ['constructor']);
  assert.equal(addModule(p, 'toString').patch, p);
});
