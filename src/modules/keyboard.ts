import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER } from './draw.ts';
import { Approach, amount } from './parts.ts';

// Thirteen keys, C to C. Black ones sit between the white, over their top part.
const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11, 12], BLACK_KEYS: Array<[note: number, after: number]> = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
const BLACK_WIDE = 0.6 / 8, BLACK_TALL = 0.6;

// Which key is at a place on the screen, both 0 to 1.
export function keyAt(x: number, y: number): number {
  if (y < BLACK_TALL) for (const [note, after] of BLACK_KEYS) if (Math.abs(x - after / 8) < BLACK_WIDE / 2) return note;
  return WHITE_KEYS[Math.max(0, Math.min(7, Math.floor(x * 8)))];
}

interface Held { volts: number; velocity: number }

export const keyboard: ModuleDef = {
  type: 'keyboard', name: 'Keyboard', job: 'notes', width: 290,
  help: 'Plays notes by hand: click the keys, or use A to K on your computer keyboard. Z and X change octave.',
  tryThis: 'Try it in place of the Sequencer: Pitch to an oscillator, Gate to an envelope.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves the keys up or down by whole octaves. Z and X turn it.', min: -2, max: 2, default: 0, step: 1 },
    amount('glide', 'Glide', 'How long one note takes to slide to the next.', 0),
  ],
  inputs: [],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The note that is held. Plug it into an oscillator.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Open while a key is held. Plug it into an envelope.' },
    { id: 'velocity', label: 'Velocity', signal: 'move', help: 'How hard the key was hit, from 0 to 10 volts.' },
  ],
  create: ({ sampleRate }) => {
    const held: Held[] = [], slide = new Approach(sampleRate);
    let wanted = 0, now = 0, velocity = GATE_VOLTS, rest = 0;
    const release = (volts: number) => { const at = held.findIndex(key => key.volts === volts); if (at >= 0) held.splice(at, 1); };
    return {
      message(value) {
        const given = value as { type?: unknown; volts?: unknown; velocity?: unknown } | null;
        if (given?.type === 'allOff') { held.length = 0; return; }
        const volts = given?.volts;
        if (typeof volts !== 'number' || !Number.isFinite(volts)) return;
        release(volts);
        if (given?.type === 'on') {
          const hard = typeof given.velocity === 'number' && given.velocity > 0 ? Math.min(1, given.velocity) : 1;
          // The gate shuts for a moment between keys, so that each starts its envelope afresh.
          if (held.length) rest = Math.round(sampleRate * 0.001);
          if (held.length < 32) held.push({ volts, velocity: hard });
        }
        const top = held.at(-1);
        if (top) { wanted = top.volts; velocity = top.velocity * GATE_VOLTS; }
      },
      process(_inputs, outputs, knobs) {
        now = knobs[1] === 0 || Math.abs(wanted - now) < 1e-5 ? wanted : now + (wanted - now) * slide.at(knobs[1] * 1000);
        outputs[0] = now + Math.round(knobs[0]);
        outputs[1] = held.length && rest === 0 ? GATE_VOLTS : 0;
        outputs[2] = velocity;
        if (rest > 0) rest--;
      },
      view(target) { target[0] = held.length ? Math.round(wanted * 12) : -1; return 1; },
    };
  },
  draw(c, w, h, s) {
    const now = s.view.length ? s.view[0] : -1, each = w / 8;
    WHITE_KEYS.forEach((note, index) => { c.fillStyle = note === now ? AMBER : '#d9dbdc'; c.fillRect(index * each + 1, 4, each - 2, h - 8); });
    BLACK_KEYS.forEach(([note, after]) => {
      c.fillStyle = '#0a0b0a'; c.fillRect((after / 8 - BLACK_WIDE / 2) * w - 1, 4, BLACK_WIDE * w + 2, h * BLACK_TALL - 2);
      c.fillStyle = note === now ? AMBER : '#34373a'; c.fillRect((after / 8 - BLACK_WIDE / 2) * w + 1, 4, BLACK_WIDE * w - 2, h * BLACK_TALL - 4);
    });
  },
};
