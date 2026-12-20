import { Noise, fastExp2, polyBlep } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { DIM, line } from './draw.ts';
import { amount, clamp } from './parts.ts';

const APART = [0, -0.02, 0.02, -0.063, 0.062, -0.11, 0.107], PLACE = [0.5, 0.35, 0.65, 0.15, 0.85, 0, 1];

export const superSaw: ModuleDef = {
  type: 'super-saw', name: 'Super Saw', job: 'make', width: 230,
  help: 'Seven bright tones at once, a little out of tune with each other, from left to right. The sound of big trance chords.',
  tryThis: 'Try both outputs into Output, with Detune at about a third.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the tone up or down by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    amount('detune', 'Detune', 'How far apart the seven are.', 0.35),
    amount('crowd', 'Crowd', 'How loud the other six are beside the one in the middle.', 0.7),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Super Saw which note to sound.', help: 'Which note to play.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Spreads the seven tones apart and together.', help: 'Moves the Detune knob for you.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: ({ seed, sampleRate }) => {
    const random = new Noise(seed), phases = Float64Array.from({ length: 7 }, () => (random.next() + 1) / 2);
    phases[0] = 0;
    const left = PLACE.map(place => Math.cos(place * Math.PI / 2)), right = PLACE.map(place => Math.sin(place * Math.PI / 2));
    return {
      process(inputs, outputs, knobs) {
        const step = C4_HZ * fastExp2(inputs[0] + Math.round(knobs[0])) / sampleRate, apart = clamp(knobs[1] + inputs[1] / 10, 0, 1) ** 2, crowd = knobs[2] * 0.6;
        let l = 0, r = 0;
        for (let n = 0; n < 7; n++) {
          const each = clamp(step * (1 + APART[n] * apart), 0, 0.45), saw = (1 - 2 * phases[n] + polyBlep(phases[n], each)) * (n ? crowd : 1);
          l += saw * left[n]; r += saw * right[n];
          phases[n] += each; if (phases[n] >= 1) phases[n] -= 1;
        }
        outputs[0] = l * 2.9; outputs[1] = r * 2.9;
      },
    };
  },
  draw(c, w, h, s) {
    const saw = (x: number) => 1 - 2 * (((x % 1) + 1) % 1);
    for (let n = 6; n >= 0; n--) line(c, w, h, x => 0.65 * saw(x * 2.5 * (1 + APART[n] * s.knobs.detune * 2) + s.time * (0.2 + APART[n] * s.knobs.detune)), n ? DIM : undefined, n ? 1.5 : 2.5);
  },
};
