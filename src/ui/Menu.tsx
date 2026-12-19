import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MenuProps { label: string; button: ReactNode; className?: string; children: (close: () => void) => ReactNode }

// A button with a list of things to do under it.
export function Menu({ label, button, className = '', children }: MenuProps) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  const close = () => { setOpen(false); opener.current?.focus(); };
  return (
    <div className={`menu ${className}`} ref={root} onKeyDown={event => {
      if (!open) return;
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const items = [...root.current!.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')], at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }}>
      <button ref={opener} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>
      {open && <div className="menu-list" role="menu" aria-label={label}>{children(close)}</div>}
    </div>
  );
}

export function MenuItem({ onPick, children, disabled }: { onPick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" role="menuitem" disabled={disabled} onClick={onPick}>{children}</button>;
}
