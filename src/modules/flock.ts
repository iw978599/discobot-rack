import { Noise, fastExp2, fastSinTurns, fastTanh } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { AMBER, WHITE } from './draw.ts';
import { amount, clamp } from './parts.ts';

const BIRDS = 24;
// How often the birds move, and how often their sound catches up with them.
const FLAP_HZ = 60, GLIDE_EVERY = 64;

export const flock: ModuleDef = {
  type: 'flock', name: 'Flock', job: 'ours', width: 236,
  help: 'A flock of tiny oscillators. Left alone they swarm; turn up Follow and they gather onto your note.',
  tryThis: 'Try moving Follow with an LFO or an envelope.',
  knobs: [
    amount('follow', 'Follow', 'How closely the birds keep together. At the top they all sing your note.', 0.55),
    amount('spread', 'Spread', 'How far from your note a bird may stray when it is not following.', 0.5),
    amount('speed', 'Speed', 'How fast the birds fly.', 0.4),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells the Flock which note to gather around.', help: 'The note the flock gathers around.' },
    { id: 'follow', label: 'Follow', signal: 'move', does: 'Gathers the Flock together and lets it scatter.', help: 'Moves the Follow knob for you.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'Birds on the left of the screen are louder here.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'Birds on the right of the screen are louder here.' },
  ],
  create: ({ seed, sampleRate }) => {
    const random = new Noise(seed), each = () => Float64Array.from({ length: BIRDS }, () => (random.next() + 1) / 2);
    const x = each(), y = each(), heading = each().map(turn => turn * 2 * Math.PI), phase = each();
    const step = new Float64Array(BIRDS), left = new Float64Array(BIRDS).fill(0.7), right = new Float64Array(BIRDS).fill(0.7), strayed = new Float64Array(BIRDS);
    const flapEvery = Math.round(sampleRate / FLAP_HZ);
    let flap = 0, glide = 0, wind = 0, follow = 0;

    function fly(speed: number) {
      let cos = 0, sin = 0;
      for (let n = 0; n < BIRDS; n++) { cos += Math.cos(heading[n]); sin += Math.sin(heading[n]); }
      wind += 0.7 / FLAP_HZ;
      const way = Math.atan2(sin, cos) + Math.sin(wind) * 0.5, far = 0.002 + speed * 0.008;
      for (let n = 0; n < BIRDS; n++) {
        heading[n] += Math.sin(way - heading[n]) * follow * 0.1 + random.next() * 0.25 * (1 - follow);
        x[n] = (x[n] + Math.cos(heading[n]) * far + 1) % 1;
        y[n] = (y[n] + Math.sin(heading[n]) * far * 1.6 + 1) % 1;
      }
    }
    return {
      process(inputs, outputs, knobs) {
        follow = clamp(knobs[0] + inputs[1] / 10, 0, 1);
        if (--flap <= 0) { flap = flapEvery; fly(knobs[2]); }
        if (--glide <= 0) {
          glide = GLIDE_EVERY;
          // Even together they are a hair apart, as voices are.
          const reach = knobs[1] * (1 - follow) ** 2 + 0.003;
          for (let n = 0; n < BIRDS; n++) {
            // A wave across the square, not the place itself, so that flying off one edge and on at the other is no jump.
            strayed[n] += (fastSinTurns(y[n]) * reach - strayed[n]) * 0.05;
            step[n] = Math.min(0.45, C4_HZ * fastExp2(inputs[0] + strayed[n]) / sampleRate);
            const turn = (1 + fastSinTurns(x[n] - 0.25)) / 8;
            left[n] += (fastSinTurns(turn + 0.25) - left[n]) * 0.05;
            right[n] += (fastSinTurns(turn) - right[n]) * 0.05;
          }
        }
        let l = 0, r = 0;
        for (let n = 0; n < BIRDS; n++) {
          phase[n] += step[n]; if (phase[n] >= 1) phase[n] -= 1;
          const tone = fastSinTurns(phase[n]);
          l += tone * left[n]; r += tone * right[n];
        }
        outputs[0] = 7 * fastTanh(l * 0.14); outputs[1] = 7 * fastTanh(r * 0.14);
      },
      view(target) { for (let n = 0; n < BIRDS; n++) { target[n * 3] = x[n]; target[n * 3 + 1] = y[n]; target[n * 3 + 2] = heading[n]; } return BIRDS * 3; },
    };
  },
  draw(c, w, h, s) {
    for (let n = 0; n + 2 < s.view.length; n += 3) {
      c.save(); c.translate(s.view[n] * w, s.view[n + 1] * h); c.rotate(s.view[n + 2]);
      c.fillStyle = n % 15 ? AMBER : WHITE;
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, 4); c.lineTo(-5, -4); c.fill(); c.restore();
    }
  },
};
