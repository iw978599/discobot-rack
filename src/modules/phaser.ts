import { fastSinTurns, fastTan } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp, dryOf, wetOf } from './parts.ts';

const STAGES = 6;

export const phaser: ModuleDef = {
  type: 'phaser', name: 'Phaser', job: 'space', width: 260,
  help: 'Sweeps soft notches up and down through a sound, like something turning slowly past you.',
  tryThis: 'Try it on chords or noise, with Rate low.',
  knobs: [
    amount('rate', 'Rate', 'How fast it sweeps.', 0.3),
    amount('depth', 'Depth', 'How far it sweeps.', 0.7),
    amount('edge', 'Edge', 'Sharpens the notches.', 0.4),
    amount('mix', 'Mix', 'The notches are deepest in the middle.', 0.5),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Phaser, to be swept.', help: 'The sound to sweep.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Moves the sweep by hand.', help: 'Moves the sweep as well as its own movement.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: ({ sampleRate }) => {
    const held = [new Float64Array(STAGES), new Float64Array(STAGES)], back = new Float64Array(2), bend = new Float64Array(2);
    let phase = 0, wait = 0;
    return {
      process(inputs, outputs, knobs) {
        phase += 0.05 * 100 ** knobs[0] / sampleRate; if (phase >= 1) phase -= 1;
        if (--wait <= 0) {
          wait = 8;
          for (let side = 0; side < 2; side++) {
            const t = fastTan(Math.PI * clamp(700 * 2 ** (fastSinTurns(phase + side * 0.25) * knobs[1] * 2 + inputs[1] / 5 * 2), 40, 12000) / sampleRate);
            bend[side] = (t - 1) / (t + 1);
          }
        }
        for (let side = 0; side < 2; side++) {
          const a = bend[side], z = held[side];
          let x = inputs[0] + back[side] * knobs[2] * 0.75;
          for (let n = 0; n < STAGES; n++) { const y = a * x + z[n]; z[n] = x - a * y; x = y; }
          back[side] = clamp(x, -20, 20);
          outputs[side] = clamp(inputs[0] * dryOf(knobs[3]) * 0.7 + x * wetOf(knobs[3]) * 0.7, -12, 12);
        }
      },
      view(target) { target[0] = phase; return 1; },
    };
  },
  draw(c, w, h, s) {
    const at = 0.5 + 0.28 * Math.sin((s.view[0] ?? 0) * 6.28) * s.knobs.depth, wide = 0.05 - s.knobs.edge * 0.025;
    line(c, w, h, x => 0.6 - 1.2 * [-0.2, 0, 0.17].reduce((most, off) => Math.max(most, Math.exp(-(((x - at - off) / wide) ** 2))), 0));
  },
};
