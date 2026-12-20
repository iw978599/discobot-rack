import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp, dryOf, wetOf } from './parts.ts';

const holdFor = (rate: number) => Math.max(1, Math.round(48 ** (1 - rate)));

export const crusher: ModuleDef = {
  type: 'crusher', name: 'Bit Crusher', job: 'shape', width: 230,
  help: 'Makes a sound as rough as an old game console does, by keeping less of it.',
  tryThis: 'Try it on drums, with an LFO on Move.',
  knobs: [
    { id: 'bits', label: 'Bits', help: 'How finely each moment is measured. Few is gritty.', min: 1, max: 16, default: 6, step: 0.1 },
    amount('rate', 'Rate', 'How often it is measured. Low is metallic and broken.', 0.7),
    amount('mix', 'Mix', 'Only the sound itself at the left, only the crushed one at the right.', 1),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Bit Crusher, to be roughened.', help: 'The sound to crush.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Makes the crushing rougher and finer.', help: 'Moves the Rate knob for you.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The crushed sound.' }],
  create: () => {
    let held = 0, wait = 0;
    return {
      process(inputs, outputs, knobs) {
        if (--wait <= 0) { wait = holdFor(clamp(knobs[1] + inputs[1] / 10, 0, 1)); const steps = 2 ** (knobs[0] - 1); held = Math.round(clamp(inputs[0] / 5, -1, 1) * steps) / steps * 5; }
        outputs[0] = inputs[0] * dryOf(knobs[2]) + held * wetOf(knobs[2]);
      },
    };
  },
  draw(c, w, h, s) {
    const steps = 2 ** (Math.min(8, s.knobs.bits) - 1), wide = 0.004 + (1 - s.knobs.rate) * 0.09;
    line(c, w, h, x => 0.8 * Math.round(Math.sin(Math.floor(x / wide) * wide * 12.57) * steps) / steps);
  },
};
