import { useEffect, useRef, type PointerEvent } from 'react';
import type { ModuleDef } from '../engine/types.ts';
import { STEP_MAX, STEP_MIN, sequencerData, type SequencerStep } from '../modules/sequencer.ts';
import { noteName } from '../modules/describe.ts';
import { keyAt } from '../modules/keyboard.ts';
import { setData } from '../patch/ops.ts';
import type { PatchModule } from '../patch/types.ts';
import { addScreen, wake } from './drawLoop.ts';
import { FormulaBox, Grid, MidiBox, MidiOutBox, NoteBox, SingerBox } from './overlays.tsx';
import { lift, press, useHeldCount } from './playing.ts';
import { store } from './store.ts';

export function Screen({ def, module }: { def: ModuleDef; module: PatchModule }) {
  const canvas = useRef<HTMLCanvasElement>(null), latest = useRef(module);
  latest.current = module;
  useEffect(() => (canvas.current ? addScreen(canvas.current, def, () => latest.current) : undefined), [def]);
  useEffect(wake, [module]);
  const live = def.face?.live, glass = def.face?.window;
  if (live) return <canvas ref={canvas} className="face-live" aria-hidden="true" style={{ left: live.x, top: live.y, width: live.w, height: live.h }} />;
  return (
    <div className={glass ? 'screen face-window' : 'screen'} style={glass && { left: glass.x, top: glass.y, width: glass.w, height: glass.h, borderRadius: glass.shape }}>
      <canvas ref={canvas} aria-hidden="true" hidden={def.type === 'note' || def.type === 'formula'} />
      {def.type === 'sequencer' && <Steps module={module} />}
      {def.type === 'keyboard' && <Keys id={module.id} />}
      {def.type === 'trigger-grid' && <Grid module={module} />}
      {def.type === 'midi-in' && <MidiBox />}
      {def.type === 'midi-out' && <MidiOutBox />}
      {def.type === 'note' && <NoteBox module={module} />}
      {def.type === 'formula' && <FormulaBox module={module} />}
      {def.type === 'singer' && <SingerBox module={module} />}
    </div>
  );
}

// A keyboard's keys, laid over their drawing. They are played by pointer here; the computer keyboard
// is the way to play them without one.
function Keys({ id }: { id: string }) {
  const held = useHeldCount();
  const play = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    press(event.pointerId, id, keyAt((event.clientX - box.x) / box.width, (event.clientY - box.y) / box.height));
  };
  return (
    <div className="keys" data-held={held}
      onPointerDown={event => { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); play(event); }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) play(event); }}
      onPointerUp={event => lift(event.pointerId)} onPointerCancel={event => lift(event.pointerId)} onLostPointerCapture={event => lift(event.pointerId)} />
  );
}

// The sequencer's steps, laid over its drawing: dragged up and down, clicked on and off.
function Steps({ module }: { module: PatchModule }) {
  const { steps } = sequencerData(module.data), drag = useRef<{ y: number; volts: number; moved: boolean } | null>(null);
  const set = (index: number, change: Partial<SequencerStep>, run?: string) => store.edit(patch => {
    const now = sequencerData(patch.modules.find(entry => entry.id === module.id)?.data).steps;
    return setData(patch, module.id, { steps: now.map((step, at) => (at === index ? { ...step, ...change } : step)) });
  }, run);
  return (
    <div className="steps">
      {steps.map((step, index) => {
        const run = `${module.id}.step${index}`, semitones = (by: number) => set(index, { volts: step.volts + by / 12 }, run);
        return (
          <div key={index} className="step" role="slider" tabIndex={0} aria-label={`Sequencer step ${index + 1}`} aria-orientation="vertical"
            aria-valuemin={STEP_MIN * 12} aria-valuemax={STEP_MAX * 12} aria-valuenow={Math.round(step.volts * 12)} aria-valuetext={`${noteName(step.volts)}${step.on ? '' : ', off'}`}
            onPointerDown={event => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { y: event.clientY, volts: step.volts, moved: false };
            }}
            onPointerMove={event => {
              const start = drag.current;
              if (!start || (!start.moved && Math.abs(event.clientY - start.y) < 4)) return;
              start.moved = true;
              set(index, { volts: start.volts + (start.y - event.clientY) / event.currentTarget.clientHeight * (STEP_MAX - STEP_MIN) }, run);
            }}
            onPointerUp={() => { if (drag.current && !drag.current.moved) set(index, { on: !step.on }); drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onKeyDown={event => {
              if (event.altKey || event.ctrlKey || event.metaKey) return;
              const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 12, PageDown: -12 }[event.key];
              if (by) { event.preventDefault(); semitones(by); }
              if (event.key === 'Enter') { event.preventDefault(); set(index, { on: !step.on }); }
            }}>
            <span>{noteName(step.volts)}</span>
          </div>
        );
      })}
    </div>
  );
}
