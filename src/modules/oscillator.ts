import { fastExp2, oscillator as wave } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { clamp } from './parts.ts';

// Sine at 0, saw half way, pulse at 1, and a blend in between. The saw falls, so that all three
// start upwards together: a rising one would cancel the bottom of the others where they blend.
export function shaped(shape: number, phase: number, step: number): number {
  return shape < 0.5
    ? wave('sine', phase, step) * (1 - shape * 2) - wave('sawtooth', phase, step) * shape * 2
    : wave('square', phase, step) * (shape * 2 - 1) - wave('sawtooth', phase, step) * (2 - shape * 2);
}

export const oscillator: ModuleDef = {
  type: 'oscillator', name: 'Oscillator', job: 'make', width: 206,
  help: 'Makes the raw tone that everything else works on. It never stops by itself.',
  tryThis: 'Try Shape to go from a soft tone to a buzzy one.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the tone up or down by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    { id: 'tune', label: 'Tune', help: 'Moves the tone by up to an octave either way. Tune two oscillators slightly apart for a thicker sound.', min: -12, max: 12, default: 0, step: 0.01, unit: 'st' },
    { id: 'shape', label: 'Shape', help: 'Soft and round at the left, bright in the middle, hollow at the right.', min: 0, max: 1, default: 0.7, step: 0.01 },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Oscillator which note to sound.', help: 'Which note to play. Plug in a sequencer or a keyboard.' },
    { id: 'shape', label: 'Shape', signal: 'move', does: "Moves the Oscillator's tone between soft and buzzy.", help: 'Moves the Shape knob for you. Try an LFO.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The tone. Plug it into a filter, or straight into Output.' }],
  create: ({ sampleRate }) => {
    let phase = 0, shape = 0;
    return {
      process(inputs, outputs, knobs) {
        const step = clamp(C4_HZ * fastExp2(inputs[0] + Math.round(knobs[0]) + knobs[1] / 12) / sampleRate, 0, 0.45);
        shape = clamp(knobs[2] + inputs[1] / 10, 0, 1);
        outputs[0] = 5 * shaped(shape, phase, step);
        phase += step;
        if (phase >= 1) phase -= 1;
      },
      view(target) { target[0] = shape; return 1; },
    };
  },
  draw(c, w, h, s) {
    const shape = s.view.length ? s.view[0] : s.knobs.shape, cycles = 3 * 2 ** (s.knobs.octave / 3 + s.knobs.tune / 24);
    line(c, w, h, x => 0.75 * shaped(shape, (x * cycles + s.time * 0.25) % 1, 0.01));
  },
};
