import { useSyncExternalStore } from 'react';
import { MADE_MOST } from '../patch/sanitize.ts';
import { canGoInside, pack, unpack, type Face } from '../patch/making.ts';
import { nameOfMade } from '../patch/yours.ts';
import { showModule } from './AddModule.tsx';
import { store } from './store.ts';

// Where the player is in making a module: picking what goes in it, choosing what is on its front, or
// at work in one that has been opened up.
type Making =
  | { mode: 'off' }
  | { mode: 'pick' | 'face'; picked: string[]; face?: Face }
  // `others` is what was in the rack beside it: whatever is there later and not among them goes in.
  | { mode: 'open'; face: Face; ids: string[]; others: string[] };

let state: Making = { mode: 'off' };
const listeners = new Set<() => void>();
const set = (next: Making) => { state = next; listeners.forEach(listener => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMaking = () => useSyncExternalStore(subscribe, () => state);
// How a module stands while picking: not at all, left out, picked, or one that cannot go in.
export const usePicked = (id: string) => useSyncExternalStore(subscribe, () => {
  if (state.mode !== 'pick') return '';
  const module = store.patch.modules.find(entry => entry.id === id);
  return !module || !canGoInside(module) ? 'never' : state.picked.includes(id) ? 'picked' : 'free';
});

// Another rack, or Undo, may have taken away what was being worked on.
store.subscribe(() => {
  if (state.mode === 'off') return;
  const there = (id: string) => store.patch.modules.some(module => module.id === id);
  if (state.mode === 'open') { if (!state.ids.some(there)) set({ mode: 'off' }); return; }
  if (!state.picked.every(there)) set({ ...state, mode: 'pick', picked: state.picked.filter(there) });
});

export const beginPicking = () => set({ mode: 'pick', picked: [] });
export const stopMaking = () => set({ mode: 'off' });
const allowed = (ids: string[]) => store.patch.modules.filter(module => ids.includes(module.id) && canGoInside(module)).map(module => module.id).slice(0, MADE_MOST);
export function togglePicked(id: string): void {
  if (state.mode !== 'pick') return;
  set({ ...state, picked: state.picked.includes(id) ? state.picked.filter(other => other !== id) : allowed([...state.picked, id]) });
}
export function pickAlso(ids: string[]): void { if (state.mode === 'pick') set({ ...state, picked: allowed([...state.picked, ...ids]) }); }
export function chooseFace(): void { if (state.mode === 'pick' && state.picked.length) set({ ...state, mode: 'face' }); }
export function backToPicking(): void { if (state.mode === 'face') set({ ...state, mode: 'pick' }); }

export function make(face: Face): void {
  if (state.mode !== 'face') return;
  const { picked } = state;
  let id = '';
  set({ mode: 'off' });
  store.edit(patch => { const made = pack(patch, picked, face); id = made.id; return made.patch; });
  if (!id) { store.say('Those could not be made into a module.'); return; }
  showModule(id);
  store.say(`Made ${nameOfMade(store.patch.modules.find(module => module.id === id)!)}. Keep in Yours, in its menu, lets you use it in other racks.`);
}
export function openUp(id: string): void {
  let opened: ReturnType<typeof unpack> | null = null;
  const others = store.patch.modules.map(module => module.id).filter(other => other !== id);
  store.edit(patch => { opened = unpack(patch, id); return opened.patch; });
  const { face, ids } = opened!;
  set({ mode: 'open', face, ids, others });
}
export function makeAgain(): void {
  if (state.mode !== 'open') return;
  const { face, others } = state;
  set({ mode: 'pick', face, picked: allowed(store.patch.modules.map(module => module.id).filter(id => !others.includes(id))) });
}
