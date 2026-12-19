import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ModuleDef } from '../engine/types.ts';
import { defOf } from '../patch/ops.ts';
import { store } from './store.ts';

const WAIT_MS = 400, GAP = 10;

interface Help { target: HTMLElement; title: string; lines: string[]; beside: boolean }

// What there is to say about whatever is at an element: a knob, a jack, or the module they are on.
function helpFor(element: Element | null): Help | null {
  const panel = element?.closest<HTMLElement>('.mod');
  const def = defOf(store.patch.modules.find(module => module.id === panel?.dataset.id)?.type ?? '');
  // The panel's own buttons and lists say what they do themselves.
  if (!panel || !def || element!.closest('.menu, .about-button') || panel.querySelector('.about')) return null;
  const part = element!.closest<HTMLElement>('[data-help]');
  if (part) {
    const [kind, id] = part.dataset.help!.split(':'), list = kind === 'knob' ? def.knobs : kind === 'in' ? def.inputs : def.outputs;
    const found = list.find(entry => entry.id === id);
    if (found) return { target: part, title: found.label, lines: [found.help], beside: false };
  }
  return { target: panel, title: def.name, lines: [def.help, def.tryThis, ...(def.credit ? [def.credit] : [])], beside: true };
}

// Puts a box next to its target, never over it.
function place(tip: HTMLElement, { target, beside }: Help) {
  const a = target.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  const fit = (value: number, size: number, room: number) => Math.max(8, Math.min(value, room - size - 8));
  let left = fit(a.x + a.width / 2 - w / 2, w, W), top = a.y - h - GAP;
  if (beside && a.right + GAP + w < W) { left = a.right + GAP; top = fit(a.y, h, H); }
  else if (beside && a.x - GAP - w > 0) { left = a.x - GAP - w; top = fit(a.y, h, H); }
  else if (top < 8) top = a.bottom + GAP;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function HelpTip() {
  const [help, setHelp] = useState<Help | null>(null), tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined, waiting: HTMLElement | null = null, shown: HTMLElement | null = null, quiet: HTMLElement | null = null;
    const show = (next: Help | null) => { clearTimeout(timer); waiting = null; shown = next?.target ?? null; setHelp(next); };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const next = event.buttons ? null : helpFor(event.target as Element);
      if (!next) { quiet = null; if (shown || waiting) show(null); return; }
      if (next.target === shown || next.target === waiting || next.target === quiet) return;
      show(null);
      quiet = null;
      waiting = next.target;
      timer = setTimeout(() => show(next), WAIT_MS);
    };
    const onFocus = (event: FocusEvent) => { if ((event.target as Element).matches(':focus-visible') && !(event.target as Element).matches('input')) show(helpFor(event.target as Element)); };
    const onDown = () => { if (shown || waiting) show(null); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && shown) { quiet = shown; show(null); } };
    const hide = () => { if (shown) show(null); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('focusin', onFocus);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', hide, true);
    document.documentElement.addEventListener('pointerleave', hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('focusin', onFocus);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', hide, true);
      document.documentElement.removeEventListener('pointerleave', hide);
    };
  }, []);
  useLayoutEffect(() => { if (help && tip.current) place(tip.current, help); }, [help]);
  if (!help) return null;
  return (
    <div ref={tip} className="tip" role="tooltip">
      <strong>{help.title}</strong>
      {help.lines.map(line => <p key={line}>{line}</p>)}
    </div>
  );
}

// Everything about a module at once, from the question mark: the way to its help where nothing can point.
export function About({ def, onClose }: { def: ModuleDef; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null, element = box.current!;
    place(element, { target: element.closest<HTMLElement>('.mod')!, title: '', lines: [], beside: true });
    element.focus();
    const away = (event: PointerEvent) => { if (!element.contains(event.target as Node)) onClose(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); onClose(); opener?.focus(); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key); };
  }, [onClose]);
  const parts = [{ title: 'Knobs', list: def.knobs }, { title: 'Inputs', list: def.inputs }, { title: 'Outputs', list: def.outputs }];
  return (
    <div ref={box} className="tip about" role="dialog" aria-label={def.name} tabIndex={-1}>
      <strong>{def.name}</strong>
      <p>{def.help}</p><p>{def.tryThis}</p>
      {parts.filter(part => part.list.length).map(part => (
        <section key={part.title}><h3>{part.title}</h3><dl>{part.list.map(entry => <div key={entry.id}><dt>{entry.label}</dt><dd>{entry.help}</dd></div>)}</dl></section>
      ))}
      {def.credit && <p>{def.credit}</p>}
    </div>
  );
}
