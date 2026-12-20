import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { VOICES } from '../src/modules/many-voices.ts';
import { givePort, hasPort } from '../src/modules/port.ts';
import { handle } from '../src/audio/messages.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect } from '../src/patch/ops.ts';
import { edges, peak, portCode, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

// How much of one pitch there is in a sound.
function strength(sound: Float32Array, hz: number): number {
  let a = 0, b = 0;
  for (let n = 0; n < sound.length; n++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * n / sound.length), t = 2 * Math.PI * hz * n / 48000; a += sound[n] * w * Math.cos(t); b += sound[n] * w * Math.sin(t); }
  return Math.hypot(a, b) / sound.length;
}
const C4 = 261.63;
// In tune if its note is stronger than those a quarter of a tone to either side.
function inTune(sound: Float32Array, hz: number, why: string) { const at = strength(sound, hz); assert.ok(at > 0.02 && at > 3 * strength(sound, hz * 2 ** (1 / 24)) && at > 3 * strength(sound, hz / 2 ** (1 / 24)), `${why}: ${at}`); }

test('every ported module has its code, and says whose it is', () => {
  const ported = Object.values(MODULES).filter(def => def.port);
  assert.equal(ported.length, 7);
  for (const def of ported) { assert.ok(hasPort(def.port!), def.port); assert.match(def.credit ?? '', /Emilie Gillet/); assert.doesNotMatch(JSON.stringify(def), /Mutable|Plaits|\bRings\b|Elements|Clouds|Warps|Tides|Marbles/); }
});

test('every one of the many voices sounds, and dies away after its trigger', () => {
  VOICES.forEach((name, voice) => {
    const { out } = renderModule('many-voices', { seconds: 2.5, knobs: { voice, decay: 0.3 }, inputs: { trigger: t => (t > 0.05 && t < 0.35 ? 10 : 0) } });
    const early = rms(out.subarray(2400, 19200)), late = rms(out.subarray(108000));
    assert.ok(early > 0.02, `${name} is silent: ${early}`);
    assert.ok(late < early * 0.5, `${name} goes on: ${early}, ${late}`);
  });
});

test('the voices are in tune, and go up an octave for a volt', () => {
  inTune(renderModule('many-voices', { seconds: 1, knobs: { harmonics: 0 } }).out.subarray(9600), C4, 'C4');
  inTune(renderModule('many-voices', { seconds: 1, knobs: { harmonics: 0 }, inputs: { pitch: () => 1 } }).out.subarray(9600), C4 * 2, 'C5');
});

test('the resonator rings at its pitch when strummed, and is quiet when not', () => {
  const at = (pitch: number) => renderModule('resonator', { seconds: 1.5, knobs: { kind: 2, ring: 0.8 }, inputs: { pitch: () => pitch, strum: trigger(0.1) } }).left;
  inTune(at(0).subarray(9600), C4, 'C4');
  inTune(at(-1).subarray(9600), C4 / 2, 'C3');
  assert.ok(peak(renderModule('resonator', { seconds: 0.5, inputs: { strum: () => 0 } }).left) < 0.05);
});

test('the resonator strums itself at each new note when only Pitch is plugged in', () => {
  const { left } = renderModule('resonator', { seconds: 2, knobs: { ring: 0.2 }, inputs: { pitch: t => (t < 1 ? 0 : 0.5) } });
  assert.ok(rms(left.subarray(48000, 52800)) > 3 * rms(left.subarray(43200, 48000)));
});

test('struck objects are struck, bowed and blown, at their pitch', () => {
  const play = (knobs: Record<string, number>) => renderModule('struck-objects', { seconds: 2, knobs: { strike: 0, space: 0.2, ...knobs }, inputs: { gate: t => (t > 0.1 ? 10 : 0), pitch: () => 0 } }).left;
  inTune(play({ bow: 0.8 }).subarray(48000), C4, 'bowed');
  for (const how of ['strike', 'bow', 'blow']) assert.ok(rms(play({ [how]: 0.8 }).subarray(4800)) > 0.02, how);
  assert.ok(peak(play({})) < 0.2, 'nobody played it');
});

test('the grain cloud holds a sound that has stopped, when frozen', () => {
  const run = (frozen: boolean) => renderModule('grain-cloud', { seconds: 4, knobs: { mix: 1, reverb: 0, feedback: 0, density: 0.8 }, inputs: { left: t => (t < 1.5 ? sine(330)(t) : 0), freeze: t => (frozen && t > 1.4 ? 10 : 0) } }).left.subarray(168000);
  assert.ok(rms(run(true)) > 0.1 && rms(run(false)) < 0.02, `${rms(run(true))} ${rms(run(false))}`);
});

test('the grain cloud lets the dry sound through at the other end of Mix, and plays in both ears', () => {
  const { left, right } = renderModule('grain-cloud', { seconds: 1, knobs: { mix: 0 }, inputs: { left: sine(220) } });
  for (const side of [left, right]) assert.ok(Math.abs(peak(side.subarray(24000)) - 5) < 0.6, String(peak(side.subarray(24000))));
});

test('the blender rings two sounds into their sum and difference', () => {
  const { out } = renderModule('blender', { seconds: 1, knobs: { way: 3, amount: 0.1 }, inputs: { a: sine(500), b: sine(300) } }), sound = out.subarray(9600);
  assert.ok(strength(sound, 800) > 5 * strength(sound, 500) && strength(sound, 200) > 5 * strength(sound, 300));
});

test("the blender's vocoder is silent until somebody speaks", () => {
  const run = (b: (t: number) => number) => rms(renderModule('blender', { seconds: 1, knobs: { way: 6, carrier: 3 }, inputs: { b } }).out.subarray(24000));
  assert.ok(run(sine(400)) > 20 * run(() => 0), `${run(sine(400))} ${run(() => 0)}`);
});

test('tidal shapes go round at their speed, and once for each trigger', () => {
  const round = renderModule('tidal-shapes', { seconds: 4, knobs: { speed: 2, outputs: 0 } });
  assert.ok(Math.abs(edges(round.three).length - 8) <= 1, String(edges(round.three).length));
  const once = renderModule('tidal-shapes', { seconds: 2, knobs: { way: 0, speed: 4, outputs: 0 }, inputs: { trigger: trigger(0.5) } }).one;
  assert.ok(peak(once.subarray(0, 23000)) < 0.05 && peak(once.subarray(24000, 48000)) > 3 && peak(once.subarray(84000)) < 0.05);
});

test('random tunes keep to the beat and to the scale, and rest when stopped', () => {
  const { gate2, gate1, gate3, tune1 } = renderModule('random-tunes', { seconds: 8, knobs: { memory: 0, scale: 0, steps: 0.75 } });
  assert.ok(Math.abs(edges(gate2).length - 32) <= 2, String(edges(gate2).length));
  const dealt = edges(gate1).length + edges(gate3).length;
  assert.ok(Math.abs(dealt - 32) <= 3 && edges(gate1).length > 4 && edges(gate3).length > 4, `${edges(gate1).length} ${edges(gate3).length}`);
  const notes = edges(gate1).map(t => Math.round(tune1[Math.round(t * 48000) + 200] * 1200) / 100);
  for (const note of notes) assert.ok([0, 2, 4, 5, 7, 9, 11].some(step => Math.abs(((note % 12) + 12) % 12 - step) < 0.1), `${note}`);
  assert.ok(new Set(notes).size > 2);
  assert.equal(peak(renderModule('random-tunes', { seconds: 1, playing: false }).gate2), 0);
});

test('with all of its memory, a random tune goes round', () => {
  const { tune2 } = renderModule('random-tunes', { seconds: 12, knobs: { memory: 1, length: 4, steps: 0.75 } }), at = (step: number) => tune2[Math.round((step * 0.25 + 0.15) * 48000)];
  for (let step = 16; step < 40; step++) assert.ok(Math.abs(at(step) - at(step + 4)) < 0.01, `step ${step}`);
  const free = renderModule('random-tunes', { seconds: 12, knobs: { memory: 0, length: 4, steps: 0.75 } }).tune2;
  assert.ok([...Array(24).keys()].some(n => Math.abs(free[Math.round(((n + 16) * 0.25 + 0.15) * 48000)] - free[Math.round(((n + 20) * 0.25 + 0.15) * 48000)]) > 0.05));
});

test('another clock can lead the tunes', () => {
  assert.ok(Math.abs(edges(renderModule('random-tunes', { seconds: 4, playing: false, inputs: { clock: pulses(5) } }).gate2).length - 20) <= 2);
});

test('a module is silent until its code has come, and then plays without being touched', () => {
  const name = 'not-here-yet', def = { ...MODULES['many-voices'], port: name, create: MODULES['many-voices'].create };
  let made = 0;
  const defs = { ...MODULES, 'many-voices': { ...def, create: (context: Parameters<typeof def.create>[0]) => { made++; return hasPort(name) ? def.create(context) : { process: (_i: Float64Array, o: Float64Array) => { o.fill(0); } }; } } };
  const added = addModule({ ...openingPatch(), modules: openingPatch().modules.filter(module => module.type === 'output'), cables: [] }, 'many-voices');
  const patch = connect(added.patch, { module: added.id, jack: 'out' }, { module: 'm6', jack: 'left' });
  const receiver = { engine: new RackEngine(defs), visible: [] }, left = new Float32Array(48000), right = new Float32Array(48000);
  handle(receiver, { type: 'patch', patch }); handle(receiver, { type: 'run', run: 'playing' });
  receiver.engine.process(left, right);
  assert.equal(peak(left), 0);
  handle(receiver, { type: 'patch', patch: { ...patch } });
  assert.equal(made, 1, 'it is not made again for nothing');
  handle(receiver, { type: 'port', name, module: portCode('voices') });
  receiver.engine.process(left, right);
  assert.equal(made, 2);
  assert.ok(peak(left.subarray(24000)) > 0.05);
  handle(receiver, { type: 'patch', patch: { ...patch } });
  assert.equal(made, 2);
  givePort(name, portCode('voices'));
});
