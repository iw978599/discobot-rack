import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { WHITE, dot, line } from './draw.ts';
import { Edge } from './parts.ts';

export const quickEnvelope: ModuleDef = {
  type: 'quick-envelope', name: 'Quick Envelope', job: 'move', width: 240,
  help: 'A rise and a fall, set off by a pulse. Simpler than the Envelope, and it can go round and round by itself.',
  tryThis: 'Try Loop on, for an LFO whose shape you can lean one way or the other.',
  knobs: [
    { id: 'rise', label: 'Rise', help: 'How long it takes to go up.', min: 1, max: 5000, default: 3, step: 1, curve: 'exp', unit: 'ms' },
    { id: 'fall', label: 'Fall', help: 'How long it takes to come down.', min: 2, max: 10000, default: 250, step: 1, curve: 'exp', unit: 'ms' },
    { id: 'loop', label: 'Loop', help: 'On, it starts again each time it is done.', min: 0, max: 1, default: 0, step: 1, options: ['Off', 'On'] },
  ],
  inputs: [{ id: 'trigger', label: 'Trigger', signal: 'gate', does: 'Sets off the rise and fall with each pulse.', help: 'Starts it on each pulse. How long the pulse lasts makes no difference.' }],
  outputs: [
    { id: 'out', label: 'Out', signal: 'move', help: 'The rise and fall, from 0 to 10 volts. Plug it into a Move input.' },
    { id: 'end', label: 'End', signal: 'gate', help: 'A pulse when it is done. Plug it into something that should happen next.' },
  ],
  create: ({ sampleRate }) => {
    const trigger = new Edge(), long = Math.round(sampleRate * 0.005);
    let level = 0, stage = 0, place = 0, end = 0;
    return {
      process(inputs, outputs, knobs) {
        const ms = sampleRate / 1000;
        // Set off part way down, it goes up from where it is.
        if (trigger.rose(inputs[0]) || (stage === 0 && knobs[2] > 0.5)) { stage = 1; place = level; }
        if (stage === 1) { place += 1 / (knobs[0] * ms); level = place; if (place >= 1) { level = 1; stage = 2; place = 1; } }
        else if (stage === 2) { place -= 1 / (knobs[1] * ms); level = Math.max(0, place) ** 2; if (place <= 0) { level = 0; stage = 0; end = long; } }
        outputs[0] = level * 10; outputs[1] = end > 0 ? GATE_VOLTS : 0;
        if (end > 0) end--;
      },
      view(target) { target[0] = level; target[1] = stage; return 2; },
    };
  },
  draw(c, w, h, s) {
    const size = (ms: number) => Math.log10(1 + ms / 5), up = size(s.knobs.rise), top = 0.06 + 0.8 * up / (up + size(s.knobs.fall) + 0.2);
    line(c, w, h, x => (x < top ? x / top : Math.max(0, 1 - (x - top) / (0.96 - top)) ** 2) * 1.8 - 0.9);
    const [level = 0, stage = 0] = s.view;
    if (stage) dot(c, (stage === 1 ? top * level : top + (0.96 - top) * (1 - Math.sqrt(level))) * w, h / 2 - (level * 1.8 - 0.9) * (h / 2 - 6), 5, WHITE);
  },
};
