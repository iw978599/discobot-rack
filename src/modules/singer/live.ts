import { CONSONANTS, PAIRS, VOWELS, beginningOf, isVowel } from './phones.ts';
import { Voice, type Saying } from './singing.ts';

// Croon's voice, sung as it is played: what is said is not known until a gate opens, nor how long for until it shuts.
export interface Ready { head: string[]; core: string; tail: string[] }
const seconds = (phone: string, next: string | undefined) => { const { seconds, breath = 0 } = CONSONANTS[phone]; return seconds * (next && !isVowel(next) && !'RLW'.includes(next) ? 0.75 : 1) + (phone === 'HH' ? 0 : next && isVowel(next) ? breath : breath * 0.4); };

// Syllables as they are sung. One with nothing in it holds the vowel before it, and has that one's ending in its place.
export function madeReady(syllables: string[][]): Ready[] {
  const out: Ready[] = [];
  for (const syllable of syllables) {
    const phones = syllable.flatMap(phone => PAIRS[phone] ?? [phone]).filter(phone => phone in VOWELS || phone in CONSONANTS), was = out[out.length - 1];
    if (!phones.length) { if (was) { out.push({ head: [], core: was.core, tail: was.tail }); was.core = beginningOf(was.core); was.tail = []; } continue; }
    const at = phones.findIndex(isVowel); out.push(at < 0 ? { head: [], core: 'AX', tail: phones } : { head: phones.slice(0, at), core: phones[at], tail: phones.slice(at + 1).filter(phone => !isVowel(phone)) });
  }
  return out;
}

const FOREVER = 1e9;
export class Live {
  private readonly pool: Saying[] = Array.from({ length: 32 }, () => ({ phone: 'AX', from: -1, to: -0.9 }));
  // Which of them is the vowel being held.
  private held = -1; private ending: string[] = [];
  constructor(readonly voice: Voice) { voice.said = this.pool; voice.many = 1; }
  // When there is nothing more to say.
  get over(): number { const { pool, voice } = this; return pool[voice.many - 1].to; }

  private put(phone: string, from: number, to: number): void { const { voice, pool } = this; if (voice.many >= pool.length) return; const one = pool[voice.many++]; one.phone = phone; one.from = from; one.to = to; }
  open(syllable: Ready, time: number): void {
    const { voice, pool } = this;
    // Whatever was still to be said is not; what has been keeps its last few, since the mouth is on its way from them.
    while (voice.many > 1 && pool[voice.many - 1].from >= time) voice.many--;
    pool[voice.many - 1].to = Math.min(pool[voice.many - 1].to, time);
    const drop = Math.max(0, voice.many - 3); if (drop) { for (let n = 0; n < 3; n++) { const one = pool[n]; pool[n] = pool[n + drop]; pool[n + drop] = one; } voice.many = 3; }
    voice.now = 0; let at = time + 0.012;
    const { head } = syllable; for (let n = 0; n < head.length; n++) { const long = seconds(head[n], n + 1 < head.length ? head[n + 1] : syllable.core); this.put(head[n], at, at + long); at += long; }
    this.held = voice.many; this.ending = syllable.tail; this.put(syllable.core, at, FOREVER);
  }
  shut(time: number): void {
    if (this.held < 0) return; const { pool, ending } = this, vowel = pool[this.held];
    // However short the note, there is a vowel in it, and a vowel that is two gets to its second.
    const two = VOWELS[vowel.phone].mouths.length > 1; let at = vowel.to = Math.max(time + (two ? 0.09 : 0.01), vowel.from + (two ? 0.16 : 0.09)); this.held = -1;
    for (let n = 0; n < ending.length; n++) { const long = seconds(ending[n], ending[n + 1]); this.put(ending[n], at, at + long); at += long; }
  }
}
