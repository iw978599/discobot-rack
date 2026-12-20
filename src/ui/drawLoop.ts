import type { ModuleDef } from '../engine/types.ts';
import type { PatchModule } from '../patch/types.ts';
import { host } from './store.ts';

// One loop draws the screen of every module that can be seen. With reduced motion asked for, the
// screens are still kept true, but twice a second and without anything that only drifts.

interface Drawn { def: ModuleDef; module: () => PatchModule; seen: boolean; lamps: HTMLElement[] }
const screens = new Map<HTMLCanvasElement, Drawn>();
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) { const drawn = screens.get(entry.target as HTMLCanvasElement); if (drawn) drawn.seen = entry.isIntersecting; }
  tell();
});
function tell() { host.setVisible([...screens.values()].filter(drawn => drawn.seen).map(drawn => drawn.module().id)); }

const failed = new Set<string>();
function draw(canvas: HTMLCanvasElement, { def, module, lamps }: Drawn, time: number) {
  const scale = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, c = canvas.getContext('2d');
  if (!c || !w || !h) return;
  const wide = Math.round(w * scale), tall = Math.round(h * scale);
  if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  const now = module(), levels = host.levelsOf(now.id);
  // Square root, as eyes judge light: a quiet sound still shows.
  lamps.forEach((lamp, at) => lamp.style.setProperty('--lit', Math.sqrt(Math.min(1, (levels[at] ?? 0) / (def.outputs[at].signal === 'gate' || def.outputs[at].signal === 'move' ? 10 : 5))).toFixed(2)));
  c.save();
  // A drawing that fails leaves its own screen blank, and the others go on.
  try { (def.face?.live?.draw ?? def.draw)(c, w, h, { time, knobs: now.knobs, data: now.data ?? def.data, view: host.viewOf(now.id) }); } catch (error) {
    if (!failed.has(def.type)) console.error(`${def.name} could not be drawn:`, error);
    failed.add(def.type);
  }
  c.restore();
}

let frame = 0, last = 0;
function tick(ms: number) {
  frame = requestAnimationFrame(tick);
  if (calm.matches && ms - last < 500) return;
  last = ms;
  for (const [canvas, drawn] of screens) if (drawn.seen) draw(canvas, drawn, calm.matches ? 0 : ms / 1000);
}

export function addScreen(canvas: HTMLCanvasElement, def: ModuleDef, module: () => PatchModule): () => void {
  const drawn: Drawn = { def, module, seen: true, lamps: [...canvas.closest('.mod')!.querySelectorAll<HTMLElement>('.lamp')] };
  screens.set(canvas, drawn);
  observer.observe(canvas);
  draw(canvas, drawn, 0);
  if (!frame) frame = requestAnimationFrame(tick);
  return () => {
    screens.delete(canvas);
    observer.unobserve(canvas);
    tell();
    if (!screens.size) { cancelAnimationFrame(frame); frame = 0; }
  };
}
