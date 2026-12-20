import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, line } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

const NOTES = [1, 2, 4];

export const resonator: ModuleDef = {
  type: 'resonator', name: 'Resonator', job: 'make', width: 406, credit: GILLET, port: 'resonator',
  help: 'Something that rings, like a bell, a string or a glass. Strum it, or send a sound in and hear that sound make it ring.',
  tryThis: 'Try a sequencer into Pitch alone: it strums itself at each new note. Then send Noise, very quietly, into In.',
  knobs: [
    { id: 'kind', label: 'Kind', help: 'What is ringing.', min: 0, max: 5, default: 0, step: 1, options: ['Bells', 'Sitar', 'String', 'FM', 'Chord', 'Hall'] },
    { id: 'octave', label: 'Octave', help: 'Moves the pitch by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    amount('shape', 'Shape', 'What it is made of: from a string, to a bar, to a bell. On Chord it picks the chord. A quarter of the way is the most in tune.', 0.25),
    amount('bright', 'Bright', 'From wood to glass.', 0.5),
    amount('ring', 'Ring', 'How long it goes on ringing.', 0.6),
    amount('place', 'Place', 'Where on it you strike, which changes what you hear most of.', 0.3),
    { id: 'notes', label: 'Notes', help: 'How many notes can ring on over each other.', min: 0, max: 2, default: 1, step: 1, options: NOTES.map(String) },
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Makes it ring with that sound, in place of a strum.', help: 'A sound to make it ring with. Short, noisy ones work best.' },
    { id: 'strum', label: 'Strum', signal: 'gate', does: 'Strums it each time the gate opens.', help: 'With nothing here it strums itself at each new pitch.' },
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Sets the note it rings at.', help: 'The pitch to ring at, from a sequencer or keyboard.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Bright knob for you.', help: 'Added to the Bright knob.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Half of what rings. With this one alone in an Output you hear it on both sides.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'The other half of what rings.' },
  ],
  create: ({ seed }) => runPort('resonator', seed, {
    takes: [[0, 0.1], [1, 1]], gives: [6, 6],
    set(s, inputs, knobs, connected) {
      s[0] = knobs[0]; s[1] = 60 + 12 * (inputs[2] + knobs[1]); s[2] = knobs[2]; s[3] = knobs[3] + inputs[3] / 10; s[4] = knobs[4]; s[5] = knobs[5];
      s[6] = NOTES[Math.round(knobs[6])]; s[7] = connected[0]; s[8] = connected[1]; s[9] = connected[2];
    },
  }),
  // A string between two posts, swinging as far as what is heard.
  draw(c, w, h, s) {
    let far = 0;
    for (const volts of s.view) far = Math.max(far, Math.abs(volts) / 5);
    const bends = 1 + Math.round(s.knobs.shape * 4), swing = 0.25 + Math.min(0.65, far);
    for (const side of [1, -1]) line(c, w, h, x => side * swing * Math.sin(Math.PI * x * bends), side > 0 ? AMBER : DIM);
    c.fillStyle = DIM; c.fillRect(2, h * 0.25, 3, h * 0.5); c.fillRect(w - 5, h * 0.25, 3, h * 0.5);
    c.fillStyle = AMBER; c.fillRect(6 + s.knobs.place * (w - 14), h - 12, 4, 8);
  },
};
