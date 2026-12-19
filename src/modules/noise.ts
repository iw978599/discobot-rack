import { Noise } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Trace, amount } from './parts.ts';

export const noise: ModuleDef = {
  type: 'noise', name: 'Noise', job: 'make', width: 150,
  help: 'A steady hiss with no note in it. It is the stuff of wind, waves and drums.',
  tryThis: 'Try it through a filter, with an LFO on Move, for the sea.',
  knobs: [amount('colour', 'Colour', 'Bright hiss at the left, low rumble at the right.', 0)],
  inputs: [],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The hiss.' }],
  create: ({ seed, sampleRate }) => {
    const source = new Noise(seed), seen = new Trace(128, 4);
    let low = 0, last = -1, k = 1, gain = 1;
    return {
      process(_inputs, outputs, knobs) {
        if (knobs[0] !== last) {
          last = knobs[0];
          k = last === 0 ? 1 : 1 - Math.exp(-2 * Math.PI * 14000 * 0.007 ** last / sampleRate);
          gain = Math.min(6, Math.sqrt((2 - k) / k));   // as loud dark as bright
        }
        low += (source.next() * 5 - low) * k;
        outputs[0] = Math.max(-10, Math.min(10, low * gain));
        seen.push(outputs[0]);
      },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view, 8),
};
