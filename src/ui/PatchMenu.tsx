import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fileName, readText } from '../patch/files.ts';
import { openingPatch } from '../patch/opening.ts';
import { setName } from '../patch/ops.ts';
import type { Patch } from '../patch/types.ts';
import { Menu, MenuItem } from './Menu.tsx';
import { library } from './start.ts';
import { store, usePatchStore } from './store.ts';

const NOT_SAVED = 'This browser could not save the patch. Use Export file to keep it.';

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  return (
    <dialog ref={box} aria-label={title} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="dialog-in"><h2>{title}</h2>{children}</div>
    </dialog>
  );
}

function save() {
  const { patch } = store, id = library.save(patch);
  if (id) store.homes.set(patch, id);
  store.say(id ? `Saved ${patch.name}.` : NOT_SAVED);
}

function exportFile(patch: Patch) {
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(patch, null, 1)], { type: 'application/json' }));
  link.href = url;
  link.download = fileName(patch.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function importFile(file: File) {
  const read = readText(await file.text().catch(() => ''));
  if (read.ok) { store.replace(read.patch); store.say(`Opened ${read.patch.name}.`); } else store.say(read.reason);
}

// `before` and `after` are what else the menu holds where the bar has no room for it.
export function PatchMenu({ label, before, after }: { label: string; before?: (shut: () => void) => ReactNode; after?: ReactNode }) {
  const { patch } = usePatchStore(), file = useRef<HTMLInputElement>(null), [open, setOpen] = useState<'save' | 'open' | null>(null), [name, setNewName] = useState('');
  const [kept, setKept] = useState(() => library.list()), close = () => setOpen(null);
  const nameIt = () => { setKept(library.list()); setNewName(patch.name); setOpen('save'); };
  return (
    <>
      <Menu label={label} button={label} className="patch-menu">
        {shut => {
          const item = (words: string, pick: () => void) => <MenuItem onPick={() => { shut(); pick(); }}>{words}</MenuItem>;
          return <>
            {before?.(shut)}
            {item('New rack', () => store.replace(openingPatch()))}
            {item('Empty rack', () => store.replace({ ...patch, name: 'My rack', modules: [], cables: [] }))}
            {item('Open', () => { setKept(library.list()); setOpen('open'); })}
            {item('Save', () => { if (library.hasHome(patch, store.homes.of(patch))) save(); else nameIt(); })}
            {item('Save as', nameIt)}
            {item('Export file', () => exportFile(patch))}
            {item('Import file', () => file.current?.click())}
            {after}
          </>;
        }}
      </Menu>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={event => {
        const chosen = event.target.files?.[0];
        event.target.value = '';
        if (chosen) void importFile(chosen);
      }} />
      {open === 'save' && <Dialog title="Save as" onClose={close}>
        <form onSubmit={event => { event.preventDefault(); store.edit(now => setName(now, name)); save(); close(); }}>
          <label>Name<input autoFocus maxLength={60} value={name} onChange={event => setNewName(event.target.value)} onFocus={event => event.target.select()} /></label>
          {kept.some(entry => entry.name === name.trim()) && <p>This replaces the patch already saved as {name.trim()}.</p>}
          <div className="dialog-buttons"><button type="button" onClick={close}>Cancel</button><button type="submit" className="main">Save</button></div>
        </form>
      </Dialog>}
      {open === 'open' && <Dialog title="Open a patch" onClose={close}>
        {kept.length === 0 ? <p>Nothing is saved yet. Use Save to keep this rack under a name.</p> : <ul>
          {kept.map(entry => (
            <li key={entry.id}>
              <button type="button" className="kept" onClick={() => {
                const read = library.open(entry.id);
                if (read.ok) store.replace(read.patch, entry.id); else store.say(read.reason);
                close();
              }}>{entry.name}</button>
              <button type="button" aria-label={`Delete ${entry.name}`} onClick={() => { library.remove(entry.id); setKept(library.list()); }}>Delete</button>
            </li>
          ))}
        </ul>}
        <div className="dialog-buttons"><button type="button" onClick={close}>Close</button></div>
      </Dialog>}
    </>
  );
}
