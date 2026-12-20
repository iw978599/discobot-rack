// npm run cost
// What the sound costs, as a share of the time there is: the opening rack, one of every module cabled
// together, the largest sample patch, and each module alone with nothing turning its knobs. The
// quickest of several runs, since anything else going on can only
// make one slower. It means little on a computer that is busy.
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { samplePatch } from '../src/patch/build.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import { addModule, connect } from '../src/patch/ops.ts';
import type { Patch } from '../src/patch/types.ts';
import '../test/helpers.ts'; // gives the ported modules their code

const left = new Float32Array(128), right = new Float32Array(128), BUDGET = 128 / 48;
function rack(name: string, patch: Patch) {
  const engine = new RackEngine(MODULES), blocks: number[] = [];
  engine.setPatch(patch); engine.setRun('playing');
  for (let n = 0; n < 1500; n++) engine.process(left, right);
  let best = Infinity;
  for (let run = 0; run < 8; run++) {
    const start = performance.now();
    for (let n = 0; n < 375; n++) { const t = performance.now(); engine.process(left, right); blocks.push(performance.now() - t); }
    best = Math.min(best, performance.now() - start);
  }
  blocks.sort((a, b) => a - b);
  const late = blocks.filter(ms => ms > BUDGET).length;
  console.log(`${name}: ${(best / 10).toFixed(1)}%. Of ${blocks.length} blocks the middle one took ${blocks[blocks.length >> 1].toFixed(2)} ms of ${BUDGET.toFixed(2)}, 1 in 100 took over ${blocks[Math.floor(blocks.length * 0.99)].toFixed(2)}, and ${late} were late.`);
}
function oneOfEach(): Patch {
  let all = openingPatch();
  for (const type of Object.keys(MODULES)) {
    const added = addModule(all, type); all = added.patch;
    const from = { gate: { module: 'm1', jack: 'gate' }, pitch: { module: 'm1', jack: 'pitch' }, sound: { module: 'm2', jack: 'out' }, move: { module: 'm4', jack: 'out' } };
    for (const jack of MODULES[type].inputs) all = connect(all, from[jack.signal], { module: added.id, jack: jack.id });
  }
  return all;
}
rack('The opening rack', openingPatch());
rack('The little band', samplePatch(SAMPLES.find(sample => sample.id === 'little-band')!));
rack('One of every module', oneOfEach());
const WAVE = Float64Array.from({ length: 4096 }, (_, n) => 4 * Math.sin(n / 4096 * 2 * Math.PI * 22));

const alone = Object.values(MODULES).map((def): [string, number] => {
  const processor = def.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
  const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length), connected = Uint8Array.from(def.inputs, jack => Number(!jack.id.startsWith('turn-')));
  processor.wired?.(connected, new Uint8Array(outputs.length));
  const knobs = Float64Array.from(def.knobs, knob => knob.default);
  let best = Infinity, n = 0;
  for (let run = 0; run < 12; run++) {
    const start = performance.now();
    for (let s = 0; s < 12000; s++, n++) { for (let j = 0; j < inputs.length; j++) inputs[j] = connected[j] ? WAVE[(n + j * 650) & 4095] : 0; processor.process(inputs, outputs, knobs, connected); }
    best = Math.min(best, performance.now() - start);
  }
  return [def.name, best / 2.5];
}).sort((a, b) => b[1] - a[1]);
console.log(`Each alone, ${alone.reduce((sum, [, cost]) => sum + cost, 0).toFixed(1)}% together: ${alone.slice(0, 20).map(([name, cost]) => `${name} ${cost.toFixed(2)}`).join(', ')}`);
