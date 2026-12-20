import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

export const grainCloud: ModuleDef = {
  type: 'grain-cloud', name: 'Grain Cloud', job: 'space', width: 514, credit: GILLET, port: 'grains',
  help: 'Remembers the last moment of a sound and plays it back as a cloud of tiny pieces, stretched, frozen, or at another pitch.',
  tryThis: 'Try a gate into Freeze: the sound stops where it is, and Place and Pitch move through it.',
  knobs: [
    { id: 'mode', label: 'Mode', help: 'Grains makes a cloud, Stretch slows sound down, Loop repeats it and Spectrum smears it.', min: 0, max: 3, default: 0, step: 1, options: ['Grains', 'Stretch', 'Loop', 'Spectrum'] },
    amount('place', 'Place', 'How far back in what it remembers the pieces come from.', 0.2),
    amount('size', 'Size', 'How long each piece is.', 0.5),
    { id: 'pitch', label: 'Pitch', help: 'How far the pieces are moved up or down, in notes.', min: -24, max: 24, default: 0, step: 1 },
    amount('density', 'Density', 'How many pieces there are. To the left they come steadily, to the right by chance, and in the middle there are none.', 0.75),
    amount('texture', 'Texture', 'From hard edges to soft ones, and then smeared together.', 0.6),
    amount('feedback', 'Feedback', 'How much of the cloud is remembered again.', 0.2),
    amount('reverb', 'Reverb', 'A room around the cloud.', 0.3),
    amount('mix', 'Mix', 'How much is the cloud, and how much the sound that went in.', 0.6),
  ],
  inputs: [
    { id: 'left', label: 'Left', signal: 'sound', does: 'Goes into the cloud. Alone, it is on both sides.', help: 'The sound to make a cloud of.' },
    { id: 'right', label: 'Right', signal: 'sound', does: 'Goes into the right side of the cloud.', help: 'The right side, if the sound has two.' },
    { id: 'freeze', label: 'Freeze', signal: 'gate', does: 'Stops it remembering anything new while it is open.', help: 'While the gate is open, what it remembers stays as it is.' },
    { id: 'grain', label: 'Grain', signal: 'gate', does: 'Starts one piece each time it opens.', help: 'Starts a piece by hand. Put Density in the middle to hear only these.' },
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Moves the pitch of the pieces, so a cloud can be played.', help: 'Added to the Pitch knob, at one volt an octave.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns the Place knob for you.', help: 'Added to the Place knob.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'The left side of the cloud.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'The right side of the cloud.' },
  ],
  create: ({ seed }) => runPort('grains', seed, {
    takes: [[0, 0.1], [1, 0.1], [2, 1], [3, 1]], gives: [10, 10],
    before: (inputs, _knobs, connected) => { if (!connected[1]) inputs[1] = inputs[0]; },
    set(s, inputs, knobs) {
      s[0] = knobs[0]; s[1] = knobs[1] + inputs[5] / 10; s[2] = knobs[2]; s[3] = knobs[3] + 12 * inputs[4]; s[4] = knobs[4]; s[5] = knobs[5];
      s[6] = knobs[8]; s[7] = 0.5; s[8] = knobs[6]; s[9] = knobs[7]; s[10] = 0;
    },
  }),
  // Pieces on either side of the place they are taken from, thrown as high as what is heard.
  draw(c, w, h, s) {
    const many = 8 + Math.round(Math.abs(s.knobs.density - 0.5) * 90), middle = 16 + (1 - s.knobs.place) * (w - 32);
    c.fillStyle = DIM; c.fillRect(middle, 8, 2, h - 16);
    for (let n = 0; n < many; n++) {
      const out = ((n * 0.618 + s.time * 0.05) % 1) - 0.5, volts = s.view.length ? s.view[(n * 37) % s.view.length] / 5 : Math.sin(n * 2.4) * 0.5;
      const x = middle + out * w * 0.8;
      if (x > 6 && x < w - 6) { c.globalAlpha = 0.9 - Math.abs(out) * 1.2; dot(c, x, h / 2 - Math.max(-1, Math.min(1, volts)) * (h / 2 - 12), 1.5 + s.knobs.size * 4, AMBER); }
    }
    c.globalAlpha = 1;
  },
};
