import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog.tsx';
import { HELP, showGuide, tourSteps, useGuide, type TourStep } from './guide.ts';
import { place } from './place.ts';
import { noteOffered } from './start.ts';
import { SamplesDialog, Tutorial } from './Tutorial.tsx';
import { store } from './store.ts';

function HelpDialog() {
  return (
    <Dialog title="Help" wide onClose={() => showGuide(null)}>
      <p className="help-lead">Sound is made by one module, shaped by others, and heard at the Output. The cables decide the order.</p>
      <div className="dialog-buttons help-buttons">
        <button type="button" className="main" autoFocus onClick={() => showGuide('tour')}>Take the tour</button>
        <button type="button" onClick={() => showGuide('samples')}>Sample patches</button>
      </div>
      <div className="help-parts">
        {HELP.map(part => (
          <section key={part.title}><h3>{part.title}</h3><dl>{part.lines.map(([what, how]) => <div key={what}><dt>{what}</dt><dd>{how}</dd></div>)}</dl></section>
        ))}
      </div>
    </Dialog>
  );
}

const PARTS: Record<string, string> = { play: '.top .play', add: '.add-button', cables: '.cables-seen .cable', help: '.help-button, .patch-menu > button' };
function targetOf(step: TourStep): Element | null {
  if (step.knob) return document.querySelector(`.mod[data-type="${step.module}"] [data-help="knob:${step.knob}"]`);
  return document.querySelector(step.module ? `.mod[data-type="${step.module}"]` : PARTS[step.part ?? ''] ?? ':not(*)');
}

// One thing at a time, pointed out on the rack itself, which stays in use.
function Tour() {
  const [steps] = useState(() => tourSteps(store.patch)), [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  const step = steps[at], last = at === steps.length - 1;
  const close = () => showGuide(null);
  useEffect(() => {
    noteOffered();
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) close(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); if (opener?.isConnected) opener.focus(); };
  }, []);
  useLayoutEffect(() => {
    const panel = step.module ? document.querySelector(`.mod[data-type="${step.module}"]`) : targetOf(step);
    panel?.scrollIntoView({ block: 'nearest', inline: 'center' });
    box.current!.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
    // Followed for as long as it is up: the rack scrolls, and modules can be moved meanwhile.
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const target = targetOf(step), around = step.module ? target?.closest('.mod') : target, card = box.current!, mark = ring.current!;
      mark.hidden = !target;
      if (!target || !around) { card.style.left = `${(window.innerWidth - card.offsetWidth) / 2}px`; card.style.top = `${(window.innerHeight - card.offsetHeight) / 2}px`; return; }
      const a = target.getBoundingClientRect();
      Object.assign(mark.style, { left: `${a.x - 6}px`, top: `${a.y - 6}px`, width: `${a.width + 12}px`, height: `${a.height + 12}px` });
      place(card, around, Boolean(step.module));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [step]);
  return (
    <>
      <div ref={ring} className="tour-ring" hidden />
      <div ref={box} className="tip tour" role="dialog" aria-label="Tour" aria-describedby="tour-text">
        <span className="tour-count">Step {at + 1} of {steps.length}</span>
        <strong>{step.title}</strong>
        <p id="tour-text" aria-live="polite">{step.text}</p>
        <div className="tour-buttons">
          {!last && <button type="button" className="skip" onClick={close}>Skip</button>}
          <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
          <button type="button" className="main" onClick={() => { if (last) close(); else setAt(at + 1); }}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </>
  );
}

export function Guide() {
  const open = useGuide();
  return open === 'help' ? <HelpDialog /> : open === 'tour' ? <Tour /> : open === 'samples' ? <SamplesDialog /> : open ? <Tutorial key={open.id} sample={open} /> : null;
}
