import type { ModuleDef } from '../engine/types.ts';
import { AMBER } from './draw.ts';
import { amount, dryOf, wetOf } from './parts.ts';

// Eight delays that feed each other (a feedback delay network), after two that smear what goes in.
const LENGTHS = [1423, 1753, 2081, 2399, 2767, 3163, 3557, 4001];
const SMEAR = [229, 571];

export const reverb: ModuleDef = {
  type: 'reverb', name: 'Reverb', job: 'space', width: 206,
  help: 'Puts a sound in a room, from a cupboard to a cathedral.',
  tryThis: 'Try a big Size with short notes.',
  knobs: [
    amount('size', 'Size', 'How long the room rings.', 0.6),
    amount('damp', 'Damp', 'How soft the walls are. More makes the ringing darker.', 0.4),
    amount('mix', 'Mix', 'Only the sound itself at the left, only the room at the right.', 0.3),
  ],
  inputs: [{ id: 'in', label: 'In', signal: 'sound', does: "Puts the sound in the Reverb's room.", help: 'The sound to put in the room.' }],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: ({ sampleRate }) => {
    const scale = sampleRate / 48000;
    const lengths = LENGTHS.map(length => Math.round(length * scale)), lines = lengths.map(length => new Float32Array(length));
    const smears = SMEAR.map(length => new Float32Array(Math.round(length * scale)));
    const at = new Int32Array(8), smearAt = new Int32Array(2), low = new Float64Array(8), gains = new Float64Array(8), heard = new Float64Array(8);
    let size = -1, level = 0;
    return {
      process(inputs, outputs, knobs) {
        if (knobs[0] !== size) {
          size = knobs[0];
          const seconds = 0.4 * 25 ** size;
          for (let n = 0; n < 8; n++) gains[n] = 10 ** (-3 * lengths[n] / (seconds * sampleRate));
        }
        let x = inputs[0] * 0.35;
        for (let n = 0; n < 2; n++) {
          const buffer = smears[n], old = buffer[smearAt[n]], fed = x + old * 0.6;
          buffer[smearAt[n]] = fed;
          if (++smearAt[n] === buffer.length) smearAt[n] = 0;
          x = old - fed * 0.6;
        }
        const open = 1 - knobs[1] * 0.85;
        let sum = 0;
        for (let n = 0; n < 8; n++) { low[n] += (lines[n][at[n]] - low[n]) * open; heard[n] = low[n] * gains[n]; sum += heard[n]; }
        sum *= 0.25;
        for (let n = 0; n < 8; n++) {
          const value = x + heard[n] - sum;
          // Tiny leftovers would slow the sums down for nothing.
          lines[n][at[n]] = value < 1e-12 && value > -1e-12 ? 0 : value;
          if (++at[n] === lengths[n]) at[n] = 0;
        }
        const dry = inputs[0] * dryOf(knobs[2]), wet = wetOf(knobs[2]) * 1.4;
        const left = heard[0] - heard[2] + heard[4] - heard[6], right = heard[1] - heard[3] + heard[5] - heard[7];
        level = Math.max(Math.abs(left), level * 0.9998);
        outputs[0] = dry + left * wet; outputs[1] = dry + right * wet;
      },
      view(target) { target[0] = level; return 1; },
    };
  },
  draw(c, w, h, s) {
    const lit = Math.min(1, (s.view[0] ?? 0) / 2);
    c.strokeStyle = AMBER; c.lineWidth = 2;
    for (let n = 1; n <= 6; n++) {
      const size = n / 6 * (0.4 + s.knobs.size * 0.6);
      c.globalAlpha = Math.max(0.12, (1 - n / 7) * (0.3 + lit * 0.7));
      c.strokeRect(w / 2 - size * (w / 2 - 8), h / 2 - size * (h / 2 - 8), size * (w - 16), size * (h - 16));
    }
    c.globalAlpha = 1;
  },
};
