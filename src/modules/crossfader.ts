import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { amount, clamp } from './parts.ts';

export const crossfader: ModuleDef = {
  type: 'crossfader', name: 'Crossfader', job: 'connect', width: 200,
  help: 'Goes smoothly from one signal to another.',
  tryThis: 'Try two oscillators in A and B, and an envelope in Move, for a tone that changes as each note fades.',
  knobs: [amount('fade', 'Fade', 'Only A at the left, only B at the right.', 0.5)],
  inputs: [
    { id: 'a', label: 'A', signal: 'sound', does: 'Gives the Crossfader the sound at its left.', help: 'The signal at the left.' },
    { id: 'b', label: 'B', signal: 'sound', does: 'Gives the Crossfader the sound at its right.', help: 'The signal at the right.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Slides between the two signals.', help: 'Moves the Fade knob for you.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The mix of the two.' }],
  create: () => {
    let fade = 0.5;
    return {
      process(inputs, outputs, knobs) { fade = clamp(knobs[0] + inputs[2] / 10, 0, 1); outputs[0] = inputs[0] * (1 - fade) + inputs[1] * fade; },
      view(target) { target[0] = fade; return 1; },
    };
  },
  draw(c, w, h, s) {
    const fade = s.view.length ? s.view[0] : s.knobs.fade, x = 20 + fade * (w - 40);
    c.fillStyle = DIM; c.fillRect(20, h / 2 - 2, w - 40, 4); c.globalAlpha = 0.9;
    c.fillStyle = AMBER; c.fillRect(x - 7, h / 2 - 24, 14, 48); c.globalAlpha = 1;
    c.font = "600 18px 'Barlow Condensed', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = fade < 0.5 ? AMBER : DIM; c.fillText('A', 20, h / 2 - 32); c.fillStyle = fade > 0.5 ? AMBER : DIM; c.fillText('B', w - 20, h / 2 - 32);
  },
};
