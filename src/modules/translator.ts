import type { ModuleDef } from '../engine/types.ts';
import { Listener, say } from './describe.ts';
import { DIM, trace, words } from './draw.ts';
import { Trace } from './parts.ts';

export const translator: ModuleDef = {
  type: 'translator', name: 'Translator', job: 'ours', width: 236,
  help: 'Listens to any cable and says in plain words what is going through it.',
  tryThis: 'Try each output in the rack, one after another, to learn what they give.',
  knobs: [],
  inputs: [{ id: 'in', label: 'Signal', signal: 'move', does: 'Lets the Translator say what this signal is.', help: 'Any output at all.' }],
  outputs: [{ id: 'same', label: 'Same', signal: 'move', help: 'The same signal, untouched, so you can listen in on a cable without losing it.' }],
  create: ({ sampleRate }) => {
    const listener = new Listener(sampleRate), seen = new Trace(512, 16);
    return {
      process(inputs, outputs) {
        outputs[0] = inputs[0];
        seen.push(inputs[0]); listener.push(inputs[0]);
      },
      view(target) { const n = seen.view(target); target.set(listener.facts(), n); return n + 3; },
    };
  },
  draw(c, w, h, s) {
    const n = s.view.length - 3;
    if (n > 0) trace(c, w, h, s.view.subarray(0, n), 11, DIM);
    words(c, w, h, n > 0 ? say(s.view[n], s.view[n + 1], s.view[n + 2]) : say(0, 0, 0));
  },
};
