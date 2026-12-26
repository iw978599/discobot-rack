import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMULAS, formulaData } from '../src/modules/formula.ts';
import { FORMULA_MOST, Runner, readFormula } from '../src/modules/formula-language.ts';
import { RATE, frequencyOf, peak, pulses, renderModule, rms, sine, trigger } from './helpers.ts';

// What a formula comes to once, with f 100, x 0.5 and so on.
function worth(text: string, samples = 1): number { const read = readFormula(text); if (!read.ok) throw new Error(read.error); const run = new Runner(read.program, RATE, 1); run.slots.set([100, 1, 0.25, -0.5, 0.5, 0.2, 0, 3, 8]); for (let n = 0; n < samples; n++) run.run(); return run.slots[read.program.outputs[0]]; }
const wrong = (text: string) => { const read = readFormula(text); return read.ok ? '' : `${read.line}: ${read.error}`; };
const play = (text: string, more = {}) => renderModule('formula', { seconds: 0.5, data: { text }, knobs: { level: 1 }, ...more });

test('sums come out as they do on paper', () => {
  for (const [text, value] of [['1 + 2 * 3', 7], ['(1 + 2) * 3', 9], ['2 ^ 3 ^ 2', 512], ['-2 ^ 2', -4], ['10 - 4 - 3', 3], ['-7 % 3', 2], ['1 < 2', 1], ['a + b', -0.25], ['wrap(2.75)', 0.75], ['fold(1.5)', 0.5], ['fold(-0.25)', -0.25], ['if(a > 0, 5, 6)', 5], ['mix(2, 4, x)', 3], ['clip(9)', 1], ['T + beat', 11],
    ['one = 2 // two\n# nothing\none * 3', 6], ['one = 2; one = one + 1; one', 3], ['out = 4\nspare = 9', 4], ['.5 + 1.', 1.5], ['3 // three\n  * 2\n\n  + 1', 7], ['3\n-1', -1]] as const) assert.ok(Math.abs(worth(text) - value) < 1e-9, `${text} came to ${worth(text)}`);
});
test('nothing can make it anything but a number', () => {
  for (const text of ['1 / 0', '0 % 0', '(-8) ^ 0.5', 'sqrt(-1)', '9 ^ 999', 'exp2(9999)', 'saw(1 / 0)', 'low(9 ^ 200, 0, 5)', 'delay(9 ^ 300, -4)', 'decay(0)', 'env(0, 0)', 'smooth(1, 0)']) for (const samples of [1, 500]) assert.ok(Number.isFinite(worth(text, samples)), text);
});
test('what is wrong is said in words, with its line', () => {
  assert.equal(wrong('saw(f'), '1: A ")" is missing at the end.'); assert.equal(wrong('x = 2'), '1: "x" already means something. Use another name.'); assert.equal(wrong('saw(f)\nlouder * 2'), '2: There is nothing called "louder".');
  assert.equal(wrong('saw'), '1: "saw" needs brackets after it.'); assert.equal(wrong('mix(1, 2)'), '1: "mix" takes 3 things in its brackets.'); assert.equal(wrong('2 +'), '1: It stops in the middle of a sum.'); assert.equal(wrong(''), '1: Write a sum, such as saw(f).');
  assert.match(wrong('2 $ 3'), /not expected/); assert.match(wrong('hum(3)'), /no function called "hum"/);
});
test('it can reach nothing but its own few words, however it is asked', () => {
  for (const text of ['constructor', 'constructor(1)', 'toString()', '__proto__', 'window', 'alert(1)', 'this', 'f.constructor', 'a["b"]', '`x`', 'hasOwnProperty(1)', 'process']) assert.notEqual(wrong(text), '', text);
  assert.match(wrong('('.repeat(300)), /too many brackets/); assert.match(wrong('-'.repeat(500) + '1'), /too many signs/); assert.match(wrong(Array(250).fill('1').join('+')), /more than one module/); assert.match(wrong(Array(9).fill('delay(a, 1)').join('+')), /room for 6 delays/);
  assert.equal(formulaData({ text: 'a'.repeat(9999) }).text.length, FORMULA_MOST); assert.equal(formulaData({ text: 5 }).text, FORMULAS[0].text); assert.equal(formulaData(null).text, FORMULAS[0].text);
});
test('tones are in tune and as loud as an Oscillator', () => {
  for (const wave of ['sin', 'saw', 'tri', 'square']) { const { left, right } = play(`${wave}(f)`, { inputs: { pitch: () => 0.75 } }); assert.ok(Math.abs(frequencyOf(left) - 440) < 0.5, `${wave}: ${frequencyOf(left)}`); assert.ok(peak(left) > 4.7 && peak(left) < 5.6, `${wave}: ${peak(left)}`); assert.deepEqual(left, right); }
});
test('filters, delays and envelopes do what they are called', () => {
  assert.ok(rms(play('low(sin(5000), 200)').left) < 0.05 && rms(play('high(sin(5000), 200)').left) > 3.3);
  const echo = play('delay(a, 0.1)', { inputs: { a: trigger(0.05) } }).left; assert.equal(peak(echo.subarray(0, 0.149 * RATE)), 0); assert.ok(peak(echo.subarray(0.15 * RATE, 0.156 * RATE)) > 9);
  const fall = play('decay(0.1)', { inputs: { gate: trigger(0.1) } }).left; assert.ok(fall[0.05 * RATE] === 0 && fall[0.1 * RATE + 1] > 4.9 && fall[0.2 * RATE] < 0.06);
  const held = play('env(0.02, 0.05)', { inputs: { gate: pulses(2) } }).left; assert.ok(held[0.2 * RATE] > 4.9 && held[0.35 * RATE] < 0.05);
  assert.ok(Math.abs(play('t', { inputs: { gate: trigger(0.1) } }).left[0.4 * RATE] - 1.5) < 0.01);
});
test('a string is in tune, dies away, and can be fed for ever without running off', () => {
  const pluck = (pitch: number) => play('string(noise() * decay(0.01), f, 3)', { seconds: 1, inputs: { gate: trigger(0), pitch: () => pitch } }).left;
  for (const pitch of [-1, 0, 1]) { const sound = pluck(pitch), at = 12000, long = RATE / (261.6256 * 2 ** pitch); let best = 0, found = 0; for (let lag = Math.floor(long * 0.97); lag <= long * 1.03 + 1; lag++) { let sum = 0; for (let n = at; n < at + 9600; n++) sum += sound[n] * sound[n + lag]; if (sum > best) { best = sum; found = lag; } } assert.ok(Math.abs(found - long) <= 0.75, `${found} for ${long}`); assert.ok(rms(sound.subarray(40000)) < rms(sound.subarray(2000, 10000)) * 0.7); }
  assert.ok(peak(play('string(1, 100, 999)').left) <= 10 && peak(play('last * 9 + 1').left) <= 10);
  assert.ok(Math.abs(play('last + 0.0001').left[1000] - 0.5) < 0.01);
});
test('everything its question mark lists can be written, and nothing it knows is left out', async () => {
  const { MODULES } = await import('../src/modules/index.ts'), { WORDS_KNOWN } = await import('../src/modules/formula-language.ts'), listed = MODULES.formula.words!.map(word => `${word.label} ${word.help}`).join(' ');
  for (const word of WORDS_KNOWN) assert.match(listed, new RegExp(`\\b${word}\\b`), word);
  for (const { label } of MODULES.formula.words!) if (/^\w+\(/.test(label)) for (const one of label.match(/\w+\([^)]*\)/g)!) assert.equal(wrong(one.replace(/\bin\b/, 'a').replace('one, two', '1, 2')), '', one);
});
test('the knobs and the inputs reach it, and left and right can differ', () => {
  assert.ok(Math.abs(play('x + y / 10', { knobs: { level: 1, x: 0.2, y: 1 }, inputs: { x: () => 3 } }).left[2000] - 3) < 1e-6);
  const { left, right } = play('left = a\nright = b', { inputs: { a: sine(100), b: () => 2 } }); assert.ok(Math.abs(rms(left) - 3.5) < 0.1 && Math.abs(right[9000] - 2) < 1e-6);
});
test('every formula it comes with makes a sound that stays in range', () => {
  for (const { name, text } of FORMULAS) { assert.equal(wrong(text), '', name); const { left, right } = play(text, { seconds: 1, inputs: { gate: pulses(2), a: sine(300) } }); assert.ok(rms(left) > 0.15 && peak(left) <= 10 && peak(right) <= 10, `${name}: ${rms(left)}`); }
});
test('while it is being written the last one that made sense goes on', async () => {
  const { MODULES } = await import('../src/modules/index.ts'), def = MODULES.formula, made = def.create({ sampleRate: RATE, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } }), out = new Float64Array(def.outputs.length), knobs = Float64Array.from(def.knobs, knob => knob.default);
  const run = () => { let most = 0; for (let n = 0; n < 4800; n++) { made.process(new Float64Array(def.inputs.length), out, knobs, new Uint8Array(def.inputs.length)); most = Math.max(most, Math.abs(out[0])); } return most; };
  assert.equal(run(), 0); made.setData!({ text: 'sin(f)' }); assert.ok(run() > 3); made.setData!({ text: 'sin(f' }); assert.ok(run() > 3); made.setData!({ text: '0' }); assert.equal(run(), 0);
});
