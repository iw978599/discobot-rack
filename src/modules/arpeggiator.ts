import { Noise } from '../engine/dsp.ts';
import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { Edge, Stepper } from './parts.ts';

const CHORDS: Array<[string, number[]]> = [['Major', [0, 4, 7]], ['Minor', [0, 3, 7]], ['Sus 4', [0, 5, 7]], ['Seventh', [0, 4, 7, 10]], ['Fifths', [0, 7]], ['Octaves', [0]]];
const PATTERNS = ['Up', 'Down', 'Both', 'Random'];
// Which note of `many` the nth to be played is.
function place(pattern: number, n: number, many: number): number {
  if (pattern === 1) return many - 1 - n % many;
  if (pattern === 2 && many > 1) { const round = n % (many * 2 - 2); return round < many ? round : many * 2 - 2 - round; }
  return n % many;
}

export const arpeggiator: ModuleDef = {
  type: 'arpeggiator', name: 'Arpeggiator', job: 'notes', width: 290,
  help: 'Takes one note and plays a whole chord from it, one note after another, for as long as it is held.',
  tryThis: 'Try it after a slow sequencer, or after a Keyboard, with two octaves.',
  knobs: [
    { id: 'chord', label: 'Chord', help: 'Which chord to build on the note.', min: 0, max: 5, default: 1, step: 1, options: CHORDS.map(([name]) => name) },
    { id: 'pattern', label: 'Pattern', help: 'Which way it goes through the notes.', min: 0, max: 3, default: 0, step: 1, options: PATTERNS },
    { id: 'octaves', label: 'Octaves', help: 'How many octaves it climbs before it starts again.', min: 1, max: 4, default: 2, step: 1 },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Arpeggiator which chord to play.', help: 'The bottom note of the chord.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Has the Arpeggiator play for as long as it is open.', help: 'It plays while this is open, and starts the chord again each time it opens.' },
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Plays the next note with each pulse.', help: 'Plays a note on each pulse. Empty, it plays sixteenths at the tempo.' },
  ],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The notes of the chord, one at a time.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Opens for each of them.' },
  ],
  create: ({ seed, transport }) => {
    const random = new Noise(seed), stepper = new Stepper(), gate = new Edge();
    let n = 0, volts = 0, sounding = false, at = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        stepper.tick(transport, 4, inputs[2], connected[2], 0);
        const began = gate.rose(inputs[1]), open = inputs[1] > 1;
        if (began) n = 0;
        if (stepper.fresh) sounding = false;
        // A cable makes the gate a moment late for its own step, so one that has only just begun will do.
        if (open && stepper.step >= 0 && (stepper.fresh || (began && stepper.phase < 0.3))) {
          const chord = CHORDS[Math.round(knobs[0])][1], many = chord.length * Math.round(knobs[2]), pattern = Math.round(knobs[1]);
          at = pattern === 3 ? Math.floor((random.next() + 1) / 2 * (many - 0.001)) : place(pattern, n, many);
          volts = inputs[0] + (chord[at % chord.length] + 12 * Math.floor(at / chord.length)) / 12;
          n++; sounding = true;
        }
        outputs[0] = volts; outputs[1] = sounding && open && stepper.phase < 0.5 ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = sounding ? at : -1; return 1; },
    };
  },
  draw(c, w, h, s) {
    const chord = CHORDS[Math.round(s.knobs.chord)][1], many = chord.length * s.knobs.octaves, now = s.view.length ? s.view[0] : -1;
    for (let n = 0; n < many; n++) {
      const high = (chord[n % chord.length] + 12 * Math.floor(n / chord.length)) / (12 * s.knobs.octaves);
      dot(c, 18 + n * (w - 36) / Math.max(1, many - 1), h - 18 - high * (h - 36), n === now ? 9 : 5, n === now ? AMBER : DIM);
    }
  },
};
