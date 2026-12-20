import { useEffect, useState } from 'react';
import { AddModule } from './AddModule.tsx';
import { Guide } from './Guide.tsx';
import { HelpTip } from './HelpTip.tsx';
import { LiveStrip } from './LiveStrip.tsx';
import { MakeBar } from './MakeBar.tsx';
import { Notice } from './Notice.tsx';
import { Rack } from './Rack.tsx';
import { TopBar } from './TopBar.tsx';
import { noteKeyDown, noteKeyUp } from './playing.ts';
import { playOrStop, store } from './store.ts';

export const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches('input:not([type="range"]), textarea, select, [contenteditable]');

export function App() {
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    // A button reached by the keyboard is pressed by the space bar, as it should be. One that was only
    // clicked keeps the focus, and would be pressed again by someone who means to play.
    let clicked: Element | null = null, swallow = false;
    const onDown = (event: PointerEvent) => { clicked = (event.target as Element).closest('button'); };
    const onFocus = (event: FocusEvent) => { if (event.target !== clicked) clicked = null; };
    const onUp = (event: KeyboardEvent) => { if (event.code === 'Space' && swallow) { swallow = false; event.preventDefault(); } noteKeyUp(event); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') clicked = null;
      if (isTyping(event.target) || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey;
      if (command && key === 'z') { event.preventDefault(); if (event.shiftKey) store.redo(); else store.undo(); }
      else if (command && key === 'y') { event.preventDefault(); store.redo(); }
      // On a button the space bar presses the button.
      else if (event.code === 'Space' && !command && !event.altKey && !event.repeat && (!(event.target instanceof HTMLButtonElement) || event.target === clicked)) { event.preventDefault(); swallow = true; playOrStop(); }
      else if (!command && !event.altKey) noteKeyDown(event);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('focusin', onFocus);
    };
  }, []);
  return (
    <div className="app">
      <TopBar adding={adding} onAdd={() => setAdding(!adding)} />
      <Notice />
      <LiveStrip />
      <MakeBar />
      <div className="below"><Rack />{adding && <AddModule onClose={() => { setAdding(false); document.querySelector<HTMLElement>('.add-button')?.focus(); }} />}</div>
      <HelpTip />
      <Guide />
    </div>
  );
}
