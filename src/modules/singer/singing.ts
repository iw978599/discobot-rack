// Copied from Croon (github.com/iw978599/discobot-croon, GPL-3.0), src/voice/singing.ts.
import { dice } from './dice.ts';
import { MOUTHS } from './mouths.ts';
import { CONSONANTS, HABITS, VOWELS } from './phones.ts';
import { LONGEST, RATE, Tract, spread } from './tract.ts';

export interface Singer {
  // the length of the throat in tubes: 44 is a big man, 38 most women, 33 a child
  length: number;
  // 0 soft and airy, 1 pressed and bright
  effort: number;
  breath: number; vibrato: number;
  // seconds to slide from one note to the next
  glide: number;
}
// One sound of the mouth, and when it is being made, in seconds.
export interface Saying { phone: string; from: number; to: number }
export const EVERY = 48;
const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12), ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// The voice itself: a voice box, a throat, a mouth and a nose, told what to say. `shape` is asked every EVERY samples and
// `next` for each sample. Neither makes anything new, so it can run where sound is played.
export class Voice {
  said: Saying[] = []; many = 0; now = 0;
  readonly tract: Tract; count: number;
  loud = 0; velum = 0; pitch: number;
  private readonly chance: () => number; private readonly tick: number;
  private readonly points = new Float64Array(9).fill(1.5); private readonly slow = new Float64Array(9).fill(1.5); private readonly mouth = new Float64Array(9);
  private breath = 0; private hiss = 0; private hissAt = 1; private tone = 5000; private phase = 0; private tilt = 0; private low = 0; private held = 0; private jitter = 0; private shimmer = 1; private first = true; private damp = 0; private dull = 0; private duller = 0;
  private hz = 100; private open = 0.6; private bright = 0.5; private soft = 0.5; private at = 0;
  constructor(public singer: Singer, midi: number, seed = 11, private readonly rate = RATE) { this.chance = dice(seed); this.tick = EVERY / rate; this.pitch = midi; this.count = this.tubes(); this.tract = new Tract(this.count); }
  // The same throat takes more tubes when there are more samples in a second.
  private tubes() { return Math.min(LONGEST, Math.round(this.singer.length * this.rate / RATE)); }
  sized(): void { const count = this.tubes(); if (count !== this.count) { this.count = count; this.tract.resize(count); } }

  // What the mouth is doing at `time`: the note it makes for, how long since that note began, and how strongly it is sung.
  shape(time: number, aim: number, since: number, strength: number): void {
    const { said, many, tract, count, points, slow, mouth, singer, tick, chance } = this;
    while (this.now + 1 < many && said[this.now + 1].from <= time) this.now++;
    const now = this.now, here = said[now];
    // The vowel the tongue is making for: this one, or the one that is coming if a consonant is being said.
    this.mouthAt(time); for (let n = 0; n < 9; n++) { if (this.first) slow[n] = points[n] = mouth[n]; slow[n] += (mouth[n] - slow[n]) * tick / HABITS.tongue; points[n] += (slow[n] - points[n]) * tick / HABITS.after; }
    spread(points, count, tract.wide);
    let voiced = 0, airy = 0, hissing = 0, nose = 0;
    const next = now + 1 < many ? said[now + 1] : null, over = time >= here.to && (!next || next.from > here.to + 0.04), sounding = time >= here.from - 0.001 && !over;
    for (let index = Math.max(0, now - 2); index <= now + 1 && index < many; index++) {
      const one = said[index], shape = CONSONANTS[one.phone]; if (!shape) continue;
      // Closing takes a moment, and so does opening; a stop lets go all at once.
      const stop = shape.gap === 0 && !shape.nose, released = one.phone === 'HH' ? one.to : one.to - (stop ? this.airAfter(index) : 0), closing = one.phone === 'R' || one.phone === 'W' || one.phone === 'Y' || one.phone === 'L' ? HABITS.sliding : HABITS.closing, opening = stop ? HABITS.opening : closing;
      const shut = time < one.from ? ease(1 - (one.from + 0.008 - time) / closing) : time < released ? 1 : ease(1 - (time - released) / opening); if (shut <= 0) continue;
      if (shape.gap < 5) {
        const at = shape.at === 0.66 ? (mouth[5] < 1.4 && mouth[3] > 2 ? 0.72 : 0.64) : shape.at, middle = at * (count - 1), span = Math.max(0.8, shape.over * count), firm = stop && time >= released ? shut * 0.8 : shut;
        for (let n = Math.max(1, Math.floor(middle - span * 3)); n < count; n++) { const far = Math.abs(n - middle) / span, pull = far < 1 ? 1 : Math.max(0, 1 - (far - 1) / 2) ** 2; if (pull > 0 && tract.wide[n] > shape.gap) tract.wide[n] += (Math.max(shape.gap, 0.0001) - tract.wide[n]) * firm * pull; }
        if (shape.hiss && time >= one.from - 0.01 && time < one.to + 0.01) { hissing = shape.hiss; this.tone = shape.tone ?? 5000; this.hissAt = Math.min(count - 1, Math.round(middle + span)); }
        if (stop && time >= released && time < released + HABITS.burst) { hissing = Math.max(hissing, (shape.burst ?? 0) * (1 - (time - released) / HABITS.burst)); this.tone = shape.tone ?? 3000; this.hissAt = Math.min(count - 1, Math.round(middle + span)); }
      }
      if (shape.nose) nose = Math.max(nose, shut);
      if (index === now && sounding) { voiced = shape.voice; if (stop && time >= released) { voiced = shape.voice > 0 ? 0.8 : 0; airy = shape.voice > 0 ? 0 : 0.8; } if (one.phone === 'HH') airy = 0.9; }
    }
    if (sounding && VOWELS[here.phone]) voiced = 1;
    voiced *= strength;
    this.loud += (voiced - this.loud) * tick / (voiced > this.loud ? HABITS.starting : HABITS.stopping); this.breath += (airy - this.breath) * tick / 0.008; this.hiss += (hissing - this.hiss) * tick / (hissing > this.hiss ? 0.006 : 0.008); this.velum += (nose - this.velum) * tick / 0.015;
    if (this.loud < 1e-4) this.loud = 0;
    this.pitch += (aim - this.pitch) * Math.min(1, tick * 3 / Math.max(0.004, singer.glide));
    const sway = singer.vibrato * ease((since - 0.25) / 0.4) * Math.sin(2 * Math.PI * 5.4 * time) * 0.9; this.jitter += ((chance() - 0.5) * 0.25 - this.jitter) * 0.05;
    this.hz = hzOf(this.pitch + sway + this.jitter); tract.velum = this.velum; tract.shaped(); if (this.first) { tract.shaped(); this.first = false; }
    this.open = 0.78 - 0.34 * singer.effort; this.bright = 1 - Math.exp(-2 * Math.PI * (900 * 7 ** singer.effort) / (2 * this.rate)); this.soft = 1 - Math.exp(-2 * Math.PI * this.tone / (2 * this.rate)); this.at = 0;
  }
  next(): number {
    const { tract, chance, hz, open, soft, loud, singer } = this, spot = Math.max(1, this.hissAt); let sum = 0;
    for (let half = 0; half < 2; half++) {
      this.phase += hz / (2 * this.rate); if (this.phase >= 1) { this.phase -= 1; this.shimmer = 1 + (chance() - 0.5) * 0.06; }
      // How fast the air through the voice box is changing: it swells while the folds part and is cut off as they meet.
      const x = this.phase / open, flow = this.phase < open ? x * x * (1 - x) * 6.75 : 0, source = this.phase < open ? (2 * x - 3 * x * x) : 0;
      this.tilt += (source - this.tilt) * this.bright; const noise = chance() * 2 - 1; this.low += (noise - this.low) * 0.35;
      const glottis = this.tilt * loud * this.shimmer * 0.5 + this.low * (0.05 * singer.breath * loud * (0.3 + flow) * 2 + HABITS.air * this.breath);
      this.dull += (noise - this.dull) * soft; this.duller += (this.dull - this.duller) * soft; this.damp += (this.duller - this.damp) * 0.06; const sharp = (this.duller - this.damp) * this.hiss * HABITS.hiss * (loud > 0.05 ? 0.5 + flow * 0.7 : 1);
      tract.step(glottis, sharp, spot, (this.at + half / 2) / EVERY); sum += tract.lips + tract.nostrils * HABITS.nose;
    }
    // Nothing under the voice itself, so doors do not slam.
    this.at++; this.held += (sum - this.held) * 0.006; return (sum - this.held) * 0.32;
  }

  // How much of a stop is the air let out after it opens.
  private airAfter(index: number): number {
    const one = this.said[index], shape = CONSONANTS[one.phone], next = index + 1 < this.many ? this.said[index + 1] : null, before = index > 0 ? this.said[index - 1] : null, long = one.to - one.from;
    if (!next || next.from > one.to + 0.02) return Math.min(long * 0.35, 0.03);
    return Math.min(long * 0.5, (shape.breath ?? 0.008) * (before && before.phone === 'S' && before.to > one.from - 0.01 ? 0.25 : VOWELS[next.phone] ? 1 : 0.4));
  }
  private mouthAt(time: number): void {
    const { said, now, many, mouth } = this, here = said[now], own = VOWELS[here.phone];
    if (own) {
      const one = own.mouths[0], two = own.mouths[1], a = MOUTHS[one]; if (!two) { for (let n = 0; n < 9; n++) mouth[n] = a[n]; return; }
      // The second half of an "ay" comes late, however long the note.
      const b = MOUTHS[two], turn = Math.min((here.to - here.from) * 0.55, 0.16), part = ease((time - (here.to - turn)) / (turn * 0.9)) * (one === 'ey' || one === 'ow' ? 0.8 : 0.85); for (let n = 0; n < 9; n++) mouth[n] = a[n] + (b[n] - a[n]) * part; return;
    }
    let shape = MOUTHS.ax; const brings = CONSONANTS[here.phone].mouth;
    if (brings) shape = MOUTHS[brings]; else {
      let next = -1, before = -1; for (let n = now + 1; n < now + 4 && n < many; n++) if (VOWELS[said[n].phone] && said[n].from - here.to < 0.3) { next = n; break; } for (let n = now - 1; n >= Math.max(0, now - 3); n--) if (VOWELS[said[n].phone] && here.from - said[n].to < 0.3) { before = n; break; }
      const from = time > (here.from + here.to) / 2 ? (next >= 0 ? next : before) : before >= 0 ? before : next; if (from >= 0) { const mouths = VOWELS[said[from].phone].mouths; shape = MOUTHS[mouths[from === next ? 0 : mouths.length - 1]]; }
    }
    for (let n = 0; n < 9; n++) mouth[n] = shape[n];
  }
}
