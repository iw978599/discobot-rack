// The audio worklet. vite.config.ts bundles this file into public/audio-worklet.js.
import { RackEngine } from '../engine/RackEngine.ts';
import { MODULES } from '../modules/index.ts';
import { Collector, type Block } from './collect.ts';
import type { MidiSent } from './midiSend.ts';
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
  private recorder: Collector | null = null;
  private sinceViews = 0;
  private sinceLoad = 0;
  private spent = 0;
  private midi: MidiSent[] = [];
  private readonly takeMidi = (module: string, at: number, bytes: number[]) => { this.midi.push({ module, frame: currentFrame + at, bytes }); };

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<ToWorklet>) => handle(this.receiver, data);
  }

  private keep(block: Block | null, end: boolean): void {
    if (block || end) this.port.postMessage({ type: 'recorded', block, end } satisfies FromWorklet, block ? [block.sounds[0].left.buffer, block.sounds[0].right.buffer] : []);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0], started = now();
    const { engine } = this.receiver, other = right ?? new Float32Array(left.length);
    engine.frame = currentFrame;
    engine.process(left, other);
    engine.collect(this.takeMidi);
    if (this.midi.length) { this.port.postMessage({ type: 'midi', sent: this.midi } satisfies FromWorklet); this.midi = []; }
    if (this.receiver.streaming) {
      const block = this.collector.push(currentFrame, left, other, engine.returns);
      if (block) this.port.postMessage({ type: 'block', block } satisfies FromWorklet, block.sounds.flatMap(sound => [sound.left.buffer, sound.right.buffer]));
      // Discobot is heard instead, or it would be heard twice.
      left.fill(0); other.fill(0);
    }
    if (this.receiver.recording) {
      this.recorder ??= new Collector(4096);
      this.keep(this.recorder.push(currentFrame, left, other, []), false);
    } else if (this.recorder) { this.keep(this.recorder.flush(), true); this.recorder = null; }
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
