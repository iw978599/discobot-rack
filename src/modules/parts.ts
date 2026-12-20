import { isHigh } from '../engine/types.ts';

// Small parts the modules' sound code is made of.

// True on the sample a gate opens.
export class Edge {
  private high = false;
  rose(volts: number): boolean {
    const high = isHigh(volts), rose = high && !this.high;
    this.high = high;
    return rose;
  }
}

// The last `size` values of something, one in every `every` samples, for a drawing.
export class Trace {
  private readonly ring: Float32Array;
  private readonly every: number;
  private at = 0;
  private phase = 0;
  constructor(size = 128, every = 8) { this.ring = new Float32Array(size); this.every = every; }
  push(value: number): void {
    if (++this.phase < this.every) return;
    this.phase = 0;
    this.ring[this.at] = value;
    this.at = (this.at + 1) % this.ring.length;
  }
  view(target: Float32Array, offset = 0): number {
    const size = this.ring.length;
    for (let index = 0; index < size; index++) target[offset + index] = this.ring[(this.at + index) % size];
    return offset + size;
  }
}

// A one-pole coefficient that gets within a thousandth in `ms`, worked out again only when that changes.
export class Approach {
  private ms = -1;
  private value = 0;
  private readonly sampleRate: number;
  constructor(sampleRate: number) { this.sampleRate = sampleRate; }
  at(ms: number): number {
    if (ms !== this.ms) { this.ms = ms; this.value = 1 - Math.exp(-6.9 / Math.max(1, ms / 1000 * this.sampleRate)); }
    return this.value;
  }
}

export const clamp = (value: number, min: number, max: number) => (value < min ? min : value > max ? max : value);

// A knob from 0 to 1.
export const amount = (id: string, label: string, help: string, value: number) =>
  ({ id, label, help, min: 0, max: 1, default: value, step: 0.01 });

// A wet and dry balance that keeps both up in the middle.
export const dryOf = (mix: number) => Math.min(1, 2 - 2 * mix);
export const wetOf = (mix: number) => Math.min(1, 2 * mix);

// Follows the beat in steps, or a clock when one is plugged in.
export class Stepper {
  // The step it is on, counted from 0 at the start or the last reset; -1 before the first.
  step = -1;
  // True on the first sample of a step.
  fresh = false;
  // How far through the step it is, from 0 to 1.
  phase = 0;
  private readonly clock = new Edge();
  private readonly reset = new Edge();
  private since = 0;
  private interval = 0;
  private base = 0;

  tick(transport: { playing: boolean; beat: number }, perBeat: number, clock: number, clocked: number, reset: number): void {
    const back = this.reset.rose(reset), ticked = this.clock.rose(clock);
    this.fresh = false;
    if (clocked) {
      this.since++;
      if (back) this.step = -1;
      if (ticked) { if (this.interval || this.step >= 0) this.interval = this.since; this.since = 0; this.step++; this.fresh = true; }
      // Until two pulses have come nobody knows how long a step is, so the pulse itself says.
      this.phase = this.interval ? Math.min(1, this.since / this.interval) : clock > 1 ? 0 : 1;
      return;
    }
    this.interval = 0;
    if (!transport.playing) { this.step = -1; this.phase = 1; this.base = 0; return; }
    const position = transport.beat * perBeat + 1e-9, whole = Math.floor(position);
    if (back) { this.base = whole; this.step = -1; }
    if (this.base > whole) this.base = 0;
    if (whole - this.base !== this.step) { this.step = whole - this.base; this.fresh = true; }
    this.phase = position - whole;
  }
}

// A delay that can be read between its samples.
export class DelayLine {
  private readonly buffer: Float32Array;
  private at = 0;
  constructor(size: number) { this.buffer = new Float32Array(Math.ceil(size) + 4); }
  write(value: number): void { this.buffer[this.at] = value; if (++this.at === this.buffer.length) this.at = 0; }
  // What was written `delay` samples ago, from 1 up.
  read(delay: number): number {
    let from = this.at - delay;
    if (from < 0) from += this.buffer.length;
    const whole = Math.floor(from), next = whole + 1 === this.buffer.length ? 0 : whole + 1;
    return this.buffer[whole] + (this.buffer[next] - this.buffer[whole]) * (from - whole);
  }
}

// The notes that are held, newest last. The gate shuts for a moment at each new one, so that it
// starts its envelope afresh.
export class HeldNotes<K> {
  volts = 0;
  velocity = 1;
  private readonly held: Array<{ key: K; volts: number; velocity: number }> = [];
  private rest = 0;
  private open = false;
  private readonly gap: number;
  constructor(sampleRate: number) { this.gap = Math.round(sampleRate * 0.001); }
  private top(): void { const last = this.held[this.held.length - 1]; if (last) { this.volts = last.volts; this.velocity = last.velocity; } }
  on(key: K, volts: number, velocity: number): void {
    this.off(key);
    if (this.open) this.rest = this.gap;
    if (this.held.length < 64) this.held.push({ key, volts, velocity });
    this.top();
  }
  off(key: K): void { const at = this.held.findIndex(note => note.key === key); if (at >= 0) { this.held.splice(at, 1); this.top(); } }
  clear(): void { this.held.length = 0; }
  get any(): boolean { return this.held.length > 0; }
  // Once a sample: whether the gate is open.
  gate(): boolean { this.open = this.held.length > 0 && this.rest === 0; if (this.rest > 0) this.rest--; return this.open; }
}
