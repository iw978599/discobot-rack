import { fastSinTurns, fastTanh } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { DelayLine, amount, clamp, dryOf, wetOf } from './parts.ts';

export const tapeEcho: ModuleDef = {
  type: 'tape-echo', name: 'Tape Echo', job: 'space', width: 260,
  help: 'An echo on worn tape: each repeat is duller and a little out of tune, and it can be pushed until it howls.',
  tryThis: 'Try turning Time while it repeats, and Repeats right up for a moment.',
  knobs: [
    { id: 'time', label: 'Time', help: 'How long until the repeat. Turning it bends the pitch, as tape does.', min: 20, max: 1500, default: 340, step: 1, curve: 'exp', unit: 'ms' },
    amount('repeats', 'Repeats', 'How much of each repeat goes round again. Near the top it feeds on itself.', 0.45),
    amount('wow', 'Wow', 'How worn the machine is: its speed wavers.', 0.3),
    amount('mix', 'Mix', 'Only the sound itself at the left, only the repeats at the right.', 0.4),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound onto the tape, to be repeated.', help: 'The sound to repeat.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Speeds the tape up and slows it down.', help: 'Changes the speed of the tape for you.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The sound and its repeats.' }],
  create: ({ sampleRate }) => {
    const most = sampleRate * 2.4, tape = new DelayLine(most);
    let length = 0, dull = 0, bass = 0, turn = 0;
    return {
      process(inputs, outputs, knobs) {
        const wanted = clamp(knobs[0] / 1000 * sampleRate * (1 - inputs[1] / 20), 64, most - 400);
        length = length === 0 ? wanted : length + (wanted - length) * 0.00015;
        turn += 1 / sampleRate;
        const waver = knobs[2] * (fastSinTurns(turn * 0.63) * 130 + fastSinTurns(turn * 5.7) * 9), wet = tape.read(Math.max(2, length + waver));
        dull += (wet - dull) * 0.38; bass += (dull - bass) * 0.012;
        tape.write(6 * fastTanh((inputs[0] + (dull - bass) * knobs[1] * 1.15) / 6));
        outputs[0] = inputs[0] * dryOf(knobs[3]) + wet * wetOf(knobs[3]);
      },
      view(target) { target[0] = turn % 1000; return 1; },
    };
  },
  draw(c, w, h, s) {
    const turn = (s.view[0] ?? 0) * (500 / s.knobs.time + 0.5), y = h / 2 - 4;
    for (const x of [w * 0.28, w * 0.72]) {
      c.strokeStyle = AMBER; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 34, 0, Math.PI * 2); c.stroke();
      for (let n = 0; n < 3; n++) { const a = turn + n * Math.PI * 2 / 3; c.beginPath(); c.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); c.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28); c.stroke(); }
      dot(c, x, y, 5);
    }
    c.strokeStyle = DIM; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.28 - 30, y + 17); c.lineTo(w * 0.4, h - 12); c.lineTo(w * 0.6, h - 12); c.lineTo(w * 0.72 + 30, y + 17); c.stroke();
  },
};
