import { Svf, fastExp2, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';

export const filter: ModuleDef = {
  type: 'filter', name: 'Filter', job: 'shape', width: 206,
  help: 'Takes away the bright part of a sound. Lower Cutoff is darker.',
  tryThis: 'Try turning Cutoff slowly while it plays.',
  knobs: [
    { id: 'cutoff', label: 'Cutoff', help: 'Everything above this pitch is taken away.', min: 20, max: 18000, default: 600, step: 1, curve: 'exp', unit: 'Hz' },
    { id: 'peak', label: 'Peak', help: 'Makes the sound right at the cutoff louder, so it whistles as it moves.', min: 0, max: 1, default: 0.3, step: 0.01 },
    { id: 'amount', label: 'Amount', help: 'How far the Move input pushes the cutoff. Left of centre pushes it down.', min: -1, max: 1, default: 0.5, step: 0.01 },
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Filter, to have its bright part taken away.', help: 'The sound to filter.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Opens and closes the Filter, which makes the sound brighter and darker.', help: 'Moves the cutoff for you. Try an envelope or an LFO.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The filtered sound.' }],
  create: ({ sampleRate }) => {
    const svf = new Svf();
    let cutoff = 600;
    return {
      process(inputs, outputs, knobs) {
        cutoff = Math.min(20000, Math.max(16, knobs[0] * fastExp2(inputs[1] / 5 * knobs[2] * 4)));
        const peak = knobs[1];
        svf.tick(inputs[0], svfCoefficient(cutoff, sampleRate), 1.414 * (1 - peak) ** 1.5 + 0.06);
        // A little quieter as the peak grows, so it stays in hand.
        outputs[0] = svf.lp * (1 - peak * 0.45);
      },
      view(target) { target[0] = cutoff; return 1; },
    };
  },
  draw(c, w, h, s) {
    const at = (hz: number) => Math.log(hz / 20) / Math.log(1000), middle = at(s.view.length ? s.view[0] : s.knobs.cutoff);
    line(c, w, h, x => 0.2 + Math.exp(-(((x - middle) / 0.06) ** 2)) * s.knobs.peak * 0.7 - Math.max(0, x - middle) ** 1.3 * 5.2);
  },
};
