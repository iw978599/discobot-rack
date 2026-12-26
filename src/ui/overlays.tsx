import { useEffect, useMemo, type ReactNode } from 'react';
import { GRID_STEPS, gridData } from '../modules/trigger-grid.ts';
import { FORMULAS, formulaData } from '../modules/formula.ts';
import { SINGER_MOST, saidOf, singerData } from '../modules/singer.ts';
import { readDictionary } from '../modules/singer/words.ts';
import wordList from './words.txt?url';
import { FORMULA_MOST, readFormula } from '../modules/formula-language.ts';
import { NOTE_MOST, noteData } from '../modules/note.ts';
import { setData } from '../patch/ops.ts';
import type { PatchModule } from '../patch/types.ts';
import { connectIfAllowed, connectMidi, sendMidiTo, useMidi } from './midi.ts';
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

// A formula, what is wrong with it while something is, and some to start from.
export function FormulaBox({ module }: { module: PatchModule }) {
  const { text } = formulaData(module.data), read = useMemo(() => readFormula(text), [text]), said = `${module.id}-said`;
  const write = (words: string, run?: string) => store.edit(patch => setData(patch, module.id, { text: words }), run);
  return (
    <div className="formula-box">
      <textarea aria-label="Formula" aria-describedby={said} aria-invalid={!read.ok} maxLength={FORMULA_MOST} value={text} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off"
        onChange={event => write(event.target.value, `${module.id}.text`)} />
      <div>
        <select aria-label="Formulas to start from" value={FORMULAS.findIndex(one => one.text === text)} onChange={event => { const one = FORMULAS[Number(event.target.value)]; if (one) write(one.text); }}>
          <option value={-1} disabled>Your own</option>
          {FORMULAS.map((one, index) => <option key={one.name} value={index}>{one.name}</option>)}
        </select>
        <span id={said} role="status">{read.ok ? '' : `Line ${read.line}: ${read.error}`}</span>
      </div>
    </div>
  );
}

// The words a Singer sings. How they are said is looked up here, since the audio thread has no dictionary; until it has been
// fetched, or without it, they are sounded out as they are spelled.
let dictionary = new Map<string, string>(), asked: Promise<void> | null = null;
const lookUp = () => (asked ??= fetch(wordList).then(answer => { if (!answer.ok) throw new Error('no dictionary'); return answer.text(); }).then(words => { dictionary = readDictionary(words); }).catch(() => { asked = null; }));
export function SingerBox({ module }: { module: PatchModule }) {
  const write = (text: string) => store.edit(patch => setData(patch, module.id, { text, said: saidOf(text, dictionary) }), `${module.id}.text`);
  const change = (text: string) => {
    write(text); if (dictionary.size) return;
    void lookUp().then(() => { const now = store.patch.modules.find(one => one.id === module.id); if (dictionary.size && now && singerData(now.data).text === text) write(text); });
  };
  return <textarea className="singer-box" aria-label="Words to sing" placeholder="Write something to sing" maxLength={SINGER_MOST} value={singerData(module.data).text} spellCheck={false} onFocus={() => void lookUp()} onChange={event => change(event.target.value)} />;
}

export function MidiBox() {
  const { names } = useMidi();
  return <Midi><span>{names.length ? names.join(', ') : 'Plug in a MIDI keyboard.'}</span></Midi>;
}

export function MidiOutBox() {
  const { places, chosen } = useMidi();
  return <Midi>{places.length
    ? <select aria-label="Send MIDI to" value={chosen} onChange={event => sendMidiTo(event.target.value)}><option value="">Nowhere</option>{places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}</select>
    : <span>There is nothing to send to. Plug in a synth, or start a virtual MIDI cable.</span>}</Midi>;
}

// What it shows once MIDI is on, and until then the way to turn it on.
function Midi({ children }: { children: ReactNode }) {
  const { state } = useMidi();
  useEffect(connectIfAllowed, []);
  return (
    <div className="midi-box">
      {state === 'on' ? children
        : state === 'none' ? <span>This browser has no MIDI. Try Chrome or Edge.</span>
        : <>{state === 'refused' && <span>The browser said no.</span>}<button type="button" disabled={state === 'asking'} onClick={() => void connectMidi()}>Connect</button></>}
    </div>
  );
}
