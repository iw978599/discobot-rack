import { readFileSync, readdirSync } from 'node:fs';
import { MODULES } from '../src/modules/index.ts';
import { givePort } from '../src/modules/port.ts';

// The page fetches these.
const PORTS = new URL('../src/ports/', import.meta.url);
export const portCode = (name: string) => new WebAssembly.Module(readFileSync(new URL(`${name}.wasm`, PORTS)));
for (const file of readdirSync(PORTS)) if (file.endsWith('.wasm')) givePort(file.slice(0, -5), portCode(file.slice(0, -5)));

export const RATE = 48000;

export interface RenderOptions {
  seconds: number; knobs?: Record<string, number>; data?: unknown;
  inputs?: Record<string, (t: number) => number>;
  playing?: boolean; bpm?: number; seed?: number;
  messages?: Array<{ at: number; message: unknown }>;
}

// Runs one module by itself and returns what each output gave, in volts.
export function renderModule(type: string, o: RenderOptions): Record<string, Float32Array> {
  const def = MODULES[type];
  if (!def) throw new Error(`no module called ${type}`);
  const transport = { playing: o.playing ?? true, bpm: o.bpm ?? 120, beat: 0 };
  const processor = def.create({ sampleRate: RATE, seed: o.seed ?? 1, transport });
  const data = o.data ?? def.data;
  if (data !== undefined) processor.setData?.(def.checkData ? def.checkData(data) : data);
  const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length);
  const knobs = Float64Array.from(def.knobs, knob => o.knobs?.[knob.id] ?? knob.default);
  const connected = Uint8Array.from(def.inputs, jack => (o.inputs?.[jack.id] ? 1 : 0));
  const frames = Math.round(o.seconds * RATE);
  const result = def.outputs.map(() => new Float32Array(frames));
  const messages = [...(o.messages ?? [])].sort((a, b) => a.at - b.at);
  for (let frame = 0; frame < frames; frame++) {
    const t = frame / RATE;
    while (messages.length && messages[0].at <= t) processor.message?.(messages.shift()!.message);
    def.inputs.forEach((jack, index) => { inputs[index] = o.inputs?.[jack.id]?.(t) ?? 0; });
    processor.process(inputs, outputs, knobs, connected);
    for (let index = 0; index < outputs.length; index++) result[index][frame] = outputs[index];
    if (transport.playing) transport.beat += transport.bpm / 60 / RATE;
  }
  return Object.fromEntries(def.outputs.map((jack, index) => [jack.id, result[index]]));
}

export const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const rms = (a: Float32Array) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
export const mean = (a: Float32Array) => a.reduce((sum, v) => sum + v, 0) / a.length;
// Rising edges of a gate.
export function edges(a: Float32Array): number[] {
  const at: number[] = [];
  let high = false;
  a.forEach((v, i) => { if (v > 1 && !high) at.push(i / RATE); high = v > 1; });
  return at;
}
export function crossings(a: Float32Array): number[] {
  const at: number[] = [];
  for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) at.push(i - 1 + -a[i - 1] / (a[i] - a[i - 1]));
  return at;
}
export function frequencyOf(a: Float32Array): number {
  const at = crossings(a);
  return at.length < 2 ? 0 : (at.length - 1) * RATE / (at.at(-1)! - at[0]);
}
export const sine = (hz: number, volts = 5) => (t: number) => volts * Math.sin(2 * Math.PI * hz * t);
// A gate that opens `perSecond` times a second, for half of the time, from the first sample.
export const pulses = (perSecond: number) => (t: number) => ((t * perSecond + 1e-9) % 1 < 0.5 ? 10 : 0);
// One trigger at `at`.
export const trigger = (at = 0) => (t: number) => (t >= at && t < at + 0.005 ? 10 : 0);
