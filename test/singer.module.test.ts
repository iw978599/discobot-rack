import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_WORDS, SINGER_MOST, saidOf, singerData } from '../src/modules/singer.ts';
import { readDictionary } from '../src/modules/singer/words.ts';
import { RATE, edges, peak, renderModule, rms } from './helpers.ts';

const dictionary = readDictionary(readFileSync(new URL('../src/ui/words.txt', import.meta.url), 'utf8'));
const words = (text: string) => ({ text, said: saidOf(text, dictionary) }), beat = (t: number) => (t % 0.5 < 0.3 ? 10 : 0), part = (sound: Float32Array, from: number, to: number) => sound.slice(from * RATE, to * RATE);
// How often it goes round in a second, from how well it matches itself a little later.
const pitch = (sound: Float32Array) => { let best = 0, most = -Infinity; for (let lag = 60; lag < 900; lag++) { let sum = 0; for (let n = 0; n < 3000; n++) sum += sound[n] * sound[n + lag]; if (sum > most * 1.02) { most = sum; best = lag; } } return RATE / best; };
// How much of it is above 3000 Hz, near enough: the difference between neighbours beside the sound itself.
const hiss = (sound: Float32Array) => rms(sound.map((value, at) => value - (sound[at - 1] ?? 0))) / rms(sound);

test('what it sings to begin with is said as the dictionary has it', () => { assert.equal(singerData(null).said, saidOf(FIRST_WORDS, dictionary)); assert.equal(singerData(null).text, FIRST_WORDS); });
test('it sings the pitch it is given, and follows it while a note is held', () => {
  for (const [volts, hz] of [[-1, 130.8], [0, 261.6], [0.5, 370]] as const) { const { out } = renderModule('singer', { seconds: 0.9, data: words('ah'), knobs: { vibrato: 0 }, inputs: { gate: () => 10, pitch: () => volts } }); assert.ok(Math.abs(pitch(part(out, 0.5, 0.6)) / hz - 1) < 0.025, `${volts}`); }
  const { out } = renderModule('singer', { seconds: 1.5, data: words('ah'), knobs: { vibrato: 0, slide: 0 }, inputs: { gate: () => 10, pitch: t => (t < 0.7 ? 0 : -1) } }); assert.ok(Math.abs(pitch(part(out, 1.2, 1.3)) / 130.8 - 1) < 0.025);
});
test('each gate is a syllable, the words go round, and Last is open for the last', () => {
  const { out, last } = renderModule('singer', { seconds: 3, data: words('strawberry'), inputs: { gate: beat } }); assert.deepEqual(edges(last).map(at => Math.round(at * 10) / 10), [1, 2.5]);
  for (let n = 0; n < 6; n++) assert.ok(rms(part(out, n * 0.5 + 0.1, n * 0.5 + 0.35)) > 0.3, `${n}`);
  // An s is hiss, and the vowel after it is not.
  const sea = renderModule('singer', { seconds: 0.6, data: words('sea'), inputs: { gate: () => 10 } }).out; assert.ok(hiss(part(sea, 0.04, 0.11)) > 3 * hiss(part(sea, 0.35, 0.5)));
});
test('Again goes back to the first word', () => {
  const { last } = renderModule('singer', { seconds: 2, data: words('one two three'), inputs: { gate: beat, again: t => (t > 0.9 && t < 0.95 ? 10 : 0) } }); assert.equal(edges(last).length, 0);
  assert.equal(edges(renderModule('singer', { seconds: 2, data: words('one two three'), inputs: { gate: beat } }).last).length, 1);
});
test('it is loud enough, never too loud, and silent when no gate has opened', () => {
  for (const size of [28, 40, 47]) for (const effort of [0, 1]) { const { out } = renderModule('singer', { seconds: 4, data: words('she sells sea shells by the shore'), knobs: { size, effort }, inputs: { gate: beat, pitch: () => (size > 40 ? -1 : 0) } }); assert.ok(peak(out) > 2 && peak(out) < 10, `${size} ${effort} ${peak(out)}`); }
  assert.equal(peak(renderModule('singer', { seconds: 0.5, inputs: {} }).out), 0); const { out } = renderModule('singer', { seconds: 2, data: words('stop'), inputs: { gate: t => (t < 0.3 ? 10 : 0) } }); assert.equal(peak(part(out, 1.5, 2)), 0);
});
test('its words are kept safe, and sounded out when nobody says how they are said', () => {
  assert.equal(singerData({ text: 'x'.repeat(5000) }).text.length, SINGER_MOST); assert.equal(singerData({ text: 'ship', said: 'SH.IH.P<script>' }).said, 'SH.IH.P'); assert.equal(singerData({ text: 5 }).text, FIRST_WORDS); assert.equal(singerData({ text: '' }).said, '');
  assert.equal(peak(renderModule('singer', { seconds: 0.5, data: { text: '' }, inputs: { gate: () => 10 } }).out) >= 0, true); assert.ok(peak(renderModule('singer', { seconds: 0.5, data: { text: 'q', said: 'NONSENSE.QQ' }, inputs: { gate: () => 10 } }).out) >= 0);
});
