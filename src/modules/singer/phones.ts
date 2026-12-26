// Copied from Croon (github.com/iw978599/discobot-croon, GPL-3.0), src/voice/phones.ts.
import type { Mouth } from './mouths.ts';

// What a mouth does for each sound of English, by the names the Carnegie Mellon dictionary gives them.
export interface Vowel { mouths: Mouth[]; long?: boolean }
export const VOWELS: Record<string, Vowel> = {
  IY: { mouths: ['iy'] }, IH: { mouths: ['ih'] }, EH: { mouths: ['eh'] }, AE: { mouths: ['ae'] }, AA: { mouths: ['aa'] }, AO: { mouths: ['ao'] }, UH: { mouths: ['uh'] }, UW: { mouths: ['uw'] }, AH: { mouths: ['ah'] }, AX: { mouths: ['ax'] }, ER: { mouths: ['er'] },
  EY: { mouths: ['ey', 'iy'] }, OW: { mouths: ['ow', 'uw'] }, AY: { mouths: ['aa', 'iy'] }, AW: { mouths: ['aa', 'uw'] }, OY: { mouths: ['ao', 'iy'] },
  // The beginnings of two of those by themselves, for a vowel held over several notes.
  E: { mouths: ['ey'] }, O: { mouths: ['ow'] },
};
export interface Consonant {
  // where the way is narrowed, from 0 at the voice box to 1 at the lips, how much of its length, and how wide it is left (centimetres)
  at: number; over: number; gap: number;
  voice: number; seconds: number;
  hiss?: number; tone?: number; nose?: boolean; burst?: number; breath?: number;
  // `tone` is where its hiss or its burst begins to fade, in Hz
  // a mouth it brings with it, in place of its neighbours'
  mouth?: Mouth;
}
// The numbers were tuned by a speech recogniser: small changes were kept when it made out sung words better.
export const CONSONANTS: Record<string, Consonant> = {
  P: { at: 0.975, over: 0.03, gap: 0, voice: 0, seconds: 0.0981, burst: 0.4616, tone: 1069, breath: 0.0323 },
  B: { at: 0.9625, over: 0.0339, gap: 0, voice: 0.1177, seconds: 0.0366, burst: 0.1809, tone: 1000 },
  T: { at: 0.8566, over: 0.0551, gap: 0, voice: 0, seconds: 0.08, burst: 0.6224, tone: 2109, breath: 0.05 },
  D: { at: 0.836, over: 0.05, gap: 0, voice: 0.4618, seconds: 0.0465, burst: 0.2904, tone: 3075 },
  K: { at: 0.6627, over: 0.0881, gap: 0, voice: 0, seconds: 0.0793, burst: 1.0473, tone: 2681, breath: 0.0393 },
  G: { at: 0.6772, over: 0.0534, gap: 0, voice: 0.2041, seconds: 0.0544, burst: 0.2376, tone: 3682 },
  M: { at: 0.942, over: 0.0231, gap: 0, voice: 1, seconds: 0.0799, nose: true },
  N: { at: 0.8782, over: 0.0638, gap: 0, voice: 1, seconds: 0.0948, nose: true },
  NG: { at: 0.6858, over: 0.0989, gap: 0, voice: 0.5107, seconds: 0.105, nose: true },
  F: { at: 0.985, over: 0.0322, gap: 0.166, voice: 0, seconds: 0.11, hiss: 0.3276, tone: 4877 },
  V: { at: 0.99, over: 0.02, gap: 0.1481, voice: 0.938, seconds: 0.0611, hiss: 0.1415, tone: 4147 },
  TH: { at: 0.941, over: 0.035, gap: 0.24, voice: 0, seconds: 0.0845, hiss: 0.2121, tone: 6000 },
  DH: { at: 0.9332, over: 0.02, gap: 0.4005, voice: 1, seconds: 0.0308, hiss: 0.0521, tone: 5000 },
  S: { at: 0.8666, over: 0.0418, gap: 0.2275, voice: 0, seconds: 0.1172, hiss: 0.38, tone: 4500 },
  Z: { at: 0.88, over: 0.027, gap: 0.1738, voice: 0.1626, seconds: 0.0491, hiss: 0.2808, tone: 5229 },
  SH: { at: 0.8, over: 0.07, gap: 0.26, voice: 0, seconds: 0.125, hiss: 0.7085, tone: 5530, mouth: 'uh' },
  ZH: { at: 0.8174, over: 0.0704, gap: 0.2925, voice: 0.2831, seconds: 0.09, hiss: 0.6052, tone: 3670, mouth: 'uh' },
  HH: { at: 0.5, over: 0.01, gap: 9, voice: 0.05, seconds: 0.08, breath: 1 },
  L: { at: 0.9169, over: 0.059, gap: 0.7618, voice: 1, seconds: 0.1193, mouth: 'ow' },
  R: { at: 0.6165, over: 0.0244, gap: 0.4607, voice: 1, seconds: 0.0682, mouth: 'er' },
  W: { at: 0.9816, over: 0.0562, gap: 1.0056, voice: 0.7571, seconds: 0.0566, mouth: 'uw' },
  Y: { at: 0.6952, over: 0.0743, gap: 0.7098, voice: 1, seconds: 0.07, mouth: 'iy' },
};
// How quickly things move, in seconds, and how strong the air is.
export const HABITS = { closing: 0.035, sliding: 0.0355, opening: 0.03, tongue: 0.0198, after: 0.0109, starting: 0.038, stopping: 0.0154, burst: 0.0128, air: 0.1939, hiss: 1.2, nose: 0.9 };
// The two that are really two each.
export const PAIRS: Record<string, string[]> = { CH: ['T', 'SH'], JH: ['D', 'ZH'] };
export const beginningOf = (vowel: string) => ({ EY: 'E', OW: 'O', AY: 'AA', AW: 'AA', OY: 'AO' })[vowel] ?? vowel;
export const isVowel = (phone: string) => phone in VOWELS;
