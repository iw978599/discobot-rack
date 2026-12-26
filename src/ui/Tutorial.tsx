import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bind, emptyFor, perform, progress, samplePatch, type Action, type Sample } from '../patch/build.ts';
import { SAMPLES } from '../patch/samples.ts';
import type { Patch } from '../patch/types.ts';
import { Dialog } from './Dialog.tsx';
import { jackKey, type JackEnd } from './cableShape.ts';
import { showGuide, showTutorial } from './guide.ts';
import { place } from './place.ts';
import { host, store, usePatchStore } from './store.ts';
import { usePatching } from './usePatching.ts';

// The sample patches, to be opened as they are or built up a step at a time.
export function SamplesDialog() {
  return (
    <Dialog title="Sample patches" wide onClose={() => showGuide(null)}>
      <p>Open one to play with it as it is, or build it yourself one step at a time and hear why each part is there. Undo brings back the rack you have now.</p>
      <ul className="samples">
        {SAMPLES.map(sample => (
          <li key={sample.id} aria-label={sample.name}>
            <div><strong>{sample.name}</strong><p>{sample.about}</p></div>
            <button type="button" onClick={() => { store.replace(samplePatch(sample)); showGuide(null); }}>Open</button>
            <button type="button" className="main" onClick={() => {
              store.replace(emptyFor(sample));
              showTutorial(sample);
              // So that each step is heard as it is made.
              if (!store.guest && host.run !== 'playing') void host.start('playing');
            }}>Build it</button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

const panelOf = (id: string | undefined) => (id === undefined ? null : document.querySelector(`.mod[data-id="${CSS.escape(id)}"]`));
const jackOf = (end: JackEnd) => [...document.querySelectorAll<HTMLElement>('[data-jack]')].find(jack => jack.dataset.jack === jackKey(end)) ?? null;

// Where on the rack the next thing to do is done.
function targetOf(action: Action | undefined, names: Map<string, string>, held: JackEnd | null): Element | null {
  if (!action) return null;
  if (action.kind === 'add') return document.querySelector(`.add-item[data-type="${action.type}"]`) ?? document.querySelector('.add-button');
  if (action.kind === 'turn') return panelOf(names.get(action.name))?.querySelector(`[data-help="knob:${action.knob}"]`) ?? null;
  if (action.kind === 'notes' || action.kind === 'write') return panelOf(names.get(action.name))?.querySelector('.screen') ?? null;
  const from: JackEnd = { module: names.get(action.from[0]) ?? '', direction: 'out', jack: action.from[1] }, to: JackEnd = { module: names.get(action.to[0]) ?? '', direction: 'in', jack: action.to[1] };
  // With the cable in hand by its first end, the other end is what is wanted.
  return jackOf(held && jackKey(held) === jackKey(from) ? to : from);
}

// Builds a sample a step at a time. What is done by hand is noticed; the rest can be done for the player.
export function Tutorial({ sample }: { sample: Sample }) {
  const { patch } = usePatchStore(), { held } = usePatching(), [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  // The rack as it was when each step was come to, to go back to.
  const before = useRef<Patch[]>([patch]);
  const step = sample.steps[at], parts = progress(patch, sample, at), left = parts.filter(part => !part.done), last = at === sample.steps.length - 1;
  const latest = useRef<() => Element | null>(() => null);
  latest.current = () => targetOf(left[0]?.action, bind(patch, sample, at), held);

  useEffect(() => { box.current!.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true }); }, [at]);
  const nextThing = JSON.stringify(left[0]?.action ?? null);
  useEffect(() => { latest.current()?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [nextThing]);
  useLayoutEffect(() => {
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const target = latest.current(), card = box.current!, mark = ring.current!;
      mark.hidden = !target;
      if (!target) {
        // Nothing to point at: out of the way, at the bottom.
        card.style.left = `${Math.max(8, (window.innerWidth - card.offsetWidth) / 2)}px`;
        card.style.top = `${Math.max(8, window.innerHeight - card.offsetHeight - 16)}px`;
        return;
      }
      const a = target.getBoundingClientRect();
      Object.assign(mark.style, { left: `${a.x - 4}px`, top: `${a.y - 4}px`, width: `${a.width + 8}px`, height: `${a.height + 8}px` });
      place(card, target.closest('.mod, .add-item') ?? target, true);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, []);

  const go = (to: number) => {
    if (to < at) store.edit(() => before.current[to]);
    else before.current[to] = store.patch;
    setAt(to);
  };
  return (
    <>
      <div ref={ring} className="tour-ring tutorial-ring" hidden />
      <div ref={box} className="tip tour tutorial" role="dialog" aria-label={`Build ${sample.name}`}>
        <span className="tour-count">{sample.name}: step {at + 1} of {sample.steps.length}</span>
        <strong>{step.title}</strong>
        <p aria-live="polite">{step.why}</p>
        <ul>{parts.map(part => <li key={part.words} className={part.done ? 'done' : ''}><span className="sr-only">{part.done ? 'Done: ' : 'To do: '}</span>{part.words}</li>)}</ul>
        {!left.length && <p className="tutorial-done">{last ? 'That is the whole patch. It is yours now: change anything.' : 'Done. Have a listen, then go on.'}</p>}
        <div className="tour-buttons">
          <button type="button" className="skip" onClick={() => showGuide(null)}>Leave</button>
          <button type="button" disabled={at === 0} onClick={() => go(at - 1)}>Back</button>
          {left.length ? <button type="button" className="main" onClick={() => store.edit(now => perform(now, sample, at))}>Do it for me</button>
            : <button type="button" className="main" onClick={() => { if (last) showGuide(null); else go(at + 1); }}>{last ? 'Finish' : 'Next'}</button>}
        </div>
      </div>
    </>
  );
}
