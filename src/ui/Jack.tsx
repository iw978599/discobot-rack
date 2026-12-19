import { useMemo } from 'react';
import type { JackDef } from '../engine/types.ts';
import { jackKey, type JackEnd } from './cableShape.ts';
import { jackHandlers, useJackState } from './usePatching.ts';

export interface JackProps { module: string; moduleName: string; jack: Pick<JackDef, 'id' | 'label' | 'signal'> & { help?: string }; direction: 'in' | 'out' }

export function Jack({ module, moduleName, jack, direction }: JackProps) {
  const end = useMemo<JackEnd>(() => ({ module, direction, jack: jack.id }), [module, direction, jack.id]);
  const handlers = useMemo(() => jackHandlers(end), [end]), state = useJackState(end);
  return (
    <button type="button" className={`jack jack-${direction} signal-${jack.signal}${state ? ` jack-${state}` : ''}`} data-jack={jackKey(end)} data-help={`${direction}:${jack.id}`}
      aria-label={`${moduleName} ${jack.label}, ${direction === 'in' ? 'input' : 'output'}`} aria-description={jack.help} aria-pressed={state === 'held'} {...handlers}>
      <span>{jack.label}</span>
      <i />
      {direction === 'out' && <b className="lamp" />}
    </button>
  );
}
