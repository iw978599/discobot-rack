import { useSyncExternalStore } from 'react';
import { readMidi } from '../modules/midi-in.ts';
import { host, store } from './store.ts';

// Real MIDI keyboards, for every MIDI In in the rack. The browser asks the player before it lets a
// page hear them, so it is asked only when the player says so, or has said yes before.

export type MidiState = 'off' | 'asking' | 'on' | 'refused' | 'none';
let state: MidiState = 'off', names: string[] = [], version = 0;
const listeners = new Set<() => void>();
function tell(next: MidiState) { state = next; version++; listeners.forEach(listener => listener()); }

function heard(event: MIDIMessageEvent) {
  const message = event.data && readMidi(event.data);
  if (!message) return;
  const modules = store.patch.modules.filter(module => module.type === 'midi-in');
  if (!modules.length) return;
  if (message.type === 'on' && host.run === 'stopped') void host.start('live');
  for (const module of modules) host.message(module.id, message);
}

export async function connectMidi(): Promise<void> {
  if (state === 'asking' || state === 'on') return;
  if (!navigator.requestMIDIAccess) { tell('none'); return; }
  tell('asking');
  try {
    const access = await navigator.requestMIDIAccess();
    const listen = () => { names = []; access.inputs.forEach(input => { input.onmidimessage = heard; if (input.state === 'connected') names.push(input.name ?? 'MIDI'); }); tell('on'); };
    access.onstatechange = listen;
    listen();
  } catch { tell('refused'); }
}
// Without asking, where the player has already said yes.
let looked = false;
export function connectIfAllowed(): void {
  if (looked) return;
  looked = true;
  navigator.permissions?.query({ name: 'midi' as PermissionName }).then(answer => { if (answer.state === 'granted') void connectMidi(); }, () => {});
}
export const useMidi = () => { useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => version); return { state, names }; };
