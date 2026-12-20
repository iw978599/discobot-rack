import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot, trace } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

const WAYS = ['Fade', 'Fold', 'Ring', 'Ring 2', 'Bits', 'Compare', 'Vocoder'];

export const blender: ModuleDef = {
  type: 'blender', name: 'Blender', job: 'shape', width: 352, credit: GILLET, port: 'blender',
  help: 'Makes one sound out of two, in seven ways: from a gentle mix, through folding and ringing, to a vocoder that makes one sound speak with the voice of the other.',
  tryThis: 'Try drums into B with Way on Vocoder and Carrier on Saw: the drums become chords of a robot.',
  knobs: [
    { id: 'way', label: 'Way', help: 'How the two are made into one.', min: 0, max: 6, default: 2, step: 1, options: WAYS },
    amount('amount', 'Amount', 'How far it goes. On Fade it is the balance of the two, and on Vocoder it moves the voice up and down.', 0.5),
    { id: 'carrier', label: 'Carrier', help: 'What A is: the sound plugged in, or a wave of its own that Pitch plays.', min: 0, max: 3, default: 0, step: 1, options: ['A', 'Sine', 'Triangle', 'Saw'] },
    { id: 'octave', label: 'Octave', help: 'Moves its own wave by whole octaves.', min: -3, max: 3, default: -1, step: 1 },
    amount('a', 'Level A', 'How loud A goes in. Far up, it is overdriven.', 0.8),
    amount('b', 'Level B', 'How loud B goes in. Far up, it is overdriven.', 0.8),
  ],
  inputs: [
    { id: 'a', label: 'A', signal: 'sound', does: 'Is the first of the two sounds.', help: 'The first sound. With a Carrier of its own, this bends that wave instead.' },
    { id: 'b', label: 'B', signal: 'sound', does: 'Is the second of the two sounds.', help: 'The second sound. On Vocoder it is the one that speaks.' },
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Plays its own wave, when Carrier is one.', help: 'The pitch of its own wave.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Amount knob for you.', help: 'Added to the Amount knob.' },
  ],
  outputs: [
    { id: 'out', label: 'Out', signal: 'sound', help: 'The two made into one.' },
    { id: 'both', label: 'Both', signal: 'sound', help: 'A and B only mixed, or its own wave when Carrier is one.' },
  ],
  create: ({ seed }) => runPort('blender', seed, {
    takes: [[0, 0.1], [1, 0.1]], gives: [8, 8],
    set(s, inputs, knobs) {
      const way = Math.round(knobs[0]);
      s[0] = way === 6 ? 0.85 : way / 8; s[1] = knobs[1] + inputs[3] / 10; s[2] = knobs[2];
      s[3] = 60 + 12 * (inputs[2] + knobs[3]); s[4] = knobs[4] * knobs[4]; s[5] = knobs[5] * knobs[5];
    },
  }),
  draw(c, w, h, s) {
    trace(c, w, h * 0.72, s.view);
    for (let n = 0; n < WAYS.length; n++) dot(c, 20 + n * ((w - 40) / 6), h - 18, n === s.knobs.way ? 6 : 3.5, n === s.knobs.way ? AMBER : DIM);
  },
};
