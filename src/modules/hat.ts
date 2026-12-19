import { Noise, Svf, oscillator, svfCoefficient } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { SILENT, TRIGGER, decayRate } from './drumParts.ts';
import { Edge, amount, clamp } from './parts.ts';

// The six detuned square waves the TR-808 makes its hats from.
const METAL_HZ = [205.3, 304.4, 369.6, 522.7, 540, 800];

export const hat: ModuleDef = {
  type: 'hat', name: 'Hat', job: 'make', width: 190,
  help: 'A hi-hat cymbal, made of six tones that do not agree with each other.',
  tryThis: 'Try a slow pulse into Open, so some hits ring and others do not.',
  knobs: [
    amount('tone', 'Tone', 'Darker at the left, thinner and brighter at the right.', 0.5),
    amount('decay', 'Decay', 'How long a closed hit rings.', 0.3),
  ],
  inputs: [TRIGGER, { id: 'open', label: 'Open', signal: 'gate', does: 'Lets the Hat ring for longer while it is open.', help: 'While this is open, hits ring for much longer.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The cymbal. Plug it into a mixer or Output.' }],
  create: ({ seed, sampleRate }) => {
    const edge = new Edge(), hiss = new Noise(seed), low = new Svf(), band = new Svf(), high = new Svf();
    const steps = METAL_HZ.map(hz => hz / sampleRate), phases = new Float64Array(6);
    const gLow = svfCoefficient(3440, sampleRate), gBand = svfCoefficient(7100, sampleRate);
    let ring = 0, open = 0;
    return {
      process(inputs, outputs, knobs) {
        if (edge.rose(inputs[0])) ring = 1;
        if (ring < SILENT) { outputs[0] = 0; return; }
        let metal = 0;
        for (let n = 0; n < 6; n++) {
          phases[n] += steps[n]; if (phases[n] >= 1) phases[n] -= 1;
          metal += oscillator('square', phases[n], steps[n]);
        }
        const source = metal / 6 + hiss.next() * 0.3;
        low.tick(source, gLow, 0.33); band.tick(source, gBand, 0.33);
        high.tick(low.bp * 0.33 * (1 - knobs[0] * 0.7) + band.bp * 0.33, svfCoefficient(4000 + knobs[0] * 5000, sampleRate), 1.4);
        outputs[0] = clamp(high.hp * ring * 13, -10, 10);
        open = inputs[1] > 1 ? 1 : 0;
        ring *= decayRate(open ? 0.25 + knobs[1] * 0.2 : 0.012 + knobs[1] * 0.07, sampleRate);
      },
      view(target) { target[0] = ring; target[1] = open; return 2; },
    };
  },
  draw(c, w, h, s) {
    const [ring = 0, open = 0] = s.view, gap = 5 + open * 14 + ring * 4, tilt = Math.sin(s.time * 50) * ring * 5;
    c.strokeStyle = ring > 0.02 ? AMBER : DIM; c.lineWidth = 4; c.lineCap = 'round';
    for (const side of [-1, 1]) {
      c.beginPath(); c.moveTo(w * 0.18, h / 2 + side * gap + tilt);
      c.quadraticCurveTo(w / 2, h / 2 + side * (gap + 16), w * 0.82, h / 2 + side * gap - tilt); c.stroke();
    }
  },
};
