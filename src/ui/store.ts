import { useSyncExternalStore } from 'react';
import { AudioHost } from '../audio/AudioHost.ts';
import type { CloudHome } from '../account/racks.ts';
import { Homes } from '../patch/files.ts';
import { History } from '../patch/history.ts';
import type { LiveSession } from '../live/LiveSession.ts';
import { library, opening } from './start.ts';
import { defOf, withIds } from '../patch/ops.ts';
import type { Patch } from '../patch/types.ts';

// The rack being worked on. Every edit is made here: it is remembered for Undo, and the sound hears of it.
class RackStore {
  private history: History;
  private listeners = new Set<() => void>();
  private state: { patch: Patch; missing: string[]; canUndo: boolean; canRedo: boolean; said: string; keeping: boolean };
  private said = '';
  private keeping = true;
  private unsaved: ReturnType<typeof setTimeout> | undefined;
  readonly host: AudioHost;
  // A patch kept in this browser, by its id, or one in an account.
  readonly homes = new Homes<string | CloudHome>();
  // In Discobot the rack is kept with its project, and nothing is kept here.
  guest = false;
  // The live session the rack is in, if any. It has an Undo of its own, which leaves what others did.
  live: { home: CloudHome; session: LiveSession } | null = null;
  onLeft = () => {};

  constructor(patch: Patch, host: AudioHost) {
    this.host = host;
    this.history = new History(patch);
    this.state = this.seen();
    host.setPatch(patch);
    // The last change may be younger than the wait for a save when the page goes.
    const leaving = () => { if (this.unsaved !== undefined) this.keep(); };
    window.addEventListener('pagehide', leaving);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leaving(); });
  }
  private keep = () => {
    clearTimeout(this.unsaved);
    this.unsaved = undefined;
    if (this.guest) return;
    const kept = library.saveCurrent(this.patch);
    if (kept !== this.keeping) { this.keeping = kept; this.tell(); }
  };
  // Something to tell the player, until they have read it or something else is said.
  say = (said: string) => { this.said = said; this.tell(); };
  private tell() { this.state = this.seen(); this.listeners.forEach(listener => listener()); }
  // Something the state is made from has changed beside the patch.
  look = () => this.tell();
  private seen() {
    const patch = this.history.current;
    const undo = this.live?.session ?? this.history;
    const missing = [...new Set(patch.modules.filter(module => !defOf(module.type)).map(module => module.type))];
    return { patch, missing, canUndo: undo.canUndo, canRedo: undo.canRedo, said: this.said, keeping: this.keeping };
  }
  private changed(before: Patch) {
    this.state = this.seen();
    if (this.state.patch !== before) {
      this.host.setPatch(this.state.patch);
      clearTimeout(this.unsaved);
      this.unsaved = setTimeout(this.keep, 500);
    }
    this.listeners.forEach(listener => listener());
  }
  get patch(): Patch { return this.history.current; }
  // `run` names the control being moved, so that a drag is one step back.
  edit = (change: (patch: Patch) => Patch, run?: string) => {
    const before = this.patch, session = this.live?.session, after = withIds(session?.tag ?? '', () => change(before));
    if (after === before) return;
    if (session) { session.edited(before, after, run); this.history.current = after; } else this.history.push(after, run);
    this.homes.follow(before, this.patch);
    this.changed(before);
  };
  // The rack as a live session has it now.
  show = (patch: Patch) => { const before = this.patch; this.history.current = patch; if (patch !== before) this.homes.follow(before, patch); this.changed(before); };
  joinLive = (home: CloudHome, session: LiveSession) => { this.history = new History(this.patch); this.live = { home, session }; session.begin(); this.tell(); };
  leaveLive = () => {
    if (!this.live) return;
    const { session } = this.live;
    this.live = null;
    this.history = new History(this.patch);
    session.end();
    this.onLeft();
  };
  // Where the rack is kept from now on. A live session is of the one it was opened from.
  setHome = (patch: Patch, home: string | CloudHome) => { this.homes.set(patch, home); if (this.live && this.live.home !== home) this.leaveLive(); };
  becomeGuest = () => { this.leaveLive(); this.guest = true; clearTimeout(this.unsaved); this.unsaved = undefined; };
  // The rack as Discobot has it for a scene. It is not an edit: Undo stays within a scene.
  load = (patch: Patch) => { const before = this.patch; this.history = new History(patch); this.changed(before); };
  // Another rack in place of this one, from the kept patch `home` if it came from one.
  replace = (patch: Patch, home: string | CloudHome | null = null) => { this.leaveLive(); this.homes.set(patch, home); this.edit(() => patch); };
  undo = () => { if (this.live) { this.live.session.undo(); return; } const before = this.patch; this.history.undo(); this.changed(before); };
  redo = () => { if (this.live) { this.live.session.redo(); return; } const before = this.patch; this.history.redo(); this.changed(before); };
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
}

export const host = new AudioHost();
export const store = new RackStore(opening(), host);
host.onPortFailed = () => store.say('One of the modules could not be loaded, and is silent. Check your connection, then change anything in the rack to try again.');
export const usePatchStore = () => useSyncExternalStore(store.subscribe, store.snapshot);
export const useSound = () => { useSyncExternalStore(host.subscribe, host.snapshot); return host; };
export const playOrStop = () => { if (store.guest) return; if (host.run === 'playing') host.stop(); else void host.start('playing'); };
