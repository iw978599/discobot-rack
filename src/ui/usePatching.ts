import { useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { connect, disconnect } from '../patch/ops.ts';
import { canConnect, endsOf, jackEnd, type JackEnd } from './cableShape.ts';
import { store } from './store.ts';

// Plugging cables: dragged from jack to jack, or one jack clicked and then another. Nothing is
// changed until the cable is let go, so moving one is a single step back.

interface Patching {
  held: JackEnd | null;         // the jack the loose cable is plugged into
  lifted: string | null;        // a cable whose other end has been pulled out
  pointer: { x: number; y: number } | null;  // on the screen; null until the pointer moves
}
const NONE: Patching = { held: null, lifted: null, pointer: null };
let state = NONE;
const listeners = new Set<() => void>();
const set = (next: Patching) => { state = next; listeners.forEach(listener => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const usePatching = () => useSyncExternalStore(subscribe, () => state);
// Only whether this jack is held, or would take the cable that is: most jacks are neither most of the time.
export const useJackState = (end: JackEnd) => useSyncExternalStore(subscribe, () => {
  const { held } = state;
  if (!held) return '';
  return held.module === end.module && held.jack === end.jack && held.direction === end.direction ? 'held' : canConnect(held, end) ? 'fits' : 'other';
});

const jackUnder = (x: number, y: number) => jackEnd(document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-jack]')?.dataset.jack);
export const cancelPatching = () => { if (state.held) set(NONE); };

function plug(end: JackEnd | null) {
  const { held, lifted } = state, ends = held && end ? endsOf(held, end) : null;
  set(NONE);
  store.edit(patch => {
    const without = lifted ? disconnect(patch, lifted) : patch;
    return ends ? connect(without, ends.from, ends.to) : without;
  });
}

// A jack pressed without moving: the first takes a cable, the second gets it.
function pick(end: JackEnd) {
  if (state.held && canConnect(state.held, end)) plug(end);
  else if (state.held && state.held.module === end.module && state.held.jack === end.jack && state.held.direction === end.direction) set(NONE);
  else set({ held: end, lifted: null, pointer: null });
}

window.addEventListener('pointermove', event => { if (state.held) set({ ...state, pointer: { x: event.clientX, y: event.clientY } }); });
window.addEventListener('pointerdown', event => { if (state.held && !(event.target as Element).closest('[data-jack]')) cancelPatching(); });
window.addEventListener('keydown', event => { if (event.key === 'Escape' && state.held) { event.preventDefault(); cancelPatching(); } });
window.addEventListener('blur', cancelPatching);

export function jackHandlers(end: JackEnd) {
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.focus();
      // A finger is held by what it first touches unless it is let go, and the jack under it must be found.
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      const start = { x: event.clientX, y: event.clientY }, id = event.pointerId;
      let dragging = false;
      const move = (next: globalThis.PointerEvent) => {
        if (next.pointerId !== id || dragging || Math.hypot(next.clientX - start.x, next.clientY - start.y) < 6) return;
        dragging = true;
        const pointer = { x: next.clientX, y: next.clientY };
        const plugged = end.direction === 'in' ? store.patch.cables.find(cable => cable.to.module === end.module && cable.to.jack === end.jack) : undefined;
        set(plugged ? { held: { module: plugged.from.module, direction: 'out', jack: plugged.from.jack }, lifted: plugged.id, pointer } : { held: end, lifted: null, pointer });
      };
      const done = (next: globalThis.PointerEvent) => {
        if (next.pointerId !== id) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', done);
        window.removeEventListener('pointercancel', done);
        if (next.type === 'pointercancel') cancelPatching();
        else if (!dragging) pick(end);
        else if (state.held) plug(jackUnder(next.clientX, next.clientY));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', done);
      window.addEventListener('pointercancel', done);
    },
    // A key presses a button too; a click of the pointer has been dealt with above.
    onClick(event: MouseEvent<HTMLElement>) { if (event.detail === 0) pick(end); },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      const side = end.direction === 'in' ? 'to' : 'from';
      store.edit(patch => patch.cables.filter(cable => cable[side].module === end.module && cable[side].jack === end.jack).reduce((now, cable) => disconnect(now, cable.id), patch));
    },
  };
}
