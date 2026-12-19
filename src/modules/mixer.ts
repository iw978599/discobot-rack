import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { amount } from './parts.ts';

const FOUR = [1, 2, 3, 4];

export const mixer: ModuleDef = {
  type: 'mixer', name: 'Mixer', job: 'shape', width: 260,
  help: 'Adds up to four signals together, each at its own level.',
  tryThis: 'Try two oscillators, one tuned an octave below the other.',
  knobs: FOUR.map(n => amount(`level${n}`, `Level ${n}`, `How much of input ${n} goes into the mix.`, 0.8)),
  inputs: FOUR.map(n => ({ id: `in${n}`, label: `In ${n}`, signal: 'sound' as const, does: 'Adds this signal to the mix.', help: `Signal ${n}. Anything can be mixed, not only sound.` })),
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'All four together.' }],
  create: () => {
    const meters = new Float64Array(4);
    return {
      process(inputs, outputs, knobs) {
        let sum = 0;
        for (let n = 0; n < 4; n++) {
          const part = inputs[n] * knobs[n];
          sum += part;
          meters[n] = Math.max(Math.abs(part), meters[n] * 0.9997);
        }
        outputs[0] = Math.max(-12, Math.min(12, sum));
      },
      view(target) { target.set(meters); return 4; },
    };
  },
  draw(c, w, h, s) {
    const each = (w - 20) / 4, tall = (h - 24) / 10;
    FOUR.forEach((n, index) => {
      const x = 10 + index * each, lit = Math.min(10, Math.round((s.view[index] ?? 0) * 2)), set = Math.round(s.knobs[`level${n}`] * 10);
      for (let row = 0; row < 10; row++) {
        c.fillStyle = row < lit ? AMBER : DIM; c.globalAlpha = row < lit || row < set ? 1 : 0.35;
        c.fillRect(x, h - 18 - row * tall, each - 8, tall - 3);
      }
    });
    c.globalAlpha = 1;
  },
};
