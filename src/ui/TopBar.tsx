import { useRef, useState } from 'react';
import { TEMPO_MAX, TEMPO_MIN, clearCables, setTempo, setVolume } from '../patch/ops.ts';
import { showGuide } from './guide.ts';
import { LoadMeter } from './LoadMeter.tsx';
import { MenuItem } from './Menu.tsx';
import { PatchMenu } from './PatchMenu.tsx';
import { host, playOrStop, store, usePatchStore, useSound } from './store.ts';
import { useNarrow } from './useNarrow.ts';

const arrow = (flip: boolean) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3" /></svg>
);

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
  const { patch, canUndo, canRedo } = usePatchStore(), { run } = useSound(), playing = run === 'playing', narrow = useNarrow();
  // Notes played by hand sound without Play, and must be able to be stopped.
  const stops = playing || (narrow && run === 'live');
  const clear = () => store.edit(clearCables), noCables = patch.cables.length === 0;
  const volume = <input type="range" aria-label="Volume" min="0" max="100" value={Math.round(patch.volume * 100)} onChange={event => store.edit(now => setVolume(now, Number(event.target.value) / 100), 'volume')} />;
  return (
    <header className="top">
      <h1>Rack</h1>
      <span className="name">{patch.name}</span>
      <Tempo value={patch.tempo} />
      <button type="button" className="play" onClick={() => { if (stops) host.stop(); else playOrStop(); }}>{stops ? 'Stop' : 'Play'}</button>
      {run === 'live' && !narrow && <button type="button" onClick={() => host.stop()}>Stop</button>}
      <button type="button" className="add-button" aria-expanded={adding} onClick={onAdd}>Add module</button>
      {narrow ? (
        <PatchMenu label="More" before={shut => {
          const item = (words: string, pick: () => void, disabled: boolean) => <MenuItem disabled={disabled} onPick={() => { shut(); pick(); }}>{words}</MenuItem>;
          return <>{item('Undo', store.undo, !canUndo)}{item('Redo', store.redo, !canRedo)}{item('Clear cables', clear, noCables)}{item('Help', () => showGuide('help'), false)}</>;
        }} after={<div className="menu-volume"><span>Volume</span>{volume}</div>} />
      ) : <>
        <button type="button" onClick={clear} disabled={noCables}>Clear cables</button>
        <button type="button" className="round" aria-label="Undo" title="Undo" onClick={store.undo} disabled={!canUndo}>{arrow(false)}</button>
        <button type="button" className="round" aria-label="Redo" title="Redo" onClick={store.redo} disabled={!canRedo}>{arrow(true)}</button>
        <PatchMenu label="Patch" />
        <button type="button" className="help-button" onClick={() => showGuide('help')}>Help</button>
        <div className="volume"><span>Volume</span>{volume}</div>
      </>}
      <LoadMeter />
    </header>
  );
}
