import type { ModuleDef } from '../engine/types.ts';
import { AMBER, DIM } from './draw.ts';
import { Edge, amount, clamp } from './parts.ts';
import { Live, madeReady } from './singer/live.ts';
import { EVERY, Voice, type Singer } from './singer/singing.ts';
import { readWords } from './singer/words.ts';

// `said` is how the words are pronounced: their syllables, from the dictionary, which only the page has.
export interface SingerData { text: string; said: string }
export const SINGER_MOST = 600, FIRST_WORDS = 'one more cable and I will sing';
export const saidOf = (text: string, dictionary: Map<string, string>) => readWords(text, dictionary).map(one => one.phones.join('.') || '_').join(' ');
export const singerData = (data: unknown): SingerData => {
  const given = data as SingerData | null, text = typeof given?.text === 'string' ? given.text.replace(/\r/g, '').slice(0, SINGER_MOST) : FIRST_WORDS;
  // Without it the words are sounded out as they are spelled.
  return { text, said: typeof given?.text === 'string' && typeof given.said === 'string' && /^[A-Z._ ]*$/.test(given.said) ? given.said.slice(0, SINGER_MOST * 8) : typeof given?.text === 'string' ? saidOf(text, new Map()) : 'W.AH.N M.AO.R K.EY B.AX.L AX.N.D AY W.IH.L S.IH.NG' };
};
const LOOK = 24;

export const singer: ModuleDef = {
  type: 'singer', name: 'Singer', job: 'make', width: 320,
  help: 'A throat that sings the words you write, one syllable to each note. There is no recording in it, only air going down a pipe.',
  tryThis: 'Try writing your own words. A _ holds the last syllable for one more note.',
  knobs: [
    { id: 'size', label: 'Throat', help: 'How long the throat is: a child to the left, a giant to the right.', min: 28, max: 47, default: 40, step: 1 },
    amount('effort', 'Effort', 'Soft and dark to the left, pressed and bright to the right.', 0.55),
    amount('breath', 'Breath', 'How much air gets past without being sung.', 0.12),
    amount('vibrato', 'Vibrato', 'How far a held note sways.', 0.3),
    amount('slide', 'Slide', 'How long it takes to get from one note to the next.', 0.2),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Sets the note that is sung.', help: 'The note to sing. If it moves while the gate is open, the syllable goes with it.' },
    { id: 'gate', label: 'Gate', signal: 'gate', does: 'Sings the next syllable, and ends it when it shuts.', help: 'Opens to sing the next syllable, holds its vowel, and finishes the word as it shuts.' },
    { id: 'again', label: 'Again', signal: 'gate', does: 'Goes back to the first word.', help: 'Opens to go back to the first word, so that the words stay with the tune.' },
  ],
  outputs: [
    { id: 'out', label: 'Out', signal: 'sound', help: 'The singing.' },
    { id: 'last', label: 'Last', signal: 'gate', help: 'Open while the last syllable is sung, to start something when the words are over.' },
  ],
  data: singerData(null), checkData: singerData,
  create: ({ sampleRate, seed }) => {
    const who: Singer = { length: 40, effort: 0.5, breath: 0.1, vibrato: 0.3, glide: 0.05 }, voice = new Voice(who, 60, 1 + seed, sampleRate), live = new Live(voice), gate = new Edge(), again = new Edge(), tick = 1 / sampleRate;
    let ready = madeReady([['AA']]), said = '', place = -1, time = 0, wait = 0, began = 0, open = false, quiet = true, first = false;
    return {
      setData(data) { const next = singerData(data).said; if (next === said) return; said = next; ready = madeReady(next.split(' ').map(one => (one === '_' ? [] : one.split('.')))); if (place >= ready.length) place = -1; },
      process(inputs, outputs, knobs) {
        time += tick;
        if (again.rose(inputs[2])) first = true;
        const rose = gate.rose(inputs[1]), aim = 60 + 12 * inputs[0];
        if (rose && ready.length) {
          place = first ? 0 : (place + 1) % ready.length; first = false; open = true; began = time;
          if (quiet) { voice.tract.clear(); voice.pitch = aim; quiet = false; wait = 0; }
          live.open(ready[place], time);
        } else if (open && !(inputs[1] > 1)) { open = false; live.shut(time); }
        outputs[1] = open && place === ready.length - 1 ? 10 : 0;
        // Between words nothing is worked out at all.
        if (quiet) { outputs[0] = 0; return; }
        if (--wait <= 0) {
          wait = EVERY; if (!open && time > live.over + 0.3) { quiet = true; outputs[0] = 0; return; }
          who.effort = knobs[1]; who.breath = knobs[2]; who.vibrato = knobs[3]; who.glide = 0.005 + 0.4 * knobs[4] * knobs[4]; if (who.length !== knobs[0]) { who.length = knobs[0]; voice.sized(); }
          voice.shape(time, clamp(aim, 12, 96), time - began, 0.9);
        }
        outputs[0] = clamp(voice.next() * LOUD, -10, 10);
      },
      view(target) { const { wide } = voice.tract, { count } = voice; for (let n = 0; n < LOOK; n++) target[n] = wide[Math.round(n * (count - 1) / (LOOK - 1))]; target[LOOK] = quiet ? 0 : voice.loud; target[LOOK + 1] = place; return LOOK + 2; },
    };
  },
  // The way from the voice box, on the left, to the lips, as wide as it is now. The words are in a box laid over the top (ui/Screen.tsx).
  draw(c, w, h, s) {
    const live = s.view.length > LOOK, wide = (n: number) => (live ? s.view[n] : 0.7 + 0.8 * Math.sin(n / 3.4) ** 2), loud = live ? s.view[LOOK] : 0.5, top = h * 0.56, deep = (h - top - 6) / 3, x = (n: number) => 8 + n * (w - 16) / (LOOK - 1);
    c.beginPath(); c.moveTo(x(0), top); for (let n = 1; n < LOOK; n++) c.lineTo(x(n), top); for (let n = LOOK - 1; n >= 0; n--) c.lineTo(x(n), top + 1 + Math.min(3, wide(n)) * deep); c.closePath(); c.fillStyle = loud > 0.04 ? AMBER : DIM; c.globalAlpha = 0.25 + 0.6 * Math.min(1, loud); c.fill(); c.globalAlpha = 1;
    c.beginPath(); for (let n = 0; n < LOOK; n++) { const y = top + 1 + Math.min(3, wide(n)) * deep; if (n) c.lineTo(x(n), y); else c.moveTo(x(n), y); } c.strokeStyle = AMBER; c.lineWidth = 2; c.stroke();
  },
};
const LOUD = 8.5;
