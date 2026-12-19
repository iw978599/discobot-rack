import type { RackEngine, Run } from '../engine/RackEngine.ts';
import type { Facts } from '../modules/describe.ts';
import type { Patch } from '../patch/types.ts';

// What the page and the audio thread say to each other.
export type ToWorklet =
  | { type: 'patch'; patch: Patch }
  | { type: 'run'; run: Run }
  | { type: 'message'; module: string; message: unknown }
  | { type: 'visible'; modules: string[] }
  | { type: 'watch'; cable: string | null };

export interface CableView { values: Float32Array; facts: Facts }
export type FromWorklet =
  | { type: 'views'; views: Record<string, Float32Array>; levels: Record<string, Float32Array>; cable: CableView | null }
  | { type: 'load'; load: number };

// The audio thread's side: the engine, and the modules whose numbers the page wants.
export interface Receiver { engine: RackEngine; visible: string[] }

export function handle(receiver: Receiver, message: ToWorklet): void {
  switch (message?.type) {
    case 'patch': receiver.engine.setPatch(message.patch); break;
    case 'run': receiver.engine.setRun(message.run); break;
    case 'message': receiver.engine.message(message.module, message.message); break;
    case 'visible': receiver.visible = message.modules; break;
    case 'watch': receiver.engine.watchCable(message.cable); break;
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
