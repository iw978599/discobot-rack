import type { Processor } from '../engine/types.ts';
import { Trace } from './parts.ts';

// Modules whose sound code was written by someone else in C++ and compiled for the browser (ports/).
// The code is fetched by the page the first time one is needed and handed over here, to each place that
// makes sound. Until then the module is silent; the engine makes it again once its code is there.

const compiled = new Map<string, WebAssembly.Module>();
export const givePort = (name: string, module: WebAssembly.Module): void => { compiled.set(name, module); };
export const hasPort = (name: string): boolean => compiled.has(name);

interface Exports {
  memory: WebAssembly.Memory; _initialize?(): void;
  port_init(seed: number): void; port_render(): void; port_block(): number;
  port_in(): number; port_out(): number; port_set(): number;
}
export interface PortUse {
  // For each thing the code takes in: the number of the jack it comes from, and by how much to multiply it.
  takes: Array<[jack: number, gain: number]>;
  // For each thing it gives out, what one is in volts.
  gives: number[];
  // Fills in the code's settings, once a block.
  set(settings: Float32Array, inputs: Float64Array, knobs: Float64Array, connected: Uint8Array): void;
  // Once a sample, before it is taken in: what a jack has in place of what is plugged in.
  before?(inputs: Float64Array, knobs: Float64Array, connected: Uint8Array): void;
  after?(outputs: Float64Array, connected: Uint8Array): void;
}

// Its sound is one block late, which is at most a thousandth of a second.
export function runPort(name: string, seed: number, { takes, gives, set, before, after }: PortUse): Processor {
  const module = compiled.get(name), seen = new Trace(128, 8);
  if (!module) return { process: (_inputs, outputs) => { for (let n = 0; n < outputs.length; n++) outputs[n] = 0; } };
  const imports: Record<string, Record<string, () => number>> = {};
  // What the compiler's library would ask of an operating system. None of it is ever used.
  for (const entry of WebAssembly.Module.imports(module)) (imports[entry.module] ??= {})[entry.name] = () => 0;
  const code = new WebAssembly.Instance(module, imports).exports as unknown as Exports;
  code._initialize?.();
  code.port_init(seed);
  const block = code.port_block(), { buffer } = code.memory;
  const ins = takes.map((_take, n) => new Float32Array(buffer, code.port_in() + n * block * 4, block));
  const outs = gives.map((_give, n) => new Float32Array(buffer, code.port_out() + n * block * 4, block));
  const settings = new Float32Array(buffer, code.port_set(), 16);
  let at = 0;
  return {
    process(inputs, outputs, knobs, connected) {
      before?.(inputs, knobs, connected);
      for (let n = 0; n < ins.length; n++) ins[n][at] = inputs[takes[n][0]] * takes[n][1];
      for (let n = 0; n < outs.length; n++) outputs[n] = outs[n][at] * gives[n];
      after?.(outputs, connected);
      seen.push(outputs[0]);
      if (++at < block) return;
      at = 0;
      set(settings, inputs, knobs, connected);
      code.port_render();
    },
    view: target => seen.view(target),
  };
}
export const GILLET = 'Runs sound code by Emilie Gillet, used under the MIT licence.';
