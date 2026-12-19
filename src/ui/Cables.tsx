import { useLayoutEffect, useRef, useState } from 'react';
import { defOf } from '../patch/ops.ts';
import type { Patch, PatchCable } from '../patch/types.ts';
import { CableTip } from './CableTip.tsx';
import { cablePath, jackKey, type Point } from './cableShape.ts';
import { usePatching } from './usePatching.ts';

// Where every jack is, in the rack's own measure.
function jackPoints(rack: HTMLElement): Map<string, Point> {
  const home = rack.getBoundingClientRect();
  return new Map([...rack.querySelectorAll<HTMLElement>('[data-jack] i')].map(hole => {
    const box = hole.getBoundingClientRect();
    return [hole.parentElement!.dataset.jack!, { x: box.x - home.x + box.width / 2, y: box.y - home.y + box.height / 2 }];
  }));
}

const signalOf = (patch: Patch, module: string, jack: string) => {
  const def = defOf(patch.modules.find(entry => entry.id === module)?.type ?? '');
  return (def?.outputs.find(entry => entry.id === jack) ?? def?.inputs.find(entry => entry.id === jack))?.signal ?? 'move';
};

export function Cables({ patch }: { patch: Patch }) {
  const [points, setPoints] = useState(new Map<string, Point>()), [over, setOver] = useState<{ id: string; at: Point } | null>(null);
  const { held, lifted, pointer } = usePatching();
  // The rack is this layer's parent. A ref to it from above would not be set yet when these run.
  const layer = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => { setPoints(jackPoints(layer.current!.parentElement!)); }, [patch.modules]);
  useLayoutEffect(() => {
    const rack = layer.current!.parentElement!;
    const measure = () => setPoints(jackPoints(rack));
    const observer = new ResizeObserver(measure);
    observer.observe(rack);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, []);

  const drawn = patch.cables.filter(cable => cable.id !== lifted).flatMap((cable: PatchCable) => {
    const a = points.get(jackKey({ ...cable.from, direction: 'out' })), b = points.get(jackKey({ ...cable.to, direction: 'in' }));
    return a && b ? [{ cable, a, b, path: cablePath(a, b), signal: signalOf(patch, cable.from.module, cable.from.jack) }] : [];
  });
  const pointed = over && !held ? drawn.find(entry => entry.cable.id === over.id)?.cable : undefined;
  const start = held && points.get(jackKey(held)), home = layer.current?.parentElement?.getBoundingClientRect();
  const loose = start && pointer && home ? cablePath(start, { x: pointer.x - home.x, y: pointer.y - home.y }) : null;
  return (
    <>
      {/* The cables as the pointer feels them are under the jacks, and as the eye sees them over everything. */}
      <svg ref={layer} className="cables cables-felt" aria-hidden="true">
        {!held && drawn.map(({ cable, path }) => (
          <path key={cable.id} className="cable-hit" d={path} onPointerMove={event => setOver({ id: cable.id, at: { x: event.clientX, y: event.clientY } })} onPointerLeave={() => setOver(null)} />
        ))}
      </svg>
      <svg className="cables cables-seen" aria-hidden="true">
        {drawn.map(({ cable, a, b, path, signal }) => (
          <g key={cable.id} className={`cable signal-${signal}${pointed && pointed.id !== cable.id ? ' cable-dim' : ''}`} data-cable={cable.id}>
            <path className="cable-edge" d={path} /><path className="cable-line" d={path} />
            <circle cx={a.x} cy={a.y} r="7" /><circle cx={b.x} cy={b.y} r="7" />
          </g>
        ))}
        {held && start && <g className={`cable-loose signal-${signalOf(patch, held.module, held.jack)}`}>
          {loose && <><path className="cable-edge" d={loose} /><path className="cable-line" d={loose} /></>}
          <circle cx={start.x} cy={start.y} r="7" />
        </g>}
      </svg>
      {pointed && over && <CableTip patch={patch} cable={pointed} at={over.at} />}
    </>
  );
}
