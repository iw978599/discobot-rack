import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Trace } from './parts.ts';

export const amplifier: ModuleDef = {
  type: 'amplifier', name: 'Amplifier', job: 'shape', width: 180,
  help: 'Turns sound up and down. With an envelope it makes separate notes out of a steady tone.',
  tryThis: 'Try unplugging Move and hear what changes.',
  knobs: [{ id: 'level', label: 'Level', help: 'How loud the sound is at its loudest.', min: 0, max: 1, default: 0.8, step: 0.01 }],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Amplifier, to be turned up and down.', help: 'The sound to turn up and down.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Amplifier up and down, which shapes each note.', help: 'Moves the level for you: silent at 0 volts, full at 10. Plug in an envelope.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The sound at its new level.' }],
  create: ({ sampleRate }) => {
    const seen = new Trace(128, 48), step = 1 / (0.005 * sampleRate);
    // How far Move has hold of the level, and what it last was. Plugging and unplugging it slides
    // between that and wide open, which would click as a jump.
    let hold = -1, move = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        if (connected[1]) move = Math.max(0, inputs[1]) / 10;
        hold = hold < 0 ? connected[1] : connected[1] ? Math.min(1, hold + step) : Math.max(0, hold - step);
        outputs[0] = inputs[0] * knobs[0] * (move * hold + 1 - hold);
        seen.push(outputs[0]);
      },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view),
};
