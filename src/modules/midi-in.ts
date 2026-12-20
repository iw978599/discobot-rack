import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { noteName } from './describe.ts';
import { AMBER, DIM } from './draw.ts';
import { HeldNotes } from './parts.ts';

export type MidiMessage =
  | { type: 'on'; channel: number; volts: number; velocity: number }
  | { type: 'off'; channel: number; volts: number }
  | { type: 'bend' | 'wheel'; channel: number; value: number }
  | { type: 'allOff'; channel: number };

// What a MIDI message means here, or null if it means nothing. Channels are counted from 1.
export function readMidi(bytes: ArrayLike<number>): MidiMessage | null {
  const kind = bytes[0] & 0xf0, channel = (bytes[0] & 0x0f) + 1, one = bytes[1], two = bytes[2];
  if (!(bytes[0] >= 0x80 && bytes[0] < 0xf0) || one === undefined || two === undefined) return null;
  const volts = (one - 60) / 12;
  if (kind === 0x90 && two > 0) return { type: 'on', channel, volts, velocity: two / 127 };
  if (kind === 0x80 || kind === 0x90) return { type: 'off', channel, volts };
  if (kind === 0xe0) return { type: 'bend', channel, value: ((one | two << 7) - 8192) / 8192 };
  if (kind === 0xb0 && one === 1) return { type: 'wheel', channel, value: two / 127 };
  return kind === 0xb0 && (one === 120 || one === 123) ? { type: 'allOff', channel } : null;
}

export const midiIn: ModuleDef = {
  type: 'midi-in', name: 'MIDI In', job: 'notes', width: 230,
  help: 'Plays the rack from a real keyboard or anything else that sends MIDI.',
  tryThis: 'Press Connect on its screen, then plug Pitch into an oscillator and Gate into an envelope.',
  knobs: [{ id: 'channel', label: 'Channel', help: 'Which MIDI channel to listen to.', min: 0, max: 16, default: 0, step: 1, options: ['All', ...Array.from({ length: 16 }, (_, n) => `${n + 1}`)] }],
  inputs: [],
  outputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The note that is held, with the pitch wheel. Plug it into an oscillator.' },
    { id: 'gate', label: 'Gate', signal: 'gate', help: 'Open while a key is held. Plug it into an envelope.' },
    { id: 'velocity', label: 'Vel', signal: 'move', help: 'How hard the key was hit, from 0 to 10 volts.' },
    { id: 'wheel', label: 'Wheel', signal: 'move', help: 'The mod wheel, from 0 to 10 volts.' },
  ],
  create: ({ sampleRate }) => {
    const held = new HeldNotes<number>(sampleRate);
    let channel = 0, bend = 0, wheel = 0, bent = 0, turned = 0;
    return {
      message(value) {
        const given = value as MidiMessage | null;
        if (!given || (channel !== 0 && given.channel !== channel)) return;
        if (given.type === 'on') held.on(given.channel * 1000 + given.volts, given.volts, given.velocity);
        else if (given.type === 'off') held.off(given.channel * 1000 + given.volts);
        else if (given.type === 'bend') bend = given.value * 2 / 12;
        else if (given.type === 'wheel') wheel = given.value * 10;
        else if (given.type === 'allOff') held.clear();
      },
      process(_inputs, outputs, knobs) {
        // What another channel was holding is let go.
        if (Math.round(knobs[0]) !== channel) { channel = Math.round(knobs[0]); held.clear(); }
        // Wheels come in steps, and would be heard as steps.
        bent += (bend - bent) * 0.005; turned += (wheel - turned) * 0.005;
        outputs[1] = held.gate() ? GATE_VOLTS : 0;
        outputs[0] = held.volts + bent; outputs[2] = held.velocity * GATE_VOLTS; outputs[3] = turned;
      },
      view(target) { target[0] = held.volts; target[1] = held.any ? 1 : 0; return 2; },
    };
  },
  draw(c, w, h, s) {
    const on = (s.view[1] ?? 0) > 0;
    c.fillStyle = on ? AMBER : DIM; c.font = "400 34px 'Share Tech Mono', monospace"; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(on ? noteName(s.view[0]) : '--', w / 2, h * 0.36);
  },
};
