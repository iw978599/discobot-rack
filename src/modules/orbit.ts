import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, WHITE, dot } from './draw.ts';
import { Edge, amount } from './parts.ts';

const YEARS = [[3, 2, 1], [4, 3, 2], [5, 3, 2], [7, 5, 3]], BARS = [1, 2, 4];
// The outer ones are heavier. Were they alike, the middle one would be pulled equally both ways and never move.
const WEIGHT = [0.5, 1, 1.7], PULL_EVERY = 64, TURN = 2 * Math.PI;

export const orbit: ModuleDef = {
  type: 'orbit', name: 'Orbit', job: 'ours', width: 260,
  help: 'A sequencer made of planets. Each one gives a pulse as it crosses the line at the top, and they tug on each other.',
  tryThis: 'Try the three outputs on three drums, then turn Drift up for rhythms that never quite repeat.',
  knobs: [
    { id: 'speed', label: 'Speed', help: 'How long until the planets are all back where they began.', min: 0, max: 2, default: 1, step: 1, options: ['1 bar', '2 bars', '4 bars'] },
    { id: 'years', label: 'Years', help: 'How many times each planet goes round in that time, the inner one first.', min: 0, max: 3, default: 1, step: 1, options: YEARS.map(years => years.join(':')) },
    amount('drift', 'Drift', 'How hard the planets pull on each other. With none, the rhythm repeats exactly.', 0.2),
  ],
  inputs: [{ id: 'reset', label: 'Reset', signal: 'gate', does: 'Puts the planets back in line.', help: 'A pulse here puts all three planets back at the top.' }],
  outputs: [
    { id: 'a', label: 'A', signal: 'gate', help: 'A pulse each time the inner planet crosses the line.' },
    { id: 'b', label: 'B', signal: 'gate', help: 'A pulse each time the middle planet crosses the line.' },
    { id: 'c', label: 'C', signal: 'gate', help: 'A pulse each time the outer planet crosses the line.' },
    { id: 'pull', label: 'Pull', signal: 'move', help: 'How close together the planets are: 5 volts when they are in line.' },
  ],
  create: ({ transport, sampleRate }) => {
    const reset = new Edge(), turns = new Float64Array(3), pulled = new Float64Array(3), last = new Float64Array(3).fill(-1), left = new Int32Array(3), long = Math.round(sampleRate * 0.03);
    let from = 0, wait = 0, pull = 5;
    return {
      process(inputs, outputs, knobs) {
        if (reset.rose(inputs[0]) || !transport.playing || transport.beat < from) { from = transport.playing ? transport.beat : 0; pulled.fill(0); last.fill(-1); }
        const years = YEARS[Math.round(knobs[1])], great = BARS[Math.round(knobs[0])] * 4;
        if (--wait <= 0) {
          wait = PULL_EVERY;
          // So much of a turn in the time they all take to come back, which is too little for them to lock together.
          const step = 0.5 * knobs[2] * PULL_EVERY / sampleRate * transport.bpm / 60 / great;
          for (let n = 0; n < 3; n++) for (let m = 0; m < 3; m++) if (m !== n && transport.playing) pulled[n] += step * WEIGHT[m] * Math.sin(TURN * (turns[m] - turns[n]));
          pull = 5 * (Math.cos(TURN * (turns[0] - turns[1])) + Math.cos(TURN * (turns[1] - turns[2])) + Math.cos(TURN * (turns[0] - turns[2]))) / 3;
        }
        for (let n = 0; n < 3; n++) {
          turns[n] = (transport.beat - from) / great * years[n] + pulled[n] + 1e-9;
          // Pulled back over the line, it does not count twice.
          if (transport.playing && Math.floor(turns[n]) > last[n]) { last[n] = Math.floor(turns[n]); left[n] = long; }
          outputs[n] = left[n] > 0 ? GATE_VOLTS : 0;
          if (left[n] > 0) left[n]--;
        }
        outputs[3] = pull;
      },
      view(target) { for (let n = 0; n < 3; n++) { target[n] = turns[n] % 1; target[n + 3] = left[n] > 0 ? 1 : 0; } return 6; },
    };
  },
  draw(c, w, h, s) {
    const x = w / 2, y = h / 2 + 2;
    c.strokeStyle = DIM; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, 4); c.stroke();
    dot(c, x, y, 6);
    for (let n = 0; n < 3; n++) {
      const r = 18 + n * 18, angle = ((s.view[n] ?? n * 0.3) - 0.25) * TURN, lit = (s.view[n + 3] ?? 0) > 0;
      c.strokeStyle = DIM; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r, 0, TURN); c.stroke();
      dot(c, x + Math.cos(angle) * r, y + Math.sin(angle) * r, lit ? 8 : 5, lit ? WHITE : AMBER);
    }
  },
};
