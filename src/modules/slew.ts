import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, trace } from './draw.ts';
import { Trace } from './parts.ts';

const time = (id: string, label: string, help: string) => ({ id, label, help, min: 1, max: 10000, default: 60, step: 1, curve: 'exp' as const, unit: 'ms' });

export const slew: ModuleDef = {
  type: 'slew', name: 'Slew', job: 'move', width: 170,
  help: 'Makes a voltage take its time. Jumps become slides.',
  tryThis: 'Try it between a sequencer and an oscillator, so that the notes slide.',
  knobs: [time('up', 'Up', 'How long it takes to climb 5 volts.'), time('down', 'Down', 'How long it takes to fall 5 volts.')],
  inputs: [{ id: 'in', label: 'In', signal: 'move', does: 'Gives the Slew a voltage to follow slowly.', help: 'The voltage to slow down.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'The same voltage, taking its time.' }],
  create: ({ sampleRate }) => {
    const before = new Trace(96, 300), after = new Trace(96, 300);
    let now = 0, begun = false;
    return {
      process(inputs, outputs, knobs) {
        const far = inputs[0] - now, most = 5000 / sampleRate / (far > 0 ? knobs[0] : knobs[1]);
        now = !begun || Math.abs(far) <= most ? inputs[0] : now + Math.sign(far) * most;
        begun = true;
        outputs[0] = now;
        before.push(inputs[0]); after.push(now);
      },
      view: target => after.view(target, before.view(target)),
    };
  },
  draw(c, w, h, s) { const half = s.view.length / 2; trace(c, w, h, s.view.subarray(0, half), 11, DIM); trace(c, w, h, s.view.subarray(half), 11, AMBER); },
};
