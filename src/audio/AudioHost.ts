import { Strain } from '../engine/measure.ts';
import type { Run } from '../engine/RackEngine.ts';
import type { Patch } from '../patch/types.ts';
import workletUrl from 'virtual:audio-worklet';
import { staleViews, type CableView, type FromWorklet, type ToWorklet } from './messages.ts';

const NOTHING = new Float32Array(0);
// How long a browser is given to start its sound before the page says that it has not.
const START_WAIT_MS = 400;

export type SoundState = 'off' | 'blocked' | 'running' | 'failed';

// The page's side of the sound: one audio context with the rack in it, made on the first Play.
export class AudioHost {
  state: SoundState = 'off';
  run: Run = 'stopped';
  load = 0;
  // Set while the sound is taking too much of the computer.
  strained = false;
  private strain = new Strain();
  private context: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private loading: Promise<void> | null = null;
  private patch: Patch | null = null;
  private visible: string[] = [];
  private watching: string | null = null;
  private views = new Map<string, Float32Array>();
  private levels: Record<string, Float32Array> = {};
  private cable: CableView | null = null;
  private listeners = new Set<() => void>();
  // Notes played before the sound is ready, kept for when it is.
  private early: ToWorklet[] = [];
  private resting: ReturnType<typeof setTimeout> | undefined;

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  // Changes whenever state, run or load does, for useSyncExternalStore.
  version = 0;
  snapshot = () => this.version;
  private changed() { this.version++; this.listeners.forEach(listener => listener()); }

  private send(message: ToWorklet) { this.node?.port.postMessage(message); }

  private async open(): Promise<void> {
    let context: AudioContext;
    try { context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { context = new AudioContext(); }
    try {
      await context.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(context, 'rack', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      node.port.onmessage = ({ data }: MessageEvent<FromWorklet>) => {
        if (data.type === 'load') { this.load = data.load; this.strained = this.strain.push(data.load); this.changed(); return; }
        for (const [id, view] of Object.entries(data.views)) this.views.set(id, view);
        this.levels = data.levels;
        this.cable = data.cable;
      };
      node.onprocessorerror = () => { this.state = 'failed'; this.node = null; this.context = null; void context.close(); this.changed(); };
      node.connect(context.destination);
      context.onstatechange = () => this.look();
      this.context = context;
      this.node = node;
      if (this.patch) this.send({ type: 'patch', patch: this.patch });
      this.send({ type: 'visible', modules: this.visible });
      this.send({ type: 'watch', cable: this.watching });
      for (const message of this.early.splice(0)) this.send(message);
    } catch (error) {
      void context.close();
      throw error;
    }
  }

  // Works out what to tell the player from what the browser is doing.
  private look() {
    const next: SoundState = !this.context ? this.state : this.run === 'stopped' ? 'off' : this.context.state === 'running' ? 'running' : 'blocked';
    if (next !== this.state) { this.state = next; this.changed(); }
  }

  // Call it from a click or a key: browsers let a page make sound only then.
  async start(run: 'live' | 'playing'): Promise<void> {
    clearTimeout(this.resting);
    this.run = run;
    this.changed();
    try {
      this.loading ??= this.open();
      await this.loading;
    } catch (error) {
      console.error('The sound could not be started:', error);
      this.loading = null;
      this.early = [];
      this.run = 'stopped';
      this.state = 'failed';
      this.changed();
      return;
    }
    if (!this.context) { this.loading = null; return; }
    // Stop may have been pressed, or Play, while it loaded: what counts is what was asked last.
    this.send({ type: 'run', run: this.run });
    const context = this.context;
    if (context.state !== 'running') {
      await Promise.race([context.resume().catch(() => {}), new Promise(resolve => setTimeout(resolve, START_WAIT_MS))]);
    }
    this.look();
  }

  stop(): void {
    if (this.run === 'stopped') return;
    this.run = 'stopped';
    this.strained = false;
    this.strain = new Strain();
    this.send({ type: 'run', run: 'stopped' });
    this.state = this.state === 'failed' ? 'failed' : 'off';
    this.changed();
    // Once it has faded the audio is put to rest, which saves the battery.
    this.resting = setTimeout(() => { if (this.run === 'stopped') void this.context?.suspend(); }, 300);
  }

  setPatch(patch: Patch): void {
    for (const id of staleViews(this.patch, patch)) this.views.delete(id);
    this.patch = patch;
    this.send({ type: 'patch', patch });
  }
  message(module: string, message: unknown): void {
    const sent: ToWorklet = { type: 'message', module, message };
    if (this.node) this.send(sent); else if (this.loading) this.early.push(sent);
  }
  setVisible(ids: string[]): void { this.visible = ids; this.send({ type: 'visible', modules: ids }); }
  watchCable(id: string | null): void {
    if (id === this.watching) return;
    this.watching = id;
    this.cable = null;
    this.send({ type: 'watch', cable: id });
  }
  viewOf(id: string): Float32Array { return this.views.get(id) ?? NOTHING; }
  // How lively each of a module's outputs is now, in volts.
  levelsOf(id: string): Float32Array { return this.run === 'stopped' ? NOTHING : this.levels[id] ?? NOTHING; }
  cableView(): CableView | null { return this.cable; }
}
