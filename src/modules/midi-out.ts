import type { ModuleDef } from '../engine/types.ts';
import { noteName } from './describe.ts';
import { AMBER, DIM } from './draw.ts';
import { clamp } from './parts.ts';

// What a module sends to things outside the rack, in MIDI's own bytes: `at` is which sample since it was last collected.
export class Sent {
  static readonly MOST = 64;
  readonly at = new Int32Array(Sent.MOST); readonly bytes = new Uint8Array(Sent.MOST * 3); count = 0; now = 0;
  put(status: number, one: number, two: number): void {
    if (this.count >= Sent.MOST) return;
    const at = this.count++; this.at[at] = this.now; this.bytes[at * 3] = status; this.bytes[at * 3 + 1] = one; this.bytes[at * 3 + 2] = two;
  }
}

export const midiOut: ModuleDef = {
  type: 'midi-out', name: 'MIDI Out', job: 'notes', width: 230,
  help: 'Has the rack play a real synth, or another program such as VCV Rack, with MIDI.',
  tryThis: 'Press Connect on its screen and choose where to send. Then plug in the Pitch and Gate of a Sequencer.',
  knobs: [
    { id: 'channel', label: 'Channel', help: 'Which MIDI channel to send on.', min: 1, max: 16, default: 1, step: 1 },
    { id: 'control', label: 'Control', help: 'Which control Move turns. 1 is the mod wheel, and 74 is often the brightness.', min: 1, max: 119, default: 1, step: 1 },
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Chooses the note that is sent out.', help: 'Which note to send. It is rounded to the nearest one.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Starts a note when it opens, and ends it when it shuts.', help: 'Opens to start a note, and shuts to end it.' },
    { id: 'velocity', label: 'Vel', signal: 'move', does: 'Sets how hard each note is played.', help: 'How hard each note is played, from 0 to 10 volts. With nothing here it is 8.' },
    { id: 'move', label: 'Move', signal: 'move', does: 'Turns a knob on whatever is being played.', help: 'Sent as a control, from 0 to 10 volts. Try an Envelope.' },
  ],
  outputs: [],
  create: ({ sampleRate }) => {
    // A note's pitch often lands a moment after its gate, and a sliding one is only sent once it has settled.
    const settle = Math.round(sampleRate * 0.001), slide = Math.round(sampleRate * 0.005), every = Math.round(sampleRate * 0.01), sent = new Sent();
    let held = -1, on = 0, open = false, waiting = 0, next = -1, still = 0, control = -1, turned = -1, since = 0;
    const start = (note: number, inputs: Float64Array, connected: Uint8Array, channel: number) => { const before = held, channelBefore = on; held = note; on = channel; sent.put(0x90 | channel, note, connected[2] ? clamp(Math.round(inputs[2] * 12.7), 1, 127) : 102); if (before >= 0) sent.put(0x80 | channelBefore, before, 0); };
    const end = () => { if (held >= 0) sent.put(0x80 | on, held, 0); held = -1; };
    return {
      sent,
      process(inputs, _outputs, knobs, connected) {
        const channel = clamp(Math.round(knobs[0]), 1, 16) - 1, gate = inputs[1] > 1, note = clamp(Math.round(inputs[0] * 12) + 60, 0, 127);
        if (gate && !open) { end(); waiting = settle; }
        // A gate too short to have waited out still plays its note.
        if (waiting > 0 && (--waiting === 0 || !gate)) { waiting = 0; next = note; still = 0; start(note, inputs, connected, channel); }
        if (!gate) end();
        else if (held >= 0 && note !== held) { if (note !== next) { next = note; still = 0; } if (++still >= slide) start(note, inputs, connected, channel); }
        open = gate;
        if (++since >= every) {
          since = 0; const number = Math.round(knobs[1]), value = clamp(Math.round(inputs[3] * 12.7), 0, 127);
          if (!connected[3]) turned = -1; else if (value !== turned || number !== control) { control = number; turned = value; sent.put(0xb0 | channel, number, value); }
        }
        sent.now++;
      },
      view(target) { target[0] = held; return 1; },
    };
  },
  draw(c, w, h, s) {
    const note = s.view[0] ?? -1;
    c.fillStyle = note >= 0 ? AMBER : DIM; c.font = "400 34px 'Share Tech Mono', monospace"; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(note >= 0 ? noteName((note - 60) / 12) : '--', w / 2, h * 0.36);
  },
};
