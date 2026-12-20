import { useRef, useState, type ReactNode } from 'react';
import { fileName, readText } from '../patch/files.ts';
import { openingPatch } from '../patch/opening.ts';
import { addMade } from '../patch/making.ts';
import { setName } from '../patch/ops.ts';
import { nameOfMade, readMadeFile } from '../patch/yours.ts';
import type { Patch } from '../patch/types.ts';
import { cloud, said, useUser } from '../account/start.ts';
import type { CloudHome } from '../account/racks.ts';
import { useLink } from '../guest/start.ts';
import { showModule } from './AddModule.tsx';
import { beginPicking } from './making.ts';
import { Dialog } from './Dialog.tsx';
import { ExportDialog } from './ExportDialog.tsx';
import { download } from './download.ts';
import { showGuide } from './guide.ts';
import { Menu, MenuItem } from './Menu.tsx';
import { OpenDialog } from './OpenDialog.tsx';
import { library } from './start.ts';
import { store, usePatchStore } from './store.ts';
import { tidyUp } from './tidyUp.ts';

const NOT_SAVED = 'This browser could not save the patch. Use Export file to keep it.';

function save() {
  const { patch } = store, id = library.save(patch);
  if (id) store.setHome(patch, id);
  store.say(id ? `Saved ${patch.name}.` : NOT_SAVED);
}

const accountHome = (patch: Patch): CloudHome | null => { const home = store.homes.of(patch); return typeof home === 'object' ? home : null; };
const browserHome = (patch: Patch): string | null => { const home = store.homes.of(patch); return typeof home === 'string' ? home : null; };

interface Overtaken { patch: Patch; home: CloudHome; revision: number }
// What was found in the way, when the rack in the account is newer than the one this came from.
async function saveToAccount(home: CloudHome, over?: number): Promise<Overtaken | null> {
  const { patch } = store;
  store.setHome(patch, home);
  try {
    const saved = await cloud.save(patch, home, over);
    if (saved.kind === 'changed') return { patch, home, revision: saved.revision };
    if (store.live?.home === home) store.live.session.tellSaved(home.revision);
    store.say(`Saved ${patch.name} to your account.`);
  } catch (error) { store.say(said(error)); }
  return null;
}

const exportFile = (patch: Patch) => download(fileName(patch.name), JSON.stringify(patch, null, 1), 'application/json');

async function importFile(file: File) {
  const text = await file.text().catch(() => ''), made = readMadeFile(text);
  if (made) {
    let id = '';
    store.edit(patch => { const added = addMade(patch, made); id = added.id; return added.patch; });
    showModule(id);
    store.say(`Added ${nameOfMade(made)}. Keep in Yours, in its menu, lets you use it again.`);
    return;
  }
  const read = readText(text);
  if (read.ok) { store.replace(read.patch); store.say(`Opened ${read.patch.name}.`); } else store.say(read.reason);
}

// `before` and `after` are what else the menu holds where the bar has no room for it.
export function PatchMenu({ label, before, after }: { label: string; before?: (shut: () => void) => ReactNode; after?: ReactNode }) {
  const { patch } = usePatchStore(), file = useRef<HTMLInputElement>(null), [open, setOpen] = useState<'save' | 'open' | 'audio' | null>(null), [name, setNewName] = useState('');
  const user = useUser(), [toAccount, setToAccount] = useState(true), [overtaken, setOvertaken] = useState<Overtaken | null>(null);
  const send = (home: CloudHome, over?: number) => { void saveToAccount(home, over).then(setOvertaken); };
  const [kept, setKept] = useState(() => library.list()), close = () => setOpen(null), { linked } = useLink();
  const nameIt = () => { setKept(library.list()); setNewName(patch.name); setOpen('save'); };
  return (
    <>
      <Menu label={label} button={<>{label}<svg className="icon down" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 3h10L5 8z" /></svg></>} className="patch-menu">
        {shut => {
          const item = (words: string, pick: () => void) => <MenuItem onPick={() => { shut(); pick(); }}>{words}</MenuItem>;
          return <>
            {before?.(shut)}
            {item('New rack', () => store.replace(openingPatch()))}
            {item('Empty rack', () => store.replace({ ...patch, name: 'My rack', modules: [], cables: [] }))}
            {item('Tidy up', tidyUp)}
            {item('Make a module', beginPicking)}
            {item('Sample patches', () => showGuide('samples'))}
            {item('Open', () => setOpen('open'))}
            {item('Save', () => { const home = accountHome(patch); if (home && cloud.hasHome(home)) send(home); else if (library.hasHome(patch, browserHome(patch))) save(); else nameIt(); })}
            {item('Save as', nameIt)}
            {/* In Discobot the rack is part of the song, which Discobot exports. */}
            {!linked && item('Export audio', () => setOpen('audio'))}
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
      {open === 'audio' && <ExportDialog onClose={close} />}
      {open === 'save' && <Dialog title="Save as" onClose={close}>
        <form onSubmit={event => { event.preventDefault(); store.edit(now => setName(now, name)); if (user && toAccount) { const home = accountHome(store.patch); send(home && cloud.isHome(home) && !cloud.hasHome(home) ? home : cloud.fresh()); } else save(); close(); }}>
          <label>Name<input autoFocus maxLength={60} value={name} onChange={event => setNewName(event.target.value)} onFocus={event => event.target.select()} /></label>
          {user && <label className="tick"><input type="checkbox" checked={toAccount} onChange={event => setToAccount(event.target.checked)} />Keep it in my Discobot account</label>}
          {!(user && toAccount) && kept.some(entry => entry.name === name.trim()) && <p>This replaces the patch already saved as {name.trim()}.</p>}
          <div className="dialog-buttons"><button type="button" onClick={close}>Cancel</button><button type="submit" className="main">Save</button></div>
        </form>
      </Dialog>}
      {open === 'open' && <OpenDialog onClose={close} />}
      {overtaken && <Dialog title="Changed somewhere else" onClose={() => setOvertaken(null)}>
        <p>{overtaken.patch.name} was changed or deleted in your account after you opened it here. Nothing has been replaced.</p>
        <div className="dialog-buttons">
          <button type="button" onClick={() => { const { home, revision } = overtaken; setOvertaken(null); send(home, revision); }}>Replace it with mine</button>
          <button type="button" className="main" onClick={() => { setOvertaken(null); if (user) send(cloud.fresh()); }}>Save mine as a copy</button>
        </div>
      </Dialog>}
    </>
  );
}
