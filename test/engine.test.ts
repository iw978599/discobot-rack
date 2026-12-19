import test from 'node:test';
import assert from 'node:assert/strict';
import { RackEngine } from '../src/engine/RackEngine.ts';
import type { JackDef, KnobDef, ModuleDef, Processor, ProcessorContext, Signal } from '../src/engine/types.ts';
import type { Patch, PatchCable, PatchModule } from '../src/patch/types.ts';

const jack = (id: string, signal: Signal = 'sound'): JackDef => ({ id, label: id, help: id, signal });
const knob = (id: string, value: number): KnobDef => ({ id, label: id, help: id, min: -100, max: 100, default: value, step: 0.01 });
const fake = (type: string, inputs: JackDef[], outputs: JackDef[], knobs: KnobDef[], create: (c: ProcessorContext) => Processor): ModuleDef =>
  ({ type, name: type, job: 'make', width: 100, help: '', tryThis: '', inputs, outputs, knobs, create, draw: () => {} });

const DEFS: Record<string, ModuleDef> = {
  constant: fake('constant', [], [jack('out')], [knob('v', 1)], () => ({ process: (_i, o, k) => { o[0] = k[0]; } })),
  step: fake('step', [], [jack('out', 'move')], [], () => { let n = 0; return { process: (_i, o) => { o[0] = n++ >= 10 ? 1 : 0; } }; }),
  counter: fake('counter', [], [jack('out')], [], () => { let n = 0; return { process: (_i, o) => { o[0] = (n++ % 48000) / 48000; }, view: (t) => { t[0] = n; return 1; } }; }),
  gain: fake('gain', [jack('in'), jack('in2')], [jack('out')], [knob('g', 1)], () => ({ process: (i, o, k) => { o[0] = (i[0] + i[1]) * k[0]; } })),
  listen: fake('listen', [jack('in', 'move')], [], [], () => { let first = -1, n = 0; return { process: (i) => { if (i[0] > 0.5 && first < 0) first = n; n++; }, view: (t) => { t[0] = first; return 1; } }; }),
  blip: fake('blip', [], [jack('out', 'gate')], [], () => { let n = 0; return { process: (_i, o) => { o[0] = n++ === 100 ? -9 : 0; } }; }),
  bad: fake('bad', [], [jack('out')], [], () => ({ process: (_i, o) => { o[0] = NaN; } })),
  beat: fake('beat', [], [], [], (c) => ({ process: () => {}, view: (t) => { t[0] = c.transport.beat; return 1; } })),
  output: fake('output', [jack('left'), jack('right')], [], [], () => ({ process: () => {} })),
};
const mod = (id: string, type: string, knobs: Record<string, number> = {}): PatchModule => ({ id, type, row: 0, knobs });
const cable = (from: string, to: string): PatchCable => {
  const [a, b] = from.split('.'), [c, d] = to.split('.');
  return { id: `${from}>${to}`, from: { module: a, jack: b }, to: { module: c, jack: d } };
};
const patch = (modules: PatchModule[], cables: PatchCable[] = [], more: Partial<Patch> = {}): Patch =>
  ({ version: 1, name: 'test', tempo: 120, volume: 1, seed: 1, modules, cables, ...more });
function render(engine: RackEngine, frames: number) {
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let at = 0; at < frames; at += 128) engine.process(left.subarray(at, at + 128), right.subarray(at, at + 128));
  return { left, right };
}
const started = (p: Patch) => { const e = new RackEngine(DEFS); e.setPatch(p); e.setRun('playing'); return e; };
const viewOf = (e: RackEngine, id: string) => { const t = new Float32Array(4); e.view(id, t); return t[0]; };
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('a cable delays by one sample', () => {
  const e = started(patch([mod('s', 'step'), mod('l', 'listen')], [cable('s.out', 'l.in')]));
  render(e, 256);
  assert.equal(viewOf(e, 'l'), 11);
});

test('module order does not change the result', () => {
  const modules = [mod('c', 'counter'), mod('g', 'gain', { g: 2 }), mod('o', 'output')];
  const cables = [cable('c.out', 'g.in'), cable('g.out', 'o.left')];
  const a = render(started(patch(modules, cables)), 4800), b = render(started(patch([...modules].reverse(), cables)), 4800);
  assert.ok(peak(a.left) > 0.01);
  assert.deepEqual(a.left, b.left);
});

test('an output feeds two inputs', () => {
  const e = started(patch([mod('c', 'constant'), mod('g', 'gain'), mod('o', 'output')],
    [cable('c.out', 'g.in'), cable('c.out', 'g.in2'), cable('g.out', 'o.left')]));
  assert.ok(Math.abs(render(e, 4800).left.at(-1)! - 2 / 5) < 1e-4);
});

test('volts become speaker level, and right copies left when unplugged', () => {
  const e = started(patch([mod('c', 'constant', { v: 2.5 }), mod('o', 'output')], [cable('c.out', 'o.left')], { volume: 0.5 }));
  const { left, right } = render(e, 4800);
  assert.ok(Math.abs(left.at(-1)! - 0.25) < 1e-4);
  assert.equal(right.at(-1), left.at(-1));
});

test('a kept module keeps its state through setPatch', () => {
  const e = started(patch([mod('c', 'counter')]));
  render(e, 1280);
  e.setPatch(patch([mod('x', 'constant'), mod('c', 'counter')]));
  render(e, 1280);
  assert.equal(viewOf(e, 'c'), 2560);
});

test('removing a sounding module makes no step', () => {
  const full = patch([mod('c', 'constant', { v: 5 }), mod('o', 'output')], [cable('c.out', 'o.left')]);
  const e = started(full);
  const before = render(e, 4800).left;
  e.setPatch(patch([mod('o', 'output')]));
  const all = [...before.slice(-10), ...render(e, 4800).left];
  for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i] - all[i - 1]) < 0.05, `step at ${i}`);
  assert.equal(all.at(-1), 0);
});

test('a feedback loop stays bounded and falls silent when unplugged', () => {
  const modules = [mod('c', 'constant'), mod('g', 'gain', { g: 4 }), mod('o', 'output')];
  const e = started(patch(modules, [cable('c.out', 'g.in'), cable('g.out', 'g.in2'), cable('g.out', 'o.left')]));
  assert.ok(peak(render(e, 48000).left) <= 1);
  e.setPatch(patch(modules, [cable('g.out', 'o.left')]));
  assert.ok(peak(render(e, 48000).left.slice(-480)) < 1e-4);
});

test('a module returning NaN is silent and others still sound', () => {
  const e = started(patch([mod('b', 'bad'), mod('c', 'constant'), mod('g', 'gain'), mod('o', 'output')],
    [cable('b.out', 'g.in'), cable('c.out', 'g.in2'), cable('g.out', 'o.left')]));
  assert.ok(Math.abs(render(e, 4800).left.at(-1)! - 0.2) < 1e-4);
});

test('unknown modules and jacks are ignored', () => {
  const e = started(patch([mod('z', 'mystery'), mod('c', 'constant'), mod('o', 'output')],
    [cable('z.out', 'o.right'), cable('c.nope', 'o.left'), cable('c.out', 'o.left')]));
  assert.ok(Math.abs(render(e, 4800).left.at(-1)! - 0.2) < 1e-4);
});

test('stopped is silent after 20 ms', () => {
  const e = started(patch([mod('c', 'constant'), mod('o', 'output')], [cable('c.out', 'o.left')]));
  render(e, 4800);
  e.setRun('stopped');
  assert.equal(peak(render(e, 4800).left.slice(960 + 128)), 0);
});

test('live sounds but the beat stays put', () => {
  const e = new RackEngine(DEFS);
  e.setPatch(patch([mod('c', 'constant'), mod('b', 'beat'), mod('o', 'output')], [cable('c.out', 'o.left')]));
  e.setRun('live');
  assert.ok(peak(render(e, 4800).left) > 0.1);
  assert.equal(viewOf(e, 'b'), 0);
});

test('120 BPM reaches beat 2 after a second', () => {
  const e = started(patch([mod('b', 'beat')]));
  render(e, 48000);
  assert.ok(Math.abs(viewOf(e, 'b') - 2) < 1e-3);
});

test('a watched cable can be read', () => {
  const e = started(patch([mod('c', 'constant', { v: 3 }), mod('o', 'output')], [cable('c.out', 'o.left')]));
  e.watchCable('c.out>o.left');
  render(e, 16384);
  const t = new Float32Array(512);
  assert.equal(e.watched(t), 512);
  assert.equal(t[511], 3);
  e.watchCable(null);
  assert.equal(e.watched(t), 0);
});

test("an output's lamp sees a pulse far shorter than the time between looks, once", () => {
  const e = started(patch([mod('s', 'blip')])), t = new Float32Array(4);
  render(e, 1600);
  assert.equal(e.levels('s', t), 1);
  assert.equal(t[0], 9);
  render(e, 1600);
  e.levels('s', t);
  assert.equal(t[0], 0);
  assert.equal(e.levels('nobody', t), 0);
});
