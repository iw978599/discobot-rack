import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, dot } from './draw.ts';
import { amount } from './parts.ts';

const PER_BEAT = [0.25, 0.5, 1, 2, 4];

export const clock: ModuleDef = {
  type: 'clock', name: 'Clock', job: 'time', width: 180,
  help: 'Sends out steady pulses in time with the tempo. Other modules step along to it.',
  tryThis: 'Try two clocks at different speeds, one into a sequencer and one into a drum.',
  knobs: [
    { id: 'speed', label: 'Speed', help: 'How often it pulses, as a fraction of a bar.', min: 0, max: 4, default: 2, step: 1, options: ['1 bar', '1/2', '1/4', '1/8', '1/16'] },
    amount('swing', 'Swing', 'Makes every other pulse late, for a loping feel.', 0),
  ],
  inputs: [],
  outputs: [
    { id: 'out', label: 'Out', signal: 'gate', help: 'The pulses. Plug them into a Clock or Trigger input.' },
    { id: 'reset', label: 'Reset', signal: 'gate', help: 'One pulse when you press Play. It lines other modules up on the first beat.' },
  ],
  create: ({ transport, sampleRate }) => {
    let wasPlaying = false, reset = 0, open = false, count = 0;
    return {
      process(_inputs, outputs, knobs) {
        if (transport.playing && !wasPlaying) reset = Math.round(sampleRate * 0.005);
        wasPlaying = transport.playing;
        const position = transport.beat * PER_BEAT[Math.round(knobs[0])] + 1e-9, pair = position % 2, late = 1 + knobs[1] / 3;
        open = transport.playing && (pair < 0.5 || (pair >= late && pair < late + 0.5));
        count = Math.floor(position);
        outputs[0] = open ? GATE_VOLTS : 0;
        outputs[1] = reset > 0 ? GATE_VOLTS : 0;
        if (reset > 0) reset--;
      },
      view(target) { target[0] = open ? 1 : 0; target[1] = count % 4; return 2; },
    };
  },
  draw(c, w, h, s) {
    const [open = 0, count = 0] = s.view;
    for (let n = 0; n < 4; n++) {
      const x = w * (0.14 + n * 0.22) + (n % 2 ? s.knobs.swing * 10 : 0), lit = open > 0 && count === n;
      dot(c, x, h / 2, lit ? 14 : 8, lit ? AMBER : DIM);
    }
  },
};
