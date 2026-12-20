import { memo, useCallback, useState, type CSSProperties, type PointerEvent } from 'react';
import { defOf, duplicateModule, moveModule, removeModule, setKnob } from '../patch/ops.ts';
import { MADE } from '../patch/made.ts';
import { unpack } from '../patch/making.ts';
import { madeFile, madeFileName, nameOfMade } from '../patch/yours.ts';
import type { PatchModule } from '../patch/types.ts';
import { About } from './HelpTip.tsx';
import { JOBS } from './findModules.ts';
import { Jack } from './Jack.tsx';
import { Knob } from './Knob.tsx';
import { Menu, MenuItem } from './Menu.tsx';
import { download } from './download.ts';
import { openUp, togglePicked, usePicked } from './making.ts';
import { Screen } from './Screen.tsx';
import { yours } from './start.ts';
import { store } from './store.ts';

interface PanelProps {
  module: PatchModule; dragged: boolean;
  onGrab: (event: PointerEvent<HTMLElement>, id: string) => void;
}

// One step in a direction: along the row, or to the row above or below at about the same place.
function nudge(id: string, key: string) {
  store.edit(patch => {
    const module = patch.modules.find(entry => entry.id === id);
    if (!module) return patch;
    const at = patch.modules.filter(entry => entry.row === module.row).indexOf(module);
    if (key === 'ArrowLeft') return at > 0 ? moveModule(patch, id, module.row, at - 1) : patch;
    if (key === 'ArrowRight') return moveModule(patch, id, module.row, at + 1);
    if (key === 'ArrowUp') return module.row > 0 ? moveModule(patch, id, module.row - 1, at) : patch;
    return moveModule(patch, id, module.row + 1, at);
  });
  // In another row it is drawn anew, and the keyboard would be left nowhere.
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`.mod[data-id="${CSS.escape(id)}"] .mod-grab`)?.focus());
}

// The jacks a module we do not have is known to have, from what is plugged into it.
function knownJacks(id: string) {
  const { cables } = store.patch, names = (list: string[]) => [...new Set(list)].map(jack => ({ id: jack, label: jack, signal: 'move' as const }));
  return {
    inputs: names(cables.filter(cable => cable.to.module === id).map(cable => cable.to.jack)),
    outputs: names(cables.filter(cable => cable.from.module === id).map(cable => cable.from.jack)),
  };
}

export const ModulePanel = memo(function ModulePanel({ module, dragged, onGrab }: PanelProps) {
  const def = defOf(module), name = def?.name ?? module.type, { id } = module;
  const face = def?.face, pick = usePicked(id), jacks = def ?? knownJacks(id), [about, setAbout] = useState(false), closeAbout = useCallback(() => setAbout(false), []);
  const inputs = jacks.inputs.map(jack => <Jack key={`in ${jack.id}`} module={id} moduleName={name} jack={jack} direction="in" />);
  const outputs = jacks.outputs.map(jack => <Jack key={`out ${jack.id}`} module={id} moduleName={name} jack={jack} direction="out" />);
  return (
    <section className={`mod${face ? ' mod-face' : ''}${face && def.width < 134 + 11 * def.name.length ? ' mod-slim' : ''}${dragged ? ' mod-dragged' : ''}${pick === 'picked' ? ' mod-picked' : ''}`} data-id={id} data-type={module.type} aria-label={name}
      style={{ '--w': def?.width ?? 200, ...(face ? { '--ground': face.ground, '--ink': face.ink } : {}) } as CSSProperties}>
      {/* Our own drawing, and the same for every one of its kind. */}
      {face && <svg className="mod-art" viewBox={`0 0 ${def.width} 368`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: face.art }} />}
      {pick && <button type="button" className="mod-cover" aria-label={`Pick ${name}`} aria-pressed={pick === 'picked'} disabled={pick === 'never'} onClick={() => togglePicked(id)}>{pick === 'never' ? <span>Stays outside</span> : null}</button>}
      <header>
        <button type="button" className="mod-grab" aria-label={`${name}, move with Alt and the arrow keys`} aria-description={def?.help} onPointerDown={event => onGrab(event, id)}
          onKeyDown={event => { if (event.altKey && event.key.startsWith('Arrow')) { event.preventDefault(); nudge(id, event.key); } }}>
          <span className="mod-name">{name}</span>
          {def && <span className="mod-job">{module.type === MADE ? 'Yours' : JOBS.find(([job]) => job === def.job)![1]}</span>}
        </button>
        {def && <button type="button" className="about-button" aria-label={`About ${name}`} onPointerDown={event => { if (about) event.stopPropagation(); }} onClick={() => setAbout(!about)}>?</button>}
        <Menu label={`${name} menu`} button={<svg className="icon" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 3h10L5 8z" /></svg>}>
          {close => <>
            {module.type === MADE && <>
              <MenuItem onPick={() => { close(); openUp(id); }}>Open it up</MenuItem>
              <MenuItem onPick={() => { close(); store.edit(patch => unpack(patch, id).patch); }}>Unpack</MenuItem>
              <MenuItem onPick={() => { close(); store.say(yours.keep(module) ? `${nameOfMade(module)} is in Yours, at the top of Add module.` : 'This browser could not keep it. Use Save as file instead.'); }}>Keep in Yours</MenuItem>
              <MenuItem onPick={() => { close(); download(madeFileName(module), madeFile(module), 'application/json'); }}>Save as file</MenuItem>
            </>}
            {def && <MenuItem onPick={() => { close(); store.edit(patch => duplicateModule(patch, id).patch); }}>Duplicate</MenuItem>}
            <MenuItem onPick={() => { close(); store.edit(patch => removeModule(patch, id)); }}>Remove</MenuItem>
          </>}
        </Menu>
      </header>
      {about && def && <About def={def} onClose={closeAbout} />}
      {def ? <Screen def={def} module={module} /> : <p className="mod-missing">This module is not in this version of the rack.</p>}
      {def && <div className="knobs">
        {def.knobs.map(knob => <Knob key={knob.id} def={knob} module={name} value={module.knobs[knob.id] ?? knob.default} place={face?.knobs[knob.id]}
          onChange={value => store.edit(patch => setKnob(patch, id, knob.id, value), `${id}.${knob.id}`)} />)}
      </div>}
      {face ? <><div className="jacks jacks-in">{inputs}</div><div className="jacks jacks-out">{outputs}</div></> : <div className="jacks">{inputs}{outputs}</div>}
    </section>
  );
}, (before, after) => before.module === after.module && before.dragged === after.dragged && before.onGrab === after.onGrab);
