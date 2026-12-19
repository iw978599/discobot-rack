import type { Patch } from '../patch/types.ts';
import type { ModuleDef } from './types.ts';

const SLICES = 8, SAMPLES = 600;
const costs = new WeakMap<ModuleDef, number>();

// How long a module takes over a short slice of sound, found once for each kind. It is the quickest
// of several, since anything else the computer does meanwhile can only make one slower.
function costOf(def: ModuleDef): number {
  let cost = costs.get(def);
  if (cost === undefined) {
    const processor = def.create({ sampleRate: 48000, seed: 1, transport: { playing: true, bpm: 120, beat: 0 } });
    const inputs = new Float64Array(def.inputs.length).fill(2), outputs = new Float64Array(def.outputs.length);
    const knobs = Float64Array.from(def.knobs, knob => knob.default), connected = new Uint8Array(inputs.length).fill(1);
    cost = Infinity;
    for (let slice = 0; slice < SLICES; slice++) {
      const started = performance.now();
      for (let n = 0; n < SAMPLES; n++) processor.process(inputs, outputs, knobs, connected);
      cost = Math.min(cost, performance.now() - started);
    }
    costs.set(def, cost);
  }
  return cost;
}

export function heaviest(patch: Patch, defs: Record<string, ModuleDef>): { id: string; name: string } | null {
  let worst: { id: string; name: string } | null = null, most = -1;
  for (const { id, type } of patch.modules) {
    const def = Object.hasOwn(defs, type) ? defs[type] : undefined, cost = def ? costOf(def) : -1;
    if (def && cost > most) { most = cost; worst = { id, name: def.name }; }
  }
  return worst;
}

// Whether the sound has been taking too much of the computer for three seconds running.
export class Strain {
  private high = 0;
  push(load: number): boolean { this.high = load > 0.8 ? this.high + 1 : 0; return this.high >= 3; }
}
