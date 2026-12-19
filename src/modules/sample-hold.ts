import { Noise } from '../engine/dsp.ts';
import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Approach, Edge, Trace, amount } from './parts.ts';

export const sampleHold: ModuleDef = {
  type: 'sample-hold', name: 'Sample and hold', job: 'move', width: 216,
  help: 'Catches a voltage each time it is triggered and keeps it until the next. With In empty, it catches random ones.',
  tryThis: 'Try it into a filter, triggered by a clock, for a bubbling robot.',
  knobs: [amount('glide', 'Glide', 'Slides to each new value in place of jumping.', 0)],
  inputs: [
    { id: 'in', label: 'In', signal: 'move', does: 'Gives Sample and hold the voltage to catch from.', help: 'What to catch from. Empty, it picks at random.' },
    { id: 'trigger', label: 'Trigger', signal: 'gate', does: 'Makes Sample and hold catch a new value with each pulse.', help: 'Catches a new value on each pulse.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'move', help: 'The value it caught.' }],
  create: ({ seed, sampleRate }) => {
    const edge = new Edge(), random = new Noise(seed), slide = new Approach(sampleRate), seen = new Trace(128, 750);
    let held = 0, now = 0;
    return {
      process(inputs, outputs, knobs, connected) {
        if (edge.rose(inputs[1])) held = connected[0] ? inputs[0] : random.next() * 5;
        now = knobs[0] === 0 ? held : now + (held - now) * slide.at(knobs[0] * 1000);
        outputs[0] = now;
        seen.push(now);
      },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view),
};
