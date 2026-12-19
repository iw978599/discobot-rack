import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Trace } from './parts.ts';

// The engine takes this module's inputs to the speakers, at its Volume knob (RackEngine).
export const output: ModuleDef = {
  type: 'output', name: 'Output', job: 'connect', width: 176,
  help: 'Sends the sound to your speakers. Nothing is heard until it gets here.',
  tryThis: 'The screen shows the sound you are hearing.',
  knobs: [{ id: 'volume', label: 'Volume', help: 'How loud this output is.', min: 0, max: 1, default: 0.8, step: 0.01 }],
  inputs: [
    { id: 'left', label: 'Left', signal: 'sound', does: 'Sends sound to your left speaker, and to both if Right is empty.', help: 'The left speaker. With Right empty, it plays in both.' },
    { id: 'right', label: 'Right', signal: 'sound', does: 'Sends sound to your right speaker.', help: 'The right speaker.' },
  ],
  outputs: [],
  create: () => {
    const seen = new Trace(256, 4);
    return {
      process(inputs, _outputs, knobs, connected) { seen.push((connected[1] ? (inputs[0] + inputs[1]) / 2 : inputs[0]) * knobs[0]); },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view),
};
