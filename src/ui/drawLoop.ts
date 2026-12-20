import type { ModuleDef } from '../engine/types.ts';
import type { PatchModule } from '../patch/types.ts';
import { host } from './store.ts';

// Draws the screens of the modules that can be seen, each only when something it shows has changed: a
// knob, the numbers its sound sends, or the time for a drawing that drifts, which is while the rack
// runs. With nothing going on, nothing is done. With reduced motion asked for, the screens are still
// kept true, but twice a second and without anything that only drifts.

interface Drawn {
  def: ModuleDef; module: () => PatchModule; seen: boolean; lamps: HTMLElement[];
  // How far each lamp is lit, in steps, and the most its output has been since they were last set.
  lit: number[]; most: number[];
  w: number; h: number;
  // To be drawn again whatever it shows.
  stale: boolean;
  // Whether its drawing looked at the time.
  drifts: boolean;
  last?: PatchModule; view: Float32Array;
}
const screens = new Map<Element, Drawn>();
const calm = window.matchMedia('(prefers-reduced-motion: reduce)'), CALM_MS = 500;
const NOTHING = new Float32Array(0);

let frame = 0, waiting: ReturnType<typeof setTimeout> | undefined;
// Has whatever has changed drawn with the browser's next picture.
export function wake(): void { if (!frame && screens.size) frame = requestAnimationFrame(tick); }
const allStale = () => { for (const drawn of screens.values()) drawn.stale = true; wake(); };

const seeing = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) { const drawn = screens.get(target); if (drawn) { drawn.seen = isIntersecting; drawn.stale ||= isIntersecting; } }
  tell(); wake();
});
// Asking an element for its size on every frame would have the page laid out on every frame.
const sizing = new ResizeObserver(entries => {
  for (const { target } of entries) { const drawn = screens.get(target); if (drawn) measure(target, drawn); }
  wake();
});
function measure(canvas: Element, drawn: Drawn) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (w !== drawn.w || h !== drawn.h) { drawn.w = w; drawn.h = h; drawn.stale = true; }
}
function tell() { host.setVisible([...screens.values()].filter(drawn => drawn.seen).map(drawn => drawn.module().id)); }

const same = (a: Float32Array, b: Float32Array) => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let n = 0; n < a.length; n++) if (a[n] !== b[n]) return false;
  return true;
};

const failed = new Set<string>();
function draw(canvas: HTMLCanvasElement, drawn: Drawn, time: number) {
  const { def, w, h } = drawn, scale = window.devicePixelRatio || 1, c = w && h ? canvas.getContext('2d') : null, now = drawn.module();
  drawn.stale = false;
  drawn.last = now;
  drawn.view = host.viewOf(now.id);
  if (!c) return;
  const wide = Math.round(w * scale), tall = Math.round(h * scale);
  if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  c.save();
  let drifts = false;
  // A drawing that fails leaves its own screen blank, and the others go on.
  try { (def.face?.live?.draw ?? def.draw)(c, w, h, { get time() { drifts = true; return time; }, knobs: now.knobs, data: now.data ?? def.data, view: drawn.view }); } catch (error) {
    if (!failed.has(def.type)) console.error(`${def.name} could not be drawn:`, error);
    failed.add(def.type);
  }
  c.restore();
  drawn.drifts = drifts;
}

// Small as they are, lamps cost more to change than the screens do. So they have ten steps, and are set
// with every second news, from the most there has been: a short hit is never missed.
const STEPS = 10;
function light({ def, lamps, lit, most }: Drawn, levels: Float32Array, set: boolean) {
  for (let at = 0; at < lamps.length; at++) {
    const { signal } = def.outputs[at], full = signal === 'gate' || signal === 'move' ? 10 : 5;
    most[at] = Math.max(most[at] ?? 0, (levels[at] ?? 0) / full);
    if (!set) continue;
    // Square root, as eyes judge light: a quiet sound still shows.
    const now = Math.round(Math.sqrt(Math.min(1, most[at])) * STEPS);
    most[at] = 0;
    if (now !== (lit[at] ?? 0)) { lit[at] = now; lamps[at].style.setProperty('--lit', String(now / STEPS)); }
  }
}

// The drawings' clock, which stands still while the rack does.
let time = 0, before = 0, heard = false, turn = false;
function tick(ms: number) {
  frame = 0;
  const running = host.run !== 'stopped', drifting = heard && running && !calm.matches;
  if (drifting) time += Math.min(0.1, (ms - before) / 1000);
  if (heard) { before = ms; turn = !turn; }
  const lamps = turn || !running || calm.matches;
  heard = false;
  for (const [canvas, drawn] of screens) {
    if (!drawn.seen) continue;
    const now = drawn.module();
    if (drawn.stale || now !== drawn.last || (drifting && drawn.drifts) || !same(host.viewOf(now.id), drawn.view)) draw(canvas as HTMLCanvasElement, drawn, calm.matches ? 0 : time);
    light(drawn, host.levelsOf(now.id), lamps);
  }
}

// New numbers have come from the sound, about thirty times a second while it runs.
function news() {
  if (!calm.matches) { heard = true; wake(); return; }
  waiting ??= setTimeout(() => { waiting = undefined; wake(); }, CALM_MS);
}
host.onViews = news;
host.subscribe(wake);
calm.addEventListener('change', allStale);
// Letters are drawn in what there is until their font has come, and a window may move to a finer screen.
document.fonts?.addEventListener('loadingdone', allStale);
window.addEventListener('resize', allStale);

export function addScreen(canvas: HTMLCanvasElement, def: ModuleDef, module: () => PatchModule): () => void {
  const drawn: Drawn = { def, module, seen: true, lamps: [...canvas.closest('.mod')!.querySelectorAll<HTMLElement>('.lamp')], lit: [], most: [], w: 0, h: 0, stale: true, drifts: false, view: NOTHING };
  screens.set(canvas, drawn);
  seeing.observe(canvas);
  sizing.observe(canvas);
  measure(canvas, drawn);
  draw(canvas, drawn, calm.matches ? 0 : time);
  return () => {
    screens.delete(canvas);
    seeing.unobserve(canvas);
    sizing.unobserve(canvas);
    tell();
  };
}
