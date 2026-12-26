// Copied from Croon (github.com/iw978599/discobot-croon, GPL-3.0), src/words/words.ts.
import { isVowel } from './phones.ts';

// Written words to the syllables they are sung in. The dictionary knows most; the rest are read by rule, as a stranger would.

export const LETTERS = 'AA AE AH AO AW AX AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' ');
export type Dictionary = Map<string, string>;
export const readDictionary = (text: string): Dictionary => new Map(text.split('\n').map(line => { const at = line.indexOf(' '); return [line.slice(0, at), line.slice(at + 1)]; }));
const spelled = (code: string) => [...code].map(letter => LETTERS[letter.charCodeAt(0) - 48]);

// The clusters an English syllable may begin with; what cannot begin one ends the one before.
const BEGINS = new Set('P R,P L,P Y,B R,B L,B Y,T R,T W,D R,D W,K R,K L,K W,K Y,G R,G L,G W,F R,F L,F Y,TH R,TH W,SH R,S P,S T,S K,S M,S N,S W,S L,M Y,V Y,HH Y,S P R,S P L,S T R,S K R,S K W,S K Y'.split(','));
export function syllables(phones: string[]): string[][] {
  const cores = phones.flatMap((phone, at) => (isVowel(phone) ? [at] : [])); if (cores.length < 2) return [phones];
  const cuts = [0]; for (let n = 1; n < cores.length; n++) { let cut = cores[n]; while (cut - 1 > cores[n - 1] && phones[cut - 1] !== 'NG' && (cut === cores[n] || BEGINS.has(phones.slice(cut - 1, cores[n]).join(' ')))) cut--; cuts.push(cut); }
  return cuts.map((cut, n) => phones.slice(cut, cuts[n + 1] ?? phones.length));
}

// Letters to sounds. The first rule that fits is used; ^ is the word's start and $ its end, V stands for a vowel letter and C for a consonant.
const RULES: Array<[string, string, string, string]> = ([
  ['^', 'i', '$', 'AY'], ['^', 'the', '$', 'DH AX'], ['', 'all', '', 'AO L'], ['', 'ine', '$', 'AY N'],
  ['', 'tion', '', 'SH AX N'], ['', 'sion', '', 'ZH AX N'], ['', 'ture', '$', 'CH ER'], ['', 'ough', '', 'OW'], ['', 'augh', '', 'AO'], ['', 'eigh', '', 'EY'], ['', 'igh', '', 'AY'], ['', 'tch', '', 'CH'], ['', 'dge', '', 'JH'], ['', 'sch', '', 'S K'], ['^', 'kn', '', 'N'], ['^', 'wr', '', 'R'], ['^', 'ps', '', 'S'], ['', 'mb', '$', 'M'], ['^', 'gn', '', 'N'], ['', 'ous', '$', 'AX S'], ['', 'ing', '$', 'IH NG'], ['', 'ies', '$', 'IY Z'], ['', 'le', '$', 'AX L'],
  ['', 'ch', '', 'CH'], ['', 'sh', '', 'SH'], ['', 'th', '', 'TH'], ['', 'ph', '', 'F'], ['', 'gh', '', 'G'], ['', 'wh', '', 'W'], ['', 'ck', '', 'K'], ['', 'ng', '', 'NG'], ['', 'nk', '', 'NG K'], ['', 'qu', '', 'K W'],
  ['', 'air', '', 'EH R'], ['', 'are', '$', 'EH R'], ['', 'ear', '', 'IH R'], ['', 'eer', '', 'IH R'], ['', 'ire', '$', 'AY ER'], ['', 'ore', '$', 'AO R'], ['', 'our', '', 'AO R'], ['', 'ure', '$', 'Y UH R'], ['', 'ar', '', 'AA R'], ['', 'er', '', 'ER'], ['', 'ir', '', 'ER'], ['', 'ur', '', 'ER'], ['', 'or', '', 'AO R'],
  ['', 'ee', '', 'IY'], ['', 'ea', '', 'IY'], ['', 'oo', '', 'UW'], ['', 'ou', '', 'AW'], ['', 'ow', '$', 'OW'], ['', 'ow', '', 'AW'], ['', 'oy', '', 'OY'], ['', 'oi', '', 'OY'], ['', 'ai', '', 'EY'], ['', 'ay', '', 'EY'], ['', 'ey', '$', 'IY'], ['', 'ei', '', 'EY'], ['', 'oa', '', 'OW'], ['', 'au', '', 'AO'], ['', 'aw', '', 'AO'], ['', 'ew', '', 'UW'], ['', 'ie', '', 'IY'], ['', 'ue', '$', 'UW'], ['', 'ui', '', 'UW'],
  ['', 'a', 'Ce$', 'EY'], ['', 'e', 'Ce$', 'IY'], ['', 'i', 'Ce$', 'AY'], ['', 'o', 'Ce$', 'OW'], ['', 'u', 'Ce$', 'UW'], ['C', 'es', '$', 'Z'], ['C', 'ed', '$', 'D'], ['^C', 'e', '$', 'IY'], ['^CC', 'e', '$', 'IY'], ['', 'e', '$', ''],
  ['', 'a', '$', 'AX'], ['', 'o', '$', 'OW'], ['', 'i', '$', 'IY'], ['', 'u', '$', 'UW'], ['^', 'y', '', 'Y'], ['^C', 'y', '$', 'AY'], ['^CC', 'y', '$', 'AY'], ['', 'y', '$', 'IY'], ['', 'y', '', 'IH'],
  ['', 'a', '', 'AE'], ['', 'e', '', 'EH'], ['', 'i', '', 'IH'], ['', 'o', '', 'AA'], ['', 'u', '', 'AH'],
  ['', 'c', 'e', 'S'], ['', 'c', 'i', 'S'], ['', 'c', 'y', 'S'], ['', 'c', '', 'K'], ['', 'g', 'e', 'JH'], ['', 'g', 'y', 'JH'], ['', 'g', '', 'G'], ['', 'x', '', 'K S'], ['', 'j', '', 'JH'], ['', 'q', '', 'K'], ['V', 's', '$', 'Z'], ['', 's', '', 'S'], ['', 'h', '', 'HH'],
] as Array<[string, string, string, string]>).concat([...'bdfklmnprtvwz'].map(letter => ['', letter, '', letter.toUpperCase()]));
const like = (pattern: string, letter: string | undefined) => (pattern === '$' || pattern === '^' ? letter === undefined : pattern === 'V' ? /[aeiouy]/.test(letter ?? '') : pattern === 'C' ? /[^aeiouy]/.test(letter ?? '') && letter !== undefined : pattern === letter);
export function byRule(word: string): string[] {
  const letters = word.toLowerCase().replace(/[^a-z]/g, '').replace(/([bcdfghjklmnpqrstvwxz])\1/g, '$1'), out: string[] = [];
  for (let at = 0; at < letters.length;) {
    const rule = RULES.find(([before, own, after]) => letters.startsWith(own, at) && [...before].every((one, n) => like(one, letters[at - before.length + n])) && [...after].every((one, n) => like(one, letters[at + own.length + n])));
    if (!rule) { at++; continue; } out.push(...rule[3].split(' ').filter(Boolean)); at += rule[1].length;
  }
  return out.length ? out : ['AX'];
}
const DIGITS = 'zero one two three four five six seven eight nine'.split(' ');

export interface Syllable { word: string; phones: string[]; first: boolean; last: boolean }
// A line of words, as its syllables. An underscore holds the syllable before it over another note.
export function readWords(text: string, dictionary: Dictionary): Syllable[] {
  return text.replace(/\d/g, digit => ` ${DIGITS[Number(digit)]} `).replace(/[’‘]/g, "'").replace(/[^\p{L}'_ \n-]/gu, ' ').split(/[\s-]+/).filter(word => /[\p{L}_]/u.test(word)).flatMap(raw => {
    if (/^_+$/.test(raw)) return [...raw].map(() => ({ word: '_', phones: [], first: false, last: false }));
    const word = raw.toLowerCase().normalize('NFD').replace(/[^a-z']/g, '').replace(/^'+(?=\w{4})/, ''), code = dictionary.get(word) ?? dictionary.get(word.replace(/'+$/, '')) ?? (word.endsWith("in'") ? dictionary.get(`${word.slice(0, -1)}g`) : undefined), parts = syllables(code ? spelled(code) : byRule(word));
    return parts.map((phones, n) => ({ word: raw, phones, first: n === 0, last: n === parts.length - 1 }));
  });
}
