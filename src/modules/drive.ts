import { fastTanh } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount } from './parts.ts';

const push = (x: number, hard: number) => fastTanh(x * (1 + hard * hard * 30)) / (1 + hard * 0.4);

export const drive: ModuleDef = {
  type: 'drive', name: 'Drive', job: 'shape', width: 160,
  help: 'Pushes a sound until it starts to break up, like an amp turned up too far.',
  tryThis: 'Try it after the filter, on a low note.',
  knobs: [
    amount('amount', 'Amount', 'How hard the sound is pushed.', 0.4),
    amount('tone', 'Tone', 'Takes the fizz off at the left, leaves it all in at the right.', 0.6),
  ],
  inputs: [{ id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Drive, to be pushed until it breaks up.', help: 'The sound to push.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The driven sound.' }],
  create: ({ sampleRate }) => {
    let low = 0, tone = -1, k = 1;
    return {
      process(inputs, outputs, knobs) {
        if (knobs[1] !== tone) { tone = knobs[1]; k = 1 - Math.exp(-2 * Math.PI * 600 * 33 ** tone / sampleRate); }
        low += (5 * push(inputs[0] / 5, knobs[0]) - low) * k;
        outputs[0] = low;
      },
    };
  },
  draw: (c, w, h, s) => line(c, w, h, x => push(0.8 * Math.sin(x * 12.57 + s.time * 2), s.knobs.amount) * 0.9),
};
