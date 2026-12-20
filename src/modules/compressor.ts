import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, GREY } from './draw.ts';
import { Approach, amount, clamp } from './parts.ts';

export const compressor: ModuleDef = {
  type: 'compressor', name: 'Compressor', job: 'shape', width: 260,
  help: 'Holds a sound back when it gets loud, so the quiet parts can come forward.',
  tryThis: 'Try a kick into Side and a bass into In: the bass ducks out of the way of the drum.',
  knobs: [
    amount('level', 'Level', 'How loud is too loud. Lower holds back more.', 0.4),
    amount('squeeze', 'Squeeze', 'How firmly it is held.', 0.6),
    { id: 'release', label: 'Release', help: 'How long it takes to let go again.', min: 10, max: 1500, default: 150, step: 1, curve: 'exp', unit: 'ms' },
    amount('makeup', 'Make up', 'Turns the whole sound up afterwards, to make up for what was held back.', 0.3),
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'sound', does: 'Sends sound into the Compressor, to be evened out.', help: 'The sound to hold back.' },
    { id: 'side', label: 'Side', signal: 'sound', does: 'Pushes the other sound down whenever this one is loud.', help: 'Another sound to listen to in place of In. Whenever it is loud, In is held back.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The evened out sound.' }],
  create: ({ sampleRate }) => {
    const attack = new Approach(sampleRate), release = new Approach(sampleRate);
    let heard = 0, gain = 1;
    return {
      process(inputs, outputs, knobs, connected) {
        const loud = Math.abs(connected[1] ? inputs[1] : inputs[0]), most = 0.05 + knobs[0] * 5;
        heard += (loud - heard) * (loud > heard ? attack.at(8) : release.at(knobs[2]));
        const wanted = heard > most ? (most / heard) ** knobs[1] : 1;
        gain += (wanted - gain) * 0.01;
        outputs[0] = clamp(inputs[0] * gain * (1 + knobs[3] * 3), -11, 11);
      },
      view(target) { target[0] = heard; target[1] = gain; return 2; },
    };
  },
  draw(c, w, h, s) {
    const [heard = 0, gain = 1] = s.view, long = w - 24, bar = (y: number, share: number, colour: string) => { c.fillStyle = GREY; c.fillRect(12, y, long, 22); c.fillStyle = colour; c.fillRect(12, y, long * clamp(share, 0, 1), 22); };
    bar(h * 0.22, heard / 8, DIM); bar(h * 0.56, gain, AMBER);
    c.fillStyle = AMBER; c.fillRect(12 + long * clamp((0.05 + s.knobs.level * 5) / 8, 0, 1), h * 0.22 - 5, 3, 32);
  },
};
