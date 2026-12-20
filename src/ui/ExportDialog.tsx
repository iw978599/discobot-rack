import { useEffect, useRef, useState } from 'react';
import type { ExportAnswer, ExportRequest } from '../audio/exportWorker.ts';
import { loadPort, portsOf } from '../audio/ports.ts';
import { MAX_RECORDING_SECONDS } from '../audio/recording.ts';
import { wavName } from '../audio/wav.ts';
import { Dialog } from './Dialog.tsx';
import { download } from './download.ts';
import { host, store, usePatchStore, useSound } from './store.ts';

const BARS = [1, 2, 4, 8, 16, 32];
export const clockTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export async function finishRecording(): Promise<void> {
  const recording = await host.stopRecording();
  if (!recording || recording.seconds === 0) { store.say('Nothing was recorded.'); return; }
  download(wavName(store.patch.name), recording.wav(), 'audio/wav');
  store.say(`Recorded ${clockTime(recording.seconds)}. It is in your downloads.`);
}

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { patch } = usePatchStore(), { recording } = useSound();
  const [bars, setBars] = useState(8), [ringOut, setRingOut] = useState(true), [share, setShare] = useState<number | null>(null), [words, setWords] = useState('');
  const worker = useRef<Worker | null>(null);
  const callOff = () => { worker.current?.terminate(); worker.current = null; setShare(null); };
  useEffect(() => () => { worker.current?.terminate(); }, []);

  const begin = async () => {
    setWords(''); setShare(0);
    let ports: ExportRequest['ports'];
    try { ports = await Promise.all(portsOf(patch).map(async (port): Promise<[string, WebAssembly.Module]> => [port, await loadPort(port)])); } catch { setShare(null); setWords('One of the modules could not be loaded. Check your connection and try again.'); return; }
    const name = wavName(patch.name), made = worker.current = new Worker(new URL('../audio/exportWorker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<ExportAnswer>) => {
      if (data.type === 'progress') { setShare(data.share); return; }
      callOff();
      if (data.silent) { setWords('That came out silent, so there is no file. If you play this rack by hand, record it instead.'); return; }
      download(name, data.wav, 'audio/wav');
      setWords(`${name} is in your downloads.`);
    };
    made.onerror = () => { callOff(); setWords('The export did not work. Try fewer bars, or record it instead.'); };
    made.postMessage({ patch, bars, ringOut, ports } satisfies ExportRequest);
  };
  return (
    <Dialog title="Export audio" onClose={onClose}>
      <section className="export-part">
        <h3>A number of bars</h3>
        <p>The rack plays from the start at {Math.round(patch.tempo * 10) / 10} BPM, faster than you could listen, into a WAV file.</p>
        <div className="choices" role="radiogroup" aria-label="Bars">
          {BARS.map(count => <label key={count} className={count === bars ? 'on' : ''}><input type="radio" name="bars" checked={count === bars} disabled={share !== null} onChange={() => setBars(count)} />{count}</label>)}
        </div>
        <label className="tick"><input type="checkbox" checked={ringOut} disabled={share !== null} onChange={event => setRingOut(event.target.checked)} />Let the end ring out</label>
        {share !== null && <div className="export-bar" role="progressbar" aria-label="Export" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{ width: `${share * 100}%` }} /></div>}
        <p role="status">{words}</p>
        <div className="dialog-buttons">
          {share === null ? <button type="button" className="main" onClick={() => void begin()}>Export WAV</button> : <button type="button" onClick={callOff}>Cancel</button>}
        </div>
      </section>
      <section className="export-part">
        <h3>What you play</h3>
        <p>Records everything you hear, with the knobs you turn and the notes you play by hand, for up to {MAX_RECORDING_SECONDS / 60} minutes.</p>
        <div className="dialog-buttons">
          <button type="button" disabled={recording || share !== null} onClick={() => { onClose(); void host.startRecording(() => void finishRecording()); }}>Start recording</button>
        </div>
      </section>
    </Dialog>
  );
}

// In the top bar for as long as a recording is being made.
export function RecordingLight() {
  const { recording } = useSound(), [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!recording) { setSeconds(0); return; }
    const timer = setInterval(() => setSeconds(host.recordedSeconds()), 250);
    return () => clearInterval(timer);
  }, [recording]);
  if (!recording) return null;
  return <button type="button" className="recording" aria-label="Stop recording" title="Stop recording and download it" onClick={() => void finishRecording()}><i />{clockTime(seconds)}</button>;
}
