import { voltsToHz, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, line } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

export const tidalShapes: ModuleDef = {
  type: 'tidal-shapes', name: 'Tidal Shapes', job: 'move', width: 460, credit: GILLET, port: 'tidal',
  help: 'A slope that rises and falls like a tide, with four outputs that follow each other. It can be an envelope, an LFO, or fast enough to be heard.',
  tryThis: 'Try Outputs on Ripple, with each one moving a different filter: they swell one after another.',
  knobs: [
    { id: 'way', label: 'Way', help: 'Once rises and falls at each trigger, Round never stops, and Held waits at the top while the gate is open.', min: 0, max: 2, default: 1, step: 1, options: ['Once', 'Round', 'Held'] },
    { id: 'outputs', label: 'Outputs', help: 'Parts gives the shape, the plain slope and two gates. Spread moves one shape across all four. Ripple gives each a delay, and Ratios a speed of its own.', min: 0, max: 3, default: 2, step: 1, options: ['Parts', 'Spread', 'Ripple', 'Ratios'] },
    { id: 'range', label: 'Range', help: 'Slow is for moving things, by Speed. Heard is a sound, and plays the note at Pitch.', min: 0, max: 1, default: 0, step: 1, options: ['Slow', 'Heard'] },
    { id: 'speed', label: 'Speed', help: 'How many times a second it goes round, when Range is Slow.', min: 0.02, max: 40, default: 0.5, step: 0.01, curve: 'exp', unit: 'Hz' },
    amount('slope', 'Slope', 'From a quick rise and a slow fall to the other way about.', 0.5),
    amount('shape', 'Shape', 'How the rise and fall are curved.', 0.5),
    amount('smooth', 'Smooth', 'Below the middle it is smoothed, and above it is folded.', 0.5),
    amount('shift', 'Shift', 'How far apart the four outputs are.', 0.75),
  ],
  inputs: [
    { id: 'trigger', label: 'Trigger', signal: 'gate', does: 'Starts it again from the beginning.', help: 'Starts the slope. Once and Held need one.' },
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Makes it faster, and plays notes when Range is Heard.', help: 'Twice as fast for each volt.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Shift knob for you.', help: 'Added to the Shift knob.' },
  ],
  outputs: ['One', 'Two', 'Three', 'Four'].map((label, n) => ({ id: label.toLowerCase(), label, signal: 'move' as const, help: `Output ${n + 1} of four. Which is which depends on the Outputs knob.` })),
  create: ({ seed, sampleRate }) => runPort('tidal', seed, {
    takes: [[0, 1]], gives: [1, 1, 1, 1],
    set(s, inputs, knobs, connected) {
      s[0] = knobs[0]; s[1] = knobs[1]; s[2] = knobs[2];
      s[3] = (knobs[2] > 0.5 ? voltsToHz(inputs[1]) : knobs[3] * 2 ** inputs[1]) / sampleRate;
      s[4] = knobs[4]; s[5] = knobs[5]; s[6] = knobs[6]; s[7] = knobs[7] + inputs[2] / 10; s[8] = connected[0];
    },
  }),
  // Four tides, each a little behind the last.
  draw(c, w, h, s) {
    const rise = 0.08 + s.knobs.slope * 0.84, apart = (s.knobs.shift - 0.5) * 0.5;
    const level = s.view.length ? s.view[s.view.length - 1] / 8 : 0;
    for (let n = 3; n >= 0; n--) line(c, w, h, x => { const at = (((x * 2 - n * apart) % 1) + 1) % 1; return (at < rise ? at / rise : (1 - at) / (1 - rise)) * 1.5 - 0.75; }, n ? DIM : AMBER, n ? 1.5 : 2.5);
    c.fillStyle = AMBER; c.fillRect(w - 6, h / 2 - Math.max(0, level) * h * 0.45, 4, Math.max(2, Math.abs(level) * h * 0.45));
  },
};
