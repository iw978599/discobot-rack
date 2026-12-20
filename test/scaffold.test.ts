import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
// @ts-expect-error a plain script, with no types
import { JOBS, scaffold } from '../scripts/scaffold.mjs';
import { JOBS as SHOWN } from '../src/ui/findModules.ts';

const index = readFileSync(new URL('../src/modules/index.ts', import.meta.url), 'utf8');

test('a new module is a file, a test and a place in the list', () => {
  for (const job of JOBS) {
    const { id, files } = scaffold({ type: 'time-machine', name: 'Time Machine', job }, index);
    assert.equal(id, 'timeMachine');
    assert.deepEqual(Object.keys(files), ['src/modules/time-machine.ts', 'test/time-machine.module.test.ts', 'src/modules/index.ts']);
    for (const text of Object.values(files) as string[]) transformSync(text, { loader: 'ts' });
    const made = files['src/modules/index.ts'];
    assert.equal(made.split('timeMachine').length, 3, 'imported once and listed once');
    // Nothing that was there is lost, and it stands with its own kind.
    const list = (text: string) => text.slice(text.indexOf('const LIST'), text.indexOf('];')).match(/\b[a-zA-Z]+\b(?=,)/g)!;
    assert.deepEqual(list(made).filter(name => name !== 'timeMachine'), list(index));
  }
});

test('it stands at the end of its own kind', () => {
  const made = scaffold({ type: 'zither', name: 'Zither', job: 'make' }, index).files['src/modules/index.ts'];
  assert.match(made, /clap, zither,\n/);
});

test('a word that means something to JavaScript is given another name', () => {
  assert.equal(scaffold({ type: 'delete', name: 'Delete', job: 'shape' }, index).id, 'deleteModule');
});

test('what it cannot make is refused, and says why', () => {
  for (const bad of [{ type: 'Bad Name', name: 'x', job: 'make' }, { type: '../x', name: 'x', job: 'make' }, { type: 'x', name: '', job: 'make' }, { type: 'x', name: 'x', job: 'cook' }, { type: 'filter', name: 'Filter', job: 'shape' }, {}]) {
    assert.throws(() => scaffold(bad, index), /The type|Give the name|The job|already/);
  }
});

test('its jobs are the ones modules are offered under, in the same order', () => {
  assert.deepEqual(JOBS, SHOWN.map(([job]) => job));
});
