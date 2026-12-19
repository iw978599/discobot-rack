import { useSyncExternalStore } from 'react';
import { setKnob } from '../patch/ops.ts';
import { HeldKeys, isNoteKey, type KeyMessage } from './heldKeys.ts';
import { host, store } from './store.ts';

// Notes played by hand, from the computer keyboard (into the first Keyboard in the rack) or on a
// Keyboard's own keys. Whatever is held is let go when the page stops hearing the hand.

const computer = new HeldKeys();
let target = '';
const pointers = new Map<number, { module: string; volts: number }>();
const listeners = new Set<() => void>();
let count = 0;
function changed() {
  const now = computer.size + pointers.size;
  if (now !== count) { count = now; listeners.forEach(listener => listener()); }
}
export const useHeldCount = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => count);

function send(module: string, messages: KeyMessage[]) {
  for (const message of messages) host.message(module, message);
  changed();
}
function wake() { if (host.run === 'stopped') void host.start('live'); }

export function noteKeyDown(event: KeyboardEvent): void {
  const module = store.patch.modules.find(entry => entry.type === 'keyboard');
  if (!module) return;
  if (isNoteKey(event.code)) {
    event.preventDefault();
    if (event.repeat) return;
    if (computer.size && target !== module.id) send(target, computer.releaseAll());
    target = module.id;
    wake();
    send(target, computer.down(event.code));
  } else if ((event.code === 'KeyZ' || event.code === 'KeyX') && !event.repeat) {
    store.edit(patch => setKnob(patch, module.id, 'octave', (module.knobs.octave ?? 0) + (event.code === 'KeyX' ? 1 : -1)), `${module.id}.octave`);
  }
}
export const noteKeyUp = (event: KeyboardEvent) => send(target, computer.up(event.code));

export function press(pointer: number, module: string, note: number): void {
  const before = pointers.get(pointer), volts = note / 12;
  if (before?.volts === volts && before.module === module) return;
  wake();
  pointers.set(pointer, { module, volts });
  send(module, [{ type: 'on', volts }, ...(before ? [{ type: 'off' as const, volts: before.volts }] : [])]);
}
export function lift(pointer: number): void {
  const before = pointers.get(pointer);
  if (!before) return;
  pointers.delete(pointer);
  send(before.module, [{ type: 'off', volts: before.volts }]);
}
export function letGo(): void {
  send(target, computer.releaseAll());
  for (const pointer of [...pointers.keys()]) lift(pointer);
}
window.addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
