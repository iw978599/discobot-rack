import { MODULES } from '../modules/index.ts';
import type { Patch, PatchCable } from './types.ts';

const cable = (id: string, from: [string, string], to: [string, string]): PatchCable =>
  ({ id, from: { module: from[0], jack: from[1] }, to: { module: to[0], jack: to[1] } });

// What a new rack starts as: the basic voice, already cabled, so Play makes sound at once.
export function openingPatch(): Patch {
  const notes = [0, 3, 7, 10, 12, 7, 5, 3];   // C minor pentatonic, in semitones
  const module = (id: string, type: string, data?: unknown) =>
    // The sound goes along the first row, and what shapes it is under it.
    ({ id, type, row: type === 'envelope' ? 1 : 0, knobs: Object.fromEntries(MODULES[type].knobs.map(knob => [knob.id, knob.default])), ...(data ? { data } : {}) });
  return {
    version: 1, name: 'My rack', tempo: 110, volume: 0.8, seed: 1,
    modules: [
      module('m1', 'sequencer', { steps: notes.map(note => ({ volts: note / 12, on: true })) }),
      module('m2', 'oscillator'), module('m3', 'filter'), module('m4', 'envelope'), module('m5', 'amplifier'), module('m6', 'output'),
    ],
    cables: [
      cable('c1', ['m1', 'pitch'], ['m2', 'pitch']),
      cable('c2', ['m1', 'gate'], ['m4', 'gate']),
      cable('c3', ['m2', 'out'], ['m3', 'in']),
      cable('c4', ['m3', 'out'], ['m5', 'in']),
      cable('c5', ['m4', 'out'], ['m3', 'move']),
      cable('c6', ['m4', 'out'], ['m5', 'move']),
      cable('c7', ['m5', 'out'], ['m6', 'left']),
    ],
  };
}
