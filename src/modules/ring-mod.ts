import { fastSinTurns } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp, dryOf, wetOf } from './parts.ts';

export const ringMod: ModuleDef = {
  type: 'ring-mod', name: 'Ring Mod', job: 'shape', width: 200,
  help: 'Multiplies two sounds together. What comes out has neither of their notes, and rings like metal.',
  tryThis: 'Try a voice or a drum in A, and turn Rate slowly.',
  knobs: [
    { id: 'rate', label: 'Rate', help: 'The pitch of its own tone, used when B is empty.', min: 1, max: 4000, default: 180, step: 1, curve: 'exp', unit: 'Hz' },
    amount('mix', 'Mix', 'Only sound A at the left, only the two multiplied at the right.', 0.8),
  ],
  inputs: [
    { id: 'a', label: 'A', signal: 'sound', does: 'Gives the Ring Mod the first of its two sounds.', help: 'The first sound.' },
    { id: 'b', label: 'B', signal: 'sound', does: 'Gives the Ring Mod the second of its two sounds.', help: 'The second sound. Empty, a plain tone at Rate is used.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The two multiplied.' }],
  create: ({ sampleRate }) => {
    let phase = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        const b = connected[1] ? inputs[1] : 5 * fastSinTurns(phase);
        phase += knobs[0] / sampleRate; if (phase >= 1) phase -= 1;
        outputs[0] = clamp(inputs[0] * dryOf(knobs[1]) + inputs[0] * b / 5 * wetOf(knobs[1]), -12, 12);
      },
    };
  },
  draw: (c, w, h, s) => line(c, w, h, x => 0.85 * Math.sin(x * 12.57 + s.time) * Math.sin(x * (14 + Math.log(s.knobs.rate) * 6))),
};
