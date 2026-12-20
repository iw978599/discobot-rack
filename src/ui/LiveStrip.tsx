import { colourOf, useLive } from '../live/start.ts';
import { store } from './store.ts';

// Who else is in the rack.
export function LiveStrip() {
  const live = useLive();
  if (!live) return null;
  const { state, others } = live;
  return (
    <div className="live" role="region" aria-label="Live session">
      <i className={state === 'live' ? 'live-lamp on' : 'live-lamp'} />
      <p role="status">
        {state === 'lost' ? 'The live connection was lost. Trying again. Your changes are kept.' : state === 'joining' ? 'Joining the live session.'
          : others.length === 0 ? 'Live. Nobody else is here yet. They join by opening this rack from their account.' : 'Live with'}
        {state === 'live' && others.map(member => <span key={member.id} className="live-who username"><i style={{ background: colourOf(member) }} />{member.user}</span>)}
      </p>
      <button type="button" onClick={() => store.leaveLive()}>Leave session</button>
    </div>
  );
}
