import { Noise } from '../engine/dsp.ts';
import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, WHITE } from './draw.ts';
import { Edge, Stepper, amount, clamp } from './parts.ts';

// What each step held: a note in volts, or one of these.
const REST = -100, HOLD = -99;
const MEMORY = [8, 16, 32], SHOWN = 12;

export const parrot: ModuleDef = {
  type: 'parrot', name: 'Parrot', job: 'ours', width: 290,
  help: 'Listens to a tune, learns which notes follow which, then plays its own version of it.',
  tryThis: 'Try it on a lane from Discobot, or after a Sequencer, with Wander at about a third.',
  knobs: [
    amount('wander', 'Wander', 'How often it makes up its own mind. At nothing, it repeats exactly what it heard.', 0.35),
    { id: 'memory', label: 'Memory', help: 'How many steps it remembers.', min: 0, max: 2, default: 1, step: 1, options: MEMORY.map(steps => `${steps}`) },
    { id: 'learn', label: 'Learn', help: 'Listen: it goes on learning. Keep: it plays from what it knows already, whatever comes in.', min: 0, max: 1, default: 0, step: 1, options: ['Listen', 'Keep'] },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Gives the Parrot the notes to learn.', help: 'The tune to learn from.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Tells the Parrot when each note begins and ends.', help: 'When the notes of the tune begin and end.' },
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Sets the steps the Parrot hears and plays in.', help: 'Moves one step on each pulse. Empty, it works in sixteenths at the tempo.' },
  ],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The Parrot\'s own tune. Until it has heard enough, the tune it is hearing.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Open for each of its notes.' },
  ],
  create: ({ seed, transport, sampleRate }) => {
    const random = new Noise(seed), stepper = new Stepper(), gate = new Edge(), memory = new Float64Array(32).fill(REST), long = new Uint8Array(32), shown = new Float64Array(SHOWN * 2).fill(REST);
    const chance = () => (random.next() + 1) / 2;
    let heard = REST, early = REST, count = 0, known = 0, saying = REST, sayingLong = 0, volts = 0, rest = 0, size = 16, wasHigh = false;
    function remember(high: boolean) {
      const at = count % size;
      memory[at] = heard === REST && high ? HOLD : heard;
      long[at] = high ? 1 : 0;
      shown.copyWithin(0, 1, SHOWN); shown[SHOWN - 1] = memory[at];
    }
    function choose(at: number, wander: number) {
      if (chance() < wander) {
        // After what it has just said, it says something that it has heard follow that.
        let found = -1, options = 0;
        for (let n = 0; n < size; n++) if (memory[n] === saying && chance() * ++options < 1) found = (n + 1) % size;
        at = found >= 0 ? found : Math.floor(chance() * (size - 0.001));
      }
      saying = memory[at]; sayingLong = long[at];
      if (saying > HOLD) { volts = saying; rest = Math.round(sampleRate * 0.001); }
      shown.copyWithin(SHOWN, SHOWN + 1, SHOWN * 2); shown[SHOWN * 2 - 1] = saying;
    }
    return {
      process(inputs, outputs, knobs, connected) {
        const wanted = MEMORY[Math.round(knobs[1])], keep = knobs[2] > 0.5, high = inputs[1] > 1;
        if (wanted !== size) { size = wanted; memory.fill(REST); known = 0; }
        const before = stepper.step;
        stepper.tick(transport, 4, inputs[2], connected[2], 0);
        // How a step ended is how the gate was just before this one, whose own note may already have begun.
        if (stepper.fresh) {
          if (before >= 0) { if (!keep) { remember(wasHigh); known++; } count++; }
          heard = early; early = REST;
          if (known >= size || keep) choose(count % size, knobs[0]);
        } else if (stepper.step < 0) saying = REST;
        // A note just ahead of its step belongs to it.
        if (gate.rose(inputs[1])) { if (stepper.phase > 0.88 && !stepper.fresh) early = inputs[0]; else heard = inputs[0]; }
        wasHigh = high;
        if (known >= size || keep) {
          const open = saying === REST ? false : sayingLong ? stepper.phase < 1 : stepper.phase < 0.6;
          outputs[0] = volts; outputs[1] = open && rest === 0 ? GATE_VOLTS : 0;
          if (rest > 0) rest--;
        } else { outputs[0] = volts = inputs[0]; outputs[1] = high ? GATE_VOLTS : 0; }
      },
      view(target) { target.set(shown); target[SHOWN * 2] = clamp(known / size, 0, 1); return SHOWN * 2 + 1; },
    };
  },
  draw(c, w, h, s) {
    // What it heard on the left, and what it says on the right.
    const each = (w - 20) / (SHOWN * 2), learnt = s.view[SHOWN * 2] ?? 0;
    for (let n = 0; n < SHOWN * 2; n++) {
      const note = s.view[n] ?? REST;
      if (note <= HOLD) continue;
      c.fillStyle = n < SHOWN ? WHITE : AMBER;
      c.fillRect(8 + n * each + (n < SHOWN ? 0 : 4), h / 2 - clamp(note, -2, 2) / 2 * (h / 2 - 22) - 4, each - 2, 8);
    }
    c.fillStyle = DIM; c.fillRect(w / 2 - 1, 8, 2, h - 24); c.fillRect(8, h - 10, w - 16, 3);
    c.fillStyle = AMBER; c.fillRect(8, h - 10, (w - 16) * learnt, 3);
  },
};
