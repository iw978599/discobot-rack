export interface Point { x: number; y: number }

// A cable hangs: further for a longer one.
export function cablePath(a: Point, b: Point): string {
  const low = Math.max(a.y, b.y) + 38 + Math.abs(b.x - a.x) * 0.085;
  return `M${a.x} ${a.y}C${a.x} ${low} ${b.x} ${low} ${b.x} ${b.y}`;
}
