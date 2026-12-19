import { fastSinTurns } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { DIM, dot } from './draw.ts';
import { amount, clamp } from './parts.ts';

export const panner: ModuleDef = {
  type: 'panner', name: 'Panner', job: 'shape', width: 206,
  help: 'Places a sound between the left and right speakers.',
  tryThis: 'Try a slow LFO on Move to send a sound from side to side.',
  knobs: [
    { id: 'pan', label: 'Pan', help: 'Where the sound sits, from left to right.', min: -1, max: 1, default: 0, step: 0.01 },
    amount('amount', 'Amount', 'How far the Move input pushes the sound about.', 0.5),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Panner, to be placed left or right.', help: 'The sound to place.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Moves the sound from side to side.', help: 'Moves the sound for you. Try an LFO.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Plug this into Left on Output.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Plug this into Right on Output.' },
  ],
  create: () => {
    let at = 0;
    return {
      process(inputs, outputs, knobs) {
        at = clamp(knobs[0] + inputs[1] / 5 * knobs[1], -1, 1);
        const turn = (at + 1) / 8;
        outputs[0] = inputs[0] * fastSinTurns(turn + 0.25);
        outputs[1] = inputs[0] * fastSinTurns(turn);
      },
      view(target) { target[0] = at; return 1; },
    };
  },
  draw(c, w, h, s) {
    const r = w * 0.42;
    c.strokeStyle = DIM; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h + 10, r, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    const angle = Math.PI * (1.5 + 0.36 * (s.view.length ? s.view[0] : s.knobs.pan));
    dot(c, w / 2 + Math.cos(angle) * r, h + 10 + Math.sin(angle) * r, 9);
  },
};
