// Runs each port by itself, as built: that it starts, what pitch it makes, how loud it is and what it
// costs. Fails if one is silent, is not a number, or is out of tune.
//   node ports/smoke.mjs <folder of .wasm>
import { readFileSync } from 'node:fs';

const RATE = 48000, folder = process.argv[2];
export function open(name, seed = 1) {
  const module = new WebAssembly.Module(readFileSync(`${folder}/${name}.wasm`)), imports = {};
  for (const entry of WebAssembly.Module.imports(module)) (imports[entry.module] ??= {})[entry.name] = () => 0;
  const { exports } = new WebAssembly.Instance(module, imports);
  exports._initialize?.();
  exports.port_init(seed);
  const block = exports.port_block();
  return { imports: WebAssembly.Module.imports(module).map(entry => entry.name), block, render: exports.port_render,
    set: new Float32Array(exports.memory.buffer, exports.port_set(), 16), input: n => new Float32Array(exports.memory.buffer, exports.port_in() + n * block * 4, block), output: n => new Float32Array(exports.memory.buffer, exports.port_out() + n * block * 4, block) };
}
const gate = (times, length = 0.2) => t => (times.some(at => t >= at && t < at + length) ? 10 : 0);
const tone = hz => t => 0.5 * Math.sin(2 * Math.PI * hz * t);
// The period that fits best, which finds the pitch of a sound with many harmonics.
function pitchOf(sound) {
  const part = sound.slice(0, 12000);
  let best = 0, most = -Infinity;
  const at = lag => { let a = 0, b = 0, c = 0; for (let i = 0; i < part.length - lag; i++) { a += part[i] * part[i + lag]; b += part[i] ** 2; c += part[i + lag] ** 2; } return a / Math.sqrt(b * c || 1); };
  const fits = []; for (let lag = 30; lag < 800; lag++) { fits[lag] = at(lag); most = Math.max(most, fits[lag]); }
  for (let lag = 31; lag < 799; lag++) if (fits[lag] > most * 0.93 && fits[lag] >= fits[lag - 1] && fits[lag] >= fits[lag + 1]) { const [a, b, c] = [fits[lag - 1], fits[lag], fits[lag + 1]]; best = lag + 0.5 * (a - c) / (a - 2 * b + c); break; }
  return RATE / best;
}
let bad = 0;
function run(name, label, set, inputs, outs, { hz, seconds = 2, from = 0.1, quiet = false } = {}) {
  const port = open(name), frames = Math.round(seconds * RATE / port.block), made = outs.map(() => new Float32Array(frames * port.block));
  port.set.set(set);
  let spent = 0;
  for (let b = 0; b < frames; b++) {
    inputs.forEach((f, n) => { const to = port.input(n); for (let i = 0; i < port.block; i++) to[i] = f((b * port.block + i) / RATE); });
    const started = performance.now(); port.render(); spent += performance.now() - started;
    outs.forEach((n, at) => made[at].set(port.output(n), b * port.block));
  }
  const peaks = made.map(a => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)), found = hz ? pitchOf(made[0].subarray(Math.round(from * RATE))) : 0;
  const wrong = made.some(a => a.some(v => !Number.isFinite(v))) ? 'NOT A NUMBER' : !quiet && peaks[0] < 0.01 ? 'SILENT' : hz && Math.abs(1200 * Math.log2(found / hz)) > 12 ? 'OUT OF TUNE' : '';
  if (wrong) bad++;
  console.log(`${wrong || 'ok'}  ${name} ${label}: peaks ${peaks.map(p => p.toFixed(2)).join(' ')}${hz ? `, ${found.toFixed(1)} Hz for ${hz}` : ''}, ${(spent / (seconds * 10)).toFixed(2)}% of real time${b0(port)}`);
  return made;
}
const b0 = port => (port.imports.length ? `, imports ${port.imports.join(' ')}` : '');
const hit0 = t => (t > 0.05 && t < 0.15 ? 10 : 0);
const C4 = 261.6, hit = gate([0.05, 1]);
for (let v = 0; v < 24; v++) run('voices', `voice ${v}`, [v, 60, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [gate([0.05, 0.7, 1.4])], [0, 1], v === 8 ? { hz: C4 } : {});
run('voices', 'drone', [8, 60, 0.5, 0.2, 0.5, 0.5, 0.5, 0], [() => 0], [0, 1], { hz: C4 });
for (let m = 0; m < 6; m++) run('resonator', `model ${m}`, [m, 60, 0.25, 0.5, 0.7, 0.3, 1, 0, 1, 1], [() => 0, hit], [0, 1], m === 2 ? { hz: C4 } : {});
run('resonator', 'fed', [0, 60, 0.25, 0.5, 0.7, 0.3, 4, 1, 0, 0], [tone(130), () => 0], [0, 1]);
// A long silence after a note must not cost more than the note did.
function rest(name, label, set, inputs) {
  const port = open(name), second = Math.round(RATE / port.block), costs = [];
  port.set.set(set);
  for (let s = 0; s < 8; s++) {
    const started = performance.now();
    for (let b = 0; b < second; b++) { inputs.forEach((f, n) => port.input(n).fill(f(s + b / second))); port.render(); }
    costs.push((performance.now() - started) / 10);
  }
  const after = [...costs.slice(2)].sort((a, b) => a - b)[3], wrong = after > 8 ? 'SLOW AT REST' : '';
  if (wrong) bad++;
  console.log(`${wrong || 'ok'}  ${name} ${label}: ${costs[0].toFixed(2)}% at first, then ${after.toFixed(2)}%`);
}
for (let v = 0; v < 24; v++) rest('voices', `voice ${v} at rest`, [v, 60, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [hit0]);
for (let m = 0; m < 6; m++) rest('resonator', `model ${m} at rest`, [m, 60, 0.3, 0.5, 0.6, 0.3, 2, 0, 1, 1], [() => 0, hit0]);
rest('struck', 'at rest', [60, 0, 0, 0.8, 0.5, 0.25, 0.5, 0.5, 0.3, 0.5, 0.5], [() => 0, hit0]);
for (let m = 0; m < 4; m++) rest('grains', `mode ${m} at rest`, [m, 0.2, 0.5, 0, 0.75, 0.6, 0.6, 0.5, 0.2, 0.3, 0], [() => 0, () => 0, () => 0, () => 0]);
run('struck', 'strike', [60, 0, 0, 0.8, 0.5, 0.2, 0.5, 0.5, 0.3, 0.5, 0.5], [() => 0, hit], [0, 1]);
run('struck', 'bow', [60, 0.8, 0, 0, 0.5, 0.2, 0.5, 0.5, 0.3, 0.3, 0.5], [() => 0, gate([0.05], 2)], [0, 1], { hz: C4, from: 1 });
run('struck', 'blow', [60, 0, 0.8, 0, 0.5, 0.2, 0.5, 0.5, 0.3, 0.3, 0.5], [() => 0, gate([0.05], 2)], [0, 1]);
for (let m = 0; m < 4; m++) run('grains', `mode ${m}`, [m, 0.2, 0.5, 0, 0.7, 0.5, 1, 0.5, 0.2, 0.2, 0], [tone(220), tone(330), () => 0, gate([0.5])], [0, 1], { seconds: 3 });
for (let w = 0; w < 7; w++) run('blender', `way ${w}`, [w < 6 ? w / 8 : 0.85, 0.5, 0, 60, 0.7, 0.7], [tone(220), tone(330)], [0, 1]);
run('blender', 'own carrier', [0, 0, 2, 60, 0, 0], [() => 0, () => 0], [0, 1], { quiet: true });
for (let m = 0; m < 3; m++) for (let o = 0; o < 4; o++) run('tidal', `mode ${m}, outputs ${o}`, [m, o, 0, 2 / RATE, 0.5, 0.5, 0.5, 0.75, 1], [gate([0.2, 1.2], 0.5)], [0, 1, 2, 3], { quiet: o === 1 });
run('tidal', 'heard', [1, 1, 1, C4 / RATE, 0.5, 0.5, 0.5, 0.75, 0], [() => 0], [0, 1, 2, 3], { quiet: true });
for (let m = 0; m < 6; m++) {
  const made = run('tunes', `way ${m}`, [m, 0.5, 0, 0, 8, 0.5, 0.5, 0.6, 1, 0], [t => (t * 8 % 1 < 0.5 ? 10 : 0)], [0, 1, 2, 3, 4, 5, 6], { seconds: 4, quiet: true });
  const opens = made.slice(0, 3).map(a => a.reduce((n, v, i) => n + (v > 0.5 && !(a[i - 1] > 0.5) ? 1 : 0), 0)), notes = new Set([...made[3]].filter((_v, i) => i % 3000 === 1500).map(v => v.toFixed(2)));
  console.log(`      gates ${opens.join(' ')} of 32, notes ${[...notes].join(' ')}`);
}
if (bad) { console.error(`${bad} are wrong`); process.exit(1); }
