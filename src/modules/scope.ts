import type { ModuleDef } from '../engine/types.ts';
import { AMBER, WHITE, trace } from './draw.ts';
import { amount } from './parts.ts';

const POINTS = 256;

export const scope: ModuleDef = {
  type: 'scope', name: 'Scope', job: 'connect', width: 250,
  help: 'Draws the shape of one or two signals, so you can see what you are hearing.',
  tryThis: 'Try an oscillator in A and turn its Shape.',
  knobs: [
    amount('time', 'Time', 'How much time fits across the screen. Left for sounds, right for slow movements.', 0.3),
    amount('height', 'Height', 'How tall the signals are drawn.', 0.5),
  ],
  inputs: [
    { id: 'a', label: 'A', signal: 'sound', does: 'Draws this signal on the Scope in amber.', help: 'The first signal, in amber. The picture starts where it rises.' },
    { id: 'b', label: 'B', signal: 'sound', does: 'Draws this signal on the Scope in white.', help: 'The second signal, in white.' },
  ],
  outputs: [],
  create: ({ sampleRate }) => {
    const shown = new Float32Array(POINTS * 2), taking = new Float32Array(POINTS * 2);
    let at = -1, gap = 1, phase = 0, before = 0, waited = 0, knob = -1;
    return {
      process(inputs, _outputs, knobs) {
        if (knobs[0] !== knob) { knob = knobs[0]; gap = Math.max(1, Math.round(0.002 * 1000 ** knob * sampleRate / POINTS)); }
        const a = inputs[0];
        if (at < 0) {
          // Waits for A to rise through nothing, but not for ever.
          if ((before < 0 && a >= 0) || ++waited > sampleRate / 10) { at = 0; phase = 0; waited = 0; }
        }
        before = a;
        if (at < 0 || phase-- > 0) return;
        phase = gap - 1;
        taking[at] = a; taking[POINTS + at] = inputs[1];
        if (++at === POINTS) { shown.set(taking); at = -1; }
      },
      view(target) { target.set(shown); return POINTS * 2; },
    };
  },
  draw(c, w, h, s) {
    const scale = 24 * 0.1 ** s.knobs.height;
    trace(c, w, h, s.view.subarray(POINTS), scale, WHITE);
    trace(c, w, h, s.view.subarray(0, POINTS), scale, AMBER);
  },
};
