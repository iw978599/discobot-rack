import { fastExp2 } from '../engine/dsp.ts';
import { GATE_VOLTS, type DrawState, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, WHITE, dot } from './draw.ts';
import { disc, ring } from './faces.ts';
import { Edge, Stepper, amount, clamp } from './parts.ts';

const YEARS = [[3, 2, 1], [4, 3, 2], [5, 3, 2], [7, 5, 3]], BARS = [1, 2, 4];
// The outer ones are heavier. Were they alike, the middle one would be pulled equally both ways and never move.
const WEIGHT = [0.5, 1, 1.7], PULL_EVERY = 64, TURN = 2 * Math.PI;
// How close together three crossings are when the planets are said to be in line, in seconds.
const TOGETHER = 0.06;

const WIDE = 286, X = WIDE / 2, Y = 130, PATHS = [32, 56, 80], SIZES = [5, 7, 9], COLOURS = [AMBER, '#e9748b', '#7fb8e6'];
const stars = () => {
  let seed = 5, made = '';
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 80; n++) made += disc(chance() * WIDE, chance() * 236, Math.round((0.5 + chance() * 1.1) * 10) / 10, '#fff', Math.round((0.25 + chance() * 0.6) * 100) / 100);
  return made;
};
const art = stars() + `<path d="M${X} ${Y}V38" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.7"/>` + PATHS.map((r, n) => ring(X, Y, r, COLOURS[n], 1.4, 0.65)).join('')
  + disc(X, Y, 13, '#ffe08a') + `<path d="M0 234Q${X} 220 ${WIDE} 234V368H0Z" fill="#121433"/>`;

// Where a planet is, and whether it has just crossed the line.
function planets(s: DrawState, x: number, y: number, path: (n: number) => number, put: (n: number, x: number, y: number, lit: boolean) => void): void {
  for (let n = 0; n < 3; n++) { const angle = ((s.view[n] ?? n * 0.3) - 0.25) * TURN; put(n, x + Math.cos(angle) * path(n), y + Math.sin(angle) * path(n), (s.view[n + 3] ?? 0) > 0); }
}

export const orbit: ModuleDef = {
  type: 'orbit', name: 'Orbit', job: 'ours', width: WIDE,
  help: 'A sequencer made of planets. Each one gives a pulse as it crosses the line at the top, and they tug on each other.',
  tryThis: 'Try the three outputs on three drums, then turn Drift up for rhythms that never quite repeat.',
  knobs: [
    { id: 'speed', label: 'Speed', help: 'How long until the planets are all back where they began.', min: 0, max: 2, default: 1, step: 1, options: ['1 bar', '2 bars', '4 bars'] },
    { id: 'years', label: 'Years', help: 'How many times each planet goes round in that time, the inner one first.', min: 0, max: 3, default: 1, step: 1, options: YEARS.map(years => years.join(':')) },
    amount('drift', 'Drift', 'How hard the planets pull on each other. With none, the rhythm repeats exactly.', 0.2),
    { id: 'length', label: 'Length', help: 'How long each pulse lasts.', min: 5, max: 500, default: 30, step: 1, curve: 'exp', unit: 'ms' },
  ],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Moves the planets on by a sixteenth with each pulse.', help: 'Each pulse is a sixteenth. With nothing here they follow the tempo of the rack.' },
    { id: 'reset', label: 'Reset', signal: 'gate', does: 'Puts the planets back in line.', help: 'A pulse here puts all three planets back at the top.' },
    { id: 'speed', label: 'Speed', signal: 'move', does: 'Hurries the planets along, and slows them down.', help: 'Twice as fast at 5 volts, and half as fast at -5.' },
    { id: 'drift', label: 'Drift', signal: 'move', does: 'Makes the planets pull on each other more.', help: 'Moves the Drift knob for you.' },
    { id: 'hold', label: 'Hold', signal: 'gate', does: 'Stops time for the planets while it is open.', help: 'While this is open the planets stay where they are.' },
  ],
  outputs: [
    { id: 'a', label: 'A', signal: 'gate', help: 'A pulse each time the inner planet crosses the line.' },
    { id: 'b', label: 'B', signal: 'gate', help: 'A pulse each time the middle planet crosses the line.' },
    { id: 'c', label: 'C', signal: 'gate', help: 'A pulse each time the outer planet crosses the line.' },
    { id: 'any', label: 'Any', signal: 'gate', help: 'A pulse whichever planet crosses: a busy rhythm from one cable.' },
    { id: 'all', label: 'Line up', signal: 'gate', help: 'A pulse only when all three cross together. Good for a crash, or a new chord.' },
    { id: 'pull', label: 'Pull', signal: 'move', help: 'How close together the planets are: 5 volts when they are in line.' },
  ],
  create: ({ transport, sampleRate }) => {
    const reset = new Edge(), stepper = new Stepper(), turns = new Float64Array(3), pulled = new Float64Array(3), last = new Float64Array(3).fill(-1), left = new Int32Array(3), since = new Float64Array(3).fill(1e9);
    let from = 0, wait = 0, pull = 5, any = 0, all = 0, met = 1e9;
    return {
      process(inputs, outputs, knobs, connected) {
        const clocked = connected[0] === 1, beatStep = transport.bpm / 60 / sampleRate, back = reset.rose(inputs[1]);
        if (clocked) stepper.tick(transport, 4, inputs[0], 1, 0);
        const now = clocked ? Math.max(0, stepper.step + Math.min(0.999, stepper.phase)) / 4 : transport.beat, going = clocked ? stepper.step >= 0 : transport.playing;
        if (back || !going || now < from) { from = going ? now : 0; pulled.fill(0); last.fill(-1); since.fill(1e9); }
        // Time held back, or hurried, is made by moving when it all began.
        else if (inputs[4] > 1) from += beatStep;
        else if (inputs[2] !== 0) from -= beatStep * (fastExp2(clamp(inputs[2], -10, 10) / 5) - 1);
        const years = YEARS[Math.round(knobs[1])], great = BARS[Math.round(knobs[0])] * 4, long = Math.round(sampleRate * knobs[3] / 1000);
        if (--wait <= 0) {
          wait = PULL_EVERY;
          // So much of a turn in the time they all take to come back, which is too little for them to lock together.
          const step = 0.5 * clamp(knobs[2] + inputs[3] / 10, 0, 1) * PULL_EVERY / sampleRate * transport.bpm / 60 / great;
          for (let n = 0; n < 3; n++) for (let m = 0; m < 3; m++) if (m !== n && going && inputs[4] <= 1) pulled[n] += step * WEIGHT[m] * Math.sin(TURN * (turns[m] - turns[n]));
          pull = 5 * (Math.cos(TURN * (turns[0] - turns[1])) + Math.cos(TURN * (turns[1] - turns[2])) + Math.cos(TURN * (turns[0] - turns[2]))) / 3;
        }
        for (let n = 0; n < 3; n++) {
          turns[n] = (now - from) / great * years[n] + pulled[n] + 1e-9;
          since[n]++;
          // Pulled back over the line, it does not count twice.
          if (going && Math.floor(turns[n]) > last[n]) { last[n] = Math.floor(turns[n]); left[n] = any = long; since[n] = 0; }
          outputs[n] = left[n] > 0 ? GATE_VOLTS : 0;
          if (left[n] > 0) left[n]--;
        }
        const near = TOGETHER * sampleRate;
        met++;
        if (since[0] < near && since[1] < near && since[2] < near && met > near * 2) { met = 0; all = long; }
        outputs[3] = any > 0 ? GATE_VOLTS : 0;
        outputs[4] = all > 0 ? GATE_VOLTS : 0;
        if (any > 0) any--;
        if (all > 0) all--;
        outputs[5] = pull;
      },
      view(target) { for (let n = 0; n < 3; n++) { target[n] = turns[n] % 1; target[n + 3] = left[n] > 0 ? 1 : 0; } return 6; },
    };
  },
  draw(c, w, h, s) {
    const x = w / 2, y = h / 2 + 2, path = (n: number) => 18 + n * 18;
    c.strokeStyle = DIM; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, 4); c.stroke();
    dot(c, x, y, 6);
    for (let n = 0; n < 3; n++) { c.strokeStyle = DIM; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, path(n), 0, TURN); c.stroke(); }
    planets(s, x, y, path, (_n, px, py, lit) => dot(c, px, py, lit ? 8 : 5, lit ? WHITE : AMBER));
  },
  face: {
    ground: '#20245a', ink: '#e9ebff', art,
    knobs: { speed: { x: 30, y: 64, r: 13 }, years: { x: WIDE - 30, y: 64, r: 13 }, drift: { x: 30, y: 188, r: 13 }, length: { x: WIDE - 30, y: 188, r: 13 } },
    live: {
      x: X - 96, y: Y - 96, w: 192, h: 192,
      draw: (c, w, h, s) => planets(s, w / 2, h / 2, n => PATHS[n], (n, x, y, lit) => { c.globalAlpha = lit ? 0.5 : 0.22; dot(c, x, y, SIZES[n] + (lit ? 8 : 5), COLOURS[n]); c.globalAlpha = 1; dot(c, x, y, SIZES[n], lit ? '#fff' : COLOURS[n]); }),
    },
  },
};
