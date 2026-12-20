import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { Edge } from './parts.ts';

const FOUR = [1, 2, 3, 4];
const whole = (id: string, label: string, help: string, min: number, value: number) => ({ id, label, help, min, max: 4, default: value, step: 1 });

export const switcher: ModuleDef = {
  type: 'switch', name: 'Switch', job: 'connect', width: 330,
  help: 'Lets one of four signals through at a time, and changes to the next on a pulse.',
  tryThis: 'Try two sequencers in 1 and 2 and a slow clock in Step, for a tune with two halves.',
  knobs: [whole('at', 'At', 'Which one it starts from. Turn it to change by hand.', 1, 1), whole('steps', 'Steps', 'How many of the four it goes through.', 2, 2)],
  inputs: [
    ...FOUR.map(n => ({ id: `in${n}`, label: `In ${n}`, signal: 'move' as const, does: `Gives the Switch its signal number ${n}.`, help: `Signal ${n}. Sound, notes or movement, anything will do.` })),
    { id: 'step', label: 'Step', signal: 'gate', does: 'Changes to the next signal with each pulse.', help: 'Changes to the next signal on each pulse.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'Whichever signal is let through.' }],
  create: () => {
    const edge = new Edge();
    let count = 0, at = 0;
    return {
      process(inputs, outputs, knobs) {
        const steps = Math.round(knobs[1]);
        if (edge.rose(inputs[4])) count = (count + 1) % steps;
        at = (Math.round(knobs[0]) - 1 + count) % Math.max(steps, count === 0 ? Math.round(knobs[0]) : steps);
        outputs[0] = inputs[at];
      },
      view(target) { target[0] = at; return 1; },
    };
  },
  draw(c, w, h, s) {
    const at = s.view.length ? s.view[0] : s.knobs.at - 1, y = (n: number) => 20 + n * (h - 40) / 3;
    for (let n = 0; n < 4; n++) dot(c, 30, y(n), n === at ? 8 : 5, n === at ? AMBER : DIM);
    c.strokeStyle = AMBER; c.lineWidth = 3; c.beginPath(); c.moveTo(38, y(at)); c.lineTo(w - 60, h / 2); c.lineTo(w - 20, h / 2); c.stroke();
  },
};
