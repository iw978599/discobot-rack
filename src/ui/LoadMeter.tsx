import { useMemo } from 'react';
import { heaviest } from '../engine/measure.ts';
import { MODULES } from '../modules/index.ts';
import { usePatchStore, useSound } from './store.ts';

// How much of the time there is the sound is taking.
export function LoadMeter() {
  const { load, run, strained } = useSound(), share = run === 'stopped' ? 0 : Math.min(100, Math.round(load * 100));
  return (
    <div className={`load${strained ? ' load-high' : ''}`} role="meter" aria-label="Load on this computer" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} title={`The sound is using ${share}% of the time it has.`}>
      <i style={{ transform: `scaleX(${share / 100})` }} />
    </div>
  );
}

export function StrainNotice() {
  const { patch } = usePatchStore(), worst = useMemo(() => heaviest(patch, MODULES), [patch]);
  return <p className="warn">Too much for this computer.{worst ? ` ${worst.name} is the heaviest module.` : ''}</p>;
}
