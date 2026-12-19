import test from 'node:test';
import assert from 'node:assert/strict';
import { Strain, heaviest } from '../src/engine/measure.ts';
import type { ModuleDef } from '../src/engine/types.ts';
import type { Patch } from '../src/patch/types.ts';

let made = 0;
const def = (type: string, work: number): ModuleDef => ({
  type, name: type.toUpperCase(), job: 'make', width: 100, help: '', tryThis: '', knobs: [], inputs: [], outputs: [{ id: 'out', label: '', help: '', signal: 'sound' }], draw: () => {},
  create: () => { made++; let x = 1; return { process: (_i, o) => { for (let n = 0; n < work; n++) x = Math.sin(x + n); o[0] = x; } }; },
});
const defs = { light: def('light', 1), slow: def('slow', 400), middling: def('middling', 20) };
const patch = (...types: string[]): Patch => ({ version: 1, name: '', tempo: 120, volume: 1, seed: 1, cables: [], modules: types.map((type, n) => ({ id: `m${n}`, type, row: 0, knobs: {} })) });

test('the heaviest module is found, and each kind is timed only once', () => {
  assert.deepEqual(heaviest(patch('light', 'slow', 'middling', 'mystery'), defs), { id: 'm1', name: 'SLOW' });
  const before = made;
  assert.deepEqual(heaviest(patch('middling', 'light', 'light'), defs), { id: 'm0', name: 'MIDDLING' });
  assert.equal(made, before);
  assert.equal(heaviest(patch(), defs), null);
});

test('only a load that stays high is a strain', () => {
  const strain = new Strain();
  assert.deepEqual([0.9, 0.9, 0.2, 0.9, 0.95, 0.85, 0.9, 0.5].map(load => strain.push(load)), [false, false, false, false, false, true, true, false]);
});
