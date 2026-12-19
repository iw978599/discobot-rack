import { fastTanh } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { amount, dryOf, wetOf } from './parts.ts';

const BEATS = [0.25, 0.5, 0.75, 1, 2];

export const delay: ModuleDef = {
  type: 'delay', name: 'Delay', job: 'space', width: 206,
  help: 'Repeats a sound after a moment, each time quieter, like an echo. It keeps to the tempo.',
  tryThis: 'Try Repeats near the top, then turn it down before it takes over.',
  knobs: [
    { id: 'time', label: 'Time', help: 'How long until the repeat, as a fraction of a bar.', min: 0, max: 4, default: 2, step: 1, options: ['1/16', '1/8', '1/8 dot', '1/4', '1/2'] },
    amount('repeats', 'Repeats', 'How much of each repeat is fed back in to be repeated again.', 0.4),
    amount('mix', 'Mix', 'Only the sound itself at the left, only the repeats at the right.', 0.35),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Delay, to be repeated.', help: 'The sound to repeat.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Bends the pitch of the repeats.', help: 'Bends the time a little, which bends the pitch of the repeats like old tape.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The sound and its repeats.' }],
  create: ({ sampleRate, transport }) => {
    // Long enough for half a bar at the slowest tempo.
    const size = Math.ceil(sampleRate * 6.5), line = new Float32Array(size);
    let at = 0, length = 0, dark = 0;
    return {
      process(inputs, outputs, knobs) {
        const wanted = Math.min(size - 4, BEATS[Math.round(knobs[0])] * 60 / transport.bpm * sampleRate * (1 + inputs[1] * 0.004));
        // A new time is slid to, as a tape machine does it, so it never clicks.
        if (length === 0 || Math.abs(wanted - length) < 0.01) length = wanted; else length += (wanted - length) * 0.0003;
        let from = at - length;
        if (from < 0) from += size;
        const whole = Math.floor(from), next = whole + 1 === size ? 0 : whole + 1;
        const wet = line[whole] + (line[next] - line[whole]) * (from - whole);
        dark += (wet - dark) * 0.45;
        line[at] = inputs[0] + 10 * fastTanh(dark / 10) * knobs[1] * 0.97;
        if (++at === size) at = 0;
        outputs[0] = inputs[0] * dryOf(knobs[2]) + wet * wetOf(knobs[2]);
      },
    };
  },
  draw(c, w, h, s) {
    const gap = 12 + BEATS[Math.round(s.knobs.time)] * 26;
    let size = 1;
    for (let x = 14, first = true; x < w - 6 && size > 0.03; x += gap, first = false) {
      const tall = size * (h - 30);
      c.fillStyle = first ? AMBER : DIM; c.fillRect(x, (h - tall) / 2, 6, tall);
      size *= first ? Math.min(0.9, 0.25 + s.knobs.mix) : s.knobs.repeats * 0.97;
    }
  },
};
