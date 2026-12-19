import type { ModuleDef } from '../engine/types.ts';
import { WHITE, dot, line } from './draw.ts';
import { Approach, Edge } from './parts.ts';

const time = (id: string, label: string, help: string, min: number, max: number, value: number) =>
  ({ id, label, help, min, max, default: value, step: 1, curve: 'exp' as const, unit: 'ms' });

export const envelope: ModuleDef = {
  type: 'envelope', name: 'Envelope', job: 'move', width: 236,
  help: 'Draws a shape each time a note starts: rise, fall, hold, fade. It makes no sound; it moves other modules.',
  tryThis: 'Try a long Attack to make notes swell.',
  knobs: [
    time('attack', 'Attack', 'How long it takes to rise when a note starts.', 1, 4000, 5),
    time('decay', 'Decay', 'How long it takes to fall from the top to the Sustain level.', 5, 4000, 250),
    { id: 'sustain', label: 'Sustain', help: 'The level it holds for as long as the note lasts.', min: 0, max: 1, default: 0.4, step: 0.01 },
    time('release', 'Release', 'How long it takes to fade once the note ends.', 5, 8000, 300),
  ],
  inputs: [{ id: 'gate', label: 'Gate', signal: 'gate', does: "Starts the Envelope's rise and fall with each note.", help: 'Starts the shape when it opens and lets go when it closes.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'The shape, from 0 to 10 volts. Plug it into a Move input.' }],
  create: ({ sampleRate }) => {
    const gate = new Edge(), decay = new Approach(sampleRate), release = new Approach(sampleRate);
    let level = 0, rising = false, stage = 0;
    return {
      process(inputs, outputs, knobs) {
        if (gate.rose(inputs[0])) rising = true;
        if (inputs[0] <= 1) { rising = false; level += (0 - level) * release.at(knobs[3]); stage = level > 0.01 ? 3 : 0; }
        else if (rising) {
          stage = 1;
          level += 10 / Math.max(1, knobs[0] / 1000 * sampleRate);
          if (level >= 10) { level = 10; rising = false; }
        } else { stage = 2; level += (knobs[2] * 10 - level) * decay.at(knobs[1]); }
        outputs[0] = level;
      },
      view(target) { target[0] = level; target[1] = stage; return 2; },
    };
  },
  draw(c, w, h, s) {
    const k = s.knobs, size = (ms: number, most: number) => most * Math.min(1, Math.log10(1 + ms / 10) / 2.7);
    const a = 0.02 + size(k.attack, 0.26), d = a + 0.03 + size(k.decay, 0.24), r = 0.96 - size(k.release, 0.3);
    const level = (x: number) => (x < a ? x / a : x < d ? 1 - (1 - k.sustain) * (x - a) / (d - a) : x < r ? k.sustain : k.sustain * Math.max(0, 1 - (x - r) / (0.97 - r)));
    line(c, w, h, x => level(x) * 1.9 - 0.95);
    const [now = 0, stage = 0] = s.view;
    if (!stage) return;
    const v = now / 10;
    const x = stage === 1 ? a * v : stage === 2 ? (v - k.sustain < 0.01 ? (d + r) / 2 : d - (d - a) * (v - k.sustain) / Math.max(0.01, 1 - k.sustain))
      : r + (0.97 - r) * (1 - Math.min(1, v / Math.max(0.01, k.sustain)));
    dot(c, x * w, h / 2 - (v * 1.9 - 0.95) * (h / 2 - 6), 5, WHITE);
  },
};
