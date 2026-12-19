import type { KnobDef } from '../engine/types.ts';

// A knob's value as a place on its travel (0 to 1), and as words. Pitches and times have more of
// the travel at their low end, as ears do.

const tidy = (value: number, places: number) => Number(value.toFixed(places));
const onStep = (def: KnobDef, value: number) => Math.max(def.min, Math.min(def.max, tidy(Math.round((value - def.min) / def.step) * def.step + def.min, 6)));

export function valueAt(def: KnobDef, position: number): number {
  if (position <= 0) return def.min;
  if (position >= 1) return def.max;
  if (def.curve !== 'exp') return onStep(def, def.min + position * (def.max - def.min));
  return onStep(def, Number((def.min * (def.max / def.min) ** position).toPrecision(3)));
}
export const positionOf = (def: KnobDef, value: number) =>
  (def.curve === 'exp' ? Math.log(value / def.min) / Math.log(def.max / def.min) : (value - def.min) / (def.max - def.min));
// The smallest move of the knob.
export const positionStep = (def: KnobDef) => (def.curve === 'exp' ? 0.002 : def.step / (def.max - def.min));

const isShare = (def: KnobDef) => !def.unit && !def.options && def.step < 1 && def.max === 1 && (def.min === 0 || def.min === -1);
const signed = (value: number, text: string) => (value > 0 ? `+${text}` : text);

export function showKnob(def: KnobDef, value: number): string {
  if (def.options) return def.options[Math.round(value)] ?? '';
  if (isShare(def)) { const share = tidy(value * 100, 0); return def.min < 0 ? signed(share, String(share)) : String(share); }
  if (def.unit === 'Hz') return value >= 1000 ? `${Number((value / 1000).toPrecision(3))} kHz` : `${tidy(value, value < 10 ? 2 : value < 100 ? 1 : 0)} Hz`;
  if (def.unit === 'ms') return value >= 1000 ? `${Number((value / 1000).toPrecision(3))} s` : `${tidy(value, 0)} ms`;
  if (def.unit === '%') return `${tidy(value, 0)}%`;
  const text = String(tidy(value, def.step >= 1 ? 0 : 2));
  return `${def.min < 0 ? signed(value, text) : text}${def.unit ? ` ${def.unit}` : ''}`;
}

// What someone typed, or null if it is not a value.
export function readKnob(def: KnobDef, typed: string): number | null {
  const text = typed.trim().toLowerCase();
  if (def.options) {
    const at = def.options.findIndex(option => option.toLowerCase() === text);
    return at < 0 ? null : at;
  }
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/.exec(text);
  if (!match) return null;
  let value = Number(match[1]);
  if (isShare(def)) value /= 100;
  else if (def.unit === 'Hz' && match[2].startsWith('k')) value *= 1000;
  else if (def.unit === 'ms' && match[2].startsWith('s')) value *= 1000;
  return onStep(def, value);
}
