import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { moveModule } from '../patch/ops.ts';
import { Cables } from './Cables.tsx';
import { ModulePanel } from './ModulePanel.tsx';
import { store, usePatchStore } from './store.ts';

interface Drop { id: string; row: number; index: number; x: number; y: number }

// Where a module let go here would land: which row, and after how many of its modules.
function dropAt(rack: HTMLElement, id: string, clientX: number, clientY: number): Drop {
  const home = rack.getBoundingClientRect(), rows = [...rack.querySelectorAll<HTMLElement>('.row')];
  let row = rows.findIndex(element => clientY < element.getBoundingClientRect().bottom + 28);
  if (row < 0) row = rows.length;
  const others = row < rows.length ? [...rows[row].querySelectorAll<HTMLElement>('.mod')].filter(element => element.dataset.id !== id) : [];
  let index = others.findIndex(element => { const box = element.getBoundingClientRect(); return clientX < box.x + box.width / 2; });
  if (index < 0) index = others.length;
  const next = others[index]?.getBoundingClientRect(), before = others[index - 1]?.getBoundingClientRect();
  const top = 9 + (rows[row]?.getBoundingClientRect().y ?? (rows.at(-1)?.getBoundingClientRect().bottom ?? home.y) + 56);
  return { id, row, index, x: (next ? next.x - 4 : before ? before.right : home.x + 28) - home.x, y: top - home.y };
}

export function Rack() {
  const { patch } = usePatchStore(), rack = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState<Drop | null>(null);

  const grab = useCallback((event: PointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0) return;
    const start = { x: event.clientX, y: event.clientY }, pointer = event.pointerId;
    let now: Drop | null = null;
    const move = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointer || (!now && Math.hypot(next.clientX - start.x, next.clientY - start.y) < 6)) return;
      now = dropAt(rack.current!, id, next.clientX, next.clientY);
      setDrop(now);
    };
    const end = (next: globalThis.PointerEvent | KeyboardEvent) => {
      if ('pointerId' in next ? next.pointerId !== pointer : next.key !== 'Escape') return;
      const to = now;
      window.removeEventListener('pointermove', move);
      for (const type of ['pointerup', 'pointercancel', 'keydown'] as const) window.removeEventListener(type, end);
      setDrop(null);
      if (to && next.type === 'pointerup') store.edit(current => moveModule(current, id, to.row, to.index));
    };
    window.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'keydown'] as const) window.addEventListener(type, end);
  }, []);

  const count = patch.modules.reduce((most, module) => Math.max(most, module.row + 1), 0);
  return (
    <main className="rack-scroll">
      <div className="rack" ref={rack}>
        {Array.from({ length: count }, (_, row) => (
          <div className="row" key={row}>
            {patch.modules.filter(module => module.row === row).map(module => <ModulePanel key={module.id} module={module} dragged={drop?.id === module.id} onGrab={grab} />)}
          </div>
        ))}
        {count === 0 && <p className="rack-empty">The rack is empty. Use Add module to start one.</p>}
        {drop && <div className="drop-mark" style={{ left: drop.x, top: drop.y }} />}
        <Cables patch={patch} />
      </div>
      <p className="key" aria-hidden="true">
        <span className="signal-sound">Sound</span><span className="signal-pitch">Pitch</span><span className="signal-gate">Gate</span><span className="signal-move">Movement</span>
      </p>
    </main>
  );
}
