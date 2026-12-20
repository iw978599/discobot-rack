import { GATE_VOLTS, isHigh, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, lamp } from './draw.ts';

const NAMES = ['And', 'Or', 'Either', 'Not A'];

export const logic: ModuleDef = {
  type: 'logic', name: 'Logic', job: 'time', width: 290,
  help: 'Puts two gates together, and opens when both, any, or only one of them is open.',
  tryThis: 'Try two Euclids in A and B. Each output is a new rhythm made of the two.',
  knobs: [],
  inputs: [
    { id: 'a', label: 'A', signal: 'gate', does: 'Gives Logic the first of its two gates.', help: 'The first gate.' },
    { id: 'b', label: 'B', signal: 'gate', does: 'Gives Logic the second of its two gates.', help: 'The second gate.' },
  ],
  outputs: [
    { id: 'and', label: 'And', signal: 'gate', help: 'Open while both are.' },
    { id: 'or', label: 'Or', signal: 'gate', help: 'Open while any is.' },
    { id: 'xor', label: 'Either', signal: 'gate', help: 'Open while only one is, and not both.' },
    { id: 'not', label: 'Not A', signal: 'gate', help: 'Open whenever A is shut.' },
  ],
  create: () => {
    const now = new Float64Array(6);
    return {
      process(inputs, outputs) {
        const a = isHigh(inputs[0]), b = isHigh(inputs[1]);
        now[0] = a ? 1 : 0; now[1] = b ? 1 : 0; now[2] = a && b ? 1 : 0; now[3] = a || b ? 1 : 0; now[4] = a !== b ? 1 : 0; now[5] = a ? 0 : 1;
        for (let n = 0; n < 4; n++) outputs[n] = now[n + 2] * GATE_VOLTS;
      },
      view(target) { target.set(now); return 6; },
    };
  },
  draw(c, w, h, s) {
    lamp(c, 26, h * 0.34, (s.view[0] ?? 0) > 0, 11); lamp(c, 26, h * 0.66, (s.view[1] ?? 0) > 0, 11);
    c.font = "600 15px 'Barlow Condensed', sans-serif"; c.textAlign = 'left'; c.textBaseline = 'middle';
    NAMES.forEach((name, n) => { const on = (s.view[n + 2] ?? 0) > 0, x = w * (n % 2 ? 0.64 : 0.32), y = h * (n < 2 ? 0.34 : 0.66); lamp(c, x, y, on, 8); c.fillStyle = on ? AMBER : DIM; c.fillText(name.toUpperCase(), x + 15, y); });
  },
};
