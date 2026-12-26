import test from 'node:test';
import assert from 'node:assert/strict';
import { portsNeeded, unfold, type MadeData } from '../src/patch/made.ts';
import { FRONT_JACKS, canGoInside, jacksFor, pack, suggestFace, unpack, type Face } from '../src/patch/making.ts';
import { Yours, madeFile, readMadeFile } from '../src/patch/yours.ts';
import { applyChanges, changesBetween, readChanges } from '../src/live/changes.ts';
import { handle, readViews } from '../src/audio/messages.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect, defOf, duplicateModule, moveModule, setKnob } from '../src/patch/ops.ts';
import { readPatch } from '../src/patch/sanitize.ts';
import type { Patch } from '../src/patch/types.ts';
import { peak } from './helpers.ts';

// The opening rack is m1 sequencer, m2 oscillator, m3 filter, m4 envelope, m5 amplifier, m6 output.
const VOICE = ['m2', 'm3', 'm4', 'm5'];
function play(patch: Patch, seconds = 1) {
  const engine = new RackEngine(MODULES), left = new Float32Array(seconds * 48000), right = new Float32Array(left.length);
  engine.setPatch(patch); engine.setRun('playing');
  for (let at = 0; at < left.length; at += 128) engine.process(left.subarray(at, at + 128), right.subarray(at, at + 128));
  return left;
}
const made = (patch = openingPatch(), ids = VOICE, change: (face: Face) => Face = face => face) => pack(patch, ids, change({ ...suggestFace(patch, ids), name: 'Voice' }));
const shape = (patch: Patch) => {
  const names = new Map(patch.modules.map(module => [module.id, module.type]));
  return { modules: patch.modules.map(({ type, row, knobs, data }) => ({ type, row, knobs, data })), cables: patch.cables.map(cable => `${names.get(cable.from.module)}.${cable.from.jack}>${names.get(cable.to.module)}.${cable.to.jack}`).sort() };
};

test('modules made into one sound exactly as they did', () => {
  const { patch, id } = made();
  assert.equal(patch.modules.length, 3);
  assert.equal(defOf(patch.modules.find(module => module.id === id))!.name, 'Voice');
  const before = play(openingPatch()), after = play(patch);
  assert.ok(peak(before) > 0.05);
  assert.deepEqual(after, before);
});

test('it takes the place of the first of them, and its jacks are where cables crossed its edge', () => {
  const { patch, id } = made(), def = defOf(patch.modules[1])!;
  assert.equal(patch.modules[1].id, id);
  assert.deepEqual([def.inputs.map(jack => jack.label), def.outputs.map(jack => jack.label)], [['Pitch', 'Gate'], ['Out']]);
  assert.equal(patch.cables.length, 3);
  for (const jack of def.inputs) assert.ok(jack.does && jack.help);
});

test('unpacked, everything is as it was', () => {
  const before = openingPatch(), { patch, id } = made(before), after = unpack(patch, id);
  assert.deepEqual(shape(after.patch), shape(before));
  assert.equal(after.ids.length, 4);
  assert.deepEqual(play(after.patch), play(before));
  // And the same face can be put on it again.
  const again = pack(after.patch, after.ids, after.face);
  assert.deepEqual(defOf(again.patch.modules[1])!.knobs.map(knob => knob.label), defOf(patch.modules[1])!.knobs.map(knob => knob.label));
});

test('rows are kept when it is unpacked, and those below make room', () => {
  let before = moveModule(openingPatch(), 'm4', 1, 0);
  before = moveModule(before, 'm6', 2, 0);
  const { patch, id } = made(before);
  assert.deepEqual(patch.modules.map(module => module.row), [0, 0, 1]);
  assert.deepEqual(shape(unpack(patch, id).patch).cables, shape(before).cables);
  const rows = new Map(unpack(patch, id).patch.modules.map(module => [module.type, module.row]));
  assert.deepEqual([rows.get('oscillator'), rows.get('envelope'), rows.get('output')], [0, 1, 2]);
});

test('one cable that went to two of them goes into one jack, which feeds both', () => {
  let patch = addModule(openingPatch(), 'oscillator').patch;
  const second = patch.modules.at(-1)!.id;
  patch = connect(patch, { module: 'm1', jack: 'pitch' }, { module: second, jack: 'pitch' });
  const one = made(patch, ['m2', second, 'm3', 'm4', 'm5']);
  const def = defOf(one.patch.modules.find(module => module.id === one.id))!;
  assert.deepEqual(def.inputs.map(jack => jack.label), ['Pitch', 'Gate']);
  assert.equal(unfold(one.patch).patch.cables.filter(cable => cable.from.module === 'm1' && cable.from.jack === 'pitch').length, 2);
  assert.deepEqual(shape(unpack(one.patch, one.id).patch).cables, shape(patch).cables);
});

test('a knob on the front turns the one inside, within its range', () => {
  const { patch, id } = made(undefined, undefined, face => ({ ...face, knobs: [{ module: 'm3', knob: 'cutoff' }] })), front = defOf(patch.modules[1])!.knobs[0];
  assert.equal(front.label, 'Cutoff');
  assert.equal(patch.modules[1].knobs[front.id], openingPatch().modules[2].knobs.cutoff);
  const turned = setKnob(patch, id, front.id, 1e9), inside = unfold(turned).patch.modules.find(module => module.type === 'filter')!;
  assert.equal(inside.knobs.cutoff, front.max);
  assert.deepEqual(play(turned), play(setKnob(openingPatch(), 'm3', 'cutoff', 1e9)));
  assert.equal(unpack(turned, id).patch.modules.find(module => module.type === 'filter')!.knobs.cutoff, front.max);
});

test('two knobs or jacks of one name are told apart', () => {
  const { patch } = made(undefined, undefined, face => ({ ...face, knobs: [{ module: 'm3', knob: 'amount' }, { module: 'm2', knob: 'shape' }, { module: 'm2', knob: 'shape' }] }));
  const labels = defOf(patch.modules[1])!.knobs.map(knob => knob.label);
  assert.equal(new Set(labels).size, labels.length);
});

test('spare jacks can be put on the front, and one left off takes its cable with it', () => {
  const patch = openingPatch(), jacks = jacksFor(patch, VOICE);
  assert.ok(jacks.inputs.some(jack => !jack.crossed) && jacks.outputs.some(jack => !jack.crossed));
  assert.ok(jacks.inputs.filter(jack => jack.crossed).length === 2);
  const face = { ...suggestFace(patch, VOICE), name: 'X', inputs: [jacks.inputs.find(jack => jack.crossed)!.refs, jacks.inputs.find(jack => !jack.crossed)!.refs] };
  const { patch: next } = pack(patch, VOICE, face);
  assert.equal(next.cables.length, 2);
  assert.equal(defOf(next.modules[1])!.inputs.length, 2);
});

test('with nothing plugged in from outside, what it gives out is still on the front', () => {
  const patch = { ...openingPatch(), cables: openingPatch().cables.filter(cable => cable.to.module !== 'm6') };
  assert.deepEqual(suggestFace(patch, ['m2', 'm3', 'm4', 'm5']).outputs, [{ module: 'm5', jack: 'out' }]);
});

test('some things stay outside', () => {
  for (const type of ['output', 'discobot-lane', 'discobot-drums', 'keyboard', 'midi-in', 'midi-out', 'note', 'made', 'nothing-we-have']) assert.equal(canGoInside({ id: 'x', type, row: 0, knobs: {} }), false, type);
  assert.equal(canGoInside({ id: 'x', type: 'filter', row: 0, knobs: {} }), true);
  assert.equal(pack(openingPatch(), ['m5', 'm6'], suggestFace(openingPatch(), ['m5', 'm6'])).id, '');
  assert.equal(pack(openingPatch(), [], suggestFace(openingPatch(), [])).id, '');
});

test('its screen and its lamps are those of what is inside', () => {
  const { patch, id } = made(undefined, undefined, face => ({ ...face, screen: 'm5' })), receiver = { engine: new RackEngine(MODULES), visible: [id] };
  handle(receiver, { type: 'patch', patch }); handle(receiver, { type: 'run', run: 'playing' });
  receiver.engine.process(new Float32Array(24000), new Float32Array(24000));
  const told = readViews(receiver);
  assert.ok(told.type === 'views' && told.views[id].length > 10 && told.levels[id].length === 1 && told.levels[id][0] > 0.1);
});

test('the code of a ported module inside one is fetched too', () => {
  const added = addModule(openingPatch(), 'resonator'), { patch } = pack(added.patch, ['m5', added.id], { ...suggestFace(added.patch, ['m5', added.id]), name: 'R' });
  assert.deepEqual(portsNeeded(patch), ['resonator']);
});

test('it is kept, copied and sent to others like any module', () => {
  const { patch, id } = made(), read = readPatch(JSON.parse(JSON.stringify(patch)));
  assert.ok(read.ok);
  assert.deepEqual([read.patch, read.missing], [patch, []]);
  assert.equal(defOf(duplicateModule(patch, id).patch.modules[2])!.name, 'Voice');
  const before = openingPatch(), sent = applyChanges(before, readChanges(JSON.parse(JSON.stringify(changesBetween(before, patch)))));
  assert.deepEqual(shape(sent), shape(patch));
  assert.deepEqual(play(sent), play(before));
  const front = defOf(patch.modules[1])!.knobs[0], turned = setKnob(patch, id, front.id, front.min);
  assert.deepEqual(applyChanges(patch, readChanges(changesBetween(patch, turned))), turned);
});

test('one that has been tampered with is put right or left out', () => {
  const { patch, id } = made(), data = patch.modules[1].data as MadeData;
  const load = (change: object) => { const read = readPatch({ ...patch, modules: patch.modules.map(module => (module.id === id ? { ...module, data: { ...data, ...change } } : module)) }); assert.ok(read.ok); return read.patch.modules.find(module => module.id === id); };
  for (const bad of [{ modules: 'x' }, { modules: [] }, { modules: [null, 5] }]) assert.equal(load(bad), undefined);
  assert.equal(load({ modules: [{ id: 'a', type: 'made', row: 0, knobs: {}, data }] }), undefined, 'one inside another');
  assert.equal(load({ modules: [{ id: 'a', type: 'output', row: 0, knobs: {} }] }), undefined);
  for (const odd of [{ name: 7 }, { screen: 'zz' }, { knobs: [{ module: 'zz', knob: 'x' }, 5] }, { inputs: 'x' }, { outputs: [[], null] }, { cables: [{ id: 'q', from: {}, to: 4 }] }, { inputs: [[{ module: '__proto__', jack: 'x' }]] }]) {
    const module = load(odd)!, def = defOf(module)!;
    assert.ok(def.name && def.width > 100);
    for (const knob of def.knobs) assert.ok(Number.isFinite(module.knobs[knob.id]));
    play({ ...patch, modules: patch.modules.map(entry => (entry.id === id ? module : entry)) }, 0.01);
  }
  const many = load({ inputs: Array.from({ length: 99 }, () => [{ module: data.modules[0].id, jack: 'pitch' }]) })!;
  assert.ok(defOf(many)!.inputs.length <= FRONT_JACKS);
});

test('a rack cannot be made huge by what is inside its modules', () => {
  const { patch } = made(), big = patch.modules[1];
  const racks = { ...patch, modules: Array.from({ length: 90 }, (_, n) => ({ ...big, id: `b${n}` })), cables: [] };
  assert.equal(readPatch(racks).ok, false);
  const grown = applyChanges(openingPatch(), racks.modules.map(module => ({ k: 'add' as const, module })));
  assert.ok(unfold(grown).patch.modules.length <= 200);
});

test('a module is kept in Yours under its name, and goes to a file and back', () => {
  const kept = new Map<string, string>(), yours = new Yours({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: key => { kept.delete(key); } });
  const { patch } = made(), module = patch.modules[1];
  assert.ok(yours.keep(module) && yours.keep(module));
  assert.equal(yours.list().length, 1);
  assert.deepEqual(yours.list()[0].module.data, module.data);
  const back = readMadeFile(madeFile(module))!;
  assert.deepEqual([back.data, back.knobs], [module.data, module.knobs]);
  for (const bad of ['', '{}', 'x', JSON.stringify(patch)]) assert.equal(readMadeFile(bad), null);
  yours.remove(yours.list()[0].id);
  assert.deepEqual(yours.list(), []);
  assert.ok([...kept.keys()].every(key => key.startsWith('discobot-rack:')));
  assert.equal(new Yours({ getItem: () => { throw new Error(); }, setItem: () => { throw new Error(); }, removeItem: () => {} }).keep(module), false);
});
