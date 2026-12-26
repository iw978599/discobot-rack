import { Strain } from '../engine/measure.ts';
import type { Run, TimedEvent } from '../engine/RackEngine.ts';
import type { LinkSound, NoteEvent, Transport } from '../guest/GuestLink.ts';
import { ctxAtWall, wallAtCtx } from '../guest/clock.ts';
import type { Patch } from '../patch/types.ts';
import { loadPort, portsOf } from './ports.ts';
import { Recording } from './recording.ts';
import workletUrl from 'virtual:audio-worklet';
import { MidiSend } from './midiSend.ts';
import { staleViews, type CableView, type FromWorklet, type ToWorklet } from './messages.ts';

const NOTHING = new Float32Array(0);
// How long a browser is given to start its sound before the page says that it has not.
const START_WAIT_MS = 400;
// How often the beat is checked against Discobot's, since two clocks are never quite the same.
const SYNC_MS = 1000;
// A lane's keys can be played while Discobot is stopped. The rack rests again this long after the last.
const REST_AFTER_KEYS_MS = 4000;

export type SoundState = 'off' | 'blocked' | 'running' | 'failed';

// The page's side of the sound: one audio context with the rack in it, made on the first Play.
export class AudioHost implements LinkSound {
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
  // As Discobot's guest: its transport, how early it wants everything, and what it has given the rack.
  private transport: Transport | null = null;
  private syncing: ReturnType<typeof setInterval> | undefined;
  private latencyMs = 0;
  private streaming = false;
  private held: { held: Record<string, 'play' | 'listen'>; refused: string[] } = { held: {}, refused: [] };
  private lateRun = 0;
  private lateMs = 0;
  private keys = new Set<number>();
  private keysRest: ReturnType<typeof setTimeout> | undefined;
  // Set while what is heard is being recorded.
  recording = false;
  private kept: Recording | null = null;
  private recordingFull: () => void = () => {};
  private recordingEnded: (() => void) | null = null;
  onBlock: (source: string | null, wall: number, sampleRate: number, left: Float32Array, right: Float32Array) => void = () => {};
  // Where MIDI Out modules send.
  readonly midi = new MidiSend();
  // New numbers have come for the drawings.
  onViews: () => void = () => {};
  onNotesLate: (ms: number) => void = () => {};
  // The code of a module could not be fetched.
  onPortFailed: () => void = () => {};
  private ports = new Map<string, WebAssembly.Module>();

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
        if (data.type === 'block') {
          const wall = wallAtCtx(context, data.block.frame / context.sampleRate);
          for (const sound of data.block.sounds) this.onBlock(sound.source, wall, context.sampleRate, sound.left, sound.right);
          return;
        }
        if (data.type === 'midi') {
          if (this.run !== 'stopped') for (const one of data.sent) this.midi.send(one, wallAtCtx(context, one.frame / context.sampleRate) - performance.timeOrigin);
          return;
        }
        if (data.type === 'recorded') {
          const sound = data.block?.sounds[0];
          // With no room for more it is finished where it is.
          if (sound && this.kept && !this.kept.add(sound.left, sound.right) && this.recording && !this.recordingEnded) this.recordingFull();
          if (data.end) this.recordingEnded?.();
          return;
        }
        for (const [id, view] of Object.entries(data.views)) this.views.set(id, view);
        this.levels = data.levels;
        this.cable = data.cable;
        this.onViews();
      };
      node.onprocessorerror = () => { this.state = 'failed'; this.node = null; this.context = null; void context.close(); this.changed(); };
      node.connect(context.destination);
      context.onstatechange = () => this.look();
      this.context = context;
      this.node = node;
      for (const [name, module] of this.ports) this.send({ type: 'port', name, module });
      if (this.patch) this.send({ type: 'patch', patch: this.patch });
      this.send({ type: 'visible', modules: this.visible });
      this.send({ type: 'watch', cable: this.watching });
      this.send({ type: 'stream', on: this.streaming });
      this.send({ type: 'held', ...this.held });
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
    this.sendSync();
    this.send({ type: 'run', run: this.run });
    const context = this.context;
    if (context.state !== 'running') {
      await Promise.race([context.resume().catch(() => {}), new Promise(resolve => setTimeout(resolve, START_WAIT_MS))]);
      // The audio clock stood still until now, so what was placed by it is placed again.
      this.sendSync();
    }
    this.look();
  }

  stop(): void {
    if (this.run === 'stopped') return;
    this.run = 'stopped';
    this.strained = false;
    this.strain = new Strain();
    this.send({ type: 'run', run: 'stopped' });
    this.midi.quiet();
    this.state = this.state === 'failed' ? 'failed' : 'off';
    this.changed();
    // Once it has faded the audio is put to rest, which saves the battery.
    // Discobot is sent silence too, so there it stays awake.
    if (!this.streaming) this.resting = setTimeout(() => { if (this.run === 'stopped') void this.context?.suspend(); }, 300);
  }

  setPatch(patch: Patch): void {
    for (const id of staleViews(this.patch, patch)) this.views.delete(id);
    this.patch = patch;
    this.send({ type: 'patch', patch });
    this.midi.quiet(new Set(patch.modules.map(module => module.id)));
    for (const name of portsOf(patch)) if (!this.ports.has(name)) this.fetchPort(name);
  }
  private fetching = new Set<string>();
  private fetchPort(name: string): void {
    if (this.fetching.has(name)) return;
    this.fetching.add(name);
    loadPort(name).then(module => { this.ports.set(name, module); this.send({ type: 'port', name, module }); }, () => this.onPortFailed()).finally(() => this.fetching.delete(name));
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

  // Records what is heard, from now, starting the rack if it is stopped. `whenFull` is called if it
  // reaches its longest.
  async startRecording(whenFull: () => void): Promise<void> {
    if (this.recording) return;
    if (this.run === 'stopped') await this.start('playing');
    if (!this.context || this.recording) return;
    this.kept = new Recording(this.context.sampleRate);
    this.recordingFull = whenFull;
    this.recording = true;
    this.send({ type: 'record', on: true });
    this.changed();
  }
  recordedSeconds(): number { return this.kept?.seconds ?? 0; }
  async stopRecording(): Promise<Recording | null> {
    if (!this.recording || this.recordingEnded) return null;
    // The last of it is on its way, unless the sound is at rest and has no more to send.
    await new Promise<void>(resolve => {
      this.recordingEnded = resolve;
      this.send({ type: 'record', on: false });
      setTimeout(resolve, this.context?.state === 'running' ? 1000 : 0);
    });
    const { kept } = this;
    this.recordingEnded = null;
    this.recording = false;
    this.kept = null;
    this.changed();
    return kept;
  }

  // ---- as Discobot's guest (guest/GuestLink.ts)

  // The sample on which something is to be played that is to be heard in Discobot at `wall`: early by
  // the latency, since Discobot holds the rack's sound back by as much.
  private frameAt(wall: number): number { return Math.round(ctxAtWall(this.context!, wall - this.latencyMs) * this.context!.sampleRate); }
  private sendSync(): void {
    if (!this.context || !this.transport) return;
    const { bpm, anchorWall, anchorBeat } = this.transport;
    this.send({ type: 'sync', sync: { bpm, frame: this.frameAt(anchorWall), beat: anchorBeat } });
  }
  setLatency(ms: number): void { this.latencyMs = ms; this.sendSync(); }
  follow(transport: Transport | null): void {
    this.transport = transport;
    clearInterval(this.syncing);
    if (!transport) { this.stop(); return; }
    this.syncing = setInterval(() => this.sendSync(), SYNC_MS);
    if (this.run === 'playing') this.sendSync(); else void this.start('playing');
  }
  stream(on: boolean): void { this.streaming = on; this.send({ type: 'stream', on }); }
  setHeld(held: Record<string, 'play' | 'listen'>, refused: string[]): void { this.held = { held, refused }; this.send({ type: 'held', held, refused }); }

  notes(source: string, events: NoteEvent[]): void {
    for (const event of events) if (event.kind === 'on') this.keys.add(event.id); else if (event.kind === 'off') this.keys.delete(event.id);
    if (this.run === 'stopped' && events.some(event => event.kind !== 'off')) void this.start('live');
    if (this.run === 'live') this.restAfterKeys(events);
    this.whenOpen(() => {
      const rate = this.context!.sampleRate, now = this.context!.currentTime * rate, timed: TimedEvent[] = [];
      for (const event of events) {
        const frame = this.frameAt(event.wall), { id } = event;
        if (event.kind === 'off') timed.push({ kind: 'off', source, frame, id });
        else if (event.kind === 'drum') timed.push({ kind: 'drum', source, frame, id, drum: event.drum, velocity: event.velocity });
        else {
          timed.push({ kind: 'on', source, frame, id, volts: (event.note - 60) / 12, velocity: event.velocity });
          if (event.kind === 'note') { timed.push({ kind: 'off', source, frame: frame + Math.round(event.durationMs / 1000 * rate), id }); this.noteLate((now - frame) / rate * 1000); }
        }
      }
      this.send({ type: 'events', events: timed });
    });
  }
  stopNotes(source: string | null, wall: number): void {
    if (source === null) this.keys.clear();
    this.whenOpen(() => this.send({ type: 'stopNotes', source, frame: this.frameAt(wall) }));
  }
  // A key cannot come early, but a note of the sequencer can, and a run of late ones is told of.
  private noteLate(ms: number): void {
    if (ms <= 0 || this.run !== 'playing') { this.lateRun = this.lateMs = 0; return; }
    this.lateMs = Math.max(this.lateMs, ms);
    if (++this.lateRun >= 4) { this.onNotesLate(this.lateMs); this.lateRun = this.lateMs = 0; }
  }
  private restAfterKeys(events: NoteEvent[]): void {
    clearTimeout(this.keysRest);
    if (this.keys.size) return;
    const longest = Math.max(0, ...events.map(event => (event.kind === 'note' ? event.durationMs : 0)));
    this.keysRest = setTimeout(() => { if (this.run === 'live') this.stop(); }, longest + REST_AFTER_KEYS_MS);
  }
  private whenOpen(then: () => void): void {
    if (this.node) then(); else void this.loading?.then(() => { if (this.node) then(); }, () => {});
  }

  viewOf(id: string): Float32Array { return this.views.get(id) ?? NOTHING; }
  // How lively each of a module's outputs is now, in volts.
  levelsOf(id: string): Float32Array { return this.run === 'stopped' ? NOTHING : this.levels[id] ?? NOTHING; }
  cableView(): CableView | null { return this.cable; }
}
