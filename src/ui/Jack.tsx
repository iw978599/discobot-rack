import type { JackDef } from '../engine/types.ts';

export interface JackProps { module: string; moduleName: string; jack: Pick<JackDef, 'id' | 'label' | 'signal'>; direction: 'in' | 'out' }

export function Jack({ module, moduleName, jack, direction }: JackProps) {
  return (
    <button type="button" className={`jack jack-${direction} signal-${jack.signal}`} data-jack={`${module}:${direction}:${jack.id}`} data-help={`${direction}:${jack.id}`}
      aria-label={`${moduleName} ${jack.label}, ${direction === 'in' ? 'input' : 'output'}`}>
      <span>{jack.label}</span>
      <i />
    </button>
  );
}
