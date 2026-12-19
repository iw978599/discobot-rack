import { Noise, Svf, fastSinTurns, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, line } from './draw.ts';
import { ACCENT, SILENT, TRIGGER, accentOf, decayRate } from './drumParts.ts';
import { Edge, amount } from './parts.ts';

export const snare: ModuleDef = {
  type: 'snare', name: 'Snare', job: 'make', width: 206,
  help: 'A snare drum: a short tone for the skin, and noise for the wires that rattle under it.',
  tryThis: 'Try Snap at the bottom for a tom.',
  knobs: [
    amount('tune', 'Tune', 'How low or high the skin is.', 0.5),
    amount('snap', 'Snap', 'How much of the rattle there is.', 0.5),
    amount('decay', 'Decay', 'How long it rings.', 0.5),
  ],
  inputs: [TRIGGER, ACCENT],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The drum. Plug it into a mixer or Output.' }],
  create: ({ seed, sampleRate }) => {
    const edge = new Edge(), hiss = new Noise(seed), high = new Svf(), top = new Svf();
    const gTop = svfCoefficient(9500, sampleRate), gHigh = svfCoefficient(1100, sampleRate), bend = decayRate(0.012, sampleRate);
    let body = 0, drop = 0, wires = 0, p1 = 0, p2 = 0, level = 0, last = 0, rest = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        if (edge.rose(inputs[0])) { level = accentOf(inputs[1], connected[1]); body = drop = wires = 1; p1 = p2 = 0; rest = last; }
        if (Math.max(body, wires) < SILENT) { outputs[0] = last = 0; return; }
        const tuning = (0.75 + knobs[0] * 0.5) / sampleRate;
        p1 = (p1 + 185 * tuning * (1 + 0.75 * drop)) % 1;
        p2 = (p2 + 330 * tuning) % 1;
        high.tick(hiss.next(), gHigh, 1.25);
        top.tick(high.hp, gTop, 1.4);
        rest *= 0.99;
        last = 4.8 * level * ((fastSinTurns(p1) * 0.75 + fastSinTurns(p2) * 0.3 * drop) * body + top.lp * wires * knobs[1] * 1.3) + rest;
        outputs[0] = last;
        body *= decayRate(0.03 + knobs[2] * 0.1, sampleRate); drop *= bend; wires *= decayRate(0.02 + knobs[2] * 0.12, sampleRate);
      },
      view(target) { target[0] = Math.max(body, wires) * level; return 1; },
    };
  },
  draw(c, w, h, s) {
    const hit = s.view[0] ?? 0;
    for (let n = 0; n < 5; n++) line(c, w, h, x => (n - 2) * 0.32 + Math.sin(x * 90 + n * 2 + s.time * 60) * hit * (0.05 + s.knobs.snap * 0.14), hit > 0.02 ? AMBER : DIM, 2);
  },
};
