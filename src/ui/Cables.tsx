import { useLayoutEffect, useRef, useState } from 'react';
import { defOf } from '../patch/ops.ts';
import type { Patch } from '../patch/types.ts';
import { cablePath, type Point } from './cableShape.ts';

// Where every jack is, in the rack's own measure.
export function jackPoints(rack: HTMLElement): Map<string, Point> {
  const home = rack.getBoundingClientRect();
  return new Map([...rack.querySelectorAll<HTMLElement>('[data-jack] i')].map(hole => {
    const box = hole.getBoundingClientRect();
    return [hole.parentElement!.dataset.jack!, { x: box.x - home.x + box.width / 2, y: box.y - home.y + box.height / 2 }];
  }));
}

export function Cables({ patch }: { patch: Patch }) {
  const [points, setPoints] = useState(new Map<string, Point>());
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
  return (
    <svg ref={layer} className="cables" aria-hidden="true">
      {patch.cables.map(cable => {
        const a = points.get(`${cable.from.module}:out:${cable.from.jack}`), b = points.get(`${cable.to.module}:in:${cable.to.jack}`);
        if (!a || !b) return null;
        const type = patch.modules.find(module => module.id === cable.from.module)?.type ?? '';
        const signal = defOf(type)?.outputs.find(jack => jack.id === cable.from.jack)?.signal ?? 'move', path = cablePath(a, b);
        return (
          <g key={cable.id} className={`cable signal-${signal}`} data-cable={cable.id}>
            <path className="cable-edge" d={path} /><path className="cable-line" d={path} />
            <circle cx={a.x} cy={a.y} r="7" /><circle cx={b.x} cy={b.y} r="7" />
          </g>
        );
      })}
    </svg>
  );
}
