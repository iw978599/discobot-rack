import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Trace } from './parts.ts';

export const amplifier: ModuleDef = {
  type: 'amplifier', name: 'Amplifier', job: 'shape', width: 180,
  help: 'Turns sound up and down. With an envelope it makes separate notes out of a steady tone.',
  tryThis: 'Try unplugging Move and hear what changes.',
  knobs: [{ id: 'level', label: 'Level', help: 'How loud the sound is at its loudest.', min: 0, max: 1, default: 0.8, step: 0.01 }],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', help: 'The sound to turn up and down.' },
    { id: 'move', label: 'Move', signal: 'move', help: 'Moves the level for you: silent at 0 volts, full at 10. Plug in an envelope.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The sound at its new level.' }],
  create: () => {
    const seen = new Trace(128, 48);
    return {
      process(inputs, outputs, knobs, connected) {
        outputs[0] = inputs[0] * knobs[0] * (connected[1] ? Math.max(0, inputs[1]) / 10 : 1);
        seen.push(outputs[0]);
      },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view),
};
