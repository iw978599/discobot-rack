import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot, trace } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

export const VOICES = ['Filter', 'Phase', 'FM 1', 'FM 2', 'FM 3', 'Terrain', 'Strings', 'Chip', 'Twin', 'Fold', 'Two ops', 'Formant', 'Organ', 'Table', 'Chord', 'Speech', 'Swarm', 'Noise', 'Dust', 'Pluck', 'Bar', 'Kick', 'Snare', 'Hat'];

export const manyVoices: ModuleDef = {
  type: 'many-voices', name: 'Many Voices', job: 'make', width: 352, credit: GILLET, port: 'voices',
  help: 'Twenty-four instruments in one: waves, chords, speech, plucked strings, drums and more. The same three knobs shape whichever one is chosen.',
  tryThis: 'Try turning Voice slowly while a sequencer plays it, and then Timbre on each one you like.',
  knobs: [
    { id: 'voice', label: 'Voice', help: 'Which of the twenty-four instruments it is.', min: 0, max: 23, default: 8, step: 1, options: VOICES },
    { id: 'octave', label: 'Octave', help: 'Moves the pitch by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    amount('harmonics', 'Harmonics', 'The character of the sound: the chord, the vowel or the interval, depending on the voice.', 0.5),
    amount('timbre', 'Timbre', 'Usually from dull to bright.', 0.5),
    amount('morph', 'Morph', 'Changes the shape of the sound in a way of its own for each voice.', 0.5),
    amount('decay', 'Decay', 'How long a note lasts when Trigger is plugged in.', 0.5),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Sets the note that the voice plays.', help: 'The pitch to play, from a sequencer or keyboard.' },
    { id: 'trigger', label: 'Trigger', signal: 'gate', does: 'Starts a note, which then dies away by itself.', help: 'With nothing here the voice sounds all the time. With a gate it plays notes that die away.' },
    { id: 'timbre', label: 'Timbre', signal: 'move', does: 'Turns the Timbre knob for you.', help: 'Added to the Timbre knob.' },
    { id: 'morph', label: 'Morph', signal: 'move', does: 'Turns the Morph knob for you.', help: 'Added to the Morph knob.' },
  ],
  outputs: [
    { id: 'out', label: 'Out', signal: 'sound', help: 'The voice.' },
    { id: 'other', label: 'Other', signal: 'sound', help: 'A second side of the same voice, such as another octave or only its noise.' },
  ],
  create: ({ seed }) => runPort('voices', seed, {
    takes: [[1, 1]], gives: [6, 6],
    set(s, inputs, knobs, connected) {
      s[0] = knobs[0]; s[1] = 60 + 12 * (inputs[0] + knobs[1]); s[2] = knobs[2];
      s[3] = knobs[3] + inputs[2] / 10; s[4] = knobs[4] + inputs[3] / 10; s[5] = knobs[5]; s[6] = 0.5; s[7] = connected[1];
    },
  }),
  draw(c, w, h, s) {
    trace(c, w, h * 0.68, s.view);
    for (let n = 0; n < VOICES.length; n++) dot(c, 14 + (n % 12) * ((w - 28) / 11), h - 28 + (n >= 12 ? 14 : 0), n === s.knobs.voice ? 5 : 3, n === s.knobs.voice ? AMBER : DIM);
  },
};
