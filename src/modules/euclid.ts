import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, GREY, WHITE, dot } from './draw.ts';
import { Edge } from './parts.ts';

const whole = (id: string, label: string, help: string, min: number, max: number, value: number) => ({ id, label, help, min, max, default: value, step: 1 });
// Hits spread as evenly over the steps as they will go.
const hit = (step: number, steps: number, hits: number, turn: number) => {
  const some = Math.min(hits, steps);
  return ((step + turn) % steps) * some % steps < some;
};

export const euclid: ModuleDef = {
  type: 'euclid', name: 'Euclid', job: 'time', width: 220,
  help: "Spreads a number of hits as evenly as it can over a number of steps. Many of the world's rhythms work this way.",
  tryThis: 'Try 3 hits in 8 steps on a kick, and 5 in 16 on a hat.',
  knobs: [
    whole('steps', 'Steps', 'How many steps go round before it repeats.', 1, 16, 8),
    whole('hits', 'Hits', 'How many of the steps are hits.', 0, 16, 3),
    whole('turn', 'Turn', 'Turns the pattern round so it starts somewhere else.', 0, 15, 0),
  ],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Moves the rhythm on one step with each pulse.', help: 'Moves one step on each pulse. Empty, it runs in sixteenths at the tempo.' },
    { id: 'reset', label: 'Reset', signal: 'gate', does: 'Sends the rhythm back to its first step.', help: 'A pulse here sends it back to the first step.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'gate', help: 'A pulse on each hit. Plug it into a drum or an envelope.' }],
  create: ({ transport }) => {
    const clock = new Edge(), reset = new Edge();
    let step = -1, next = 0, base = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        const steps = Math.round(knobs[0]), back = reset.rose(inputs[1]), ticked = clock.rose(inputs[0]);
        let high = false;
        if (connected[0]) {
          if (back) next = 0;
          if (ticked) { step = next % steps; next = step + 1; }
          high = inputs[0] > 1;
        } else if (transport.playing) {
          const position = transport.beat * 4 + 1e-9;
          if (back) base = Math.floor(position);
          if (base > position) base = 0;
          step = (Math.floor(position) - base) % steps;
          next = step + 1;
          high = position % 1 < 0.5;
        } else { step = -1; base = 0; }
        outputs[0] = high && step >= 0 && hit(step, steps, Math.round(knobs[1]), Math.round(knobs[2])) ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = step; return 1; },
    };
  },
  draw(c, w, h, s) {
    const { steps, hits, turn } = s.knobs, r = h / 2 - 14, now = s.view.length ? s.view[0] : -1;
    for (let n = 0; n < steps; n++) {
      const angle = n / steps * Math.PI * 2 - Math.PI / 2, on = hit(n, steps, hits, turn);
      dot(c, w / 2 + Math.cos(angle) * r, h / 2 + Math.sin(angle) * r, on ? 7 : 4, n === now ? WHITE : on ? AMBER : GREY);
    }
  },
};
