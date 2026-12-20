import { Svf, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp } from './parts.ts';

// Where the mouth rings for each vowel, in Hz: ah, eh, ee, oh, oo.
const VOWELS = [[800, 1150, 2900], [420, 1750, 2700], [300, 2300, 3000], [450, 800, 2830], [325, 700, 2700]], LOUD = [1, 0.7, 0.35];
const ringOf = (vowel: number, n: number) => { const place = clamp(vowel, 0, 1) * 4, at = Math.min(3, Math.floor(place)); return VOWELS[at][n] * (VOWELS[at + 1][n] / VOWELS[at][n]) ** (place - at); };

export const vowel: ModuleDef = {
  type: 'vowel', name: 'Vowel Filter', job: 'shape', width: 230,
  help: 'Shapes a sound as a mouth does, so that it seems to say ah, eh, ee, oh or oo.',
  tryThis: 'Try a buzzy, low tone in, and a slow LFO on Move.',
  knobs: [
    amount('vowel', 'Vowel', 'From ah, through eh, ee and oh, to oo.', 0.1),
    { id: 'size', label: 'Size', help: 'A small throat to the right, a large one to the left.', min: -1, max: 1, default: 0, step: 0.01 },
    amount('clear', 'Clear', 'How plainly the vowel is said.', 0.6),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound through the mouth of the Vowel Filter.', help: 'The sound to shape. Bright, buzzy ones speak best.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Moves from one vowel to another.', help: 'Moves the Vowel knob for you.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The sound, speaking.' }],
  create: ({ sampleRate }) => {
    const rings = [new Svf(), new Svf(), new Svf()], g = new Float64Array(3);
    let wait = 0, now = 0;
    return {
      process(inputs, outputs, knobs) {
        if (--wait <= 0) { wait = 16; now = clamp(knobs[0] + inputs[1] / 10, 0, 1); for (let n = 0; n < 3; n++) g[n] = svfCoefficient(ringOf(now, n) * 1.5 ** knobs[1], sampleRate); }
        const k = 0.45 * 0.12 ** knobs[2];
        let sum = 0;
        for (let n = 0; n < 3; n++) { rings[n].tick(inputs[0], g[n], k); sum += rings[n].bp * k * LOUD[n]; }
        outputs[0] = clamp(sum * (1.6 + knobs[2] * 2.4), -10, 10);
      },
      view(target) { target[0] = now; return 1; },
    };
  },
  draw(c, w, h, s) {
    const now = s.view.length ? s.view[0] : s.knobs.vowel, at = (hz: number) => Math.log(hz / 150) / Math.log(40), wide = 0.09 - s.knobs.clear * 0.055;
    line(c, w, h, x => -0.75 + [0, 1, 2].reduce((sum, n) => sum + LOUD[n] * 1.5 * Math.exp(-(((x - at(ringOf(now, n) * 1.5 ** s.knobs.size)) / wide) ** 2)), 0));
  },
};
