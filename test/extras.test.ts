import test from 'node:test';
import assert from 'node:assert/strict';
import { giveId, turnId, turnedBy, type Give } from '../src/modules/extras.ts';
import { MODULES, PLAIN } from '../src/modules/index.ts';
import { PLATES } from '../src/modules/plates.ts';
import type { Signal } from '../src/engine/types.ts';
import { edges, pulses, renderModule, sine } from './helpers.ts';

// Every jack that was given to a module by plates.ts does what it says, in every module that has it.

const FEED: Record<Signal, (t: number) => number> = { sound: sine(220), pitch: t => Math.floor(t * 4) / 12, gate: pulses(4), move: sine(3) };
const gives = (type: string) => PLATES[type].gives ?? [];
const feedOf = (type: string) => Object.fromEntries(PLAIN[type].inputs.map(jack => [jack.id, FEED[jack.signal]]));

for (const type of Object.keys(PLATES)) {
  const plain = PLAIN[type], def = MODULES[type], inputs = feedOf(type);

  test(`${type}: with its new jacks empty, it does exactly what it did`, () => {
    assert.deepEqual(def.inputs.slice(0, plain.inputs.length), plain.inputs);
    assert.deepEqual(def.outputs.slice(0, plain.outputs.length), plain.outputs);
    const now = renderModule(type, { seconds: 0.4, inputs }), processor = plain.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
    if (plain.data !== undefined) processor.setData?.(plain.checkData ? plain.checkData(plain.data) : plain.data);
    const transport = { playing: true, bpm: 120, beat: 0 }, alone = plain.create({ sampleRate: 48000, seed: 1, transport });
    if (plain.data !== undefined) alone.setData?.(plain.checkData ? plain.checkData(plain.data) : plain.data);
    const ins = new Float64Array(plain.inputs.length), outs = new Float64Array(plain.outputs.length), knobs = Float64Array.from(plain.knobs, knob => knob.default), connected = new Uint8Array(ins.length).fill(1);
    for (let n = 0; n < 0.4 * 48000; n++) {
      plain.inputs.forEach((jack, at) => { ins[at] = inputs[jack.id](n / 48000); });
      alone.process(ins, outs, knobs, connected);
      plain.outputs.forEach((jack, at) => { if (Math.fround(outs[at]) !== now[jack.id][n]) assert.fail(`${jack.id} is ${now[jack.id][n]} and was ${outs[at]}, at ${n}`); });
      transport.beat += 2 / 48000;
    }
  });

  for (const id of PLATES[type].turns ?? []) test(`${type}: the ${id} jack is the same as turning the knob`, () => {
    const knob = plain.knobs.find(entry => entry.id === id)!;
    for (const volts of [3, -4, 40]) {
      const byCable = renderModule(type, { seconds: 0.4, inputs: { ...inputs, [turnId(id)]: () => volts } });
      const byHand = renderModule(type, { seconds: 0.4, inputs, knobs: { [id]: turnedBy(knob, knob.default, volts) } });
      assert.deepEqual(byCable, byHand, `${volts} V`);
    }
  });

  for (const [give, from, label] of gives(type)) test(`${type}: ${give}, from ${from}`, () => {
    // Discobot's drums are only hit when it says so.
    const messages = type === 'discobot-drums' ? [0.1, 0.5, 0.9, 1.3].map(at => ({ at, message: { type: 'hit', drum: 'kick', velocity: 1 } })) : [];
    const made = renderModule(type, { seconds: 2, inputs, messages }), out = made[giveId(give, label)], input = !plain.outputs.some(jack => jack.id === from);
    const source = input ? Float32Array.from(out, (_volts, n) => inputs[from](n / 48000)) : made[from];
    let wrong = 0;
    const checks: Record<Give, (n: number) => boolean> = {
      follow: n => out[n] >= Math.min(10, Math.abs(source[n]) * 2) - 1e-3 && out[n] <= 10,
      loud: n => Math.abs(source[n]) < 0.5 || out[n] > 1,
      flipped: n => Math.abs(out[n] + source[n]) < 1e-4,
      under: n => Math.abs(out[n] + source[n] - 10) < 1e-4,
      rising: () => true,
      shut: n => (out[n] > 1) !== (source[n] > 1),
      half: n => out[n] <= 1 || source[n] > 1,
      up: n => Math.abs(out[n] - source[n] - 1) < 1e-4,
      down: n => Math.abs(source[n] - out[n] - 1) < 1e-4,
    };
    for (let n = 0; n < out.length; n++) if (!checks[give](n)) wrong++;
    assert.equal(wrong, 0);
    if (give === 'half') assert.ok(Math.abs(edges(out).length - edges(source).length / 2) <= 1 && edges(source).length > 1);
    if (give === 'rising') assert.ok(edges(out).length > 0);
  });
}

test('follow and loud let go when the sound stops, and rising tells up from down', () => {
  const { follow, loud } = renderModule('amplifier', { seconds: 2, knobs: { level: 1 }, inputs: { in: t => (t < 1 ? sine(220)(t) : 0) } });
  assert.ok(follow[40000] > 8 && follow[90000] < 0.1 && loud[40000] > 1 && loud[90000] === 0);
  const { rising } = renderModule('lfo', { seconds: 4, knobs: { rate: 1, shape: 1 } }), share = rising.filter(volts => volts > 1).length / rising.length;
  assert.ok(Math.abs(share - 0.5) < 0.05, String(share));
});
