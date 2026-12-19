import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';

// A canvas that only checks that it is asked for real numbers, and counts what is drawn.
function paper() {
  const seen = { marks: 0 };
  const context = new Proxy({} as Record<string, unknown>, {
    get: (_target, name) => (...args: unknown[]) => {
      for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${String(name)}(${args.join(', ')})`);
      if (['fillRect', 'stroke', 'fill', 'fillText', 'strokeRect'].includes(String(name))) seen.marks++;
      return name === 'measureText' ? { width: 50 } : undefined;
    },
    set: (_target, name, value) => { if (typeof value === 'number') assert.ok(Number.isFinite(value), String(name)); return true; },
  });
  return { context: context as unknown as CanvasRenderingContext2D, seen };
}

for (const def of Object.values(MODULES)) test(`${def.type}: draws something, before it has run and after`, () => {
  const processor = def.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
  const knobs = Float64Array.from(def.knobs, knob => knob.default), target = new Float32Array(1024);
  for (let n = 0; n < 4800; n++) processor.process(new Float64Array(def.inputs.length).fill(n % 2400 < 1200 ? 10 : 0), new Float64Array(def.outputs.length), knobs, new Uint8Array(def.inputs.length).fill(1));
  const after = target.subarray(0, processor.view?.(target) ?? 0);
  for (const [view, pick] of [[new Float32Array(0), 'default'], [after, 'default'], [after, 'min'], [after, 'max']] as const) {
    const { context, seen } = paper();
    def.draw(context, 200, 132, { time: 1.5, knobs: Object.fromEntries(def.knobs.map(knob => [knob.id, knob[pick]])), data: def.data, view });
    if (def.type !== 'flock' || view.length) assert.ok(seen.marks > 0);
  }
});

test('the opening patch says where every knob is', () => {
  for (const module of openingPatch().modules) assert.deepEqual(Object.keys(module.knobs), MODULES[module.type].knobs.map(knob => knob.id));
});
