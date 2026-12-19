import test from 'node:test';
import assert from 'node:assert/strict';
import { PatchLibrary, fileName, readText } from '../src/patch/files.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { setName, setTempo } from '../src/patch/ops.ts';

function shelf() {
  const kept = new Map<string, string>();
  return { kept, storage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); }, removeItem: (key: string) => { kept.delete(key); } } };
}
const no = () => { throw new Error('QuotaExceededError'); };
const named = (name: string, tempo = 110) => setTempo(setName(openingPatch(), name), tempo);

test('the rack being worked on is kept and comes back', () => {
  const library = new PatchLibrary(shelf().storage);
  assert.equal(library.loadCurrent(), null);
  assert.equal(library.saveCurrent(named('Bass', 90)), true);
  assert.deepEqual(library.loadCurrent(), named('Bass', 90));
});

test('patches are saved by name, listed newest first, opened and removed', () => {
  const library = new PatchLibrary(shelf().storage);
  const bass = library.save(named('Bass'), 1)!, bells = library.save(named('Bells', 80), 2)!;
  assert.deepEqual(library.list().map(entry => entry.name), ['Bells', 'Bass']);
  const opened = library.open(bells);
  assert.ok(opened.ok && opened.patch.tempo === 80);
  library.remove(bells);
  assert.deepEqual(library.list().map(entry => entry.id), [bass]);
  assert.equal(library.open(bells).ok, false);
});

test('saving under the same name replaces, and keeps the others', () => {
  const library = new PatchLibrary(shelf().storage);
  library.save(named('Bells'), 1);
  const first = library.save(named('Bass', 90), 2);
  assert.equal(library.save(named('Bass', 95), 3), first);
  assert.equal(library.list().length, 2);
  const opened = library.open(first!);
  assert.ok(opened.ok && opened.patch.tempo === 95);
});

test('storage that refuses is not an error, only a no', () => {
  for (const library of [new PatchLibrary({ getItem: no, setItem: no, removeItem: no }), new PatchLibrary({ ...shelf().storage, setItem: no })]) {
    assert.equal(library.saveCurrent(openingPatch()), false);
    assert.equal(library.save(openingPatch()), null);
    assert.equal(library.loadCurrent(), null);
    assert.deepEqual(library.list(), []);
    library.remove('x');
  }
});

test('what was kept badly is left alone', () => {
  const { kept, storage } = shelf(), library = new PatchLibrary(storage);
  for (const bad of ['{', 'null', '7', '{"version":1}', '[null,{"id":3}]']) {
    kept.set('discobot-rack:current', bad); kept.set('discobot-rack:patches', bad);
    assert.equal(library.loadCurrent(), null);
    assert.deepEqual(library.list(), []);
  }
  assert.ok(library.save(openingPatch()));
});

test("everything kept has the rack's own name on it, as Discobot shares the address", () => {
  const { kept, storage } = shelf(), library = new PatchLibrary(storage);
  library.saveCurrent(openingPatch()); library.save(openingPatch());
  assert.ok(kept.size === 2 && [...kept.keys()].every(key => key.startsWith('discobot-rack:')));
});

test('a file reads back as the same rack, and other files are refused with a reason', () => {
  const read = readText(JSON.stringify(named('Bass')));
  assert.ok(read.ok);
  assert.deepEqual(read.patch, named('Bass'));
  assert.deepEqual(readText('hello'), { ok: false, reason: 'This is not a rack patch.' });
  assert.deepEqual(readText(`"${'x'.repeat(5_000_000)}"`), { ok: false, reason: 'This patch is too large.' });
});

test('a file is named after its patch, with nothing a disk would refuse', () => {
  assert.deepEqual([fileName('Wobble bass'), fileName('a/b:c*?'), fileName('..')], ['Wobble bass.rack.json', 'a b c.rack.json', 'My rack.rack.json']);
});
