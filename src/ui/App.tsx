import { useEffect } from 'react';
import { Notice } from './Notice.tsx';
import { Rack } from './Rack.tsx';
import { TopBar } from './TopBar.tsx';
import { playOrStop, store } from './store.ts';

export const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches('input:not([type="range"]), textarea, select, [contenteditable]');

export function App() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.defaultPrevented) return;
      const key = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey;
      if (command && key === 'z') { event.preventDefault(); if (event.shiftKey) store.redo(); else store.undo(); }
      else if (command && key === 'y') { event.preventDefault(); store.redo(); }
      // On a button the space bar presses the button.
      else if (event.code === 'Space' && !command && !event.altKey && !event.repeat && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); playOrStop(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return <div className="app"><TopBar /><Notice /><Rack /></div>;
}
