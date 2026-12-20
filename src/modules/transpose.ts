import type { ModuleDef } from '../engine/types.ts';
import { noteName } from './describe.ts';
import { AMBER, DIM } from './draw.ts';

export const transpose: ModuleDef = {
  type: 'transpose', name: 'Transpose', job: 'notes', width: 190,
  help: 'Moves a tune up or down, by as many notes as you like.',
  tryThis: 'Try a second, slower sequencer in By, so that a bass line changes key as it goes.',
  knobs: [
    { id: 'octave', label: 'Octave', help: 'Moves it by whole octaves.', min: -4, max: 4, default: 0, step: 1 },
    { id: 'notes', label: 'Notes', help: 'Moves it by single notes, black ones too.', min: -12, max: 12, default: 0, step: 1 },
  ],
  inputs: [
    { id: 'in', label: 'In', signal: 'pitch', does: 'Gives Transpose a tune to move.', help: 'The tune to move.' },
    { id: 'by', label: 'By', signal: 'pitch', does: 'Moves the tune by this much as well.', help: 'Moves it by this many volts as well. One volt is an octave.' },
  ],
  outputs: [{ id: 'pitch', label: 'Pitch', signal: 'pitch', help: 'The tune, moved.' }],
  create: () => {
    let before = 0, after = 0;
    return {
      process(inputs, outputs, knobs) { before = inputs[0]; after = before + inputs[1] + Math.round(knobs[0]) + Math.round(knobs[1]) / 12; outputs[0] = Math.max(-12, Math.min(12, after)); },
      view(target) { target[0] = before; target[1] = after; return 2; },
    };
  },
  draw(c, w, h, s) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "400 26px 'Share Tech Mono', monospace";
    c.fillStyle = DIM; c.fillText(noteName(s.view[0] ?? 0), w * 0.24, h / 2);
    c.fillStyle = AMBER; c.fillText(noteName(s.view[1] ?? 0), w * 0.76, h / 2);
    c.beginPath(); c.moveTo(w / 2 - 8, h / 2 - 9); c.lineTo(w / 2 + 10, h / 2); c.lineTo(w / 2 - 8, h / 2 + 9); c.fill();
  },
};
