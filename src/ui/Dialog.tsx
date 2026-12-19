import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  return (
    <dialog ref={box} className={wide ? 'wide' : undefined} aria-label={title} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="dialog-in"><h2>{title}</h2>{children}</div>
    </dialog>
  );
}
