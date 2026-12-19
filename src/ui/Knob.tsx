import { memo, useState } from 'react';
import type { KnobDef } from '../engine/types.ts';
import { positionOf, positionStep, readKnob, showKnob, valueAt } from './knobText.ts';
import { useKnobInteraction } from './useKnobInteraction.ts';

interface KnobProps { def: KnobDef; module: string; value: number; onChange: (value: number) => void }

// The travel is three quarters of a turn round a circle 19 across.
const ARC = 2 * Math.PI * 19 * 0.75;

export const Knob = memo(function Knob({ def, module, value, onChange }: KnobProps) {
  // Where the hand left it, which is finer than the value says.
  const [held, setHeld] = useState(() => positionOf(def, value));
  const [typed, setTyped] = useState<string | null>(null);
  const position = valueAt(def, held) === value ? held : positionOf(def, value);
  const { normalize: _normalize, ...interaction } = useKnobInteraction(position, 0, 1, positionStep(def), (next) => {
    setHeld(next);
    onChange(valueAt(def, next));
  }, false, undefined, positionOf(def, def.default), def.options ? 90 : 150);
  const shown = showKnob(def, value), name = `${module} ${def.label}`;
  // From the middle for a knob that goes both ways, else from the left.
  const middle = def.min < 0 && !def.options ? positionOf(def, 0) : 0, from = Math.min(middle, position), long = Math.abs(position - middle);
  const enter = () => {
    if (typed === null) return;
    const next = readKnob(def, typed);
    setTyped(null);
    if (next !== null) onChange(next);
  };
  return (
    <div className="knob" data-help={`knob:${def.id}`}>
      <div className="knob-turn" {...interaction} role="slider" tabIndex={0} aria-label={name} aria-description={def.help} aria-orientation="vertical"
        aria-valuemin={def.min} aria-valuemax={def.max} aria-valuenow={value} aria-valuetext={shown}>
        <svg viewBox="0 0 44 44" aria-hidden="true">
          <circle className="knob-track" cx="22" cy="22" r="19" strokeDasharray={`${ARC} 200`} />
          <circle className="knob-value" cx="22" cy="22" r="19" strokeDasharray={`0 ${from * ARC} ${long * ARC} 200`} />
          <circle className="knob-cap" cx="22" cy="22" r="14" />
          <line x1="22" y1="20" x2="22" y2="11" transform={`rotate(${position * 270 - 135} 22 22)`} />
        </svg>
      </div>
      <span className="knob-label">{def.label}</span>
      <input className="knob-text" aria-label={`${name} value`} value={typed ?? shown} spellCheck={false}
        onFocus={event => { setTyped(shown); event.currentTarget.select(); }}
        onChange={event => setTyped(event.target.value)} onBlur={enter}
        onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') { setTyped(null); const box = event.currentTarget; requestAnimationFrame(() => box.blur()); }
        }} />
    </div>
  );
});
