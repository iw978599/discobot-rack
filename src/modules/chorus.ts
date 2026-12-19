import { fastSinTurns } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { DIM, line } from './draw.ts';
import { amount, dryOf, wetOf } from './parts.ts';

export const chorus: ModuleDef = {
  type: 'chorus', name: 'Chorus', job: 'space', width: 206,
  help: 'Plays slightly late, wavering copies along with a sound, so one voice seems like several.',
  tryThis: 'Try both outputs into Output, and listen on headphones.',
  knobs: [
    amount('rate', 'Rate', 'How fast the copies waver.', 0.3),
    amount('depth', 'Depth', 'How far the copies drift out of tune.', 0.5),
    amount('mix', 'Mix', 'Only the sound itself at the left, only the copies at the right.', 0.5),
  ],
  inputs: [{ id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Chorus, to be thickened with copies.', help: 'The sound to thicken.' }],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: ({ sampleRate }) => {
    const size = Math.ceil(sampleRate * 0.04), buffer = new Float32Array(size);
    let at = 0, phase = 0, rate = -1, step = 0;
    const read = (ms: number) => {
      let from = at - ms / 1000 * sampleRate;
      if (from < 0) from += size;
      const whole = Math.floor(from), next = whole + 1 === size ? 0 : whole + 1;
      return buffer[whole] + (buffer[next] - buffer[whole]) * (from - whole);
    };
    return {
      process(inputs, outputs, knobs) {
        if (knobs[0] !== rate) { rate = knobs[0]; step = 0.1 * 40 ** rate / sampleRate; }
        buffer[at] = inputs[0];
        phase += step; if (phase >= 1) phase -= 1;
        const deep = knobs[1] * 5, dry = inputs[0] * dryOf(knobs[2]) * 0.8, wet = wetOf(knobs[2]) * 0.55;
        outputs[0] = dry + wet * (read(8 + deep * fastSinTurns(phase)) + read(13 + deep * fastSinTurns(phase + 0.33)));
        outputs[1] = dry + wet * (read(8 + deep * fastSinTurns(phase + 0.5)) + read(13 + deep * fastSinTurns(phase + 0.83)));
        if (++at === size) at = 0;
      },
      view(target) { target[0] = phase; return 1; },
    };
  },
  draw(c, w, h, s) {
    for (const copy of [0.66, 0.33]) line(c, w, h, x => 0.6 * Math.sin(x * 12 + Math.sin(((s.view[0] ?? 0) + copy) * 6.28) * s.knobs.depth * 1.6), DIM);
    line(c, w, h, x => 0.6 * Math.sin(x * 12));
  },
};
