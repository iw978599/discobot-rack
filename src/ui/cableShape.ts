import type { JackRef } from '../patch/types.ts';

export interface Point { x: number; y: number }
export interface JackEnd { module: string; direction: 'in' | 'out'; jack: string }

// A cable hangs: further for a longer one.
export function cablePath(a: Point, b: Point): string {
  const low = Math.max(a.y, b.y) + 38 + Math.abs(b.x - a.x) * 0.085;
  return `M${a.x} ${a.y}C${a.x} ${low} ${b.x} ${low} ${b.x} ${b.y}`;
}

// One output and one input, in either order.
export const canConnect = (a: JackEnd, b: JackEnd): boolean => a.direction !== b.direction;

export function endsOf(a: JackEnd, b: JackEnd): { from: JackRef; to: JackRef } | null {
  if (!canConnect(a, b)) return null;
  const [out, into] = a.direction === 'out' ? [a, b] : [b, a];
  return { from: { module: out.module, jack: out.jack }, to: { module: into.module, jack: into.jack } };
}

// What a jack's element is marked with, and back.
export const jackKey = (end: JackEnd): string => JSON.stringify([end.module, end.direction, end.jack]);
export function jackEnd(key: string | undefined): JackEnd | null {
  try {
    const [module, direction, jack] = JSON.parse(key ?? '') as string[];
    return direction === 'in' || direction === 'out' ? { module, direction, jack } : null;
  } catch { return null; }
}
