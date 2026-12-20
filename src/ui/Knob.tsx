import { memo, useState } from 'react';
import type { KnobDef, KnobPlace } from '../engine/types.ts';
import { positionOf, positionStep, readKnob, showKnob, valueAt } from './knobText.ts';
import { useKnobInteraction } from './useKnobInteraction.ts';

interface KnobProps { def: KnobDef; module: string; value: number; onChange: (value: number) => void; place?: KnobPlace }

// On a module with a face, a knob has its scale printed round it, and may be a slider.
const SCALE = 11, SLIDE = 40;
const placed = (place: KnobPlace) => ('r' in place
  ? { left: place.x - place.r - SCALE, top: place.y - place.r - SCALE, width: 2 * (place.r + SCALE) }
  : { left: place.x - SLIDE / 2, top: place.top - 18, width: SLIDE });

function Dial({ r, position }: { r: number; position: number }) {
  const middle = r + SCALE, size = 2 * middle;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {Array.from({ length: 11 }, (_, n) => <line key={n} className="knob-mark" x1={middle} x2={middle} y1={SCALE - 4} y2={n % 5 ? SCALE - 7 : SCALE - 10} transform={`rotate(${n * 30 - 150} ${middle} ${middle})`} />)}
      <circle className="knob-rim" cx={middle} cy={middle} r={r} /><circle className="knob-cap" cx={middle} cy={middle} r={r * 0.74} />
      <line className="knob-hand" x1={middle} x2={middle} y1={middle - r * 0.28} y2={middle - r * 0.94} strokeWidth={r > 24 ? 3.5 : 2.5} transform={`rotate(${position * 300 - 150} ${middle} ${middle})`} />
    </svg>
  );
}
function Slide({ travel, position }: { travel: number; position: number }) {
  const y = 9 + (1 - position) * travel;
  return (
    <svg width={SLIDE} height={travel + 18} viewBox={`0 0 ${SLIDE} ${travel + 18}`} aria-hidden="true">
      <rect x={SLIDE / 2 - 3} y="5" width="6" height={travel + 8} rx="3" fill="#191512" />
      {Array.from({ length: 7 }, (_, n) => <line key={n} className="knob-mark" x1={SLIDE / 2 + 8} x2={SLIDE / 2 + 14} y1={9 + n * travel / 6} y2={9 + n * travel / 6} />)}
      <rect className="knob-rim" x={SLIDE / 2 - 13} y={y - 9} width="26" height="18" rx="3" /><rect className="knob-tip" x={SLIDE / 2 - 13} y={y - 1.5} width="26" height="3" />
    </svg>
  );
}

export const Knob = memo(function Knob({ def, module, value, onChange, place }: KnobProps) {
  // Where the hand left it, which is finer than the value says.
  const [held, setHeld] = useState(() => positionOf(def, value));
  const [typed, setTyped] = useState<string | null>(null);
  const position = valueAt(def, held) === value ? held : positionOf(def, value);
  const { normalize: _normalize, ...interaction } = useKnobInteraction(position, 0, 1, positionStep(def), (next) => {
    setHeld(next);
    onChange(valueAt(def, next));
  }, false, undefined, positionOf(def, def.default), def.options ? 90 : 150);
  const shown = showKnob(def, value), name = `${module} ${def.label}`;
  const enter = () => {
    if (typed === null) return;
    const next = readKnob(def, typed);
    setTyped(null);
    if (next !== null) onChange(next);
  };
  return (
    <div className={place ? `knob knob-face${'r' in place ? '' : ' knob-slide'}` : 'knob'} style={place && placed(place)} data-help={`knob:${def.id}`}>
      <div className="knob-turn" {...interaction} role="slider" tabIndex={0} aria-label={name} aria-description={def.help} aria-orientation="vertical"
        aria-valuemin={def.min} aria-valuemax={def.max} aria-valuenow={value} aria-valuetext={shown}>
        {!place ? <svg viewBox="0 0 44 44" aria-hidden="true">
          <circle className="knob-rim" cx="22" cy="22" r="20" />
          <circle className="knob-cap" cx="22" cy="22" r="16" />
          <g transform={`rotate(${position * 300 - 150} 22 22)`}><line x1="22" y1="22" x2="22" y2="9" /><circle className="knob-tip" cx="22" cy="10.5" r="2.5" /></g>
        </svg> : 'r' in place ? <Dial r={place.r} position={position} /> : <Slide travel={place.travel} position={position} />}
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
