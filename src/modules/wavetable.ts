import { fastExp2, fastSinTurns } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { line } from './draw.ts';
import { amount, clamp } from './parts.ts';

// Four sets of five waves, each wave given as how loud its harmonics are. A wave is kept with fewer
// and fewer harmonics, so that however high the note none is above what can be heard.
const FRAMES = 5, SIZE = 512, MOST = 64, MIPS = 7;
const around = (h: number, centre: number, wide: number) => Math.exp(-(((h - centre) / wide) ** 2));
const SETS: Array<[name: string, loudness: (frame: number, h: number) => number]> = [
  ['Organ', (frame, h) => { const at = [1, 2, 3, 4, 6, 8, 10, 12].indexOf(h); return at < 0 ? 0 : at === 0 ? 1 : clamp(frame * 2 - at + 1.5, 0, 1) * (0.9 - at * 0.06); }],
  ['Voice', (frame, h) => 0.5 / h + around(h, [5, 3.5, 2, 3, 2.4][frame], 1.3) + 0.6 * around(h, [9, 14, 18, 7, 5.5][frame], 1.8) + 0.2 * around(h, 22, 3)],
  ['Digital', (frame, h) => Math.abs(Math.sin(Math.PI * h * [0.5, 0.33, 0.2, 0.11, 0.06][frame])) / h + (frame > 2 && h > 6 && h % 3 === 0 ? 0.12 : 0)],
  ['Bells', (frame, h) => (h === 1 ? 0.8 : [0, 0, 3, 7, 9, 13, 17, 22, 29].includes(h) ? 0.7 / (1 + Math.abs(h - 3 - frame * 5) * 0.4) : 0)],
];
const built: Array<Float32Array | undefined> = [];

function tables(set: number): Float32Array {
  let data = built[set];
  if (data) return data;
  data = new Float32Array(FRAMES * MIPS * SIZE);
  const sine = Float32Array.from({ length: SIZE }, (_, n) => Math.sin(2 * Math.PI * n / SIZE));
  for (let frame = 0; frame < FRAMES; frame++) {
    // Equally loud, whatever is in them.
    let power = 0;
    for (let h = 1; h <= MOST; h++) power += SETS[set][1](frame, h) ** 2 / 2;
    for (let mip = 0; mip < MIPS; mip++) {
      const at = (frame * MIPS + mip) * SIZE;
      for (let h = 1; h <= MOST >> mip; h++) {
        const loud = SETS[set][1](frame, h) * 0.42 / Math.sqrt(power);
        if (loud > 0.0005) for (let n = 0; n < SIZE; n++) data[at + n] += sine[n * h % SIZE] * loud;
      }
    }
  }
  return built[set] = data;
}

export const wavetable: ModuleDef = {
  type: 'wavetable', name: 'Wavetable', job: 'make', width: 240,
  help: 'An oscillator with a row of different waves, and a knob that slides from one to the next.',
  tryThis: 'Try a slow LFO on Move, with the Voice set.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the tone up or down by whole octaves.', min: -3, max: 3, default: 0, step: 1 },
    { id: 'set', label: 'Set', help: 'Which row of waves to use.', min: 0, max: 3, default: 1, step: 1, options: SETS.map(([name]) => name) },
    amount('position', 'Position', 'Where in the row it is.', 0.3),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Wavetable which note to sound.', help: 'Which note to play.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Slides through the row of waves.', help: 'Moves the Position knob for you. Try an LFO.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The tone. Plug it into a filter, or straight into Output.' }],
  create: ({ sampleRate }) => {
    let phase = 0, position = 0, set = -1, data = tables(1);
    return {
      process(inputs, outputs, knobs) {
        if (knobs[1] !== set) { set = knobs[1]; data = tables(Math.round(set)); }
        const step = clamp(C4_HZ * fastExp2(inputs[0] + Math.round(knobs[0])) / sampleRate, 0, 0.45);
        position = clamp(knobs[2] + inputs[1] / 10, 0, 1);
        let mip = 0;
        while (mip < MIPS - 1 && (MOST >> mip) * step > 0.45) mip++;
        const place = position * (FRAMES - 1), frame = Math.min(FRAMES - 2, Math.floor(place)), blend = place - frame;
        const at = phase * SIZE, n = Math.floor(at), next = n + 1 === SIZE ? 0 : n + 1, between = at - n;
        const a = (frame * MIPS + mip) * SIZE, b = a + MIPS * SIZE;
        const one = data[a + n] + (data[a + next] - data[a + n]) * between, two = data[b + n] + (data[b + next] - data[b + n]) * between;
        outputs[0] = 5 * (one + (two - one) * blend);
        phase += step; if (phase >= 1) phase -= 1;
      },
      view(target) { target[0] = position; return 1; },
    };
  },
  draw(c, w, h, s) {
    const loud = SETS[Math.round(s.knobs.set)][1], place = (s.view.length ? s.view[0] : s.knobs.position) * (FRAMES - 1), frame = Math.min(FRAMES - 2, Math.floor(place)), blend = place - frame;
    const parts = Array.from({ length: 24 }, (_, n) => loud(frame, n + 1) * (1 - blend) + loud(frame + 1, n + 1) * blend), whole = Math.sqrt(parts.reduce((sum, part) => sum + part * part, 0));
    line(c, w, h, x => parts.reduce((sum, part, n) => sum + part * fastSinTurns((x * 2 + s.time * 0.2) * (n + 1)), 0) / whole * 0.5);
  },
};
