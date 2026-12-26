import { DelayLine, Edge } from './parts.ts';
import { Noise, Svf, fastExp2, fastSinTurns, fastTanh, oscillator, svfCoefficient } from '../engine/dsp.ts';

// The language of the Formula module: lines of `name = sum`, and a last line that is the sound. It is read into a short
// list of steps over a row of numbers, which `run` goes through for every sample. It knows sums and the few functions
// below, and nothing else: there is no way to reach the page, to loop, or to take more time or memory than it is allowed.

export const FORMULA_MOST = 600;
const MOST_STEPS = 220, MOST_DELAYS = 6, LONGEST_DELAY = 2, MOST_DEEP = 40;

// What a formula is given: the note in Hz, the gate, the two inputs and three knobs, seconds since the gate opened, beats,
// and what it came to the sample before, for feeding a sound back into itself.
export const GIVEN = ['f', 'gate', 'a', 'b', 'x', 'y', 'z', 't', 'beat', 'last'] as const;
type Shape = { least: number; most: number; fill?: number[]; keeps?: 'phase' | 'svf' | 'delay' | 'one' | 'noise' };
const FUNCTIONS: Record<string, Shape> = {
  sin: { least: 1, most: 2, fill: [0, 0], keeps: 'phase' }, saw: { least: 1, most: 2, fill: [0, 0], keeps: 'phase' }, tri: { least: 1, most: 2, fill: [0, 0], keeps: 'phase' }, square: { least: 1, most: 2, fill: [0, 0.5], keeps: 'phase' },
  noise: { least: 0, most: 0, keeps: 'noise' }, low: { least: 2, most: 3, fill: [0, 1000, 0], keeps: 'svf' }, high: { least: 2, most: 3, fill: [0, 1000, 0], keeps: 'svf' }, band: { least: 2, most: 3, fill: [0, 1000, 0.5], keeps: 'svf' },
  delay: { least: 2, most: 2, keeps: 'delay' }, decay: { least: 1, most: 1, keeps: 'one' }, env: { least: 2, most: 2, keeps: 'one' }, smooth: { least: 2, most: 2, keeps: 'one' }, hold: { least: 2, most: 2, keeps: 'one' },
  abs: { least: 1, most: 1 }, floor: { least: 1, most: 1 }, fold: { least: 1, most: 1 }, clip: { least: 1, most: 1 }, tanh: { least: 1, most: 1 }, sqrt: { least: 1, most: 1 }, exp2: { least: 1, most: 1 }, wrap: { least: 1, most: 1 },
  min: { least: 2, most: 2 }, max: { least: 2, most: 2 }, if: { least: 3, most: 3 }, mix: { least: 3, most: 3 },
  string: { least: 2, most: 3, fill: [0, 100, 2], keeps: 'delay' },
};
const SIGNS = ['+', '-', '*', '/', '%', '^', '<', '>', 'neg'] as const, NAMES = [...SIGNS, ...Object.keys(FUNCTIONS)], CODE = Object.fromEntries(NAMES.map((name, index) => [name, index])) as Record<string, number>;

export const WORDS_KNOWN = [...GIVEN, ...Object.keys(FUNCTIONS)];

export interface Program { code: Int16Array; start: Float64Array; outputs: [number, number]; kept: number; svfs: number; delays: number }
export type Read = { ok: true; program: Program } | { ok: false; error: string; line: number };
class Wrong extends Error {}

export function readFormula(text: string): Read {
  // A line that begins with a sign, other than a minus, carries on from the one above it.
  const lines: Array<{ text: string; line: number }> = [];
  text.slice(0, FORMULA_MOST).split('\n').forEach((whole, line) => whole.replace(/(\/\/|#).*/, '').split(';').forEach(part => {
    if (!part.trim()) return;
    if (/^\s*[+*/%^<>]/.test(part) && lines.length) lines[lines.length - 1].text += ` ${part}`; else lines.push({ text: part, line: line + 1 });
  }));
  const slots: number[] = [...GIVEN.map(() => 0)], names = new Map<string, number>(GIVEN.map((name, index) => [name, index])), numbers = new Map<number, number>(), code: number[] = [];
  let kept = 0, svfs = 0, delays = 0, last = -1, line = 1;
  const slot = (value = 0) => slots.push(value) - 1;
  const number = (value: number) => { let at = numbers.get(value); if (at === undefined) { at = slot(value); numbers.set(value, at); } return at; };
  // One step: what to do, where to put it, up to three things to do it to, and where it keeps what it remembers.
  const step = (name: string, a: number, b = 0, c = 0, own = 0) => { if (code.length / 6 >= MOST_STEPS) throw new Wrong('This is more than one module can work out. Try two of them.'); const to = slot(); code.push(CODE[name], to, a, b, c, own); return to; };
  try {
    for (const one of lines) {
      line = one.line;
      const words = [...one.text.matchAll(/\s*(?:(\d+\.?\d*|\.\d+)|([a-zA-Z][a-zA-Z0-9]*)|(\S))/g)].map(match => ({ number: match[1], name: match[2]?.toLowerCase(), sign: match[3] }));
      let at = 0, deep = 0;
      const is = (sign: string) => words[at]?.sign === sign, take = (sign: string) => { if (!is(sign)) throw new Wrong(words[at] ? `A "${sign}" is missing before "${words[at].number ?? words[at].name ?? words[at].sign}".` : `A "${sign}" is missing at the end.`); at++; };
      const sum = (): number => { if (++deep > MOST_DEEP) throw new Wrong('There are too many brackets inside each other.'); let left = plus(); while (is('<') || is('>')) { const sign = words[at++].sign!; left = step(sign, left, plus()); } deep--; return left; };
      const plus = (): number => { let left = times(); while (is('+') || is('-')) { const sign = words[at++].sign!; left = step(sign, left, times()); } return left; };
      const times = (): number => { let left = power(); while (is('*') || is('/') || is('%')) { const sign = words[at++].sign!; left = step(sign, left, power()); } return left; };
      const power = (): number => { if (is('-')) { at++; if (++deep > MOST_DEEP) throw new Wrong('There are too many signs in a row.'); const value = power(); deep--; return step('neg', value); } const base = single(); if (!is('^')) return base; at++; return step('^', base, power()); };
      const single = (): number => {
        const word = words[at++];
        if (!word) throw new Wrong('It stops in the middle of a sum.');
        if (word.number !== undefined) return number(Number(word.number));
        if (word.sign === '(') { const value = sum(); take(')'); return value; }
        if (!word.name) throw new Wrong(`"${word.sign}" cannot go there.`);
        const made = Object.hasOwn(FUNCTIONS, word.name) ? FUNCTIONS[word.name] : null;
        if (!is('(')) { const found = names.get(word.name); if (found !== undefined) return found; throw new Wrong(made ? `"${word.name}" needs brackets after it.` : `There is nothing called "${word.name}".`); }
        if (!made) throw new Wrong(`There is no function called "${word.name}".`);
        at++; const given: number[] = [];
        if (!is(')')) do { given.push(sum()); } while (is(',') && ++at);
        take(')');
        if (given.length < made.least || given.length > made.most) throw new Wrong(`"${word.name}" takes ${made.least === made.most ? made.least : `${made.least} or ${made.most}`} thing${made.most === 1 ? '' : 's'} in its brackets.`);
        for (let n = given.length; n < made.most; n++) given.push(number(made.fill![n]));
        if (made.keeps === 'delay' && delays >= MOST_DELAYS) throw new Wrong(`There is room for ${MOST_DELAYS} delays.`);
        return step(word.name, given[0] ?? 0, given[1], given[2], made.keeps === 'svf' ? svfs++ : made.keeps === 'delay' ? delays++ : made.keeps ? kept++ : 0);
      };
      let name = '';
      if (words[0].name && words[1]?.sign === '=') { name = words[0].name; at = 2; if (Object.hasOwn(FUNCTIONS, name) || (GIVEN as readonly string[]).includes(name)) throw new Wrong(`"${name}" already means something. Use another name.`); }
      const value = sum();
      if (words[at]) throw new Wrong(`"${words[at].number ?? words[at].name ?? words[at].sign}" is not expected there.`);
      if (name) names.set(name, value);
      last = value;
    }
  } catch (cause) { if (cause instanceof Wrong) return { ok: false, error: cause.message, line }; throw cause; }
  if (last < 0) return { ok: false, error: 'Write a sum, such as saw(f).', line: 1 };
  return { ok: true, program: { code: Int16Array.from(code), start: Float64Array.from(slots), outputs: [names.get('left') ?? names.get('out') ?? last, names.get('right') ?? names.get('left') ?? names.get('out') ?? last], kept, svfs, delays } };
}

const LAST = GIVEN.indexOf('last');

// A formula being worked out, sample by sample.
export class Runner {
  readonly slots: Float64Array; private readonly code: Int16Array; private readonly kept: Float64Array; private readonly svfs: Svf[]; private readonly delays: DelayLine[]; private readonly noise: Noise; private readonly opened = new Edge(); private readonly rate: number;
  // Given the one before it, it takes over that one's delays, so that typing does not ask the audio thread for memory.
  constructor(readonly program: Program, rate: number, seed: number, before?: Runner) {
    this.rate = rate; this.slots = program.start.slice(); this.code = program.code; this.kept = new Float64Array(program.kept);
    this.svfs = Array.from({ length: program.svfs }, () => new Svf()); this.delays = before?.delays ?? []; while (this.delays.length < program.delays) this.delays.push(new DelayLine(rate * LONGEST_DELAY + 1)); this.noise = new Noise(seed);
  }
  // `slots` has been given what is in GIVEN. What it makes is in the slots `program.outputs` names.
  run(): void {
    const { slots, code, kept, rate } = this, rose = this.opened.rose(slots[1] * 10), open = slots[1] > 0;
    for (let at = 0; at < code.length; at += 6) {
      const a = slots[code[at + 2]], b = slots[code[at + 3]], own = code[at + 5]; let value = 0;
      switch (code[at]) {
        case 0: value = a + b; break;
        case 1: value = a - b; break;
        case 2: value = a * b; break;
        case 3: value = b === 0 ? 0 : a / b; break;
        case 4: value = b === 0 ? 0 : a - b * Math.floor(a / b); break;
        case 5: value = b === 2 ? a * a : a < 0 ? (b === Math.round(b) ? a ** b : 0) : a ** b; break;
        case 6: value = a < b ? 1 : 0; break;
        case 7: value = a > b ? 1 : 0; break;
        case 8: value = -a; break;
        // Tones, in turns from 0 to 1. The second thing in the brackets pushes sin, saw and tri round, for FM.
        case 9: case 10: case 11: case 12: {
          const hz = a < 0 ? -a : a, move = hz / rate < 0.45 ? hz / rate : 0.45; let turn = kept[own], next = turn + (a < 0 ? -move : move);
          if (next >= 1) next -= 1; else if (next < 0) next += 1; kept[own] = next;
          if (code[at] !== 12) { turn += b; turn -= Math.floor(turn); }
          value = code[at] === 9 ? fastSinTurns(turn) : code[at] === 10 ? oscillator('sawtooth', turn, move) : code[at] === 11 ? oscillator('triangle', turn < 0.25 ? turn + 0.75 : turn - 0.25, move) : oscillator('square', turn, move, b < 0.02 ? 0.02 : b > 0.98 ? 0.98 : b);
          break;
        }
        case 13: value = this.noise.next(); break;
        case 14: case 15: case 16: {
          const q = slots[code[at + 4]], filter = this.svfs[own];
          filter.tick(a, svfCoefficient(b, rate), 1.42 - 1.38 * (q < 0 ? 0 : q > 1 ? 1 : q)); value = code[at] === 14 ? filter.lp : code[at] === 15 ? filter.hp : filter.bp; break;
        }
        case 17: { const line = this.delays[own], time = b * rate; value = line.read(time < 1 ? 1 : time > rate * LONGEST_DELAY ? rate * LONGEST_DELAY : time); line.write(a > 100 ? 100 : a < -100 ? -100 : a); break; }
        // A fall from 1 each time the gate opens; a rise while it is open and a fall after; a slide; a value followed while `b` is over 0 and kept after.
        case 18: value = kept[own] = rose ? 1 : kept[own] * Math.exp(-4.6 / ((a > 0.001 ? a : 0.001) * rate)); if (value < 1e-9) kept[own] = 0; break;
        case 19: { const time = open ? a : b, target = open ? 1 : 0; value = kept[own] += (target - kept[own]) * (1 - Math.exp(-4.6 / ((time > 0.001 ? time : 0.001) * rate))); if (value < 1e-9) kept[own] = 0; break; }
        case 20: value = kept[own] += (a - kept[own]) * (1 - Math.exp(-4.6 / ((b > 0.0001 ? b : 0.0001) * rate))); if (value < 1e-12 && value > -1e-12) kept[own] = 0; break;
        case 21: if (b > 0 ) kept[own] = a; value = kept[own]; break;
        case 22: value = a < 0 ? -a : a; break;
        case 23: value = Math.floor(a); break;
        case 24: { const turn = (a + 1) / 4 - Math.floor((a + 1) / 4); value = turn < 0.5 ? turn * 4 - 1 : 3 - turn * 4; break; }
        case 25: value = a > 1 ? 1 : a < -1 ? -1 : a; break;
        case 26: value = fastTanh(a); break;
        case 27: value = a > 0 ? Math.sqrt(a) : 0; break;
        case 28: value = fastExp2(a > 20 ? 20 : a); break;
        case 29: value = a - Math.floor(a); break;
        case 30: value = a < b ? a : b; break;
        case 31: value = a > b ? a : b; break;
        case 32: value = a > 0 ? b : slots[code[at + 4]]; break;
        case 33: value = a + (b - a) * slots[code[at + 4]]; break;
        // What is put in goes round and round at that note, a little duller each time, and is gone in so many seconds.
        case 34: {
          const line = this.delays[own], hz = b < 20 ? 20 : b > rate / 8 ? rate / 8 : b, long = rate / hz, seconds = slots[code[at + 4]];
          value = (line.read(long - 0.5) + line.read(long + 0.5)) * 0.5 * Math.exp(-6.9 / (hz * (seconds > 0.01 ? seconds : 0.01))) + (a > 100 ? 100 : a < -100 ? -100 : a);
          if (value < 1e-9 && value > -1e-9) value = 0;
          line.write(value); break;
        }
      }
      slots[code[at + 1]] = value - value === 0 ? value : 0;
    }
    const out = slots[this.program.outputs[0]]; slots[LAST] = out > 4 ? 4 : out < -4 ? -4 : out;
  }
}
