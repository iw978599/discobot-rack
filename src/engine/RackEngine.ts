import { laneId } from '../patch/lanes.ts';
import { unfold, type Front } from '../patch/made.ts';
import { LISTENED, NO_LINK, PLAYED, REFUSED } from '../modules/discobot-lane.ts';
import type { Patch } from '../patch/types.ts';
import { Listener, type Facts } from '../modules/describe.ts';
import { hasPort } from '../modules/port.ts';
import type { ModuleDef, Processor, Transport } from './types.ts';

// Runs a whole patch, one sample at a time. On each sample every input is read from what its source
// gave on the sample before, then every module runs: a cable is one sample late, the order of the
// modules makes no difference, and a module can be patched into itself.
//
// Edits arrive as a whole new patch. What has not changed keeps running, and anything heard is faded,
// so patching while it plays does not click.

export type Run = 'stopped' | 'live' | 'playing';

// Another's transport to follow: beat `beat` falls on sample `frame`, and beats go on from it at `bpm`.
export interface Sync { bpm: number; frame: number; beat: number }
// A note or a hit of Discobot's, to be played on a sample. `source` is the lane's name there.
export type TimedEvent =
  | { kind: 'on'; source: string; frame: number; id: number; volts: number; velocity: number }
  | { kind: 'off'; source: string; frame: number; id: number }
  | { kind: 'drum'; source: string; frame: number; id: number; drum: string; velocity: number }
  | { kind: 'stop'; source: string | null; frame: number };
// The sound for a lane that the rack plays.
export interface LaneReturn { source: string; left: Float32Array; right: Float32Array; limiter: number; l: number; r: number }
// Stops and endings come before beginnings, and the notes of a chord from the lowest up.
const eventOrder = (a: TimedEvent, b: TimedEvent) => a.frame - b.frame || Number(a.kind === 'on') - Number(b.kind === 'on') || (a.kind === 'on' && b.kind === 'on' ? a.volts - b.volts : 0);
const MAX_EVENTS = 4000;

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
  // Made before its code had come, and to be made again when it has.
  waiting: boolean;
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
  // Whose screen and outputs stand for each module the player has made.
  private fronts = new Map<string, Front>();
  private wires: Wire[] = [];
  private outs: Slot[] = [];
  // Where each output module keeps its Volume knob, or -1.
  private outVolumes: number[] = [];
  // Where each of those goes: a lane's return, or null for the speakers.
  private outLanes: Array<LaneReturn | null> = [];
  // The sample the next one to be made is, on the clock events and syncs are given in.
  frame = 0;
  // The lanes the rack plays, filled by `process`.
  returns: LaneReturn[] = [];
  private held: Record<string, 'play' | 'listen'> = {};
  private refused: string[] = [];
  private events: TimedEvent[] = [];
  private sync: Sync | null = null;
  private nextSync: Sync | null = null;
  private started = false;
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

  setPatch(whole: Patch): void {
    const { patch, fronts } = unfold(whole);
    this.fronts = fronts;
    if (!this.sync) this.transport.bpm = patch.tempo;
    this.volumeTarget = patch.volume;
    const before = new Map(this.slots.filter(slot => !slot.removed).map(slot => [slot.id, slot]));
    const slots: Slot[] = [];
    for (const module of patch.modules) {
      const def = Object.hasOwn(this.defs, module.type) ? this.defs[module.type] : undefined;
      if (!def) continue;
      let slot = before.get(module.id);
      const fresh = !slot || slot.def !== def || (slot.waiting && hasPort(def.port!));
      if (!slot || fresh) {
        slot = {
          id: module.id, def, data: '', removed: false, waiting: def.port !== undefined && !hasPort(def.port), gliding: false, right: -1,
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
    const isLane = (slot: Slot) => slot.def.type === 'discobot-lane';
    this.outs = this.slots.filter(slot => slot.def.type === 'output' || isLane(slot));
    // A lane given to the rack to play has its sound sent back to it. Any other's is heard with the rest.
    const before = this.returns;
    this.returns = [];
    this.outLanes = this.outs.map(slot => {
      const source = isLane(slot) ? laneId(slot.targets[0]) : '';
      if (this.held[source] !== 'play' || Math.round(slot.targets[1]) !== 0) return null;
      let lane = this.returns.find(entry => entry.source === source);
      if (!lane) this.returns.push(lane = before.find(entry => entry.source === source) ?? { source, left: new Float32Array(128), right: new Float32Array(128), limiter: 1, l: 0, r: 0 });
      return lane;
    });
    for (const slot of this.slots) {
      const source = this.sourceOf(slot);
      if (source) slot.processor.message?.({ type: 'link', link: this.refused.includes(source) ? REFUSED : this.held[source] === 'play' ? PLAYED : this.held[source] === 'listen' ? LISTENED : NO_LINK });
    }
    this.outVolumes = this.outs.map(slot => slot.def.knobs.findIndex(knob => knob.id === 'volume'));
    this.watchWire = this.wires.find(wire => wire.id === this.watching && wire.target > 0) ?? null;
  }

  // Which of Discobot's lanes or drums a module stands for.
  private sourceOf(slot: Slot): string | null {
    return slot.def.type === 'discobot-lane' ? laneId(slot.targets[0]) : slot.def.type === 'discobot-drums' ? 'drums' : null;
  }

  setRun(run: Run): void {
    if (run === 'playing' && this.run !== 'playing') { this.transport.beat = 0; this.started = false; }
    this.run = run;
    // With another's transport to follow, its first beat is waited for.
    this.transport.playing = run === 'playing' && (!this.sync || this.started);
  }

  // A change of tempo while it plays takes effect on the beat it is given for.
  setSync(sync: Sync | null): void {
    if (sync && this.sync && this.started && sync.bpm !== this.sync.bpm && sync.frame > this.frame) { this.nextSync = sync; return; }
    this.nextSync = null;
    this.sync = sync;
    if (sync) this.transport.bpm = sync.bpm;
    if (!this.started) this.transport.playing = this.run === 'playing' && !sync;
  }

  setHeld(held: Record<string, 'play' | 'listen'>, refused: string[] = []): void { this.held = held; this.refused = refused; this.rewire(); }

  event(event: TimedEvent): void {
    if (this.events.length >= MAX_EVENTS) return;
    let at = this.events.length;
    while (at > 0 && eventOrder(this.events[at - 1], event) > 0) at--;
    this.events.splice(at, 0, event);
  }
  stopNotes(source: string | null, frame: number): void {
    this.events = this.events.filter(event => event.frame < frame || (source !== null && event.source !== source) || event.kind === 'off' || event.kind === 'stop');
    this.event({ kind: 'stop', source, frame });
  }
  private playEvents(until: number): void {
    let count = 0;
    while (count < this.events.length && this.events[count].frame <= until) {
      const event = this.events[count++];
      for (const slot of this.slots) {
        const source = slot.removed ? null : this.sourceOf(slot);
        if (source === null || (event.source !== null && event.source !== source)) continue;
        if (event.kind === 'on') slot.processor.message?.({ type: 'on', id: event.id, volts: event.volts, velocity: event.velocity });
        else if (event.kind === 'off') slot.processor.message?.({ type: 'off', id: event.id });
        else if (event.kind === 'drum') slot.processor.message?.({ type: 'hit', drum: event.drum, velocity: event.velocity });
        else slot.processor.message?.({ type: 'allOff' });
      }
    }
    if (count) this.events.splice(0, count);
  }
  // Moves the beat to where the one being followed has it at this sample.
  private followBeat(frame: number): void {
    if (this.nextSync && frame >= this.nextSync.frame) { this.sync = this.nextSync; this.nextSync = null; this.transport.bpm = this.sync.bpm; }
    const sync = this.sync!, step = sync.bpm / 60 / this.sampleRate, target = sync.beat + (frame - sync.frame) * step;
    if (!this.started) {
      if (target < 0 || frame < sync.frame && sync.beat === 0) return;
      this.started = this.transport.playing = true;
      this.transport.beat = target;
      return;
    }
    // The two clocks are never quite the same. The beat is drawn to its place gently, and never goes
    // back, so that no step is played twice; only a real jump is jumped to.
    const out = target - this.transport.beat - step;
    this.transport.beat = Math.abs(out) > 0.05 ? target : this.transport.beat + step * (1 + Math.max(-0.02, Math.min(0.02, out * 50)));
  }

  message(moduleId: string, message: unknown): void {
    this.slots.find(slot => slot.id === moduleId && !slot.removed)?.processor.message?.(message);
  }

  view(moduleId: string, target: Float32Array): number {
    const id = this.fronts.get(moduleId)?.screen ?? moduleId;
    return this.slots.find(slot => slot.id === id && !slot.removed)?.processor.view?.(target) ?? 0;
  }

  // How lively each output has been, in volts, since this was last asked.
  levels(moduleId: string, target: Float32Array): number {
    const front = this.fronts.get(moduleId);
    if (front) {
      front.outputs.forEach(([id, output], at) => { const peaks = this.slots.find(slot => slot.id === id && !slot.removed)?.peaks; target[at] = peaks?.[output] ?? 0; if (peaks) peaks[output] = 0; });
      return front.outputs.length;
    }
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
    const start = this.frame, returns = this.returns;
    this.frame += left.length;
    for (const lane of returns) if (lane.left.length < left.length) { lane.left = new Float32Array(left.length); lane.right = new Float32Array(left.length); }
    if (this.run === 'stopped' && this.level === 0) {
      this.playEvents(this.frame - 1);
      left.fill(0); right.fill(0);
      for (const lane of returns) { lane.left.fill(0); lane.right.fill(0); }
      return;
    }
    const following = this.sync !== null && this.run === 'playing';
    const beatStep = this.transport.bpm / 60 / this.sampleRate;
    const levelStep = this.run === 'stopped' ? -1 / (0.02 * this.sampleRate) : this.fadeStep;
    const slots = this.slots;
    let faded = false;
    for (let frame = 0; frame < left.length; frame++) {
      if (this.events.length && this.events[0].frame <= start + frame) this.playEvents(start + frame);
      if (following) this.followBeat(start + frame);
      // By hand: `fill` costs more than the modules do, on lists this short and this often.
      for (let s = 0; s < slots.length; s++) { const { inputs } = slots[s]; for (let n = 0; n < inputs.length; n++) inputs[n] = 0; }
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
        const lane = this.outLanes[o], a = slot.inputs[0] * at;
        const own = slot.connected[1];
        slot.right = slot.right < 0 ? own : own ? Math.min(1, slot.right + this.fadeStep) : Math.max(0, slot.right - this.fadeStep);
        const b = (slot.inputs[1] + slot.inputs[0] * (1 - slot.right)) * at;
        if (lane) { lane.l += a; lane.r += b; } else { l += a; r += b; }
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
      if (this.transport.playing && !following) this.transport.beat += beatStep;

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
      for (let n = 0; n < returns.length; n++) {
        const lane = returns[n], a = lane.l * gain, b = lane.r * gain, most = Math.max(Math.abs(a), Math.abs(b)) * lane.limiter;
        if (most > LIMIT) lane.limiter *= LIMIT / most; else lane.limiter += (1 - lane.limiter) * 0.0002;
        lane.left[frame] = a * lane.limiter; lane.right[frame] = b * lane.limiter;
        lane.l = lane.r = 0;
      }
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
