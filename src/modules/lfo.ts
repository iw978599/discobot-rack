import { lfoShape } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { WHITE, dot, line } from './draw.ts';
import { Edge } from './parts.ts';

const SHAPES = ['sine', 'triangle', 'sawtooth', 'square'];

export const lfo: ModuleDef = {
  type: 'lfo', name: 'LFO', job: 'move', width: 176,
  help: 'A slow, repeating wave you cannot hear. It moves other knobs for you.',
  tryThis: 'Try it on a filter for a wobble.',
  knobs: [
    { id: 'rate', label: 'Rate', help: 'How many times it goes round in a second.', min: 0.02, max: 30, default: 2, step: 0.01, curve: 'exp', unit: 'Hz' },
    { id: 'shape', label: 'Shape', help: 'The shape of the movement: smooth, straight, a ramp, or a jump.', min: 0, max: 3, default: 0, step: 1, options: ['Sine', 'Triangle', 'Saw', 'Square'] },
  ],
  inputs: [{ id: 'reset', label: 'Reset', signal: 'gate', does: "Starts the LFO's wave again from the beginning.", help: 'A pulse here starts the wave again from the beginning.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'The wave, from -5 to 5 volts. Plug it into a Move input.' }],
  create: ({ sampleRate }) => {
    const reset = new Edge();
    let phase = 0;
    return {
      process(inputs, outputs, knobs) {
        if (reset.rose(inputs[0])) phase = 0;
        outputs[0] = 5 * lfoShape(SHAPES[Math.round(knobs[1])], phase);
        phase += knobs[0] / sampleRate;
        if (phase >= 1) phase -= 1;
      },
      view(target) { target[0] = phase; return 1; },
    };
  },
  draw(c, w, h, s) {
    const shape = SHAPES[Math.round(s.knobs.shape)], now = s.view[0] ?? 0;
    line(c, w, h, x => 0.85 * lfoShape(shape, x));
    dot(c, now * w, h / 2 - 0.85 * lfoShape(shape, now) * (h / 2 - 6), 6, WHITE);
  },
};
