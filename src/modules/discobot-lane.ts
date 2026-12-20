import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { noteName } from './describe.ts';
import { AMBER, DIM, words } from './draw.ts';

// How this module's lane stands with Discobot.
export const NO_LINK = 0, PLAYED = 1, LISTENED = 2, REFUSED = 3;
const LANES = ['Synth 1', 'Synth 2', 'Synth 3', 'Synth 4', 'Synth 5'];

// The engine sends it the lane's notes, and takes its Left and Right back to the lane (RackEngine).
export const discobotLane: ModuleDef = {
  type: 'discobot-lane', name: 'Discobot Lane', job: 'connect', width: 250,
  help: 'Brings in the notes of a synth lane in Discobot Studio, and sends your sound back to that lane.',
  tryThis: 'In Discobot, add this rack as a guest, then choose Play With on a lane.',
  knobs: [
    { id: 'lane', label: 'Lane', help: 'Which of Discobot\'s synth lanes to use.', min: 0, max: 4, default: 0, step: 1, options: LANES },
    { id: 'mode', label: 'Mode', help: 'Play takes the lane over: its own sound is silent and yours is heard. Listen hears its notes and leaves it playing.', min: 0, max: 1, default: 0, step: 1, options: ['Play', 'Listen'] },
  ],
  inputs: [
    { id: 'left', label: 'Left', signal: 'sound', does: "Sends this sound back to the lane in Discobot.", help: "Your sound, on its way back to the lane. It is heard at the lane's own level and effects." },
    { id: 'right', label: 'Right', signal: 'sound', does: "Sends this sound back to the right side of the lane.", help: 'The right side of your sound. Empty, Left is heard on both.' },
  ],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The note the lane is playing. Plug it into an oscillator.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Open while the note lasts. Plug it into an envelope.' },
    { id: 'velocity', label: 'Vel', signal: 'move', help: 'How hard the note is played, from 0 to 10 volts.' },
  ],
  create: ({ sampleRate }) => {
    const held: Array<{ id: number; volts: number; velocity: number }> = [];
    let volts = 0, velocity = GATE_VOLTS, rest = 0, open = false, link = NO_LINK;
    const top = () => { const last = held[held.length - 1]; if (last) { volts = last.volts; velocity = last.velocity * GATE_VOLTS; } };
    return {
      message(value) {
        const given = value as { type: string; id: number; volts: number; velocity: number; link: number };
        if (given.type === 'on') {
          // The gate shuts for a moment between notes, so that each starts its envelope afresh. Notes
          // that start together are one chord, whose highest comes last.
          if (open) rest = Math.round(sampleRate * 0.001);
          if (held.length < 64) held.push({ id: given.id, volts: given.volts, velocity: given.velocity });
          top();
        } else if (given.type === 'off') {
          const at = held.findIndex(note => note.id === given.id);
          if (at >= 0) { held.splice(at, 1); top(); }
        } else if (given.type === 'allOff') held.length = 0;
        else if (given.type === 'link') link = given.link;
      },
      process(_inputs, outputs) {
        open = held.length > 0 && rest === 0;
        outputs[0] = volts; outputs[1] = open ? GATE_VOLTS : 0; outputs[2] = velocity;
        if (rest > 0) rest--;
      },
      view(target) { target[0] = link; target[1] = held.length ? 1 : 0; target[2] = volts; return 3; },
    };
  },
  draw(c, w, h, s) {
    const [link = NO_LINK, held = 0, volts = 0] = s.view, lane = LANES[Math.round(s.knobs.lane)];
    words(c, w, h - 40, link === PLAYED ? `Playing ${lane}` : link === LISTENED ? `Listening to ${lane}` : link === REFUSED ? `${lane} is not free. Take it back in Discobot.` : 'Not connected. Add this rack to Discobot as a guest.');
    c.fillStyle = held ? AMBER : DIM; c.font = "400 30px 'Share Tech Mono', monospace"; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
    c.fillText(link === PLAYED || link === LISTENED ? noteName(volts) : '--', w - 12, h - 12);
  },
};
