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
