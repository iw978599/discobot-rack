import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { lamp } from './draw.ts';
import { Edge } from './parts.ts';

const BY = [2, 3, 4, 8];

export const divider: ModuleDef = {
  type: 'divider', name: 'Divider', job: 'time', width: 290,
  help: 'Counts pulses and lets through every second, third, fourth or eighth one.',
  tryThis: 'Try /3 and /4 on two drums, and wait for them to meet.',
  knobs: [],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Gives the Divider pulses to count.', help: 'The pulses to count.' },
    { id: 'reset', label: 'Reset', signal: 'gate', does: "Starts the Divider's count again.", help: 'A pulse here starts the count again.' },
  ],
  outputs: BY.map(n => ({ id: `by${n}`, label: `/${n}`, signal: 'gate' as const, help: `One pulse for every ${n} that arrive.` })),
  create: () => {
    const clock = new Edge(), reset = new Edge();
    let count = -1;
    return {
      process(inputs, outputs) {
        if (reset.rose(inputs[1])) count = -1;
        if (clock.rose(inputs[0])) count = (count + 1) % 24;
        for (let n = 0; n < 4; n++) outputs[n] = inputs[0] > 1 && count >= 0 && count % BY[n] === 0 ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = count; return 1; },
    };
  },
  draw(c, w, h, s) {
    const count = s.view.length ? s.view[0] : -1;
    BY.forEach((by, row) => { for (let n = 0; n < by; n++) lamp(c, 16 + n * (w - 32) / 7.4, 20 + row * (h - 40) / 3, count >= 0 && count % by === n, n === 0 ? 7 : 5); });
  },
};
