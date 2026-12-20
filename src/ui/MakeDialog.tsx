import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { jackKeyOf, knobKey } from '../patch/made.ts';
import { FRONT_JACKS, FRONT_KNOBS, jacksFor, pack, suggestFace, type Face } from '../patch/making.ts';
import { defOf } from '../patch/ops.ts';
import { Picture } from './AddModule.tsx';
import { Dialog } from './Dialog.tsx';
import { Jack } from './Jack.tsx';
import { Knob } from './Knob.tsx';
import { make } from './making.ts';
import { usePatchStore } from './store.ts';

const without = (list: string[], key: string) => (list.includes(key) ? list.filter(other => other !== key) : [...list, key]);
const Tick = ({ on, full, label, onPick }: { on: boolean; full: boolean; label: ReactNode; onPick: () => void }) =>
  <label className={on ? 'on' : ''}><input type="checkbox" checked={on} disabled={!on && full} onChange={onPick} />{label}</label>;

// What is on the front of the module being made, with the panel drawn as it will be.
export function MakeDialog({ ids, face: before, onClose }: { ids: string[]; face?: Face; onClose: () => void }) {
  const { patch } = usePatchStore(), modules = patch.modules.filter(module => ids.includes(module.id)), jacks = useMemo(() => jacksFor(patch, ids), [patch, ids]);
  const start = useMemo(() => before ?? suggestFace(patch, ids), []);
  const [name, setName] = useState(before?.name ?? ''), [screen, setScreen] = useState(start.screen), [knobs, setKnobs] = useState(() => start.knobs.map(knobKey));
  // One made again keeps the jacks it had, and gets one for every cable that crosses its edge now.
  const [ins, setIns] = useState(() => jacks.inputs.filter(jack => jack.crossed || start.inputs.some(refs => jackKeyOf(refs[0]) === jackKeyOf(jack.refs[0]))).map(jack => jackKeyOf(jack.refs[0])).slice(0, FRONT_JACKS));
  const [outs, setOuts] = useState(() => jacks.outputs.filter(jack => jack.crossed || start.outputs.some(ref => jackKeyOf(ref) === jackKeyOf(jack.ref))).map(jack => jackKeyOf(jack.ref)).slice(0, FRONT_JACKS));
  const face: Face = {
    name, screen,
    knobs: modules.flatMap(module => (defOf(module)?.knobs ?? []).map(knob => ({ module: module.id, knob: knob.id }))).filter(ref => knobs.includes(knobKey(ref))),
    inputs: jacks.inputs.map(jack => jack.refs).filter(refs => ins.includes(jackKeyOf(refs[0]))), outputs: jacks.outputs.map(jack => jack.ref).filter(ref => outs.includes(jackKeyOf(ref))),
  };
  const made = pack(patch, ids, face), module = made.patch.modules.find(entry => entry.id === made.id), def = defOf(module);
  const some = face.inputs.length + face.outputs.length > 0;
  return (
    <Dialog title="Make a module" wide onClose={onClose}>
      <form className="make" onSubmit={event => { event.preventDefault(); if (some) make(face); }}>
        <div>
          <label>Name<input autoFocus maxLength={24} placeholder="My module" value={name} onChange={event => setName(event.target.value)} /></label>
          <p>Tick what is to be on the front. The rest stays inside, set as it is now.</p>
          {modules.map(entry => {
            const inside = defOf(entry)!, mine = jacks.inputs.filter(jack => jack.refs[0].module === entry.id), given = jacks.outputs.filter(jack => jack.ref.module === entry.id);
            return (
              <fieldset key={entry.id}>
                <legend>{inside.name}</legend>
                <div className="ticks">{inside.knobs.map(knob => { const key = knobKey({ module: entry.id, knob: knob.id }); return <Tick key={key} label={knob.label} on={knobs.includes(key)} full={knobs.length >= FRONT_KNOBS} onPick={() => setKnobs(without(knobs, key))} />; })}</div>
                <div className="ticks">
                  {mine.map(jack => { const key = jackKeyOf(jack.refs[0]); return <Tick key={`in ${key}`} label={<>{inside.inputs.find(one => one.id === jack.refs[0].jack)!.label}<small>in{jack.crossed ? ', plugged in' : ''}</small></>} on={ins.includes(key)} full={ins.length >= FRONT_JACKS} onPick={() => setIns(without(ins, key))} />; })}
                  {given.map(jack => { const key = jackKeyOf(jack.ref); return <Tick key={`out ${key}`} label={<>{inside.outputs.find(one => one.id === jack.ref.jack)!.label}<small>out{jack.crossed ? ', plugged in' : ''}</small></>} on={outs.includes(key)} full={outs.length >= FRONT_JACKS} onPick={() => setOuts(without(outs, key))} />; })}
                </div>
              </fieldset>
            );
          })}
          <fieldset><legend>Screen</legend><div className="ticks">{modules.map(entry => <label key={entry.id} className={screen === entry.id ? 'on' : ''}><input type="radio" name="screen" checked={screen === entry.id} onChange={() => setScreen(entry.id)} />{defOf(entry)!.name}</label>)}</div></fieldset>
        </div>
        <div className="make-seen">
          {module && def && <div className="make-panel" {...{ inert: '' }}>
            <section className="mod" data-type="made" aria-label="How it will look" style={{ '--w': def.width } as CSSProperties}>
              <header><span className="mod-grab"><span className="mod-name">{def.name}</span><span className="mod-job">Yours</span></span></header>
              <div className="screen"><Picture def={def} knobs={module.knobs} size={[def.width - 24, 128]} /></div>
              <div className="knobs">{def.knobs.map(knob => <Knob key={knob.id} def={knob} module="" value={module.knobs[knob.id]} onChange={() => {}} />)}</div>
              <div className="jacks">
                {def.inputs.map(jack => <Jack key={`in ${jack.id}`} module="being made" moduleName="" jack={jack} direction="in" />)}
                {def.outputs.map(jack => <Jack key={`out ${jack.id}`} module="being made" moduleName="" jack={jack} direction="out" />)}
              </div>
            </section>
          </div>}
          {!some && <p role="alert" className="problem">Tick at least one jack, or nothing can be plugged into it.</p>}
          <div className="dialog-buttons"><button type="button" onClick={onClose}>Back</button><button type="submit" className="main" disabled={!some}>Make it</button></div>
        </div>
      </form>
    </Dialog>
  );
}
