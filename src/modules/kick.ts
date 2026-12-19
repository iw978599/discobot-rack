import { Noise, Svf, fastSinTurns, fastTanh, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { dot } from './draw.ts';
import { ACCENT, SILENT, TRIGGER, accentOf, decayRate } from './drumParts.ts';
import { Edge, amount } from './parts.ts';

export const kick: ModuleDef = {
  type: 'kick', name: 'Kick', job: 'make', width: 206,
  help: 'A bass drum. Its pitch drops very fast as it is hit, which is what makes the thump.',
  tryThis: 'Try a long Decay and a low Tune for a deep boom.',
  knobs: [
    amount('tune', 'Tune', 'How low or high the drum is.', 0.5),
    amount('decay', 'Decay', 'How long it rings.', 0.5),
    amount('punch', 'Punch', 'How far the pitch drops at the start. More is snappier.', 0.5),
  ],
  inputs: [TRIGGER, ACCENT],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The drum. Plug it into a mixer or Output.' }],
  create: ({ seed, sampleRate }) => {
    const edge = new Edge(), hiss = new Noise(seed), svf = new Svf(), g = svfCoefficient(5200, sampleRate);
    const bend = decayRate(0.022, sampleRate), snap = decayRate(0.0025, sampleRate);
    let body = 0, drop = 0, click = 0, phase = 0, level = 0, last = 0, rest = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        if (edge.rose(inputs[0])) { level = accentOf(inputs[1], connected[1]); body = drop = click = 1; phase = 0; rest = last; }
        if (body < SILENT) { outputs[0] = last = 0; return; }
        phase += (40 + knobs[0] * 40) * (1 + (1 + knobs[2] * 6) * drop) / sampleRate;
        phase %= 1;
        svf.tick(hiss.next(), g, 1.4);
        // What an earlier hit was still ringing fades out under the new one, so it does not click.
        rest *= 0.99;
        last = 4.6 * level * (fastTanh(fastSinTurns(phase) * body * 1.8) + svf.lp * click * (0.2 + knobs[2] * 0.5)) + rest;
        outputs[0] = last;
        body *= decayRate(0.06 + knobs[1] * 0.4, sampleRate); drop *= bend; click *= snap;
      },
      view(target) { target[0] = body * level; target[1] = drop; return 2; },
    };
  },
  draw(c, w, h, s) {
    const [level = 0, drop = 0] = s.view;
    c.globalAlpha = 0.25 + 0.75 * Math.min(1, level);
    dot(c, w / 2, h / 2, 16 + (1 - s.knobs.tune) * 12 + level * 14 + drop * 10);
    c.globalAlpha = 1;
  },
};
