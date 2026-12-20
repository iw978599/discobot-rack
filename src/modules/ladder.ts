import { Ladder, fastExp2, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { clamp } from './parts.ts';

export const ladder: ModuleDef = {
  type: 'ladder', name: 'Ladder Filter', job: 'shape', width: 220,
  help: 'The filter of the old American synths: steeper and rounder than the plain Filter, and it sings when Peak is all the way up.',
  tryThis: 'Try Peak at the top and a sequencer into Move: the filter itself plays the tune.',
  knobs: [
    { id: 'cutoff', label: 'Cutoff', help: 'Everything above this pitch is taken away.', min: 20, max: 18000, default: 800, step: 1, curve: 'exp', unit: 'Hz' },
    { id: 'peak', label: 'Peak', help: 'Makes the sound at the cutoff louder, and thins the bass as it does.', min: 0, max: 1, default: 0.35, step: 0.01 },
    { id: 'amount', label: 'Amount', help: 'How far the Move input pushes the cutoff. Left of centre pushes it down.', min: -1, max: 1, default: 0.5, step: 0.01 },
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Ladder Filter, to be made darker.', help: 'The sound to filter.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Opens and closes the Ladder Filter.', help: 'Moves the cutoff for you. Try an envelope or an LFO.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The filtered sound.' }],
  create: ({ sampleRate }) => {
    const filter = new Ladder();
    let cutoff = 800;
    return {
      process(inputs, outputs, knobs) {
        cutoff = clamp(knobs[0] * fastExp2(inputs[1] / 5 * knobs[2] * 4), 16, 20000);
        outputs[0] = clamp(5 * filter.tick(inputs[0] / 5, svfCoefficient(cutoff, sampleRate), knobs[1] * 4.2), -10, 10);
      },
      view(target) { target[0] = cutoff; return 1; },
    };
  },
  draw(c, w, h, s) {
    const at = (hz: number) => Math.log(hz / 20) / Math.log(1000), middle = at(s.view.length ? s.view[0] : s.knobs.cutoff);
    line(c, w, h, x => 0.2 - s.knobs.peak * 0.25 * (x < middle ? 1 : 0.6) + Math.exp(-(((x - middle) / 0.04) ** 2)) * s.knobs.peak * 1.1 - Math.max(0, x - middle) ** 1.2 * 9);
  },
};
