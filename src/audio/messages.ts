import type { RackEngine, Run, Sync, TimedEvent } from '../engine/RackEngine.ts';
import type { Block } from './collect.ts';
import type { MidiSent } from './midiSend.ts';
import type { Facts } from '../modules/describe.ts';
import { givePort } from '../modules/port.ts';
import type { Patch } from '../patch/types.ts';

// What the page and the audio thread say to each other.
export type ToWorklet =
  | { type: 'patch'; patch: Patch }
  // The code of a ported module.
  | { type: 'port'; name: string; module: WebAssembly.Module }
  | { type: 'run'; run: Run }
  | { type: 'message'; module: string; message: unknown }
  | { type: 'visible'; modules: string[] }
  | { type: 'watch'; cable: string | null }
  | { type: 'sync'; sync: Sync | null }
  | { type: 'events'; events: TimedEvent[] }
  | { type: 'stopNotes'; source: string | null; frame: number }
  | { type: 'held'; held: Record<string, 'play' | 'listen'>; refused: string[] }
  // Whether the sound goes to Discobot in blocks in place of the speakers.
  | { type: 'stream'; on: boolean }
  // Whether what is heard is also sent to be kept.
  | { type: 'record'; on: boolean };

export interface CableView { values: Float32Array; facts: Facts }
export type FromWorklet =
  | { type: 'views'; views: Record<string, Float32Array>; levels: Record<string, Float32Array>; cable: CableView | null }
  | { type: 'load'; load: number }
  | { type: 'block'; block: Block }
  | { type: 'midi'; sent: MidiSent[] }
  // `end` is the last of a recording.
  | { type: 'recorded'; block: Block | null; end: boolean };

// The audio thread's side: the engine, and the modules whose numbers the page wants.
export interface Receiver { engine: RackEngine; visible: string[]; patch?: Patch; streaming?: boolean; recording?: boolean }

export function handle(receiver: Receiver, message: ToWorklet): void {
  switch (message?.type) {
    case 'patch': receiver.patch = message.patch; receiver.engine.setPatch(message.patch); break;
    case 'port': givePort(message.name, message.module); if (receiver.patch) receiver.engine.setPatch(receiver.patch); break;
    case 'run': receiver.engine.setRun(message.run); break;
    case 'message': receiver.engine.message(message.module, message.message); break;
    case 'visible': receiver.visible = message.modules; break;
    case 'watch': receiver.engine.watchCable(message.cable); break;
    case 'sync': receiver.engine.setSync(message.sync); break;
    case 'events': for (const event of message.events) receiver.engine.event(event); break;
    case 'stopNotes': receiver.engine.stopNotes(message.source, message.frame); break;
    case 'held': receiver.engine.setHeld(message.held, message.refused); break;
    case 'stream': receiver.streaming = message.on; break;
    case 'record': receiver.recording = message.on; break;
  }
}

const scratch = new Float32Array(1024);
export function readViews({ engine, visible }: Receiver): FromWorklet {
  const views: Record<string, Float32Array> = {}, levels: Record<string, Float32Array> = {};
  for (const id of visible) {
    const count = engine.view(id, scratch);
    if (count > 0) views[id] = scratch.slice(0, count);
    const outputs = engine.levels(id, scratch);
    if (outputs > 0) levels[id] = scratch.slice(0, outputs);
  }
  const count = engine.watched(scratch);
  return { type: 'views', views, levels, cable: count > 0 ? { values: scratch.slice(0, count), facts: engine.watchedFacts() } : null };
}

// The modules whose last numbers mean nothing in a new patch: gone, or now another kind under the same id.
export function staleViews(before: Patch | null, after: Patch): string[] {
  const types = new Map(after.modules.map(module => [module.id, module.type]));
  return (before?.modules ?? []).filter(module => types.get(module.id) !== module.type).map(module => module.id);
}
