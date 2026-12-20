import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot, trace } from './draw.ts';
import { amount } from './parts.ts';
import { GILLET, runPort } from './port.ts';

export const struckObjects: ModuleDef = {
  type: 'struck-objects', name: 'Struck Objects', job: 'make', width: 514, credit: GILLET, port: 'struck',
  help: 'An instrument you build from how it is played and what it is made of: bowed, blown or struck, and then wood, metal or glass in a room.',
  tryThis: 'Try Strike down and Bow up, with long gates. Then turn Shape slowly while it plays.',
  knobs: [
    amount('bow', 'Bow', 'How hard it is bowed while the gate is open.', 0),
    amount('blow', 'Blow', 'How hard it is blown while the gate is open.', 0),
    amount('strike', 'Strike', 'How hard it is struck when the gate opens.', 0.8),
    amount('hardness', 'Hardness', 'From a soft mallet to a hard stick, and from a soft breath to a harsh one.', 0.5),
    amount('shape', 'Shape', 'What is struck: from a string, to a bar, to a plate, to a bell.', 0.25),
    amount('bright', 'Bright', 'From wood to glass.', 0.5),
    amount('ring', 'Ring', 'How long it goes on ringing.', 0.5),
    amount('space', 'Space', 'From close by to a large room.', 0.4),
    { id: 'octave', label: 'Octave', help: 'Moves the pitch by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Sets the note it rings at.', help: 'The pitch to play, from a sequencer or keyboard.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Strikes it, and bows and blows for as long as it is open.', help: 'Opens to play a note.' },
    { id: 'strength', label: 'Strength', signal: 'move', does: 'Sets how strongly it is played.', help: 'How strongly it is played. With nothing here it is halfway.' },
    { id: 'in', label: 'In', signal: 'sound', does: 'Makes it ring with that sound.', help: 'A sound of your own to make it ring with.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'The left side of the room.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'The right side of the room.' },
  ],
  create: ({ seed }) => runPort('struck', seed, {
    takes: [[3, 0.1], [1, 1]], gives: [5, 5],
    set(s, inputs, knobs, connected) {
      s[0] = 60 + 12 * (inputs[0] + knobs[8]);
      for (let n = 0; n < 7; n++) s[1 + n] = knobs[n];
      s[8] = 0.3; s[9] = knobs[7] * 1.4; s[10] = connected[2] ? inputs[2] / 10 : 0.5;
    },
  }),
  // The bow, the breath and the mallet, as strong as they are, over what they make.
  draw(c, w, h, s) {
    const wide = w / 3;
    c.lineWidth = 3;
    [s.knobs.bow, s.knobs.blow, s.knobs.strike].forEach((much, n) => {
      const x = wide * (n + 0.5), y = h * 0.28;
      c.strokeStyle = much > 0 ? AMBER : DIM; c.globalAlpha = much > 0 ? 0.35 + 0.65 * much : 1;
      c.beginPath();
      if (n === 0) { c.moveTo(x - 34, y + 14); c.lineTo(x + 34, y - 14); c.moveTo(x - 30, y + 20); c.lineTo(x + 38, y - 8); }
      else if (n === 1) for (const up of [-12, 0, 12]) { c.moveTo(x - 30, y + up); c.bezierCurveTo(x - 10, y + up - 10, x + 10, y + up + 10, x + 30, y + up); }
      else { c.moveTo(x - 28, y + 18); c.lineTo(x + 10, y - 6); }
      c.stroke();
      if (n === 2) dot(c, x + 16, y - 10, 9, much > 0 ? AMBER : DIM);
      c.globalAlpha = 1;
    });
    c.save(); c.translate(0, h * 0.5); trace(c, w, h * 0.5, s.view); c.restore();
  },
};
