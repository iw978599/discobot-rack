import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, GREY, WHITE, bars } from './draw.ts';
import { Edge, clamp } from './parts.ts';

export interface SequencerStep { volts: number; on: boolean }
export interface SequencerData { steps: SequencerStep[] }
export const STEP_MIN = -1, STEP_MAX = 2;

export function sequencerData(data: unknown): SequencerData {
  const given = (data as SequencerData | null)?.steps;
  return {
    steps: Array.from({ length: 8 }, (_, index) => {
      const step = (Array.isArray(given) ? given[index] : null) as Partial<SequencerStep> | null | undefined;
      const volts = typeof step?.volts === 'number' && Number.isFinite(step.volts) ? step.volts : 0;
      return { volts: Math.round(clamp(volts, STEP_MIN, STEP_MAX) * 12) / 12, on: step?.on !== false };
    }),
  };
}

const PER_BEAT = [1, 2, 4];

export const sequencer: ModuleDef = {
  type: 'sequencer', name: 'Sequencer', job: 'time', width: 236,
  help: 'Plays a loop of eight notes. Pitch says which note; Gate says when it starts and stops.',
  tryThis: 'Try dragging a step up to raise its note. Click a step to silence it.',
  knobs: [
    { id: 'speed', label: 'Speed', help: 'How long each step lasts, as a fraction of a bar.', min: 0, max: 2, default: 1, step: 1, options: ['1/4', '1/8', '1/16'] },
    { id: 'steps', label: 'Steps', help: 'How many of the eight steps are played before it starts again.', min: 1, max: 8, default: 8, step: 1 },
    { id: 'length', label: 'Length', help: 'How long each note is held. Short is choppy, long is smooth.', min: 5, max: 100, default: 50, step: 1, unit: '%' },
  ],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Moves the Sequencer on one step with each pulse.', help: 'Plug in a clock to move one step on each pulse. Empty, it follows the tempo.' },
    { id: 'reset', label: 'Reset', signal: 'gate', does: 'Sends the Sequencer back to its first step.', help: 'A pulse here sends it back to the first step.' },
  ],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The note of the step that is playing. Plug it into an oscillator.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Open while a note is held. Plug it into an envelope.' },
  ],
  data: sequencerData(null), checkData: sequencerData,
  create: ({ transport, sampleRate }) => {
    let data = sequencerData(null), step = -1, volts = 0, next = 0, count = 0, since = 0, interval = 0, base = 0;
    const clock = new Edge(), reset = new Edge();
    return {
      setData(value) { data = value as SequencerData; },
      process(inputs, outputs, knobs, connected) {
        const steps = Math.round(knobs[1]), hold = knobs[2] / 100;
        const back = reset.rose(inputs[1]), ticked = clock.rose(inputs[0]);
        let open = false;
        if (connected[0]) {
          since++;
          if (back) next = 0;
          if (ticked) {
            // The first pulses say how long a step is; until then a note lasts as long as its pulse.
            if (count++ > 0) interval = Math.min(since, sampleRate * 4);
            since = 0; step = next % steps; next = step + 1;
          }
          open = step >= 0 && count > 0 && (interval > 0 ? since < interval * hold : inputs[0] > 1);
        } else {
          count = 0; interval = 0;
          if (transport.playing) {
            const position = transport.beat * PER_BEAT[Math.round(knobs[0])] + 1e-9;
            if (back) base = Math.floor(position);
            if (base > position) base = 0;
            step = (Math.floor(position) - base) % steps;
            next = step + 1;
            open = position % 1 < hold;
          } else { step = -1; base = 0; }
        }
        const now = step >= 0 ? data.steps[step] : null;
        if (now?.on) volts = now.volts;
        outputs[0] = volts;
        outputs[1] = open && now?.on ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = step; return 1; },
    };
  },
  draw(c, w, h, s) {
    const { steps } = sequencerData(s.data), playing = s.view.length ? s.view[0] : -1;
    bars(c, w, h, steps.map(step => 0.06 + 0.94 * (step.volts - STEP_MIN) / (STEP_MAX - STEP_MIN)), index =>
      (index >= s.knobs.steps ? GREY : index === playing ? (steps[index].on ? AMBER : WHITE) : steps[index].on ? DIM : GREY));
  },
};
