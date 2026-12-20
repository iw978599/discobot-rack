import { fastExp2, fastSinTurns } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp } from './parts.ts';

const bent = (depth: number) => 1.3 * depth ** 1.5;

export const fmPair: ModuleDef = {
  type: 'fm-pair', name: 'FM Pair', job: 'make', width: 240,
  help: 'Two plain tones, one shaking the other so fast that it becomes a new sound: bells, brass, electric pianos.',
  tryThis: 'Try an envelope on Move, and whole numbers for Ratio.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the tone up or down by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    { id: 'ratio', label: 'Ratio', help: 'How many times faster the hidden tone goes. Whole numbers ring true; the ones between clang.', min: 0.5, max: 12, default: 2, step: 0.5 },
    amount('depth', 'Depth', 'How hard the one shakes the other. More is brighter.', 0.35),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the FM Pair which note to sound.', help: 'Which note to play.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Makes the tone brighter and plainer.', help: 'Moves the Depth knob for you. An envelope gives each note a bright start.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The tone.' }],
  create: ({ sampleRate }) => {
    let carrier = 0, shaker = 0, depth = 0;
    return {
      process(inputs, outputs, knobs) {
        const step = clamp(C4_HZ * fastExp2(inputs[0] + Math.round(knobs[0])) / sampleRate, 0, 0.45);
        depth = clamp(knobs[2] + inputs[1] / 10, 0, 1);
        // High notes are shaken less, or their brightness would fold back as noise.
        const room = Math.min(1, 0.4 / (step * (1 + knobs[1] * 3)));
        outputs[0] = 5 * fastSinTurns(carrier + bent(depth) * room * fastSinTurns(shaker));
        carrier += step; if (carrier >= 1) carrier -= 1;
        shaker = (shaker + Math.min(0.49, step * knobs[1])) % 1;
      },
      view(target) { target[0] = depth; return 1; },
    };
  },
  draw(c, w, h, s) {
    const depth = bent(s.view.length ? s.view[0] : s.knobs.depth);
    line(c, w, h, x => 0.8 * fastSinTurns(x * 2 + s.time * 0.2 + depth * fastSinTurns((x * 2 + s.time * 0.2) * s.knobs.ratio)));
  },
};
