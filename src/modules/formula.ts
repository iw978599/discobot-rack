import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { FORMULA_MOST, Runner, readFormula } from './formula-language.ts';
import { Trace, amount, clamp } from './parts.ts';
import { C4_HZ } from '../engine/types.ts';
import { fastExp2 } from '../engine/dsp.ts';

export interface FormulaData { text: string }
// What there is to start from, each a different thing that a formula can do.
export const FORMULAS: Array<{ name: string; text: string }> = [
  { name: 'Two saws and a filter', text: 'e = decay(0.2 + y)\ntone = saw(f) + saw(f * 1.006)\nlow(tone / 2, 150 + 5000 * x * e, z)\n  * env(0.005, 0.2)' },
  { name: 'Bell', text: 'bend = sin(f * 3.5) * decay(1 + 3 * y)\nsin(f, bend * x * 0.6) * decay(3)' },
  { name: 'Plucked string', text: 'pick = noise() * decay(0.01)\nsoft = low(pick, 300 + 9000 * x)\nstring(soft, f, 0.5 + 6 * y) * 1.5' },
  { name: 'Folded sine', text: 'grow = 1 + 6 * x * env(0.3, 0.3)\nfold(sin(f) * grow + y - 0.5)\n  * env(0.01, 0.3)' },
  { name: 'Kick', text: 'drop = 45 + 300 * decay(0.05 + x / 8)\ntanh(sin(drop) * decay(0.4 + y) * 2)' },
  { name: 'Wind in stereo', text: 'gust = 0.5 + 0.5 * sin(0.13)\nleft = band(noise(), 300 + 1500 * gust, 0.6 + x / 3)\nright = band(noise(), 300 + 1700 * gust, 0.6 + x / 3)' },
  { name: 'Crush what is in A', text: 'steps = 2 + 40 * x * x\nfloor(a * steps + 0.5) / steps' },
  { name: 'Howl', text: 'push = last * 3 * x\nsin(f / 2, push) * env(0.05, 0.4)' },
  { name: 'Echo what is in A', text: 'left = a + 0.5 * delay(a, 0.05 + x)\nright = a + 0.5 * delay(a, 0.07 + y)' },
];
const WORDS = ([
  ['f', 'The note at Pitch, in turns a second. f * 2 is an octave up.'], ['a, b', 'The sounds at the A and B inputs.'], ['x, y, z', 'The three knobs, each from 0 to 1.'],
  ['gate, t, beat', 'gate is 1 while a note is held. t is seconds since it began. beat counts the beats of the rack.'], ['last', 'What it came to a moment ago, for feeding a sound back into itself.'],
  ['sin(f) saw(f) tri(f)', 'Tones. A second number in the brackets pushes the wave round, as in sin(f, sin(f * 2)), which is how bells are made.'], ['square(f, 0.5)', 'A hollow tone. The second number is how wide it is.'], ['noise()', 'Hiss.'],
  ['string(in, f, 2)', 'Whatever goes in rings at that note, for that many seconds.'], ['low(in, 800, 0.5)', 'Takes away everything above 800. The last number makes it ring. high takes away what is below, and band leaves only what is near.'], ['delay(in, 0.3)', 'The same sound, 0.3 seconds later. Two seconds at most.'],
  ['decay(0.5)', 'Falls from 1 to nothing in half a second, at the start of each note.'], ['env(0.1, 0.5)', 'Rises in 0.1 seconds, stays while the note is held, and falls in 0.5.'], ['smooth(in, 0.1)', 'Follows along, but takes 0.1 seconds to get there.'], ['hold(in, gate)', 'Follows while the second is above 0, and stays put after.'],
  ['tanh fold clip', 'Three ways to be too loud: warm, bright and hard.'], ['mix(one, two, x)', 'From one to the other.'], ['if(a > 0, 1, 2)', 'The first when it is so, the second when not.'],
  ['abs floor sqrt wrap exp2 min max', 'Sums as on a calculator. wrap keeps what is after the point, and exp2(1) is an octave.'], ['+ - * / % ^ < >', 'Add, take away, times, divide, what is left over, to the power of, less than, more than.'],
  ['tone = saw(f)', 'Gives a sum a name, to use on the lines under it.'], ['left = right =', 'Two lines with these names make it stereo. Without them, the last line is what you hear.'], ['# or //', 'The rest of the line is a note to yourself.'],
] as const).map(([label, help]) => ({ id: label, label, help }));
export const formulaData = (data: unknown): FormulaData => { const text = (data as FormulaData | null)?.text; return { text: typeof text === 'string' ? text.replace(/\r/g, '').slice(0, FORMULA_MOST) : FORMULAS[0].text }; };

export const formula: ModuleDef = {
  type: 'formula', name: 'Formula', job: 'make', width: 352,
  help: 'A sound written as a sum. saw(f) is a bright tone at the note that is played; everything else is something done to it.',
  tryThis: 'Try one of the formulas in the list, then change a number and listen. The question mark lists all it knows.',
  words: WORDS,
  knobs: [
    amount('x', 'X', 'Whatever x is in your formula.', 0.5),
    amount('y', 'Y', 'Whatever y is in your formula.', 0.5),
    amount('z', 'Z', 'Whatever z is in your formula.', 0.3),
    amount('level', 'Level', 'How loud it comes out.', 0.8),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Sets f, the note, for tones like saw(f).', help: 'The note to play. Your formula knows it as f.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Starts decay and env, and sets t back to 0.', help: 'Opens to play a note. With nothing here it is always open.' },
    { id: 'a', label: 'A', signal: 'sound', does: 'Gives your formula a sound to work on, called a.', help: 'A sound to work on. Your formula knows it as a.' },
    { id: 'b', label: 'B', signal: 'sound', does: 'Gives your formula a second sound, called b.', help: 'A second sound to work on. Your formula knows it as b.' },
    { id: 'x', label: 'X', signal: 'move', does: 'Moves x in your formula.', help: 'Moves the X knob for you. Try an LFO or an envelope.' },
    { id: 'y', label: 'Y', signal: 'move', does: 'Moves y in your formula.', help: 'Moves the Y knob for you.' },
  ],
  outputs: [
    { id: 'left', label: 'Left', signal: 'sound', help: 'What the last line comes to, or the line called left.' },
    { id: 'right', label: 'Right', signal: 'sound', help: 'The same as Left, unless a line is called right.' },
  ],
  data: formulaData({ text: FORMULAS[0].text }), checkData: formulaData,
  create: ({ sampleRate, seed, transport }) => {
    const trace = new Trace(128, 6), fade = 1 / (0.004 * sampleRate);
    let runner: Runner | null = null, text = '', since = 0, open = false, level = 1;
    return {
      setData(data) {
        const next = formulaData(data).text; if (next === text) return; text = next;
        // While something half written makes no sense, the last one that did goes on playing.
        const read = readFormula(next); if (!read.ok) return;
        runner = new Runner(read.program, sampleRate, seed, runner ?? undefined); level = 0;
      },
      process(inputs, outputs, knobs, connected) {
        if (!runner) { outputs[0] = outputs[1] = 0; return; }
        const { slots, program } = runner, gate = !connected[1] || inputs[1] > 1;
        if (gate && !open) since = 0; else since += 1 / sampleRate;
        open = gate;
        slots[0] = clamp(C4_HZ * fastExp2(inputs[0]), 0, 20000); slots[1] = gate ? 1 : 0; slots[2] = inputs[2] / 5; slots[3] = inputs[3] / 5;
        slots[4] = clamp(knobs[0] + inputs[4] / 10, 0, 1); slots[5] = clamp(knobs[1] + inputs[5] / 10, 0, 1); slots[6] = knobs[2];
        slots[7] = since; slots[8] = transport.beat;
        runner.run();
        if (level < 1) level = Math.min(1, level + fade);
        const loud = 5 * knobs[3] * level;
        outputs[0] = clamp(slots[program.outputs[0]], -2, 2) * loud; outputs[1] = clamp(slots[program.outputs[1]], -2, 2) * loud;
        trace.push(outputs[0]);
      },
      view: target => trace.view(target),
    };
  },
  // Its words are in a box laid over its screen (ui/Screen.tsx). This is for its picture in the library and inside another module.
  draw(c, w, h, s) {
    const lines = formulaData(s.data).text.split('\n'), size = Math.min(15, (w - 20) / 22, (h - 12) / Math.max(4, lines.length + 1));
    c.font = `${size}px "Share Tech Mono", monospace`; c.textBaseline = 'top'; c.textAlign = 'left';
    lines.forEach((line, n) => { c.fillStyle = n === lines.length - 1 ? AMBER : DIM; c.fillText(line, 10, 8 + n * size * 1.35, w - 16); });
  },
};
