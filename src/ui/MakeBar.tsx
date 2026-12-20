import { useEffect, useState } from 'react';
import { defOf } from '../patch/ops.ts';
import { MADE_MOST } from '../patch/sanitize.ts';
import { MakeDialog } from './MakeDialog.tsx';
import { backToPicking, chooseFace, makeAgain, pickAlso, stopMaking, useMaking } from './making.ts';
import { usePatchStore } from './store.ts';

// What to do now, over the rack, while a module is being made.
export function MakeBar() {
  const making = useMaking(), { patch } = usePatchStore();
  const picking = making.mode === 'pick';
  useEffect(() => {
    if (!picking) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); stopMaking(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [picking]);
  if (making.mode === 'off') return null;
  if (making.mode === 'open') return (
    <div className="live" role="region" aria-label="Make a module">
      <p role="status">{making.face.name} is open. Change anything you like, then make it one module again.</p>
      <button type="button" onClick={stopMaking}>Leave it open</button>
      <button type="button" className="main" onClick={makeAgain}>Make it again</button>
    </div>
  );
  const { picked } = making, names = picked.map(id => defOf(patch.modules.find(module => module.id === id))?.name ?? '');
  return <>
    <div className="live" role="region" aria-label="Make a module">
      <p role="status">{!picked.length ? 'Click the modules to put together, or drag a box around them. The cables between them come along.'
        : `${picked.length} ${picked.length === 1 ? 'module' : 'modules'} picked: ${names.join(', ')}.${picked.length >= MADE_MOST ? ' That is as many as one can hold.' : ''}`}</p>
      <button type="button" onClick={stopMaking}>Cancel</button>
      <button type="button" className="main" disabled={!picked.length} onClick={chooseFace}>Next</button>
    </div>
    {picking && <PickBox />}
    {making.mode === 'face' && <MakeDialog ids={picked} face={making.face} onClose={backToPicking} />}
  </>;
}

// A box dragged around modules picks them all. A finger scrolls, as it does elsewhere.
function PickBox() {
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const rack = document.querySelector<HTMLElement>('.rack-scroll')!;
    let start: { x: number; y: number } | null = null, now: typeof box = null;
    const down = (event: PointerEvent) => { if (event.button === 0 && event.pointerType !== 'touch') start = { x: event.clientX, y: event.clientY }; };
    const move = (event: PointerEvent) => {
      if (!start || (!now && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6)) return;
      event.preventDefault();
      now = { left: Math.min(start.x, event.clientX), top: Math.min(start.y, event.clientY), width: Math.abs(event.clientX - start.x), height: Math.abs(event.clientY - start.y) };
      setBox(now);
    };
    const up = () => {
      if (now) {
        const { left, top, width, height } = now;
        pickAlso([...rack.querySelectorAll<HTMLElement>('.mod')].filter(panel => { const at = panel.getBoundingClientRect(); return at.left < left + width && at.right > left && at.top < top + height && at.bottom > top; }).map(panel => panel.dataset.id!));
        // The click that ends a drag is not one on the module under it.
        const swallow = (event: MouseEvent) => event.stopPropagation();
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      }
      start = now = null;
      setBox(null);
    };
    rack.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { rack.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);
  return box && <div className="pick-box" style={box} />;
}
