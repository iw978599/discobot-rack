import { useEffect, useRef, useState } from 'react';
import { say } from '../modules/describe.ts';
import { trace } from '../modules/draw.ts';
import { defOf } from '../patch/ops.ts';
import type { JackRef, Patch, PatchCable } from '../patch/types.ts';
import type { Point } from './cableShape.ts';
import { host, useSound } from './store.ts';

function nameOf(patch: Patch, ref: JackRef, side: 'inputs' | 'outputs'): string {
  const type = patch.modules.find(module => module.id === ref.module)?.type ?? '', def = defOf(type);
  return `${def?.name ?? type} ${def?.[side].find(jack => jack.id === ref.jack)?.label ?? ref.jack}`;
}

// What the cable under the pointer is carrying, drawn and in words.
// `pinned` is a cable that was clicked: it stays until something else is, and can be unplugged.
export function CableTip({ patch, cable, at, pinned, onUnplug }: { patch: Patch; cable: PatchCable; at: Point; pinned: boolean; onUnplug: () => void }) {
  const { run } = useSound(), canvas = useRef<HTMLCanvasElement>(null), [words, setWords] = useState('');
  useEffect(() => {
    host.watchCable(cable.id);
    return () => host.watchCable(null);
  }, [cable.id]);
  useEffect(() => {
    if (run === 'stopped') { setWords('Press Play to see what it carries.'); return; }
    setWords('Listening…');
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const view = host.cableView(), c = canvas.current?.getContext('2d');
      if (!view || !c) return;
      c.clearRect(0, 0, 220, 56);
      trace(c, 220, 56, view.values, 11);
      setWords(view.facts[0] === 0 ? 'Nothing is going through it now.' : say(...view.facts));
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [run, cable.id]);
  const left = Math.max(8, Math.min(at.x + 16, window.innerWidth - 262)), top = Math.max(8, Math.min(at.y + 18, window.innerHeight - 210));
  return (
    <div className={`tip cable-tip${pinned ? ' cable-pinned' : ''}`} style={{ left, top }} {...(pinned ? { role: 'dialog', 'aria-label': 'Cable' } : {})}>
      <strong>{nameOf(patch, cable.from, 'outputs')} to {nameOf(patch, cable.to, 'inputs')}</strong>
      {run !== 'stopped' && <canvas ref={canvas} width="220" height="56" />}
      <p>{words}</p>
      {pinned ? <button type="button" className="main" onClick={onUnplug}>Unplug</button> : <p className="cable-hint">Click it to unplug it.</p>}
    </div>
  );
}
