import { Noise, fastSinTurns } from '../engine/dsp.ts';
import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { DIM, trace } from './draw.ts';
import { Edge, Trace } from './parts.ts';

export const random: ModuleDef = {
  type: 'random', name: 'Random', job: 'move', width: 200,
  help: 'Voltages nobody planned: one that drifts, one that jumps, and a pulse that comes and goes.',
  tryThis: 'Try Smooth, very slowly, on anything that sounds too regular.',
  knobs: [{ id: 'rate', label: 'Rate', help: 'How often it picks somewhere new to go.', min: 0.05, max: 40, default: 2, step: 0.01, curve: 'exp', unit: 'Hz' }],
  inputs: [{ id: 'clock', label: 'Clock', signal: 'gate', does: 'Makes Random pick a new value with each pulse.', help: 'Picks on each pulse. Empty, it keeps its own time at Rate.' }],
  outputs: [
    { id: 'smooth', label: 'Smooth', signal: 'move', help: 'Drifts from one value to the next, between -5 and 5 volts.' },
    { id: 'steps', label: 'Steps', signal: 'move', help: 'Jumps from one value to the next.' },
    { id: 'maybe', label: 'Maybe', signal: 'gate', help: 'Open about half of the time, at random.' },
  ],
  create: ({ seed, sampleRate }) => {
    const noise = new Noise(seed), clock = new Edge(), smooth = new Trace(96, 400), steps = new Trace(96, 400);
    let from = 0, to = noise.next() * 5, phase = 0, since = 0, gap = sampleRate / 2, maybe = false;
    return {
      process(inputs, outputs, knobs, connected) {
        since++;
        const ticked = clock.rose(inputs[0]);
        if (connected[0]) { if (ticked) { gap = Math.max(64, since); since = 0; } phase = Math.min(1, since / gap); } else phase += knobs[0] / sampleRate;
        if (connected[0] ? ticked : phase >= 1) {
          // From wherever it had got to, so that an uneven clock does not make it jump.
          from = outputs[0]; to = noise.next() * 5; maybe = noise.next() > 0;
          phase = connected[0] ? 0 : phase - 1;
        }
        outputs[0] = from + (to - from) * (0.5 + 0.5 * fastSinTurns(phase / 2 - 0.25));
        outputs[1] = to; outputs[2] = maybe ? GATE_VOLTS : 0;
        smooth.push(outputs[0]); steps.push(to);
      },
      view: target => steps.view(target, smooth.view(target)),
    };
  },
  draw(c, w, h, s) { const half = s.view.length / 2; trace(c, w, h, s.view.subarray(half), 5.5, DIM); trace(c, w, h, s.view.subarray(0, half)); },
};
