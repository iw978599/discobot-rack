import type { Patch } from '../patch/types.ts';
import { Listener, type Facts } from '../modules/describe.ts';
import type { ModuleDef, Processor, Transport } from './types.ts';

// Runs a whole patch, one sample at a time. On each sample every input is read from what its source
// gave on the sample before, then every module runs: a cable is one sample late, the order of the
// modules makes no difference, and a module can be patched into itself.
//
// Edits arrive as a whole new patch. What has not changed keeps running, and anything heard is faded,
// so patching while it plays does not click.

export type Run = 'stopped' | 'live' | 'playing';

const MAX_VOLTS = 12;
const SPEAKER_VOLTS = 5;
const LIMIT = 0.98;
const WATCHED = 512;
const WATCH_EVERY = 16;

interface Slot {
  id: string; def: ModuleDef; processor: Processor;
  inputs: Float64Array; outputs: Float64Array;
  knobs: Float64Array; targets: Float64Array; gliding: boolean;
  connected: Uint8Array;
  // The furthest from 0 V each output has been since the lamps last asked.
  peaks: Float64Array;
  data: string;
  removed: boolean;
  // For an output module: how far Right has taken over from the copy of Left.
  right: number;
}
interface Wire {
  id: string; key: string; fades: boolean;
  from: Slot; output: number; to: Slot; input: number;
  gain: number; target: number;
}

function seedFor(seed: number, id: string): number {
  let hash = (seed ^ 0x811c9dc5) >>> 0;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  return hash || 1;
}

export class RackEngine {
  private slots: Slot[] = [];
  private wires: Wire[] = [];
  private outs: Slot[] = [];
  // Where each output module keeps its Volume knob, or -1.
  private outVolumes: number[] = [];
  private transport: Transport = { playing: false, bpm: 120, beat: 0 };
  private run: Run = 'stopped';
  private level = 0;
  private volume = 0;
  private volumeTarget = 0;
  private limiter = 1;
  private watching: string | null = null;
  private watchWire: Wire | null = null;
  private watchRing = new Float32Array(WATCHED);
  private watchCount = 0;
  private watchPhase = 0;
  private watchListener: Listener | null = null;
  private readonly defs: Record<string, ModuleDef>;
  private readonly sampleRate: number;
  private readonly fadeStep: number;
  private readonly glide: number;

  constructor(defs: Record<string, ModuleDef>, sampleRate = 48000) {
    this.defs = defs;
    this.sampleRate = sampleRate;
    this.fadeStep = 1 / (0.005 * sampleRate);
    this.glide = 1 - Math.exp(-4 / (0.005 * sampleRate));
  }

  setPatch(patch: Patch): void {
    this.transport.bpm = patch.tempo;
    this.volumeTarget = patch.volume;
    const before = new Map(this.slots.filter(slot => !slot.removed).map(slot => [slot.id, slot]));
    const slots: Slot[] = [];
    for (const module of patch.modules) {
      const def = Object.hasOwn(this.defs, module.type) ? this.defs[module.type] : undefined;
      if (!def) continue;
      let slot = before.get(module.id);
      const fresh = !slot || slot.def !== def;
      if (!slot || fresh) {
        slot = {
          id: module.id, def, data: '', removed: false, gliding: false, right: -1,
          processor: def.create({ sampleRate: this.sampleRate, seed: seedFor(patch.seed, module.id), transport: this.transport }),
          inputs: new Float64Array(def.inputs.length), outputs: new Float64Array(def.outputs.length),
          knobs: new Float64Array(def.knobs.length), targets: new Float64Array(def.knobs.length),
          connected: new Uint8Array(def.inputs.length), peaks: new Float64Array(def.outputs.length),
        };
      } else before.delete(module.id);
      for (let index = 0; index < def.knobs.length; index++) {
        const knob = def.knobs[index];
        slot.targets[index] = module.knobs[knob.id] ?? knob.default;
        if (fresh || knob.options) slot.knobs[index] = slot.targets[index];
        else if (slot.knobs[index] !== slot.targets[index]) slot.gliding = true;
      }
      const data = module.data ?? def.data;
      const text = data === undefined ? '' : JSON.stringify(data) ?? '';
      if (text !== slot.data) {
        slot.data = text;
        slot.processor.setData?.(def.checkData ? def.checkData(data) : data);
      }
      slots.push(slot);
    }

    const byId = new Map(slots.map(slot => [slot.id, slot]));
    const old = new Map(this.wires.map(wire => [wire.key, wire]));
    const wires: Wire[] = [];
    for (const cable of patch.cables) {
      const from = byId.get(cable.from.module), to = byId.get(cable.to.module);
      const output = from?.def.outputs.findIndex(jack => jack.id === cable.from.jack) ?? -1;
      const input = to?.def.inputs.findIndex(jack => jack.id === cable.to.jack) ?? -1;
      if (!from || !to || output < 0 || input < 0) continue;
      const key = `${cable.id}|${cable.from.module}.${cable.from.jack}|${cable.to.module}.${cable.to.jack}`;
      const kept = old.get(key);
      if (kept && kept.from === from && kept.to === to) {
        kept.target = 1;
        old.delete(key);
        wires.push(kept);
        continue;
      }
      const fades = from.def.outputs[output].signal === 'sound';
      wires.push({ id: cable.id, key, fades, from, output, to, input, gain: fades ? 0 : 1, target: 1 });
    }
    // What was unplugged fades if it carried sound, and is gone at once if not. Until it has faded, the
    // modules taken out stay, with whatever was plugged into them: an amplifier that lost its envelope
    // on the way out would jump to full. When nothing is being heard there is nothing to fade.
    const silent = this.run === 'stopped' && this.level === 0;
    const gone = this.slots.filter(slot => !slots.includes(slot)), left = [...old.values()];
    const fading = silent ? [] : left.filter(wire => wire.fades && wire.gain > 0);
    if (fading.length) {
      for (const wire of fading) { wire.target = 0; wire.key = `fading|${wire.key}`; }
      for (const slot of gone) slot.removed = true;
      slots.push(...gone);
      wires.push(...fading, ...left.filter(wire => !wire.fades && wire.to.removed));
    }
    this.slots = slots;
    this.wires = wires;
    this.rewire();
  }

  private rewire(): void {
    for (const slot of this.slots) slot.connected.fill(0);
    for (const wire of this.wires) if (wire.target > 0) wire.to.connected[wire.input] = 1;
    this.outs = this.slots.filter(slot => slot.def.type === 'output');
    this.outVolumes = this.outs.map(slot => slot.def.knobs.findIndex(knob => knob.id === 'volume'));
    this.watchWire = this.wires.find(wire => wire.id === this.watching && wire.target > 0) ?? null;
  }

  setRun(run: Run): void {
    if (run === 'playing' && this.run !== 'playing') this.transport.beat = 0;
    this.run = run;
    this.transport.playing = run === 'playing';
  }

  message(moduleId: string, message: unknown): void {
    this.slots.find(slot => slot.id === moduleId && !slot.removed)?.processor.message?.(message);
  }

  view(moduleId: string, target: Float32Array): number {
    return this.slots.find(slot => slot.id === moduleId && !slot.removed)?.processor.view?.(target) ?? 0;
  }

  // How lively each output has been, in volts, since this was last asked.
  levels(moduleId: string, target: Float32Array): number {
    const peaks = this.slots.find(slot => slot.id === moduleId && !slot.removed)?.peaks;
    if (!peaks) return 0;
    target.set(peaks);
    peaks.fill(0);
    return peaks.length;
  }

  watchCable(cableId: string | null): void {
    if (cableId === this.watching) return;
    this.watching = cableId;
    this.watchRing.fill(0);
    this.watchCount = this.watchPhase = 0;
    this.watchListener = cableId === null ? null : new Listener(this.sampleRate);
    this.rewire();
  }

  // The watched cable's recent volts, oldest first.
  watched(target: Float32Array): number {
    if (!this.watchWire) return 0;
    for (let index = 0; index < WATCHED; index++) target[index] = this.watchRing[(this.watchCount + index) % WATCHED];
    return WATCHED;
  }

  // What the watched cable is carrying, for `say` in modules/describe.ts.
  watchedFacts(): Facts { return this.watchWire && this.watchListener ? this.watchListener.facts() : [0, 0, 0]; }

  process(left: Float32Array, right: Float32Array): void {
    if (this.run === 'stopped' && this.level === 0) { left.fill(0); right.fill(0); return; }
    const beatStep = this.transport.bpm / 60 / this.sampleRate;
    const levelStep = this.run === 'stopped' ? -1 / (0.02 * this.sampleRate) : this.fadeStep;
    const slots = this.slots;
    let faded = false;
    for (let frame = 0; frame < left.length; frame++) {
      for (let s = 0; s < slots.length; s++) slots[s].inputs.fill(0);
      const wires = this.wires;
      for (let w = 0; w < wires.length; w++) {
        const wire = wires[w];
        if (wire.gain !== wire.target) {
          wire.gain = wire.target > wire.gain ? Math.min(1, wire.gain + this.fadeStep) : Math.max(0, wire.gain - this.fadeStep);
          if (wire.gain === 0) faded = true;
        }
        wire.to.inputs[wire.input] += wire.from.outputs[wire.output] * wire.gain;
      }
      let l = 0, r = 0;
      for (let o = 0; o < this.outs.length; o++) {
        const slot = this.outs[o];
        const at = this.outVolumes[o] < 0 ? 1 : slot.knobs[this.outVolumes[o]];
        l += slot.inputs[0] * at;
        const own = slot.connected[1];
        slot.right = slot.right < 0 ? own : own ? Math.min(1, slot.right + this.fadeStep) : Math.max(0, slot.right - this.fadeStep);
        r += (slot.inputs[1] + slot.inputs[0] * (1 - slot.right)) * at;
      }
      for (let s = 0; s < slots.length; s++) {
        const slot = slots[s];
        if (slot.gliding) this.glideKnobs(slot);
        slot.processor.process(slot.inputs, slot.outputs, slot.knobs, slot.connected);
        const outputs = slot.outputs;
        for (let index = 0; index < outputs.length; index++) {
          const volts = outputs[index];
          const safe = outputs[index] = volts > MAX_VOLTS ? MAX_VOLTS : volts < -MAX_VOLTS ? -MAX_VOLTS : volts === volts ? volts : 0;
          const far = safe < 0 ? -safe : safe;
          if (far > slot.peaks[index]) slot.peaks[index] = far;
        }
      }
      if (this.watchWire) {
        const volts = this.watchWire.from.outputs[this.watchWire.output];
        this.watchListener?.push(volts);
        if (++this.watchPhase >= WATCH_EVERY) {
          this.watchPhase = 0;
          this.watchRing[this.watchCount] = volts;
          this.watchCount = (this.watchCount + 1) % WATCHED;
        }
      }
      if (this.transport.playing) this.transport.beat += beatStep;

      this.level = Math.max(0, Math.min(1, this.level + levelStep));
      this.volume += (this.volumeTarget - this.volume) * this.glide;
      const gain = this.volume * this.level / SPEAKER_VOLTS;
      l *= gain; r *= gain;
      // Down at once, back up over about a tenth of a second.
      const loudest = Math.max(Math.abs(l), Math.abs(r)) * this.limiter;
      if (loudest > LIMIT) this.limiter *= LIMIT / loudest;
      else this.limiter += (1 - this.limiter) * 0.0002;
      left[frame] = l * this.limiter;
      right[frame] = r * this.limiter;
    }
    if (faded) this.clearFaded();
  }

  private glideKnobs(slot: Slot): void {
    let moving = false;
    for (let index = 0; index < slot.knobs.length; index++) {
      const distance = slot.targets[index] - slot.knobs[index];
      if (distance === 0) continue;
      if (Math.abs(distance) < 1e-6 * (1 + Math.abs(slot.targets[index]))) slot.knobs[index] = slot.targets[index];
      else { slot.knobs[index] += distance * this.glide; moving = true; }
    }
    slot.gliding = moving;
  }

  private clearFaded(): void {
    this.wires = this.wires.filter(wire => wire.gain > 0 || wire.target > 0);
    if (!this.wires.some(wire => wire.target === 0)) {
      this.wires = this.wires.filter(wire => !wire.from.removed && !wire.to.removed);
      this.slots = this.slots.filter(slot => !slot.removed);
    }
    this.rewire();
  }
}
