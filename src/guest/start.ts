import { useSyncExternalStore } from 'react';
import { showModule } from '../ui/AddModule.tsx';
import { host, store } from '../ui/store.ts';
import { GuestLink } from './GuestLink.ts';

// Joins the link to this page: to the page that frames it, the rack and its sound. On its own the page
// is never framed, and none of this does anything.

let origin: string | null = null;
const framed = window.parent !== window;
const post = (message: object, transfer: Transferable[] = []) => { if (framed) window.parent.postMessage(message, origin ?? '*', transfer); };

// A module that Discobot's Play With adds is brought into sight, as one added by hand is.
function edit(change: Parameters<typeof store.edit>[0]) {
  const before = store.patch.modules.length;
  store.edit(change);
  if (store.patch.modules.length > before) showModule(store.patch.modules.at(-1)!.id);
}

export const link = new GuestLink(post, { patch: () => store.patch, load: store.load, edit, say: store.say }, host);

if (framed) {
  let last = store.patch;
  store.subscribe(() => { if (store.patch !== last) { last = store.patch; link.patchChanged(); } });
  host.onBlock = (source, wall, rate, left, right) => post(link.audio(source, wall, rate, left, right), [left.buffer, right.buffer]);
  host.onNotesLate = ms => link.notesLate(ms);
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || (origin !== null && event.origin !== origin)) return;
    if ((event.data as { discobotGuest?: unknown } | null)?.discobotGuest !== 1) return;
    // The first who speaks the protocol is who is spoken to from then on.
    origin ??= event.origin;
    link.receive(event.data);
    if (link.linked && !store.guest) store.becomeGuest();
  });
  link.begin();
}

export const useLink = () => { useSyncExternalStore(link.subscribe, link.snapshot); return link; };
