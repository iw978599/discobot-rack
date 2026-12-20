import { fastExp2, oscillator as wave } from '../engine/dsp.ts';
import { C4_HZ, type DrawState, type ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { around, column, curve, disc, ray, stroke } from './faces.ts';
import { Edge, clamp } from './parts.ts';

// Sine at 0, saw half way, pulse at 1, and a blend in between. The saw falls, so that all three
// start upwards together: a rising one would cancel the bottom of the others where they blend.
export function shaped(shape: number, phase: number, step: number): number {
  return shape < 0.5
    ? wave('sine', phase, step) * (1 - shape * 2) - wave('sawtooth', phase, step) * shape * 2
    : wave('square', phase, step) * (shape * 2 - 1) - wave('sawtooth', phase, step) * (2 - shape * 2);
}

const WIDE = 276, SUN = '#ffb13b', X = WIDE / 2, Y = 112;
// The waves that have a jack of their own, as they are printed above it.
const PRINTED = [(t: number) => Math.sin(t * 2 * Math.PI), (t: number) => 1 - 4 * Math.abs(((t + 0.75) % 1) - 0.5), (t: number) => 1 - 2 * (t % 1), (t: number) => (t % 1 < 0.5 ? 1 : -1), (t: number) => ((t / 2) % 1 < 0.5 ? 1 : -1)];
const art = Array.from({ length: 48 }, (_, n) => ray(around(X, Y, 56, n * 7.5), around(X, Y, n % 2 ? 80 : 250, n * 7.5), SUN, n % 2 ? 1.5 : 1, n % 2 ? 0.55 : 0.2)).join('')
  + disc(X, Y, 53, SUN) + disc(X, Y, 47, '#c8402c') + `<rect y="194" width="${WIDE}" height="174" fill="#5b1714"/>`
  + PRINTED.map((f, n) => { const middle = column(WIDE, 6, n + 1); return stroke(curve(x => 212 - 8 * f((x - middle + 16) / 16 + 1e-6), middle - 16, middle + 16, 0.5), SUN, 2); }).join('');

const shapeOf = (s: DrawState) => (s.view.length ? s.view[0] : s.knobs.shape);

export const oscillator: ModuleDef = {
  type: 'oscillator', name: 'Oscillator', job: 'make', width: WIDE,
  help: 'Makes the raw tone that everything else works on. It never stops by itself.',
  tryThis: 'Try Shape to go from a soft tone to a buzzy one, then plug the other waves into a Mixer.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the tone up or down by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    { id: 'tune', label: 'Tune', help: 'Moves the tone by up to an octave either way. Tune two oscillators slightly apart for a thicker sound.', min: -12, max: 12, default: 0, step: 0.01, unit: 'st' },
    { id: 'shape', label: 'Shape', help: 'What comes out of Out: soft and round at the left, bright in the middle, hollow at the right.', min: 0, max: 1, default: 0.7, step: 0.01 },
    { id: 'fine', label: 'Fine', help: 'Tunes it by a hair, up to half a note either way.', min: -0.5, max: 0.5, default: 0, step: 0.01, unit: 'st' },
    { id: 'fm', label: 'FM', help: 'How far the FM input bends the pitch.', min: 0, max: 1, default: 0.3, step: 0.01 },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Oscillator which note to sound.', help: 'Which note to play. Plug in a sequencer or a keyboard.' },
    { id: 'fm', label: 'FM', signal: 'move', does: 'Bends the pitch, from a slow vibrato to the clang of a bell.', help: 'Bends the pitch, by as much as the FM knob says. Try an LFO, and then another Oscillator.' },
    { id: 'sync', label: 'Sync', signal: 'gate', does: 'Starts the wave again each time, for a hard, tearing sound.', help: 'Starts the wave from its beginning each time this opens.' },
    { id: 'shape', label: 'Shape', signal: 'move', does: "Moves the Oscillator's tone between soft and buzzy.", help: 'Moves the Shape knob for you. Try an LFO.' },
    { id: 'width', label: 'Width', signal: 'move', does: 'Makes the Pulse thinner and wider, which sets it moving.', help: 'Makes the wave at Pulse thinner or wider. A slow LFO here sounds like two oscillators.' },
  ],
  outputs: [
    { id: 'out', label: 'Out', signal: 'sound', help: 'The tone that Shape chooses. Plug it into a filter, or straight into Output.' },
    { id: 'sine', label: 'Sine', signal: 'sound', help: 'A pure, round tone with nothing on top.' },
    { id: 'triangle', label: 'Triangle', signal: 'sound', help: 'A soft, hollow tone.' },
    { id: 'saw', label: 'Saw', signal: 'sound', help: 'A bright, buzzing tone, and the usual start of a synth sound.' },
    { id: 'pulse', label: 'Pulse', signal: 'sound', help: 'A hollow, reedy tone. Width makes it thinner.' },
    { id: 'sub', label: 'Sub', signal: 'sound', help: 'The same note an octave down, to put some weight under the others.' },
  ],
  create: ({ sampleRate }) => {
    const sync = new Edge();
    let phase = 0, shape = 0, low = false;
    return {
      process(inputs, outputs, knobs) {
        if (sync.rose(inputs[2])) phase = 0;
        const bend = inputs[1] === 0 ? 0 : inputs[1] / 5 * knobs[4] * knobs[4] * 4;
        const step = clamp(C4_HZ * fastExp2(inputs[0] + Math.round(knobs[0]) + (knobs[1] + knobs[3]) / 12 + bend) / sampleRate, 0, 0.45);
        shape = clamp(knobs[2] + inputs[3] / 10, 0, 1);
        outputs[0] = 5 * shaped(shape, phase, step);
        outputs[1] = 5 * wave('sine', phase, step);
        const quarter = phase < 0.25 ? phase + 0.75 : phase - 0.25;
        outputs[2] = 5 * wave('triangle', quarter < 0.5 ? quarter + 0.5 : quarter - 0.5, step);
        outputs[3] = -5 * wave('sawtooth', phase, step);
        outputs[4] = 5 * wave('square', phase, step, 0.5 + clamp(inputs[4] / 10, -1, 1) * 0.45);
        outputs[5] = 5 * wave('square', (phase + (low ? 1 : 0)) / 2, step / 2);
        phase += step;
        if (phase >= 1) { phase -= 1; low = !low; }
      },
      view(target) { target[0] = shape; return 1; },
    };
  },
  draw(c, w, h, s) {
    const cycles = 3 * 2 ** (s.knobs.octave / 3 + s.knobs.tune / 24);
    line(c, w, h, x => 0.75 * shaped(shapeOf(s), (x * cycles + s.time * 0.25) % 1, 0.01));
  },
  face: {
    ground: '#8f2a20', ink: '#ffe9c9', art,
    knobs: { tune: { x: X, y: Y, r: 32 }, octave: { x: 38, y: 70, r: 14 }, fine: { x: WIDE - 38, y: 70, r: 14 }, shape: { x: 38, y: 148, r: 14 }, fm: { x: WIDE - 38, y: 148, r: 14 } },
    // The wave at Out, above its jack like the others, and shaped as it is now.
    live: {
      x: 12, y: 198, w: 36, h: 28,
      draw(c, w, h, s) {
        c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineJoin = 'round'; c.beginPath();
        for (let x = 2; x <= w - 2; x += 0.5) { const y = h / 2 - 8 * shaped(shapeOf(s), ((x - 2) / 16) % 1, 0.03); if (x > 2) c.lineTo(x, y); else c.moveTo(x, y); }
        c.stroke();
      },
    },
  },
};
