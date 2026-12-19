import { useEffect, useState } from 'react';
import { AddModule } from './AddModule.tsx';
import { HelpTip } from './HelpTip.tsx';
import { Notice } from './Notice.tsx';
import { Rack } from './Rack.tsx';
import { TopBar } from './TopBar.tsx';
import { noteKeyDown, noteKeyUp } from './playing.ts';
import { playOrStop, store } from './store.ts';

export const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches('input:not([type="range"]), textarea, select, [contenteditable]');

export function App() {
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey;
      if (command && key === 'z') { event.preventDefault(); if (event.shiftKey) store.redo(); else store.undo(); }
      else if (command && key === 'y') { event.preventDefault(); store.redo(); }
      // On a button the space bar presses the button.
      else if (event.code === 'Space' && !command && !event.altKey && !event.repeat && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); playOrStop(); }
      else if (!command && !event.altKey) noteKeyDown(event);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', noteKeyUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', noteKeyUp); };
  }, []);
  return (
    <div className="app">
      <TopBar adding={adding} onAdd={() => setAdding(!adding)} />
      <Notice />
      <div className="below"><Rack />{adding && <AddModule onClose={() => { setAdding(false); document.querySelector<HTMLElement>('.add-button')?.focus(); }} />}</div>
      <HelpTip />
    </div>
  );
}
