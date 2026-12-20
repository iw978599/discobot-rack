import { useRef, useState } from 'react';
import type { KnobDef } from '../engine/types.ts';
import { TEMPO_MAX, TEMPO_MIN, clearCables, setTempo, setVolume } from '../patch/ops.ts';
import { account, useUser } from '../account/start.ts';
import { AccountDialog } from './AccountDialog.tsx';
import { showGuide } from './guide.ts';
import { useLink } from '../guest/start.ts';
import { RecordingLight } from './ExportDialog.tsx';
import { Knob } from './Knob.tsx';
import { LoadMeter } from './LoadMeter.tsx';
import { MenuItem } from './Menu.tsx';
import { PatchMenu } from './PatchMenu.tsx';
import { host, playOrStop, store, usePatchStore, useSound } from './store.ts';
import { useNarrow } from './useNarrow.ts';

const VOLUME: KnobDef = { id: 'volume', label: 'Volume', help: 'How loud the whole rack is.', min: 0, max: 1, default: 0.8, step: 0.01 };
const turnVolume = (value: number) => store.edit(now => setVolume(now, value), 'volume');

// Typed, dragged up and down, or moved with the arrow keys.
function Tempo({ value }: { value: number }) {
  const [typed, setTyped] = useState<string | null>(null), drag = useRef<{ y: number; from: number; moved: boolean } | null>(null);
  const set = (bpm: number) => store.edit(patch => setTempo(patch, Math.round(bpm)), 'tempo');
  const enter = () => { if (typed !== null && typed.trim() !== '' && Number.isFinite(Number(typed))) store.edit(patch => setTempo(patch, Math.round(Number(typed) * 10) / 10)); setTyped(null); };
  return (
    <label className="tempo">
      <input role="spinbutton" aria-label="Tempo" aria-valuemin={TEMPO_MIN} aria-valuemax={TEMPO_MAX} aria-valuenow={value} inputMode="decimal" value={typed ?? value}
        onChange={event => setTyped(event.target.value)} onBlur={enter}
        onPointerDown={event => {
          if (event.button !== 0 || document.activeElement === event.currentTarget) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { y: event.clientY, from: value, moved: false };
        }}
        onPointerMove={event => {
          const start = drag.current;
          if (!start || (!start.moved && Math.abs(event.clientY - start.y) < 4)) return;
          start.moved = true;
          set(start.from + (start.y - event.clientY) / 2);
        }}
        onPointerUp={event => { if (drag.current && !drag.current.moved) { event.currentTarget.focus(); event.currentTarget.select(); } drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); set(value + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1)); }
        }} />
      <span>BPM</span>
    </label>
  );
}

export function TopBar({ adding, onAdd }: { adding: boolean; onAdd: () => void }) {
  const { patch, canUndo, canRedo } = usePatchStore(), { run } = useSound(), playing = run === 'playing', narrow = useNarrow(), link = useLink(), user = useUser(), [signing, setSigning] = useState(false);
  // Notes played by hand sound without Play, and must be able to be stopped.
  const stops = playing || (narrow && run === 'live');
  const clear = () => store.edit(clearCables), noCables = patch.cables.length === 0;
  const volume = <input type="range" aria-label="Volume" min="0" max="100" value={Math.round(patch.volume * 100)} onChange={event => store.edit(now => setVolume(now, Number(event.target.value) / 100), 'volume')} />;
  return (
    <header className="top">
      <div className="brand"><h1>Discobot Rack</h1><span className="name">{patch.name}</span></div>
      {link.linked ? (
        <div className="tempo" title="Discobot sets the tempo"><output aria-label="Tempo">{Math.round(link.bpm * 10) / 10}</output><span>BPM</span></div>
      ) : <Tempo value={patch.tempo} />}
      {link.linked ? <span className={`linked${link.playing ? ' on' : ''}`}><i />With Discobot</span> : <button type="button" className={`play main${stops ? ' stops' : ''}${playing ? ' playing' : ''}`} onClick={() => { if (stops) host.stop(); else playOrStop(); }}><svg className="icon" viewBox="0 0 10 10" aria-hidden="true"><path d={stops ? 'M1 1h8v8H1z' : 'M1 0l9 5-9 5z'} /></svg>{stops ? 'Stop' : 'Play'}</button>}
      {run === 'live' && !narrow && <button type="button" onClick={() => host.stop()}>Stop</button>}
      <button type="button" className="add-button" aria-expanded={adding} onClick={onAdd}>Add module</button>
      <RecordingLight />
      <span className="space" />
      {narrow ? (
        <PatchMenu label="More" before={shut => {
          const item = (words: string, pick: () => void, disabled: boolean) => <MenuItem disabled={disabled} onPick={() => { shut(); pick(); }}>{words}</MenuItem>;
          return <>{item('Undo', store.undo, !canUndo)}{item('Redo', store.redo, !canRedo)}{item('Clear cables', clear, noCables)}{item('Help', () => showGuide('help'), false)}{account.enabled && item(user ? 'Account' : 'Sign in', () => setSigning(true), false)}</>;
        }} after={<div className="menu-volume"><span>Volume</span>{volume}</div>} />
      ) : <>
        <button type="button" onClick={clear} disabled={noCables}>Clear cables</button>
        <button type="button" onClick={store.undo} disabled={!canUndo}>Undo</button>
        <button type="button" onClick={store.redo} disabled={!canRedo}>Redo</button>
        <PatchMenu label="Patch" />
        <button type="button" className="help-button" onClick={() => showGuide('help')}>Help</button>
        {account.enabled && <button type="button" className={user ? 'account-button username' : 'account-button'} aria-label={user ? `Account: ${user.username}` : undefined} onClick={() => setSigning(true)}>{user ? user.username : 'Sign in'}</button>}
        <Knob def={VOLUME} module="Rack" value={patch.volume} onChange={turnVolume} />
      </>}
      <LoadMeter />
      {signing && <AccountDialog onClose={() => setSigning(false)} />}
    </header>
  );
}
