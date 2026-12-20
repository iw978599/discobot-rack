// The audio worklet. vite.config.ts bundles this file into public/audio-worklet.js.
import { RackEngine } from '../engine/RackEngine.ts';
import { MODULES } from '../modules/index.ts';
import { Collector } from './collect.ts';
import { handle, readViews, type FromWorklet, type Receiver, type ToWorklet } from './messages.ts';

declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

// Chrome's worklet has no performance clock. Whole milliseconds are enough added up over a second.
const now = typeof performance === 'object' ? () => performance.now() : () => Date.now();

class RackProcessor extends AudioWorkletProcessor {
  private receiver: Receiver = { engine: new RackEngine(MODULES, sampleRate), visible: [] };
  private collector = new Collector();
  private sinceViews = 0;
  private sinceLoad = 0;
  private spent = 0;

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<ToWorklet>) => handle(this.receiver, data);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0], started = now();
    const { engine } = this.receiver, other = right ?? new Float32Array(left.length);
    engine.frame = currentFrame;
    engine.process(left, other);
    if (this.receiver.streaming) {
      const block = this.collector.push(currentFrame, left, other, engine.returns);
      if (block) this.port.postMessage({ type: 'block', block } satisfies FromWorklet, block.sounds.flatMap(sound => [sound.left.buffer, sound.right.buffer]));
      // Discobot is heard instead, or it would be heard twice.
      left.fill(0); other.fill(0);
    }
    this.sinceViews += left.length;
    if (this.sinceViews >= sampleRate / 30) {
      this.sinceViews = 0;
      this.port.postMessage(readViews(this.receiver));
    }
    this.spent += now() - started;
    this.sinceLoad += left.length;
    if (this.sinceLoad >= sampleRate) {
      this.port.postMessage({ type: 'load', load: this.spent / (this.sinceLoad / sampleRate * 1000) } satisfies FromWorklet);
      this.sinceLoad = this.spent = 0;
    }
    return true;
  }
}
registerProcessor('rack', RackProcessor);
