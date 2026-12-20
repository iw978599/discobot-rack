import { useEffect, useRef, useState } from 'react';
import type { KeptRack, SharedRack } from '../account/api.ts';
import { account, cloud, said, useUser } from '../account/start.ts';
import { joinLive } from '../live/start.ts';
import { Dialog } from './Dialog.tsx';
import { library } from './start.ts';
import { store } from './store.ts';

// Who one of your racks is shared with.
function Sharing({ rack, onBack }: { rack: KeptRack; onBack: () => void }) {
  const [members, setMembers] = useState<string[] | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async (work?: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work?.(); setMembers(await account.members(rack.id)); } catch (problem) { setError(said(problem)); }
    setBusy(false);
  };
  useEffect(() => { void run(); }, [rack.id]);
  return <>
    <p>People you share {rack.name} with can open it and save changes to it. While several of you have it open, you are in it together. Only you can delete it.</p>
    <form className="share-form" onSubmit={event => { event.preventDefault(); void run(async () => { await account.share(rack.id, name.trim()); setName(''); const home = store.homes.of(store.patch); if (typeof home === 'object' && home?.id === rack.id && cloud.hasHome(home)) joinLive(home); }); }}>
      <label>Their Discobot username<input autoFocus required autoCapitalize="none" autoComplete="off" spellCheck={false} value={name} onChange={event => setName(event.target.value)} /></label>
      <button type="submit" className="main" disabled={busy}>Share</button>
    </form>
    {error && <p role="alert" className="problem">{error}</p>}
    {members?.length === 0 && <p>It is not shared with anyone.</p>}
    <ul aria-label="Shared with">{members?.map(member => (
      <li key={member}><span className="username kept-name">{member}</span><button type="button" disabled={busy} aria-label={`Stop sharing with ${member}`} onClick={() => void run(() => account.unshare(rack.id, member))}>Remove</button></li>
    ))}</ul>
    <div className="dialog-buttons"><button type="button" onClick={onBack}>Back</button></div>
  </>;
}

export function OpenDialog({ onClose }: { onClose: () => void }) {
  const user = useUser(), [kept, setKept] = useState(() => library.list()), [racks, setRacks] = useState<{ own: KeptRack[]; shared: SharedRack[] } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sharing, setSharing] = useState<KeptRack | null>(null), [sure, setSure] = useState('');
  const here = useRef(true), who = user?.username ?? null;
  // Something done with the account, and then the lists as they are after it, unless the dialog has gone.
  const run = async (work?: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await work?.(); } catch (problem) { if (here.current) setError(said(problem)); }
    if (!here.current) return;
    try { const lists = account.sessions.user ? await cloud.list() : null; if (here.current) setRacks(lists); } catch (problem) { if (here.current) setError(said(problem)); }
    if (here.current) setBusy(false);
  };
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => { setRacks(null); setSharing(null); if (who !== null) void run(); }, [who]);

  const open = async (id: string, owner: string | null, shared: boolean) => {
    setBusy(true); setError('');
    try {
      const read = await cloud.open(id, owner);
      if (!here.current) return;
      if (read.ok) { store.replace(read.patch, read.home); if (shared) joinLive(read.home); onClose(); return; }
      setError(read.reason);
    } catch (problem) { if (here.current) setError(said(problem)); }
    if (here.current) setBusy(false);
  };
  if (sharing) return <Dialog title="Share a rack" onClose={onClose}><Sharing rack={sharing} onBack={() => { setSharing(null); void run(); }} /></Dialog>;
  return (
    <Dialog title="Open a patch" onClose={onClose}>
      {error && <p role="alert" className="problem">{error}</p>}
      {who !== null && <section className="kept-part" aria-label="In your account">
        <h3>In your account</h3>
        {racks === null ? !error && <p role="status">Looking in your account.</p> : racks.own.length === 0 ? <p>Nothing yet. Use Save as to keep this rack in your account.</p> : <ul>{racks.own.map(rack => (
          <li key={rack.id}>
            <button type="button" className="kept" disabled={busy} onClick={() => void open(rack.id, null, rack.sharedWith > 0)}>{rack.name}</button>
            <button type="button" disabled={busy} aria-label={`Share ${rack.name}`} onClick={() => setSharing(rack)}>{rack.sharedWith ? `Shared: ${rack.sharedWith}` : 'Share'}</button>
            <button type="button" disabled={busy} aria-label={sure === rack.id ? `Delete ${rack.name} for good` : `Delete ${rack.name}`} onBlur={() => setSure('')} onClick={() => { if (sure !== rack.id) { setSure(rack.id); return; } setSure(''); void run(() => cloud.remove(rack.id, rack.revision)); }}>{sure === rack.id ? 'Sure?' : 'Delete'}</button>
          </li>
        ))}</ul>}
      </section>}
      {racks !== null && racks.shared.length > 0 && <section className="kept-part" aria-label="Shared with you">
        <h3>Shared with you</h3>
        <ul>{racks.shared.map(rack => (
          <li key={`${rack.owner}/${rack.id}`}>
            <button type="button" className="kept" disabled={busy} onClick={() => void open(rack.id, rack.owner, true)}>{rack.name}<small>from {rack.owner}</small></button>
            <button type="button" disabled={busy} aria-label={`Leave ${rack.name}`} onClick={() => void run(() => account.leave(rack.owner, rack.id))}>Leave</button>
          </li>
        ))}</ul>
      </section>}
      <section className="kept-part" aria-label="In this browser">
        {who !== null && <h3>In this browser</h3>}
        {kept.length === 0 ? <p>{who === null ? 'Nothing is saved yet. Use Save to keep this rack under a name.' : 'Nothing is saved here.'}</p> : <ul>
          {kept.map(entry => (
            <li key={entry.id}>
              <button type="button" className="kept" onClick={() => {
                const read = library.open(entry.id);
                if (read.ok) store.replace(read.patch, entry.id); else store.say(read.reason);
                onClose();
              }}>{entry.name}</button>
              <button type="button" aria-label={`Delete ${entry.name}`} onClick={() => { library.remove(entry.id); setKept(library.list()); }}>Delete</button>
            </li>
          ))}
        </ul>}
      </section>
    </Dialog>
  );
}
