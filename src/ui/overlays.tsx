import { useEffect } from 'react';
import { GRID_STEPS, gridData } from '../modules/trigger-grid.ts';
import { NOTE_MOST, noteData } from '../modules/note.ts';
import { setData } from '../patch/ops.ts';
import type { PatchModule } from '../patch/types.ts';
import { connectIfAllowed, connectMidi, useMidi } from './midi.ts';
import { store } from './store.ts';

// What can be touched on some modules' screens, laid over their drawings.

// The steps of a Trigger Grid. The arrow keys go from one to the next.
export function Grid({ module }: { module: PatchModule }) {
  const { rows } = gridData(module.data);
  const flip = (row: number, step: number) => store.edit(patch => {
    const now = gridData(patch.modules.find(entry => entry.id === module.id)?.data).rows;
    return setData(patch, module.id, { rows: now.map((steps, y) => (y === row ? steps.map((on, x) => (x === step ? !on : on)) : steps)) });
  });
  return (
    <div className="grid" role="group" aria-label="Trigger Grid steps" onKeyDown={event => {
      const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: GRID_STEPS, ArrowUp: -GRID_STEPS }[event.key];
      if (!by || event.altKey) return;
      event.preventDefault();
      const cells = [...event.currentTarget.children] as HTMLElement[], next = cells[cells.indexOf(document.activeElement as HTMLElement) + by];
      next?.focus();
    }}>
      {rows.flatMap((steps, row) => steps.map((on, step) => (
        <button type="button" key={`${row} ${step}`} tabIndex={row === 0 && step === 0 ? 0 : -1} aria-pressed={on} aria-label={`Row ${row + 1} step ${step + 1}`} onClick={() => flip(row, step)} />
      )))}
    </div>
  );
}

export function NoteBox({ module }: { module: PatchModule }) {
  const { text } = noteData(module.data);
  return <textarea className="note-box" aria-label="Note to self" placeholder="Write something here" maxLength={NOTE_MOST} value={text} spellCheck={false}
    onChange={event => { const words = event.target.value; store.edit(patch => setData(patch, module.id, { text: words }), `${module.id}.text`); }} />;
}

export function MidiBox() {
  const { state, names } = useMidi();
  useEffect(connectIfAllowed, []);
  return (
    <div className="midi-box">
      {state === 'on' ? <span>{names.length ? names.join(', ') : 'Plug in a MIDI keyboard.'}</span>
        : state === 'none' ? <span>This browser has no MIDI. Try Chrome or Edge.</span>
        : <>{state === 'refused' && <span>The browser said no.</span>}<button type="button" disabled={state === 'asking'} onClick={() => void connectMidi()}>Connect</button></>}
    </div>
  );
}
