import { encodeWav, toPcm } from './wav.ts';

// Ten minutes is about 115 MB, which is as much as a page should ask for.
export const MAX_RECORDING_SECONDS = 600;

// What is heard, kept as it comes.
export class Recording {
  private parts: Int16Array[] = [];
  private frames = 0;
  private readonly most: number;
  readonly sampleRate: number;
  constructor(sampleRate: number, maxSeconds = MAX_RECORDING_SECONDS) { this.sampleRate = sampleRate; this.most = Math.round(sampleRate * maxSeconds); }

  // False once there is no room for more.
  add(left: Float32Array, right: Float32Array): boolean {
    const frames = Math.min(left.length, this.most - this.frames);
    if (frames > 0) { this.parts.push(toPcm(left, right, frames)); this.frames += frames; }
    return this.frames < this.most;
  }
  get seconds(): number { return this.frames / this.sampleRate; }
  wav(): ArrayBuffer { return encodeWav(this.parts, this.sampleRate); }
}
