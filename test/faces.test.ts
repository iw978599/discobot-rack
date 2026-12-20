import test from 'node:test';
import assert from 'node:assert/strict';
import { Svf, fastExp2, svfCoefficient } from '../src/engine/dsp.ts';
import { C4_HZ } from '../src/engine/types.ts';
import { MODULES } from '../src/modules/index.ts';
import { shaped } from '../src/modules/oscillator.ts';
import { PLATES } from '../src/modules/plates.ts';
import { crossings, edges, frequencyOf, peak, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

const FACED = ['oscillator', 'filter', 'orbit', 'envelope'];
// How much of one pitch there is in a sound.
function strength(sound: Float32Array, hz: number): number {
  let a = 0, b = 0;
  for (let n = 0; n < sound.length; n++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * n / sound.length), t = 2 * Math.PI * hz * n / 48000; a += sound[n] * w * Math.cos(t); b += sound[n] * w * Math.sin(t); }
  return Math.hypot(a, b) / sound.length;
}

test('everything on a face has its place on it, and nothing is on top of anything else', () => {
  for (const type of [...FACED, ...Object.keys(PLATES)]) {
    const def = MODULES[type], face = def.face!;
    assert.ok(face && face.art.length > 100, type);
    assert.deepEqual(Object.keys(face.knobs).sort(), def.knobs.map(knob => knob.id).sort(), type);
    const boxes = Object.entries(face.knobs).map(([id, at]) => 'r' in at ? { id, left: at.x - at.r - 9, right: at.x + at.r + 9, top: at.y - at.r - 9, bottom: at.y + at.r + 24 } : { id, left: at.x - 16, right: at.x + 16, top: at.top - 18, bottom: at.top + at.travel + 10 });
    if (face.window) boxes.push({ id: 'the window', left: face.window.x, right: face.window.x + face.window.w, top: face.window.y, bottom: face.window.y + face.window.h });
    for (const box of boxes) assert.ok(box.left >= 0 && box.right <= def.width && box.top >= 28 && box.bottom <= 242, `${type} ${box.id} is off its face: ${JSON.stringify(box)}`);
    for (const [n, a] of boxes.entries()) for (const b of boxes.slice(n + 1)) assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${type}: ${a.id} is on ${b.id}`);
    for (const list of [def.inputs, def.outputs]) assert.ok((def.width - 16) / list.length >= 40, `${type} has no room for its jacks`);
  }
});

test('an oscillator, filter and envelope from an older rack sound as they always did', () => {
  const osc = renderModule('oscillator', { seconds: 0.2, knobs: { octave: 1, tune: 3, shape: 0.6 }, inputs: { pitch: () => 0.25 } }).out;
  const step = C4_HZ * fastExp2(0.25 + 1 + 3 / 12) / 48000;
  let phase = 0;
  for (let n = 0; n < osc.length; n++) { assert.ok(Math.abs(osc[n] - 5 * shaped(0.6, phase, step)) < 1e-4, `sample ${n}`); phase += step; if (phase >= 1) phase -= 1; }
  const input = sine(300), move = sine(2), low = renderModule('filter', { seconds: 0.2, knobs: { cutoff: 700, peak: 0.5, amount: 0.4 }, inputs: { in: input, move } }).out, svf = new Svf();
  for (let n = 0; n < low.length; n++) { const t = n / 48000; svf.tick(input(t), svfCoefficient(Math.min(20000, Math.max(16, 700 * fastExp2(move(t) / 5 * 0.4 * 4))), 48000), 1.414 * 0.5 ** 1.5 + 0.06); assert.ok(Math.abs(low[n] - svf.lp * (1 - 0.5 * 0.45)) < 1e-4, `sample ${n}`); }
  const shape = renderModule('envelope', { seconds: 1, knobs: { attack: 10, decay: 100, sustain: 0.4, release: 200 }, inputs: { gate: t => (t < 0.5 ? 10 : 0) } }).out;
  assert.ok(Math.abs(shape[240] - 5) < 0.05 && Math.abs(shape[20000] - 4) < 0.02 && shape.at(-1)! < 0.01);
});

test("the oscillator's waves are in tune with each other, and the sub is an octave down", () => {
  const all = renderModule('oscillator', { seconds: 1 });
  for (const wave of ['out', 'sine', 'triangle', 'saw', 'pulse']) { assert.ok(Math.abs(frequencyOf(all[wave]) - C4_HZ) < 1, wave); assert.ok(peak(all[wave]) > 4 && peak(all[wave]) < 6.5, `${wave} ${peak(all[wave])}`); }
  assert.ok(Math.abs(frequencyOf(all.sub) - C4_HZ / 2) < 1);
  assert.ok(strength(all.sine, C4_HZ * 3) < 0.01 && strength(all.triangle, C4_HZ * 3) > 0.05 && strength(all.saw, C4_HZ * 2) > strength(all.pulse, C4_HZ * 2) * 10);
});

test("the oscillator's new jacks: FM bends the pitch, Sync starts it again, Width thins the pulse", () => {
  const fm = (amount: number) => frequencyOf(renderModule('oscillator', { seconds: 0.5, knobs: { fm: amount }, inputs: { fm: () => 5 } }).sine);
  assert.ok(Math.abs(fm(0) - C4_HZ) < 1 && fm(0.5) > C4_HZ * 1.3);
  const saw = (inputs: Record<string, (t: number) => number>) => strength(renderModule('oscillator', { seconds: 1, knobs: { tune: 4 }, inputs }).saw, 200);
  assert.ok(saw({ sync: pulses(200) }) > 50 * saw({}), 'it has taken the pitch of what it is synced to');
  const open = (width: number) => { const { pulse } = renderModule('oscillator', { seconds: 0.5, inputs: { width: () => width } }); return pulse.filter(volts => volts > 0).length / pulse.length; };
  assert.ok(Math.abs(open(0) - 0.5) < 0.01 && Math.abs(open(8) - open(-8)) > 0.5);
  assert.ok(Math.abs(frequencyOf(renderModule('oscillator', { seconds: 1, knobs: { fine: 0.5 } }).sine) / C4_HZ - 2 ** (0.5 / 12)) < 0.001);
});

test('the filter splits a sound into what is below, near, above and around its cutoff', () => {
  const at = (hz: number) => renderModule('filter', { seconds: 0.5, knobs: { cutoff: 1000, peak: 0.4 }, inputs: { in: sine(hz) } });
  const level = (hz: number, out: string) => rms(at(hz)[out].subarray(9600));
  assert.ok(level(100, 'out') > 10 * level(8000, 'out'), 'low');
  assert.ok(level(8000, 'high') > 10 * level(100, 'high'), 'high');
  assert.ok(level(1000, 'band') > 4 * level(100, 'band') && level(1000, 'band') > 4 * level(8000, 'band'), 'band');
  assert.ok(level(1000, 'notch') < 0.2 * level(100, 'notch') && level(1000, 'notch') < 0.2 * level(8000, 'notch'), 'notch');
});

test("the filter's new jacks: Wobble opens it, Peak sharpens it, Level shuts it, and Drive roughens it", () => {
  const run = (knobs: Record<string, number>, inputs: Record<string, (t: number) => number>) => renderModule('filter', { seconds: 0.5, knobs: { cutoff: 300, peak: 0.2, ...knobs }, inputs: { in: sine(1200), ...inputs } }).out.subarray(9600);
  assert.ok(rms(run({}, { wobble: () => 5 })) > 4 * rms(run({}, {})));
  assert.ok(rms(run({ cutoff: 1200 }, { peak: () => 6 })) > 1.5 * rms(run({ cutoff: 1200 }, {})));
  assert.ok(rms(run({ cutoff: 5000 }, { level: () => 0 })) < 0.01);
  assert.ok(Math.abs(rms(run({ cutoff: 5000 }, { level: () => 10 })) / rms(run({ cutoff: 5000 }, {})) - 1) < 0.01);
  const rough = run({ cutoff: 15000, drive: 1 }, {});
  assert.ok(strength(rough, 3600) > 20 * strength(run({ cutoff: 15000 }, {}), 3600) && peak(rough) < 7);
});

test('orbit: Any has every pulse, and Line up only those where all three meet', () => {
  const { a, b, c, any, all } = renderModule('orbit', { seconds: 16, knobs: { drift: 0, years: 1, speed: 1 } });
  // At 120 BPM two bars take 4 seconds, in which they go round 4, 3 and 2 times.
  assert.deepEqual([a, b, c].map(out => edges(out).length), [16, 12, 8]);
  assert.equal(edges(all).length, 4);
  const times = new Set([a, b, c].flatMap(out => edges(out).map(t => Math.round(t * 100))));
  assert.equal(edges(any).length, times.size);
});

test("orbit's new jacks: Hold stops time, Speed hurries it, and a Clock leads it", () => {
  const count = (inputs: Record<string, (t: number) => number>, playing = true) => edges(renderModule('orbit', { seconds: 16, playing, knobs: { drift: 0 }, inputs }).a).length;
  assert.ok(count({ hold: t => (t > 4 ? 10 : 0) }) <= 5);
  assert.ok(count({ speed: () => 5 }) > 1.8 * count({}));
  // Each pulse is a sixteenth, so eight a second is the same as 120 BPM.
  assert.ok(Math.abs(count({ clock: pulses(8) }, false) - 16) <= 1, String(count({ clock: pulses(8) }, false)));
  assert.equal(count({}, false), 0);
  const long = (ms: number) => renderModule('orbit', { seconds: 4, knobs: { length: ms } }).a.filter(volts => volts > 1).length;
  assert.ok(long(200) > 4 * long(30));
});

test("the envelope's other outputs: upside down, a pulse at the top, and one at the end", () => {
  const { out, flipped, top, end } = renderModule('envelope', { seconds: 2, knobs: { attack: 100, decay: 100, sustain: 0.5, release: 100 }, inputs: { gate: t => (t > 0.1 && t < 0.8 ? 10 : 0) } });
  for (let n = 0; n < out.length; n += 997) assert.ok(Math.abs(out[n] + flipped[n] - 10) < 1e-4);
  assert.ok(edges(top).length === 1 && Math.abs(edges(top)[0] - 0.2) < 0.01, String(edges(top)));
  assert.ok(edges(end).length === 1 && edges(end)[0] > 0.82 && edges(end)[0] < 1, String(edges(end)));
});

test("the envelope's new jacks: Again starts it over, with or without a gate, and Loud sets its height", () => {
  const knobs = { attack: 20, decay: 50, sustain: 0.2, release: 50 };
  const rolls = renderModule('envelope', { seconds: 1, knobs, inputs: { gate: () => 10, again: pulses(5) } });
  assert.ok(edges(rolls.top).length >= 5);
  const alone = renderModule('envelope', { seconds: 1, knobs, inputs: { again: trigger(0.2) } });
  assert.ok(peak(alone.out.subarray(0, 9000)) === 0 && peak(alone.out) > 9.5 && alone.out.at(-1)! < 0.05 && edges(alone.end).length === 1);
  assert.ok(Math.abs(peak(renderModule('envelope', { seconds: 0.5, knobs, inputs: { gate: () => 10, loud: () => 4 } }).out) - 4) < 0.05);
  const rise = (volts: number) => edges(renderModule('envelope', { seconds: 2, knobs: { ...knobs, attack: 200 }, inputs: { gate: () => 10, attack: () => volts } }).top)[0];
  assert.ok(rise(5) > 1.8 * rise(0) && rise(-5) < 0.6 * rise(0));
  const fall = (volts: number) => renderModule('envelope', { seconds: 0.2, knobs: { ...knobs, sustain: 0 }, inputs: { gate: () => 10, decay: () => volts } }).out[3000];
  assert.ok(fall(5) > fall(0) && fall(0) > fall(-5));
});

test('the end of an envelope, plugged into its own Again, goes round for ever', () => {
  const def = MODULES.envelope, run = def.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
  const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length), connected = new Uint8Array(inputs.length), again = def.inputs.findIndex(jack => jack.id === 'again'), end = def.outputs.findIndex(jack => jack.id === 'end');
  const knobs = Float64Array.from(def.knobs, knob => ({ attack: 20, decay: 50, sustain: 0.5, release: 60 })[knob.id] ?? knob.default), shape: number[] = [];
  connected[again] = 1;
  for (let n = 0; n < 96000; n++) { inputs[again] = n < 100 ? 10 : outputs[end]; run.process(inputs, outputs, knobs, connected); shape.push(outputs[0]); }
  assert.ok(crossings(Float32Array.from(shape, volts => volts - 5)).length >= 10);
});
