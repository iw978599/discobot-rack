import { Noise, Svf, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { ACCENT, SILENT, TRIGGER, accentOf, decayRate } from './drumParts.ts';
import { Edge, amount, clamp } from './parts.ts';

export const clap: ModuleDef = {
  type: 'clap', name: 'Clap', job: 'make', width: 190,
  help: 'Hands clapping: three quick bursts of noise, then the room they are in.',
  tryThis: 'Try it on the same beats as a Snare.',
  knobs: [amount('tone', 'Tone', 'Cupped hands at the left, flat ones at the right.', 0.5), amount('decay', 'Decay', 'How long the room rings after it.', 0.4)],
  inputs: [TRIGGER, ACCENT],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The clap. Plug it into a mixer or Output.' }],
  create: ({ seed, sampleRate }) => {
    const edge = new Edge(), hiss = new Noise(seed), band = new Svf(), high = new Svf(), gap = Math.round(sampleRate * 0.011), quick = decayRate(0.0045, sampleRate), gHigh = svfCoefficient(500, sampleRate);
    let age = -1, level = 0, hard = 1;
    return {
      process(inputs, outputs, knobs, connected) {
        if (edge.rose(inputs[0])) { age = 0; level = 1; hard = accentOf(inputs[1], connected[1]); }
        if (age < 0 || (age > gap * 3 && level < SILENT)) { outputs[0] = 0; age = -1; return; }
        if (age > 0 && age <= gap * 3 && age % gap === 0) level = 1;
        band.tick(hiss.next(), svfCoefficient(900 + knobs[0] * 900, sampleRate), 1 / 2.2);
        high.tick(band.bp / 2.2, gHigh, 1.4);
        outputs[0] = clamp(high.hp * level * hard * 11, -10, 10);
        level *= age < gap * 3 ? quick : decayRate(0.05 + knobs[1] * 0.25, sampleRate);
        age++;
      },
      view(target) { target[0] = age < 0 ? 0 : level * hard; return 1; },
    };
  },
  draw(c, w, h, s) {
    const hit = s.view[0] ?? 0, apart = 12 - hit * 8;
    c.strokeStyle = hit > 0.02 ? AMBER : DIM; c.lineWidth = 5; c.lineCap = 'round';
    for (const side of [-1, 1]) { c.beginPath(); c.arc(w / 2 + side * (apart + 34), h / 2, 34, side < 0 ? -0.9 : Math.PI - 0.9, side < 0 ? 0.9 : Math.PI + 0.9); c.stroke(); }
    for (let n = 0; n < 3; n++) { c.globalAlpha = hit * (1 - n / 4); c.beginPath(); c.arc(w / 2, h / 2, 20 + n * 14, -1.9, -1.2); c.stroke(); }
    c.globalAlpha = 1;
  },
};
