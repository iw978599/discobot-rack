import { useEffect, useRef, useState } from 'react';
import type { ModuleDef } from '../engine/types.ts';
import { MODULES } from '../modules/index.ts';
import { MADE, screenOf, type MadeData } from '../patch/made.ts';
import { addMade } from '../patch/making.ts';
import { addModule, defOf } from '../patch/ops.ts';
import type { Patch } from '../patch/types.ts';
import { JOBS, findModules } from './findModules.ts';
import { yours } from './start.ts';
import { store } from './store.ts';

const views = new Map<string, Float32Array>();
// What a module's screen shows once something has been plugged into it for a moment.
function viewAfterUse(shown: ModuleDef): Float32Array {
  // One the player made shows the screen of something inside it.
  const def = shown.type === MADE ? defOf(screenOf(shown.data as MadeData)) ?? shown : shown;
  let view = views.get(def.type);
  if (!view) {
    const transport = { playing: true, bpm: 120, beat: 0 }, processor = def.create({ sampleRate: 48000, seed: 3, transport });
    const inputs = new Float64Array(def.inputs.length), outputs = new Float64Array(def.outputs.length), target = new Float32Array(1024);
    const knobs = Float64Array.from(def.knobs, knob => knob.default), connected = new Uint8Array(inputs.length).fill(1);
    if (def.data !== undefined) processor.setData?.(def.data);
    for (let n = 0; n < 6000; n++) {
      def.inputs.forEach((jack, at) => { inputs[at] = jack.signal === 'gate' ? (n % 6000 > 4800 ? 10 : 0) : jack.signal === 'pitch' ? 0.25 : 4 * Math.sin(n * (jack.signal === 'sound' ? 0.034 : 0.001)); });
      processor.process(inputs, outputs, knobs, connected);
      transport.beat += 2 / 48000;
    }
    views.set(def.type, view = target.slice(0, processor.view?.(target) ?? 0));
  }
  return view;
}

export function Picture({ def, knobs: turned, size = [176, 128] }: { def: ModuleDef; knobs?: Record<string, number>; size?: [number, number] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!.getContext('2d')!, knobs = { ...Object.fromEntries(def.knobs.map(knob => [knob.id, knob.default])), ...turned }, wide = turned ? size[0] : 200;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, ...size);
    // In the library it is drawn at a panel's size and shown at under half of it.
    c.scale(size[0] / wide, size[1] / 132);
    def.draw(c, wide, 132, { time: 1, knobs, data: def.data, view: viewAfterUse(def) });
  }, [def, turned, size[0], size[1]]);
  return <canvas ref={canvas} width={size[0]} height={size[1]} aria-hidden="true" />;
}

// At the end of the last row, or on a new one if that would put it out of sight.
function add(width: number, put: (patch: Patch, row?: number) => { patch: Patch; id: string }) {
  // Worked out from the patch, since the page may not have drawn the last one yet.
  const room = (document.querySelector('.rack-scroll')?.clientWidth ?? 0) - 80, { modules } = store.patch, last = modules.reduce((most, module) => Math.max(most, module.row), 0);
  const wide = modules.filter(module => module.row === last).reduce((sum, module) => sum + (defOf(module)?.width ?? 200) + 3, 0);
  const row = wide > 0 && wide + width > Math.max(room, 1255) ? last + 1 : undefined;
  let id = '';
  store.edit(patch => { const added = put(patch, row); id = added.id; return added.patch; });
  showModule(id);
}

// Brings a module that has just been added into sight, and marks it for a moment.
export function showModule(id: string) {
  requestAnimationFrame(() => {
    const panel = document.querySelector<HTMLElement>(`.mod[data-id="${CSS.escape(id)}"]`), calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
    panel?.animate([{ outline: '3px solid #ffb000', outlineOffset: '-3px' }, { outline: '3px solid #ffb00000', outlineOffset: '-3px' }], { duration: 1200, easing: 'ease-out' });
  });
}

export function AddModule({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = useState(''), found = findModules(Object.values(MODULES), typed);
  const [kept, setKept] = useState(() => yours.list()), mine = kept.filter(entry => findModules([defOf(entry.module)!], typed).length);
  const groups = typed.trim() ? [{ title: '', defs: found }] : JOBS.map(([job, title]) => ({ title, defs: found.filter(def => def.job === job) }));
  return (
    <aside className="add" aria-label="Add module" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <div className="add-head">
        <h2>Add module</h2>
        <button type="button" onClick={onClose}>Close</button>
        <input type="search" autoFocus placeholder="Search by name or by what it does" aria-label="Search modules" value={typed} onChange={event => setTyped(event.target.value)} />
      </div>
      {mine.length > 0 && <section>
        <h3>Yours</h3>
        {mine.map(({ id, module }) => { const def = defOf(module)!; return (
          <div className="add-own" key={id}>
            <button type="button" className="add-item" data-type={MADE} onClick={() => add(def.width, (patch, row) => addMade(patch, module, row))}><Picture def={def} /><span><b>{def.name}</b>{def.help}</span></button>
            <button type="button" className="add-forget" aria-label={`Remove ${def.name} from Yours`} onClick={() => { yours.remove(id); setKept(yours.list()); }}>Remove</button>
          </div>
        ); })}
      </section>}
      {found.length === 0 && mine.length === 0 && <p className="add-none">No module matches “{typed.trim()}”. Try a word for what you want to hear, such as echo or drum.</p>}
      {groups.filter(group => group.defs.length).map(group => (
        <section key={group.title}>
          {group.title && <h3>{group.title}</h3>}
          {group.defs.map(def => (
            <button type="button" className="add-item" data-type={def.type} key={def.type} onClick={() => add(def.width, (patch, row) => addModule(patch, def.type, row))}>
              <Picture def={def} />
              <span><b>{def.name}</b>{def.help}</span>
            </button>
          ))}
        </section>
      ))}
    </aside>
  );
}
