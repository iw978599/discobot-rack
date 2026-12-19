import { fastSinTurns } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp } from './parts.ts';

const folded = (x: number, fold: number, offset: number) => fastSinTurns((x * (1 + fold * 6) + offset * 2) / 4);

export const wavefolder: ModuleDef = {
  type: 'wavefolder', name: 'Wavefolder', job: 'shape', width: 190,
  help: 'Folds a sound back on itself when it gets too tall, which adds bright, metallic edges.',
  tryThis: 'Try a soft tone in, and an envelope on Move.',
  knobs: [
    amount('fold', 'Fold', 'How many times the sound is folded over.', 0.3),
    { id: 'offset', label: 'Offset', help: 'Folds one side more than the other, for a hollower sound.', min: -1, max: 1, default: 0, step: 0.01 },
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Wavefolder, to be folded over on itself.', help: 'The sound to fold. Soft, round tones work best.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Folds the sound more and less, which makes it brighter and softer.', help: 'Moves the Fold knob for you.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The folded sound.' }],
  create: () => {
    let fold = 0;
    return {
      process(inputs, outputs, knobs) {
        fold = clamp(knobs[0] + inputs[1] / 10, 0, 1);
        outputs[0] = 5 * (folded(inputs[0] / 5, fold, knobs[1]) - folded(0, fold, knobs[1]));
      },
      view(target) { target[0] = fold; return 1; },
    };
  },
  draw(c, w, h, s) { const fold = s.view.length ? s.view[0] : s.knobs.fold; line(c, w, h, x => 0.8 * folded(Math.sin(x * 12.57 + s.time), fold, s.knobs.offset)); },
};
