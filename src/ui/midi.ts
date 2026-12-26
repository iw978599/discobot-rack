import { useSyncExternalStore } from 'react';
import { readMidi } from '../modules/midi-in.ts';
import { host, store } from './store.ts';

// Real MIDI keyboards, for every MIDI In in the rack, and what every MIDI Out plays. The browser asks the player before it lets a
// page hear them, so it is asked only when the player says so, or has said yes before.

export type MidiState = 'off' | 'asking' | 'on' | 'refused' | 'none';
export interface MidiPlace { id: string; name: string }
const CHOSEN = 'discobot-rack:midi-out';
let state: MidiState = 'off', names: string[] = [], places: MidiPlace[] = [], chosen: MidiPlace | null = null, version = 0, ports: MIDIOutputMap | null = null;
const listeners = new Set<() => void>();
function tell(next: MidiState) { state = next; version++; listeners.forEach(listener => listener()); }

// Which one is this browser's to know, not the rack's. A browser may give the same thing another id next time, so its
// name will do.
function look() {
  if (!chosen) try { const kept = JSON.parse(localStorage.getItem(CHOSEN) ?? 'null'); if (typeof kept?.id === 'string' && typeof kept.name === 'string') chosen = { id: kept.id, name: kept.name }; } catch { /* none kept */ }
  const found = places.find(place => place.id === chosen?.id) ?? places.find(place => place.name === chosen?.name);
  host.midi.use((found && ports?.get(found.id)) ?? null);
}
export function sendMidiTo(id: string): void {
  chosen = places.find(place => place.id === id) ?? { id: '', name: '' };
  try { localStorage.setItem(CHOSEN, JSON.stringify(chosen)); } catch { /* it is only for next time */ }
  look(); tell(state);
}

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
    const listen = () => { names = []; access.inputs.forEach(input => { input.onmidimessage = heard; if (input.state === 'connected') names.push(input.name ?? 'MIDI'); }); ports = access.outputs; places = []; access.outputs.forEach(output => { if (output.state === 'connected') places.push({ id: output.id, name: output.name ?? 'MIDI' }); }); look(); tell('on'); };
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
export const useMidi = () => { useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => version); return { state, names, places, chosen: (places.find(place => place.id === chosen?.id) ?? places.find(place => place.name === chosen?.name))?.id ?? '' }; };
