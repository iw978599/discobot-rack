import type { ModuleDef } from '../engine/types.ts';
import { DIM, words } from './draw.ts';

export interface NoteData { text: string }
export const NOTE_MOST = 400;
export const noteData = (data: unknown): NoteData => { const text = (data as NoteData | null)?.text; return { text: typeof text === 'string' ? text.slice(0, NOTE_MOST) : '' }; };

export const note: ModuleDef = {
  type: 'note', name: 'Note to self', job: 'connect', width: 220,
  help: 'Somewhere to write down what a patch does, or which knob to turn. It makes no sound.',
  tryThis: 'Try leaving one beside a patch that you mean to share.',
  knobs: [], inputs: [], outputs: [],
  data: noteData(null), checkData: noteData,
  create: () => ({ process: () => {} }),
  // Its words are in a box laid over its screen (ui/Screen.tsx). This is for its picture in the library.
  draw(c, w, h, s) { const { text } = noteData(s.data); if (!text) { c.fillStyle = DIM; c.fillRect(14, h * 0.3, w * 0.7, 3); c.fillRect(14, h * 0.5, w * 0.8, 3); c.fillRect(14, h * 0.7, w * 0.45, 3); } else words(c, w, h, text, 15); },
};
