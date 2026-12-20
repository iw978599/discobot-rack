import { tidy } from '../patch/tidy.ts';
import { store } from './store.ts';

// Told to the window when modules that were gliding are in their places.
export const SETTLED = 'rack-settled';
// As wide as the samples are, so that a rack tidied on a large screen still fits a smaller one.
const WIDEST = 1255, GLIDE_MS = 450;

// Puts the rack in order. Each module glides to its place, so that it can be seen where things went.
export function tidyUp(): void {
  const scroller = document.querySelector<HTMLElement>('.rack-scroll');
  if (!scroller) return;
  const panels = () => [...scroller.querySelectorAll<HTMLElement>('.mod')], rack = () => scroller.querySelector('.rack')!.getBoundingClientRect();
  // Measured from the rack, which may itself move as it gets wider or narrower.
  const whereabouts = () => { const home = rack(); return new Map(panels().map(panel => { const box = panel.getBoundingClientRect(); return [panel.dataset.id!, { x: box.x - home.x, y: box.y - home.y }]; })); };
  const before = whereabouts(), was = store.patch;
  store.edit(patch => tidy(patch, Math.min(WIDEST, scroller.clientWidth - 80)));
  if (store.patch === was) { store.say(was.modules.length ? 'This rack is tidy already.' : 'There is nothing to tidy yet.'); return; }
  store.say('Tidied. Undo puts everything back where it was.');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  requestAnimationFrame(() => {
    const after = whereabouts(), gliding: Animation[] = [], cables = scroller.querySelector('.cables-seen');
    for (const panel of panels()) {
      const from = before.get(panel.dataset.id!), to = after.get(panel.dataset.id!);
      if (from && to && (from.x !== to.x || from.y !== to.y)) gliding.push(panel.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: 'ease-in-out' }));
    }
    // Where the jacks are is only known once the modules have stopped, so the cables wait, and are then drawn again.
    const hidden = cables?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: GLIDE_MS, fill: 'forwards' });
    void Promise.allSettled(gliding.map(glide => glide.finished)).then(() => {
      window.dispatchEvent(new Event(SETTLED));
      hidden?.cancel();
      cables?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    });
  });
}
