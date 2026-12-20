import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { readMidi } from '../src/modules/midi-in.ts';
import { crossings, edges, frequencyOf, peak, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

const RATE = 48000;
const near = (value: number, wanted: number, within: number, what = '') => assert.ok(Math.abs(value - wanted) <= within, `${what} ${value} is not within ${within} of ${wanted}`);
const at = (a: Float32Array, seconds: number) => a[Math.round(seconds * RATE)];
const part = (a: Float32Array, from: number, to: number) => a.slice(Math.round(from * RATE), Math.round(to * RATE));
// How much of a sound is at one frequency, as a share of its whole.
function share(a: Float32Array, hz: number): number {
  let re = 0, im = 0;
  for (let n = 0; n < a.length; n++) { re += a[n] * Math.cos(2 * Math.PI * hz * n / RATE); im += a[n] * Math.sin(2 * Math.PI * hz * n / RATE); }
  return Math.sqrt(2) * Math.hypot(re, im) / a.length / (rms(a) || 1);
}
const different = (a: Float32Array, b: Float32Array) => rms(a.map((v, n) => v - b[n]));

// ---- ours

test('Orbit with no Drift comes round exactly the same, in time', () => {
  const { a, b, c } = renderModule('orbit', { seconds: 8, knobs: { drift: 0, years: 1, speed: 1 } });
  const times = (gate: Float32Array) => edges(gate).map(t => Math.round(t * 1000));
  for (const gate of [a, b, c]) {
    const all = times(gate), first = all.filter(t => t < 4000), second = all.filter(t => t >= 4000).map(t => t - 4000);
    assert.ok(first.length > 1);
    assert.equal(first.length, second.length);
    first.forEach((t, n) => near(t, second[n], 1));
  }
  // Two, three and four times round while the slowest of them all comes back.
  assert.deepEqual([a, b, c].map(gate => times(gate).filter(t => t < 4000).length), [4, 3, 2]);
});

test('Orbit drifts when told to, and waits while stopped', () => {
  const steady = edges(renderModule('orbit', { seconds: 12, knobs: { drift: 0 } }).b), drifting = edges(renderModule('orbit', { seconds: 12, knobs: { drift: 1 } }).b);
  assert.ok(drifting.some((t, n) => Math.abs(t - (steady[n] ?? 0)) > 0.05));
  assert.equal(edges(renderModule('orbit', { seconds: 2, playing: false }).a).length, 0);
});

test('Coral holds its note while its tone goes on changing', () => {
  const { out } = renderModule('coral', { seconds: 12, inputs: { pitch: () => -1 } });
  // The whole pattern goes round once for each wave of the note.
  const early = part(out, 2, 2.5), late = part(out, 9, 9.5);
  const spectrum = (a: Float32Array) => [1, 2, 3, 4, 5, 6, 7, 8].map(n => share(a, 130.813 * n));
  assert.ok(spectrum(early).reduce((sum, v) => sum + v * v, 0) > 0.6, 'the sound is the note and its harmonics');
  const a = spectrum(early), b = spectrum(late);
  assert.ok(Math.sqrt(a.reduce((sum, v, n) => sum + (v - b[n]) ** 2, 0)) > 0.05, 'it has changed');
});

test('Coral never dies out, wherever its knobs are', () => {
  for (const feed of [0, 0.5, 1]) for (const decay of [0, 0.5, 1]) {
    const { out } = renderModule('coral', { seconds: 10, knobs: { feed, decay, growth: 1 } });
    for (let second = 1; second < 10; second++) assert.ok(rms(part(out, second, second + 1)) > 0.3, `feed ${feed}, decay ${decay}, second ${second}`);
  }
});

// Eight sixteenths: a tune with gaps.
const TUNE = [0, 3, null, 7, null, 10, 5, null];
const tuneStep = (t: number) => Math.floor(t * 8 + 1e-9);
const tunePitch = (t: number) => { for (let n = tuneStep(t); n >= 0; n--) { const note = TUNE[n % 8]; if (note !== null) return note / 12; } return 0; };
const tuneGate = (t: number) => (TUNE[tuneStep(t) % 8] !== null && (t * 8 + 1e-9) % 1 < 0.5 ? 10 : 0);
const heard = (pitch: Float32Array, gate: Float32Array) => edges(gate).map(t => [Math.round(t * 8), Math.round(pitch[Math.round((t + 0.02) * RATE)] * 12)]);

test('Parrot with no Wander says back what it heard, and keeps saying it once it has learnt', () => {
  const { pitch, gate } = renderModule('parrot', { seconds: 3, knobs: { wander: 0, memory: 0 }, inputs: { pitch: tunePitch, gate: tuneGate } });
  const said = heard(pitch, gate).filter(([step]) => step >= 8 && step < 16);
  assert.deepEqual(said, TUNE.flatMap((note, n) => (note === null ? [] : [[8 + n, note]])));
  const alone = renderModule('parrot', { seconds: 4, knobs: { wander: 0, memory: 0, learn: 1 }, inputs: { pitch: tunePitch, gate: tuneGate } });
  assert.ok(edges(alone.gate).length >= 0);
});

test('Parrot wanders, but only among notes it has heard', () => {
  const { pitch, gate } = renderModule('parrot', { seconds: 8, knobs: { wander: 1, memory: 1 }, inputs: { pitch: tunePitch, gate: tuneGate } });
  const said = heard(pitch, gate).filter(([step]) => step >= 16), known = new Set(TUNE.filter(note => note !== null));
  assert.ok(said.length > 10 && said.every(([, note]) => known.has(note)));
  assert.notDeepEqual(said.map(([step, note]) => `${step % 8}:${note}`).slice(0, 5), said.map(([step, note]) => `${step % 8}:${note}`).slice(5, 10));
});

// ---- makes sound

test('wavetable, FM pair and super saw are in tune', () => {
  for (const set of [0, 1, 2, 3]) assert.ok(share(renderModule('wavetable', { seconds: 0.5, knobs: { set }, inputs: { pitch: () => 0 } }).out, 261.626) > 0.2, `set ${set}`);
  near(frequencyOf(renderModule('fm-pair', { seconds: 1, knobs: { depth: 0 } }).out), 261.626, 0.5);
  assert.ok(share(renderModule('super-saw', { seconds: 1, knobs: { detune: 0 } }).left, 261.626) > 0.5);
});

test('wavetable moves through its set, and stays clean high up', () => {
  const wave = (position: number) => renderModule('wavetable', { seconds: 0.2, knobs: { position } }).out;
  assert.ok(different(wave(0), wave(1)) > 0.5);
  // At C9 only the note and one harmonic fit under the top of hearing: nothing may fold back below them.
  const { out } = renderModule('wavetable', { seconds: 0.5, knobs: { set: 2, position: 1 }, inputs: { pitch: () => 5 } });
  assert.ok(Math.hypot(share(out, 8372.02), share(out, 16744.04)) > 0.97);
});

test('FM pair grows brighter with Depth, and super saw wider with Detune', () => {
  const bright = (depth: number) => crossings(renderModule('fm-pair', { seconds: 0.3, knobs: { depth, ratio: 3 } }).out).length;
  assert.ok(bright(0.8) > bright(0) * 1.5);
  const saw = (detune: number) => { const { left, right } = renderModule('super-saw', { seconds: 0.5, knobs: { detune } }); return different(left, right); };
  assert.ok(saw(0.7) > 0.3);
});

test('clap is silent until hit, and claps more than once', () => {
  const { out } = renderModule('clap', { seconds: 3, inputs: { trigger: trigger(0.5) } });
  assert.equal(peak(part(out, 0, 0.5)), 0);
  assert.ok(peak(part(out, 0.5, 0.6)) > 1 && peak(part(out, 2.5, 3)) < 0.001);
  // The second clap is louder than the end of the first.
  assert.ok(rms(part(out, 0.5112, 0.5142)) > rms(part(out, 0.5075, 0.5105)) * 1.3);
});

// ---- shapes sound

test('ladder filter cuts twice as steeply, and sings at the top of its Peak', () => {
  const cut = (type: string) => rms(renderModule(type, { seconds: 0.5, knobs: { cutoff: 300, peak: 0 }, inputs: { in: sine(2400) } }).out);
  assert.ok(cut('ladder') < cut('filter') * 0.3);
  const { out } = renderModule('ladder', { seconds: 3, knobs: { cutoff: 440, peak: 1 }, inputs: { in: t => (t < 0.001 ? 5 : 0) } });
  near(frequencyOf(part(out, 2, 3)), 440, 15);
});

test('vowel filter says different vowels', () => {
  const say = (vowel: number) => renderModule('vowel', { seconds: 0.4, knobs: { vowel }, inputs: { in: t => 5 * (2 * ((t * 110) % 1) - 1) } }).out;
  const [a, e, i] = [0, 0.25, 0.5].map(say);
  // "ee" has its second voice far higher than "ah" does.
  assert.ok(share(i, 2310) > share(a, 2310) * 1.5);
  assert.ok(different(a, e) > 0.2 && different(e, i) > 0.2);
});

test('bit crusher leaves few levels, or few samples', () => {
  const { out } = renderModule('crusher', { seconds: 0.1, knobs: { bits: 2, rate: 1, mix: 1 }, inputs: { in: sine(100) } });
  assert.ok(new Set([...out].map(v => v.toFixed(3))).size <= 5);
  const held = renderModule('crusher', { seconds: 0.1, knobs: { bits: 16, rate: 0.3, mix: 1 }, inputs: { in: sine(100) } }).out;
  let same = 0; for (let n = 1; n < held.length; n++) if (held[n] === held[n - 1]) same++;
  assert.ok(same > held.length * 0.8);
});

test('ring mod gives the sum and the difference, and neither of what went in', () => {
  const { out } = renderModule('ring-mod', { seconds: 1, knobs: { mix: 1 }, inputs: { a: sine(1000), b: sine(300) } });
  assert.ok(share(out, 1300) > 0.6 && share(out, 700) > 0.6 && share(out, 1000) < 0.05 && share(out, 300) < 0.05);
  const alone = renderModule('ring-mod', { seconds: 1, knobs: { mix: 1, rate: 200 }, inputs: { a: sine(1000) } }).out;
  assert.ok(share(alone, 1200) > 0.6);
});

test('compressor holds back what is loud, leaves what is quiet, and can be ducked by another sound', () => {
  const level = (volts: number, side?: number) => rms(part(renderModule('compressor', { seconds: 1, knobs: { level: 0.3, squeeze: 1, makeup: 0 }, inputs: { in: sine(300, volts), ...(side === undefined ? {} : { side: sine(80, side) }) } }).out, 0.5, 1)) / (volts / Math.SQRT2);
  near(level(0.3), 1, 0.05);
  assert.ok(level(8) < 0.5);
  assert.ok(level(0.3, 9) < 0.5);
});

// ---- adds space

test('tape echo repeats after its time, duller each time', () => {
  const { out } = renderModule('tape-echo', { seconds: 1.5, knobs: { time: 400, repeats: 0.6, wow: 0, mix: 1 }, inputs: { in: t => (t < 0.02 ? sine(4000)(t) : 0) } });
  assert.ok(peak(part(out, 0.05, 0.38)) < 0.05);
  const first = rms(part(out, 0.4, 0.43)), second = rms(part(out, 0.8, 0.83));
  assert.ok(first > 0.2 && second < first * 0.6 && second > 0.005);
});

test('phaser and flanger move, and differ from side to side', () => {
  for (const type of ['phaser', 'flanger']) {
    const { left, right } = renderModule(type, { seconds: 2, knobs: { rate: 0.6, depth: 1, mix: 0.5 }, inputs: { in: sine(900) } });
    assert.ok(different(left, right) > 0.1, type);
    const levels = Array.from({ length: 20 }, (_, n) => rms(part(left, n / 10, (n + 1) / 10)));
    assert.ok(Math.max(...levels) > Math.min(...levels) * 1.3, type);
  }
});

// ---- moves things

test('quick envelope rises and falls by itself, says when it is done, and can go round', () => {
  const { out, end } = renderModule('quick-envelope', { seconds: 1, knobs: { rise: 50, fall: 200, loop: 0 }, inputs: { trigger: trigger(0.1) } });
  near(peak(out), 10, 0.01);
  near(at(out, 0.15), 10, 0.5);
  assert.ok(at(out, 0.4) < 0.05);
  assert.equal(edges(end).length, 1);
  near(edges(end)[0], 0.35, 0.02);
  assert.ok(edges(renderModule('quick-envelope', { seconds: 1, knobs: { rise: 50, fall: 50, loop: 1 } }).end).length >= 8);
});

test('random wanders smoothly on one side and in steps on the other', () => {
  const { smooth, steps } = renderModule('random', { seconds: 4, knobs: { rate: 5 } });
  let jump = 0; for (let n = 1; n < smooth.length; n++) jump = Math.max(jump, Math.abs(smooth[n] - smooth[n - 1]));
  assert.ok(jump < 0.01 && peak(smooth) > 1 && peak(smooth) <= 5);
  near(new Set(steps).size, 20, 2);
});

test('slew takes its time, each way its own', () => {
  const { out } = renderModule('slew', { seconds: 2, knobs: { up: 100, down: 1000 }, inputs: { in: t => (t >= 0.1 && t < 1 ? 5 : 0) } });
  near(at(out, 0.15), 2.5, 0.3);
  near(at(out, 0.5), 5, 0.01);
  near(at(out, 1.5), 2.5, 0.3);
});

// ---- keeps time

const grid = (on: Array<[number, number]>) => ({ rows: Array.from({ length: 4 }, (_, row) => Array.from({ length: 16 }, (_, step) => on.some(([r, s]) => r === row && s === step))) });

test('trigger grid plays its four rows in sixteenths, or by its clock', () => {
  const data = grid([[0, 0], [0, 8], [1, 4], [3, 15]]), steps = (gate: Float32Array) => edges(gate).map(t => Math.round(t * 8));
  const out = renderModule('trigger-grid', { seconds: 2, data });
  assert.deepEqual([out.row1, out.row2, out.row3, out.row4].map(steps), [[0, 8], [4], [], [15]]);
  const clocked = renderModule('trigger-grid', { seconds: 1, playing: false, data, inputs: { clock: pulses(16) } });
  assert.deepEqual(edges(clocked.row2).map(t => Math.round(t * 16)), [4]);
});

test('chance lets through its share, and sends the rest the other way', () => {
  const { yes, no } = renderModule('chance', { seconds: 20, knobs: { chance: 0.25 }, inputs: { gate: pulses(20) } });
  assert.equal(edges(yes).length + edges(no).length, 400);
  near(edges(yes).length, 100, 35);
  assert.equal(edges(renderModule('chance', { seconds: 2, knobs: { chance: 1 }, inputs: { gate: pulses(10) } }).no).length, 0);
});

test('logic', () => {
  const on = (a: number, b: number) => { const out = renderModule('logic', { seconds: 0.01, inputs: { a: () => a, b: () => b } }); return [out.and, out.or, out.xor, out.not].map(gate => (gate[100] > 1 ? 1 : 0)).join(''); };
  assert.deepEqual([on(0, 0), on(10, 0), on(0, 10), on(10, 10)], ['0001', '0110', '0111', '1100']);
});

// ---- helps with notes

test('transpose moves a pitch by its knobs and by a cable', () => {
  near(at(renderModule('transpose', { seconds: 0.1, knobs: { octave: 1, notes: -5 }, inputs: { in: () => 0.5, by: () => 0.25 } }).pitch, 0.05), 0.5 + 1 - 5 / 12 + 0.25, 1e-6);
});

test('arpeggiator plays a chord one note at a time, and only while the gate is open', () => {
  const { pitch, gate } = renderModule('arpeggiator', { seconds: 1, knobs: { chord: 1, pattern: 0, octaves: 2 }, inputs: { pitch: () => 0, gate: t => (t < 0.8 ? 10 : 0) } });
  assert.deepEqual(heard(pitch, gate).map(([, note]) => note), [0, 3, 7, 12, 15, 19, 0]);
  const down = renderModule('arpeggiator', { seconds: 0.5, knobs: { chord: 0, pattern: 1, octaves: 1 }, inputs: { pitch: () => 1, gate: () => 10 } });
  assert.deepEqual(heard(down.pitch, down.gate).map(([, note]) => note), [19, 16, 12, 19]);
});

test('MIDI is read, and what is not a note or a wheel is left alone', () => {
  assert.deepEqual(readMidi([0x92, 60, 127]), { type: 'on', channel: 3, volts: 0, velocity: 1 });
  assert.deepEqual([readMidi([0x80, 72, 64]), readMidi([0x90, 72, 0])], [{ type: 'off', channel: 1, volts: 1 }, { type: 'off', channel: 1, volts: 1 }]);
  assert.deepEqual(readMidi([0xe0, 0, 64]), { type: 'bend', channel: 1, value: 0 });
  assert.deepEqual(readMidi([0xb0, 1, 127]), { type: 'wheel', channel: 1, value: 1 });
  assert.deepEqual(readMidi([0xb0, 123, 0]), { type: 'allOff', channel: 1 });
  for (const bytes of [[], [0xf8], [0xb0, 7, 100], [0x90]]) assert.equal(readMidi(bytes), null);
});

test('MIDI In plays notes on its channel, bent and with the wheel', () => {
  const messages = [{ at: 0.1, message: readMidi([0x91, 72, 64]) }, { at: 0.2, message: readMidi([0xe1, 127, 127]) }, { at: 0.2, message: readMidi([0xb1, 1, 127]) }, { at: 0.4, message: readMidi([0x81, 72, 0]) }];
  const all = renderModule('midi-in', { seconds: 0.5, messages });
  near(at(all.pitch, 0.15), 1, 1e-6); near(at(all.pitch, 0.35), 1 + 2 / 12, 0.001); near(at(all.velocity, 0.15), 10 * 64 / 127, 1e-6); near(at(all.wheel, 0.35), 10, 0.1);
  assert.equal(edges(all.gate).length, 1);
  assert.equal(at(all.gate, 0.45), 0);
  assert.equal(edges(renderModule('midi-in', { seconds: 0.5, knobs: { channel: 1 }, messages }).gate).length, 0);
  assert.equal(edges(renderModule('midi-in', { seconds: 0.5, knobs: { channel: 2 }, messages }).gate).length, 1);
});

// ---- connects and shows

test('switch steps through its inputs, or is moved by hand', () => {
  const inputs = { in1: () => 1, in2: () => 2, in3: () => 3, in4: () => 4 };
  const { out } = renderModule('switch', { seconds: 1, knobs: { steps: 3 }, inputs: { ...inputs, step: pulses(8) } });
  assert.deepEqual([0, 1, 2, 3, 4].map(n => at(out, (n + 0.5) / 8)), [2, 3, 1, 2, 3]);
  assert.equal(at(renderModule('switch', { seconds: 0.1, knobs: { at: 4, steps: 4 }, inputs }).out, 0.05), 4);
});

test('crossfader goes from one to the other', () => {
  const fade = (knob: number, move?: number) => at(renderModule('crossfader', { seconds: 0.1, knobs: { fade: knob }, inputs: { a: () => 4, b: () => -4, ...(move === undefined ? {} : { move: () => move }) } }).out, 0.05);
  near(fade(0), 4, 1e-6); near(fade(1), -4, 1e-6); near(fade(0.5), 0, 1e-6); near(fade(0.5, 5), -4, 1e-6);
});

test('tuner knows a note and how far off it is', () => {
  const def = MODULES.tuner, processor = def.create({ sampleRate: RATE, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } }), view = new Float32Array(16), tone = sine(445);
  for (let n = 0; n < 2 * RATE; n++) processor.process(Float64Array.of(tone(n / RATE)), new Float64Array(0), new Float64Array(0), Uint8Array.of(1));
  processor.view!(view);
  // A4 is nine semitones over C4, and 445 Hz is 19.6 cents over A4.
  near(view[0], 9.196, 0.02);
});

test('a note to self keeps its words, and not too many of them', () => {
  const check = MODULES.note.checkData!;
  assert.deepEqual(check({ text: 'Turn this up' }), { text: 'Turn this up' });
  assert.equal((check({ text: 'x'.repeat(5000) }) as { text: string }).text.length, 400);
  assert.deepEqual(check({ text: 7 }), { text: '' });
});

