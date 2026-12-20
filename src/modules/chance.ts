import { Noise } from '../engine/dsp.ts';
import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { Edge, amount, clamp } from './parts.ts';

export const chance: ModuleDef = {
  type: 'chance', name: 'Chance', job: 'time', width: 210,
  help: 'Tosses a coin for each pulse. Some go one way, and the rest go the other.',
  tryThis: 'Try it before a snare, with Chance high, so that now and then a hit is missed.',
  knobs: [amount('chance', 'Chance', 'How likely a pulse is to come out of Yes.', 0.5)],
  inputs: [
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Gives Chance pulses to let through or turn away.', help: 'The pulses to toss for.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Makes Yes more likely and less likely.', help: 'Moves the Chance knob for you.' },
  ],
  outputs: [
    { id: 'yes', label: 'Yes', signal: 'gate', help: 'The pulses that won.' },
    { id: 'no', label: 'No', signal: 'gate', help: 'The pulses that lost.' },
  ],
  create: ({ seed }) => {
    const random = new Noise(seed), edge = new Edge();
    let won = false;
    return {
      process(inputs, outputs, knobs) {
        if (edge.rose(inputs[0])) won = (random.next() + 1) / 2 < clamp(knobs[0] + inputs[1] / 10, 0, 1);
        const open = inputs[0] > 1;
        outputs[0] = open && won ? GATE_VOLTS : 0; outputs[1] = open && !won ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = edge['high' as never] ? (won ? 1 : -1) : 0; return 1; },
    };
  },
  draw(c, w, h, s) {
    const now = s.view[0] ?? 0, y = h / 2;
    c.strokeStyle = DIM; c.lineWidth = 3; c.beginPath(); c.moveTo(12, y); c.lineTo(w * 0.42, y); c.lineTo(w - 34, h * 0.26); c.moveTo(w * 0.42, y); c.lineTo(w - 34, h * 0.74); c.stroke();
    dot(c, w * 0.42, y, 6 + s.knobs.chance * 8, now ? AMBER : DIM);
    dot(c, w - 24, h * 0.26, now > 0 ? 13 : 8, now > 0 ? AMBER : DIM); dot(c, w - 24, h * 0.74, now < 0 ? 13 : 8, now < 0 ? AMBER : DIM);
  },
};
