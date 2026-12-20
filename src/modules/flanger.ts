import { fastSinTurns } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { DelayLine, amount, clamp, dryOf, wetOf } from './parts.ts';

export const flanger: ModuleDef = {
  type: 'flanger', name: 'Flanger', job: 'space', width: 260,
  help: 'Adds a copy a few thousandths of a second behind, always moving. At its strongest it is a jet going over.',
  tryThis: 'Try it on a hat or on noise, with Edge up.',
  knobs: [
    amount('rate', 'Rate', 'How fast the copy moves back and forth.', 0.25),
    amount('depth', 'Depth', 'How far it moves.', 0.7),
    amount('edge', 'Edge', 'Feeds the sound back on itself, for a sharper, hollower ring.', 0.5),
    amount('mix', 'Mix', 'It is strongest in the middle.', 0.5),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Flanger, to be swept.', help: 'The sound to sweep.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Moves the sweep by hand.', help: 'Moves the copy as well as its own movement.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: ({ sampleRate }) => {
    const ms = sampleRate / 1000, lines = [new DelayLine(16 * ms), new DelayLine(16 * ms)];
    let phase = 0;
    return {
      process(inputs, outputs, knobs) {
        phase += 0.05 * 100 ** knobs[0] / sampleRate; if (phase >= 1) phase -= 1;
        for (let side = 0; side < 2; side++) {
          const back = clamp(3.6 + 3.2 * knobs[1] * fastSinTurns(phase + side * 0.25) + inputs[1] * 0.6, 0.15, 14) * ms, wet = lines[side].read(Math.max(2, back));
          lines[side].write(clamp(inputs[0] + wet * knobs[2] * 0.85, -20, 20));
          outputs[side] = clamp(inputs[0] * dryOf(knobs[3]) * 0.7 + wet * wetOf(knobs[3]) * 0.7, -12, 12);
        }
      },
      view(target) { target[0] = phase; return 1; },
    };
  },
  draw(c, w, h, s) {
    const back = 3.6 + 3.2 * s.knobs.depth * Math.sin((s.view[0] ?? 0) * 6.28), sharp = 1 + s.knobs.edge * 5;
    line(c, w, h, x => 1.5 * Math.abs(Math.cos(x * back * 3.4)) ** (1 / sharp) - 0.85);
  },
};
