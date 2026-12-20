import { Svf, fastExp2, fastTanh, svfCoefficient } from '../engine/dsp.ts';
import type { DrawState, ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { curve, disc, under } from './faces.ts';
import { amount, clamp } from './parts.ts';

const WIDE = 246;
const ridge = (base: number, high: number, start: number) => (x: number) => base - high * (0.5 + 0.28 * Math.sin(x / 31 + start) + 0.16 * Math.sin(x / 13 + start * 2.3) + 0.06 * Math.sin(x / 5 + start));
const art = disc(196, 66, 19, '#f3d9a0')
  + ([['#1d6b70', 172, 66, 0.4], ['#16575d', 198, 60, 2.1], ['#10444a', 224, 56, 4], ['#0b3136', 250, 48, 5.6]] as const).map(([colour, base, high, start]) => under(curve(ridge(base, high, start), 0, WIDE), WIDE, colour)).join('');

// What is let through, from the lowest sounds at the left to the highest, between -1 and 1.
function response(s: DrawState): (x: number) => number {
  const at = (hz: number) => Math.log(hz / 20) / Math.log(1000), middle = at(s.view.length ? s.view[0] : s.knobs.cutoff);
  return x => 0.2 + Math.exp(-(((x - middle) / 0.06) ** 2)) * s.knobs.peak * 0.7 - Math.max(0, x - middle) ** 1.3 * 5.2;
}

export const filter: ModuleDef = {
  type: 'filter', name: 'Filter', job: 'shape', width: WIDE,
  help: 'Takes away the bright part of a sound. Lower Cutoff is darker. Its other outputs keep what the first takes away.',
  tryThis: 'Try turning Cutoff slowly while it plays, and then do it again from the High output.',
  knobs: [
    { id: 'cutoff', label: 'Cutoff', help: 'Where the sound is divided. At Low, everything above this pitch is taken away.', min: 20, max: 18000, default: 600, step: 1, curve: 'exp', unit: 'Hz' },
    { id: 'peak', label: 'Peak', help: 'Makes the sound right at the cutoff louder, so it whistles as it moves.', min: 0, max: 1, default: 0.3, step: 0.01 },
    { id: 'amount', label: 'Amount', help: 'How far the Move input pushes the cutoff. Left of centre pushes it down.', min: -1, max: 1, default: 0.5, step: 0.01 },
    amount('drive', 'Drive', 'Pushes the sound in harder, until it is warm and then rough.', 0),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Filter, to have its bright part taken away.', help: 'The sound to filter.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Opens and closes the Filter, which makes the sound brighter and darker.', help: 'Moves the cutoff for you, by as much as Amount says. Try an envelope or an LFO.' },
    { id: 'wobble', label: 'Wobble', signal: 'move', does: 'Moves the cutoff as well, on top of whatever Move is doing.', help: 'A second way to move the cutoff, so that an envelope and an LFO can both have a go.' },
    { id: 'peak', label: 'Peak', signal: 'move', does: 'Makes the Filter whistle more or less.', help: 'Moves the Peak knob for you.' },
    { id: 'level', label: 'Level', signal: 'move', does: 'Fades all of it in and out, with no Amplifier needed.', help: 'How loud it all comes out. With nothing here it is always open.' },
  ],
  outputs: [
    { id: 'out', label: 'Low', signal: 'sound', help: 'Only what is below the cutoff: round and dark. This is the filter most people mean.' },
    { id: 'band', label: 'Band', signal: 'sound', help: 'Only what is near the cutoff: thin, like a voice on a telephone.' },
    { id: 'high', label: 'High', signal: 'sound', help: 'Only what is above the cutoff: airy and bright.' },
    { id: 'notch', label: 'Notch', signal: 'sound', help: 'All but what is near the cutoff. Sweep it for a hollow, swirling sound.' },
  ],
  create: ({ sampleRate }) => {
    const svf = new Svf();
    let cutoff = 600, level = 1;
    return {
      process(inputs, outputs, knobs, connected) {
        cutoff = Math.min(20000, Math.max(16, knobs[0] * fastExp2(inputs[1] / 5 * knobs[2] * 4 + inputs[2] / 5 * 2)));
        const peak = inputs[3] === 0 ? knobs[1] : clamp(knobs[1] + inputs[3] / 10, 0, 1), k = 1.414 * (1 - peak) ** 1.5 + 0.06, drive = knobs[3];
        let sound = inputs[0];
        // It comes in gently from nothing, so that the first touch of the knob is not a jump.
        if (drive > 0) sound += (5 * fastTanh(sound / 5 * (1 + drive * 6)) - sound) * Math.min(1, drive * 4);
        svf.tick(sound, svfCoefficient(cutoff, sampleRate), k);
        const wanted = connected[4] ? clamp(inputs[4] / 10, 0, 1) : 1;
        if (level !== wanted) { level += (wanted - level) * 0.02; if (Math.abs(wanted - level) < 1e-5) level = wanted; }
        // A little quieter as the peak grows, so it stays in hand.
        const gain = (1 - peak * 0.45) * level;
        outputs[0] = svf.lp * gain;
        outputs[1] = svf.bp * k * (1 + peak) * level;
        outputs[2] = svf.hp * gain;
        outputs[3] = (sound - k * svf.bp) * level;
      },
      view(target) { target[0] = cutoff; return 1; },
    };
  },
  draw(c, w, h, s) { line(c, w, h, response(s)); },
  face: {
    ground: '#2b8a86', ink: '#f4efdc', art,
    knobs: { cutoff: { x: 123, y: 84, r: 28 }, peak: { x: 36, y: 72, r: 13 }, drive: { x: 36, y: 196, r: 12 }, amount: { x: WIDE - 36, y: 196, r: 12 } },
    // The skyline, which falls away where the sound does.
    live: { x: 6, y: 118, w: WIDE - 12, h: 92, draw: (c, w, h, s) => line(c, w, h, response(s), '#ffb000', 3) },
  },
};
