import { useSyncExternalStore } from 'react';
import { AudioHost } from '../audio/AudioHost.ts';
import { History } from '../patch/history.ts';
import { opening } from './start.ts';
import { defOf } from '../patch/ops.ts';
import type { Patch } from '../patch/types.ts';

// The rack being worked on. Every edit is made here: it is remembered for Undo, and the sound hears of it.
class RackStore {
  private history: History;
  private listeners = new Set<() => void>();
  private state: { patch: Patch; missing: string[]; canUndo: boolean; canRedo: boolean };
  readonly host: AudioHost;

  constructor(patch: Patch, host: AudioHost) {
    this.host = host;
    this.history = new History(patch);
    this.state = this.look();
    host.setPatch(patch);
  }
  private look() {
    const patch = this.history.current;
    const missing = [...new Set(patch.modules.filter(module => !defOf(module.type)).map(module => module.type))];
    return { patch, missing, canUndo: this.history.canUndo, canRedo: this.history.canRedo };
  }
  private changed(before: Patch) {
    this.state = this.look();
    if (this.state.patch !== before) this.host.setPatch(this.state.patch);
    this.listeners.forEach(listener => listener());
  }
  get patch(): Patch { return this.history.current; }
  // `run` names the control being moved, so that a drag is one step back.
  edit = (change: (patch: Patch) => Patch, run?: string) => {
    const before = this.patch;
    this.history.push(change(before), run);
    if (this.patch !== before) this.changed(before);
  };
  undo = () => { const before = this.patch; this.history.undo(); this.changed(before); };
  redo = () => { const before = this.patch; this.history.redo(); this.changed(before); };
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
}

export const host = new AudioHost();
export const store = new RackStore(opening(), host);
export const usePatchStore = () => useSyncExternalStore(store.subscribe, store.snapshot);
export const useSound = () => { useSyncExternalStore(host.subscribe, host.snapshot); return host; };
export const playOrStop = () => { if (host.run === 'playing') host.stop(); else void host.start('playing'); };
