import { StrainNotice } from './LoadMeter.tsx';
import { host, store, usePatchStore, useSound } from './store.ts';

// What the player needs to know now, if anything.
export function Notice() {
  const { missing, said, keeping } = usePatchStore(), { state, run, strained } = useSound();
  return (
    <div className="notices" role="status">
      {state === 'blocked' && run !== 'stopped' && <button type="button" onClick={() => void host.start(run)}>Click to turn on sound</button>}
      {state === 'failed' && <p>The sound could not be started. Reload the page, or try another browser.</p>}
      {strained && <StrainNotice />}
      {said && <div className="said"><p>{said}</p><button type="button" onClick={() => store.say('')}>Dismiss</button></div>}
      {!keeping && <p>This browser is not saving your rack. Use Export file to keep it.</p>}
      {missing.length > 0 && <p>This rack uses {missing.length === 1 ? 'a module' : 'modules'} this version does not have: {missing.join(', ')}. {missing.length === 1 ? 'Its place is' : 'Their places are'} kept.</p>}
    </div>
  );
}
