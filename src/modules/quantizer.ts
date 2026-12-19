import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, GREY } from './draw.ts';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES: Array<[string, number[]]> = [
  ['Major', [0, 2, 4, 5, 7, 9, 11]], ['Minor', [0, 2, 3, 5, 7, 8, 10]], ['Minor 5', [0, 3, 5, 7, 10]],
  ['Major 5', [0, 2, 4, 7, 9]], ['Blues', [0, 3, 5, 6, 7, 10]], ['All', NOTES.map((_, index) => index)],
];

// The nearest note of a scale to `wanted`, in semitones above the root.
function nearest(wanted: number, steps: number[]): number {
  const octave = Math.floor(wanted / 12) * 12;
  let best = octave + 12 + steps[0];
  for (let n = 0; n < steps.length; n++) if (Math.abs(wanted - octave - steps[n]) <= Math.abs(wanted - best)) best = octave + steps[n];
  return best;
}

export const quantizer: ModuleDef = {
  type: 'quantizer', name: 'Quantizer', job: 'notes', width: 206,
  help: 'Moves any voltage to the nearest note of a scale, so even random signals play in key.',
  tryThis: 'Try random notes from Sample and hold, through this, into an oscillator.',
  knobs: [
    { id: 'root', label: 'Root', help: 'The note the scale starts on.', min: 0, max: 11, default: 0, step: 1, options: NOTES },
    { id: 'scale', label: 'Scale', help: 'Which notes are allowed. The two with a 5 use five notes that always sound good together.', min: 0, max: 5, default: 2, step: 1, options: SCALES.map(([name]) => name) },
  ],
  inputs: [{ id: 'in', label: 'In', signal: 'pitch', does: 'Gives the Quantizer a voltage to move to the nearest note.', help: 'Any voltage: a sequence, an LFO, something random.' }],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The nearest note. Plug it into an oscillator.' },
    { id: 'changed', label: 'Changed', signal: 'gate', help: 'A short pulse each time the note changes.' },
  ],
  create: ({ sampleRate }) => {
    let note = NaN, pulse = 0, root = -1, scale = -1, last = NaN;
    return {
      process(inputs, outputs, knobs) {
        const moved = knobs[0] !== root || knobs[1] !== scale;
        if (moved || inputs[0] !== last) {
          last = inputs[0]; root = knobs[0]; scale = knobs[1];
          const wanted = last * 12 - root, best = nearest(wanted, SCALES[Math.round(scale)][1]);
          // The note it has is given up only for one that is plainly nearer, so it does not flutter.
          if (best !== note && (moved || Math.abs(wanted - note) > Math.abs(wanted - best) + 0.1)) { note = best; pulse = Math.round(sampleRate * 0.005); }
        }
        outputs[0] = (note + root) / 12;
        outputs[1] = pulse > 0 ? GATE_VOLTS : 0;
        if (pulse > 0) pulse--;
      },
      view(target) { target[0] = ((note + root) % 12 + 12) % 12; return 1; },
    };
  },
  draw(c, w, h, s) {
    const steps = SCALES[Math.round(s.knobs.scale)][1], now = s.view.length ? Math.round(s.view[0]) : -1, wide = (w - 16) / 7;
    const colour = (note: number) => (note === now ? AMBER : steps.includes((note - s.knobs.root + 12) % 12) ? DIM : GREY);
    [0, 2, 4, 5, 7, 9, 11].forEach((note, index) => { c.fillStyle = colour(note); c.fillRect(8 + index * wide, 16, wide - 3, h - 32); });
    [1, 3, 6, 8, 10].forEach((note, index) => {
      const x = 8 + [1, 2, 4, 5, 6][index] * wide - wide * 0.32;
      c.fillStyle = '#0a0b0a'; c.fillRect(x - 3, 13, wide * 0.6 + 3, (h - 32) * 0.6 + 6);
      c.fillStyle = colour(note); c.fillRect(x, 16, wide * 0.6 - 3, (h - 32) * 0.6);
    });
  },
};
