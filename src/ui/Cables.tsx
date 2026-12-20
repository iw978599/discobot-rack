import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { defOf, disconnect } from '../patch/ops.ts';
import type { Patch, PatchCable } from '../patch/types.ts';
import { CableTip } from './CableTip.tsx';
import { cablePath, jackKey, type Point } from './cableShape.ts';
import { store } from './store.ts';
import { SETTLED } from './tidyUp.ts';
import { usePatching } from './usePatching.ts';

// With more cables than this, those of the module under the pointer are picked out.
const MANY = 8;

// Where every jack is, in the rack's own measure.
function jackPoints(rack: HTMLElement): Map<string, Point> {
  const home = rack.getBoundingClientRect();
  return new Map([...rack.querySelectorAll<HTMLElement>('[data-jack] i')].map(hole => {
    const box = hole.getBoundingClientRect();
    return [hole.parentElement!.dataset.jack!, { x: box.x - home.x + box.width / 2, y: box.y - home.y + box.height / 2 }];
  }));
}

const signalOf = (patch: Patch, module: string, jack: string) => {
  const def = defOf(patch.modules.find(entry => entry.id === module));
  return (def?.outputs.find(entry => entry.id === jack) ?? def?.inputs.find(entry => entry.id === jack))?.signal ?? 'move';
};

export function Cables({ patch }: { patch: Patch }) {
  const [points, setPoints] = useState(new Map<string, Point>()), [over, setOver] = useState<{ id: string; at: Point } | null>(null), [picked, setPicked] = useState<{ id: string; at: Point } | null>(null);
  useEffect(() => {
    if (!picked) return;
    const away = (event: PointerEvent) => { if (!(event.target as Element).closest('.cable-tip, .cable-hit')) setPicked(null); };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setPicked(null); }
      if ((event.key === 'Delete' || event.key === 'Backspace') && !(event.target as Element).matches('input')) { setPicked(null); store.edit(now => disconnect(now, picked.id)); }
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key); };
  }, [picked]);
  const [near, setNear] = useState<string | null>(null);
  useEffect(() => {
    const rack = layer.current!.parentElement!;
    const look = (event: PointerEvent) => { if (event.pointerType !== 'touch') setNear(event.buttons ? null : (event.target as Element).closest<HTMLElement>('.mod')?.dataset.id ?? null); };
    const leave = () => setNear(null);
    rack.addEventListener('pointerover', look);
    rack.addEventListener('pointerleave', leave);
    return () => { rack.removeEventListener('pointerover', look); rack.removeEventListener('pointerleave', leave); };
  }, []);
  const { held, lifted, pointer } = usePatching();
  // The rack is this layer's parent. A ref to it from above would not be set yet when these run.
  const layer = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => { setPoints(jackPoints(layer.current!.parentElement!)); }, [patch.modules]);
  useLayoutEffect(() => {
    const rack = layer.current!.parentElement!;
    const measure = () => setPoints(jackPoints(rack));
    const observer = new ResizeObserver(measure);
    observer.observe(rack);
    window.addEventListener(SETTLED, measure);
    void document.fonts?.ready.then(measure);
    return () => { observer.disconnect(); window.removeEventListener(SETTLED, measure); };
  }, []);

  const unplug = (id: string) => { setPicked(null); setOver(null); store.edit(now => disconnect(now, id)); };
  const drawn = patch.cables.filter(cable => cable.id !== lifted).flatMap((cable: PatchCable) => {
    const a = points.get(jackKey({ ...cable.from, direction: 'out' })), b = points.get(jackKey({ ...cable.to, direction: 'in' }));
    return a && b ? [{ cable, a, b, path: cablePath(a, b), signal: signalOf(patch, cable.from.module, cable.from.jack) }] : [];
  });
  const shown = picked ?? over, pointed = shown && !held ? drawn.find(entry => entry.cable.id === shown.id)?.cable : undefined;
  const alone = !pointed && !held && drawn.length > MANY && drawn.some(({ cable }) => cable.from.module === near || cable.to.module === near);
  const dimmed = (cable: PatchCable) => (pointed ? pointed.id !== cable.id : alone && cable.from.module !== near && cable.to.module !== near);
  const start = held && points.get(jackKey(held)), home = layer.current?.parentElement?.getBoundingClientRect();
  const loose = start && pointer && home ? cablePath(start, { x: pointer.x - home.x, y: pointer.y - home.y }) : null;
  return (
    <>
      {/* The cables as the pointer feels them are under the jacks, and as the eye sees them over everything. */}
      <svg ref={layer} className="cables cables-felt" aria-hidden="true">
        {!held && drawn.map(({ cable, path }) => (
          <path key={cable.id} className="cable-hit" d={path} onPointerMove={event => setOver({ id: cable.id, at: { x: event.clientX, y: event.clientY } })} onPointerLeave={() => setOver(null)}
            onDoubleClick={() => unplug(cable.id)}
            onClick={event => setPicked({ id: cable.id, at: { x: event.clientX, y: event.clientY } })} />
        ))}
      </svg>
      <svg className="cables cables-seen" aria-hidden="true">
        {drawn.map(({ cable, a, b, path, signal }) => (
          <g key={cable.id} className={`cable signal-${signal}${dimmed(cable) ? ' cable-dim' : ''}`} data-cable={cable.id}>
            <path className="cable-edge" d={path} /><path className="cable-line" d={path} /><path className="cable-shine" d={path} />
            <circle cx={a.x} cy={a.y} r="7" /><circle cx={b.x} cy={b.y} r="7" />
          </g>
        ))}
        {held && start && <g className={`cable-loose signal-${signalOf(patch, held.module, held.jack)}`}>
          {loose && <><path className="cable-edge" d={loose} /><path className="cable-line" d={loose} /></>}
          <circle cx={start.x} cy={start.y} r="7" />
        </g>}
      </svg>
      {pointed && shown && <CableTip patch={patch} cable={pointed} at={shown.at} pinned={shown === picked} onUnplug={() => unplug(pointed.id)} />}
    </>
  );
}
