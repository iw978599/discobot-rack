import { useState } from 'react';
import { useLink } from '../guest/start.ts';
import { showGuide, useGuide } from './guide.ts';
import { StrainNotice } from './LoadMeter.tsx';
import { noteOffered, wasOffered } from './start.ts';
import { host, store, usePatchStore, useSound } from './store.ts';

// What the player needs to know now, if anything.
export function Notice() {
  const { missing, said, keeping } = usePatchStore(), { state, run, strained } = useSound();
  const [offer, setOffer] = useState(() => !wasOffered()), guide = useGuide(), { linked } = useLink();
  const answer = (tour: boolean) => { setOffer(false); noteOffered(); if (tour) showGuide('tour'); };
  return (
    <div className="notices" role="status">
      {state === 'blocked' && run !== 'stopped' && <button type="button" onClick={() => void host.start(run)}>Click to turn on sound</button>}
      {state === 'failed' && <p className="warn">The sound could not be started. Reload the page, or try another browser.</p>}
      {offer && !guide && !linked && <div className="offer"><p>New here? A short tour shows what each part does, while you play with it.</p><button type="button" className="main" onClick={() => answer(true)}>Take the tour</button><button type="button" onClick={() => answer(false)}>No thanks</button></div>}
      {strained && <StrainNotice />}
      {said && <div className="said"><p>{said}</p><button type="button" onClick={() => store.say('')}>Dismiss</button></div>}
      {!keeping && <p className="warn">This browser is not saving your rack. Use Export file to keep it.</p>}
      {missing.length > 0 && <p>This rack uses {missing.length === 1 ? 'a module' : 'modules'} this version does not have: {missing.join(', ')}. {missing.length === 1 ? 'Its place is' : 'Their places are'} kept.</p>}
    </div>
  );
}
