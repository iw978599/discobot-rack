import type { ModuleDef } from '../engine/types.ts';
import { Listener, noteName } from './describe.ts';
import { AMBER, DIM, WHITE } from './draw.ts';

const NONE = -1000, SOUND = 4;

export const tuner: ModuleDef = {
  type: 'tuner', name: 'Tuner', job: 'connect', width: 200,
  help: 'Tells you which note a sound is, and how far out of tune.',
  tryThis: 'Try it on one oscillator, then tune another until it says the same.',
  knobs: [],
  inputs: [{ id: 'in', label: 'In', signal: 'sound', does: 'Lets the Tuner hear this sound.', help: 'The sound to tune. One steady note at a time.' }],
  outputs: [],
  create: ({ sampleRate }) => {
    const listener = new Listener(sampleRate);
    return {
      process(inputs) { listener.push(inputs[0]); },
      // In semitones above C4.
      view(target) { const [kind, hz] = listener.facts(); target[0] = kind === SOUND ? 12 * Math.log2(hz / 261.6255653) : NONE; return 1; },
    };
  },
  draw(c, w, h, s) {
    const note = s.view[0] ?? NONE, heard = note > NONE / 2, cents = heard ? (note - Math.round(note)) * 100 : 0, true_ = heard && Math.abs(cents) < 4;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = heard ? AMBER : DIM; c.font = "400 38px 'Share Tech Mono', monospace";
    c.fillText(heard ? noteName(Math.round(note) / 12) : '--', w / 2, h * 0.36);
    c.fillStyle = DIM; c.fillRect(20, h * 0.74, w - 40, 3); c.fillRect(w / 2 - 1, h * 0.74 - 9, 2, 21);
    if (heard) { c.fillStyle = true_ ? WHITE : AMBER; c.fillRect(w / 2 + cents / 50 * (w / 2 - 22) - 3, h * 0.74 - 11, 6, 25); }
  },
};
