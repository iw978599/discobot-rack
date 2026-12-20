import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { Stepper, Trace, amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

const PER_BEAT = [1, 2, 4];

export const randomTunes: ModuleDef = {
  type: 'random-tunes', name: 'Random Tunes', job: 'notes', width: 568, credit: GILLET, port: 'tunes',
  help: 'Makes up three tunes and their rhythms by chance, and remembers as much of them as you like. They stay in time, and in a scale.',
  tryThis: 'Try Memory at 0 until you hear something you like, then turn it all the way up: it keeps that and repeats it.',
  knobs: [
    { id: 'way', label: 'Way', help: 'How the gates are dealt out: by tossing a coin, in clusters, as drum patterns, each for itself, as divisions, or in threes.', min: 0, max: 5, default: 0, step: 1, options: ['Coin', 'Clusters', 'Drums', 'Free', 'Divide', 'Threes'] },
    { id: 'speed', label: 'Speed', help: 'How long each step lasts, when nothing is plugged into Clock.', min: 0, max: 2, default: 1, step: 1, options: ['1/4', '1/8', '1/16'] },
    amount('bias', 'Bias', 'Which of the gates is likelier to open.', 0.5),
    amount('jitter', 'Jitter', 'How far from the beat the gates stray.', 0),
    amount('memory', 'Memory', 'How likely it is to repeat itself. At the top it plays the same thing round and round.', 0.5),
    { id: 'length', label: 'Length', help: 'How many steps it remembers.', min: 1, max: 16, default: 8, step: 1 },
    amount('spread', 'Spread', 'From one note over and over, to notes all over the place.', 0.5),
    amount('middle', 'Middle', 'Whether the notes are mostly low or mostly high.', 0.5),
    amount('steps', 'Steps', 'Below the middle it glides. Above it, fewer and fewer notes of the scale are used.', 0.7),
    { id: 'scale', label: 'Scale', help: 'Which notes there are to choose from.', min: 0, max: 4, default: 1, step: 1, options: ['Major', 'Minor', 'Major 5', 'Minor 5', 'All'] },
  ],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Moves it on by one step each time it opens.', help: 'With nothing here it follows the tempo of the rack.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Memory knob for you.', help: 'Added to the Memory knob.' },
  ],
  outputs: [
    ...[1, 2, 3].map(n => ({ id: `gate${n}`, label: `Gate ${n}`, signal: 'gate' as const, help: n === 2 ? 'Opens at every step, for the second tune.' : `Opens for the notes of tune ${n}.` })),
    ...[1, 2, 3].map(n => ({ id: `tune${n}`, label: `Tune ${n}`, signal: 'pitch' as const, help: `The notes of tune ${n}, which change with Gate ${n}.` })),
    { id: 'drift', label: 'Drift', signal: 'move' as const, help: 'A slow wandering, for moving a knob.' },
  ],
  create: ({ seed, transport }) => {
    const stepper = new Stepper(), tunes = [new Trace(48, 1200), new Trace(48, 1200), new Trace(48, 1200)];
    let awake = false;
    const run = runPort('tunes', seed, {
      takes: [[0, 1]], gives: [GATE_VOLTS, GATE_VOLTS, GATE_VOLTS, 1, 1, 1, 1],
      before(inputs, knobs, connected) {
        awake = connected[0] === 1 || transport.playing;
        if (connected[0]) return;
        stepper.tick(transport, PER_BEAT[Math.round(knobs[1])], 0, 0, 0);
        inputs[0] = transport.playing && stepper.phase < 0.5 ? GATE_VOLTS : 0;
      },
      after(outputs) {
        if (!awake) outputs[0] = outputs[1] = outputs[2] = 0;
        for (let n = 0; n < 3; n++) tunes[n].push(outputs[3 + n]);
      },
      set(s, inputs, knobs) {
        s[0] = knobs[0]; s[1] = knobs[2]; s[2] = knobs[3]; s[3] = knobs[4] + inputs[1] / 10; s[4] = knobs[5];
        s[5] = knobs[6]; s[6] = knobs[7]; s[7] = knobs[8]; s[8] = 0; s[9] = knobs[9];
      },
    });
    return { process: run.process, view: target => tunes[2].view(target, tunes[1].view(target, tunes[0].view(target))) };
  },
  // The three tunes as they go by, highest at the top.
  draw(c, w, h, s) {
    const each = s.view.length / 3 || 24;
    for (let tune = 2; tune >= 0; tune--) for (let n = 0; n < each; n++) {
      const volts = s.view.length ? s.view[tune * each + n] : Math.sin(n * (1.3 + tune)) * 0.8 + tune - 1;
      c.globalAlpha = 0.25 + 0.75 * n / each;
      dot(c, 10 + n * (w - 20) / (each - 1), h / 2 - Math.max(-1, Math.min(1, volts / 2.5)) * (h / 2 - 12), tune ? 2.5 : 4, tune === 2 ? DIM : AMBER);
    }
    c.globalAlpha = 1;
  },
};
