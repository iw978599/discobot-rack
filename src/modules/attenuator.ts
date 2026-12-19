import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, trace } from './draw.ts';
import { Trace } from './parts.ts';

export const attenuator: ModuleDef = {
  type: 'attenuator', name: 'Attenuator', job: 'move', width: 170,
  help: 'Makes a movement smaller, turns it upside down, or shifts it up or down.',
  tryThis: 'Try it between an LFO and whatever it is moving too much.',
  knobs: [
    { id: 'amount', label: 'Amount', help: 'How much gets through. Left of centre turns it upside down.', min: -1, max: 1, default: 0.5, step: 0.01 },
    { id: 'offset', label: 'Offset', help: 'Adds a steady voltage. With In empty, that is all that comes out.', min: -5, max: 5, default: 0, step: 0.01, unit: 'V' },
  ],
  inputs: [{ id: 'in', label: 'In', signal: 'move', does: 'Sends a signal into the Attenuator, to be made smaller, turned over or shifted.', help: 'The signal to change.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'The changed signal.' }],
  create: () => {
    const before = new Trace(96, 500), after = new Trace(96, 500);
    return {
      process(inputs, outputs, knobs) {
        outputs[0] = inputs[0] * knobs[0] + knobs[1];
        before.push(inputs[0]); after.push(outputs[0]);
      },
      view: target => after.view(target, before.view(target)),
    };
  },
  draw(c, w, h, s) {
    const half = s.view.length / 2;
    trace(c, w, h, s.view.subarray(0, half), 11, DIM);
    trace(c, w, h, s.view.subarray(half), 11, AMBER);
  },
};
