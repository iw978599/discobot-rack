import { useSyncExternalStore } from 'react';
import { account } from '../account/start.ts';
import type { CloudHome } from '../account/racks.ts';
import { store } from '../ui/store.ts';
import { LiveSession, type LiveMember } from './LiveSession.ts';

// Joins a live session to this page: to the server, and to the rack being worked on.

const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach(listener => listener()); store.look(); };
store.onLeft = changed;

export const COLOURS = ['#ff7a6b', '#58a9f4', '#4fcf8f', '#c48bff', '#ff9ad5', '#5fd6d6', '#f2d04a', '#b5c46a'];
export const colourOf = (member: LiveMember) => COLOURS[Math.abs(Math.trunc(member.colour)) % COLOURS.length];

// A module that someone else has just changed is outlined in their colour.
function pointOut(modules: string[], member: LiveMember | undefined): void {
  if (!member) return;
  for (const id of modules.slice(0, 8)) document.querySelector(`.mod[data-id="${CSS.escape(id)}"]`)?.animate([{ outline: `3px solid ${colourOf(member)}`, outlineOffset: '-3px' }, { outline: `3px solid ${colourOf(member)}00`, outlineOffset: '-3px' }], { duration: 1200, easing: 'ease-out' });
}

// Into the room of the rack that is open, which came from `home`.
export function joinLive(home: CloudHome): void {
  if (store.guest || store.live?.home === home) return;
  store.leaveLive();
  store.joinLive(home, new LiveSession({
    open: (was, hear, shut) => {
      const socket = account.liveSocket(home.owner ?? home.account, home.id, was);
      if (!socket) { const timer = setTimeout(shut, 0); return { send: () => {}, close: () => clearTimeout(timer) }; }
      socket.onmessage = event => { if (typeof event.data === 'string') hear(event.data); };
      socket.onclose = () => shut();
      return { send: text => { if (socket.readyState === WebSocket.OPEN) socket.send(text); }, close: () => socket.close() };
    },
    later: (run, ms) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); },
    patch: () => store.patch, show: store.show, touched: pointOut, changed,
    saved: revision => { home.revision = Math.max(home.revision, revision); },
  }));
  changed();
}
// Signed out, or signed in as someone else.
account.sessions.subscribe(() => { if (store.live && store.live.home.account !== account.sessions.user?.username.toLowerCase()) store.leaveLive(); });

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useLive = () => { useSyncExternalStore(subscribe, () => version); return store.live?.session ?? null; };
