// Says in plain words what a signal is. Measuring is numbers only, so it can be done in the audio
// thread and sent with a module's other numbers; the words are put together on screen.

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTHING = 0, GATE = 1, HELD = 2, STEADY = 3, SOUND = 4, HISS = 5, TUNE = 6, SLOW = 7;

export type Facts = [kind: number, a: number, b: number];

// A pitch's name: 0 V is C4.
export function noteName(volts: number): string {
  const note = Math.round(volts * 12);
  return `${NOTES[((note % 12) + 12) % 12]}${4 + Math.floor(note / 12)}`;
}

// The time from one rise of a wave to the next is counted into bins, a quarter of a semitone each.
// So the middle one can be found at any time without keeping or sorting the times themselves.
const PER_OCTAVE = 48, BINS = 18 * PER_OCTAVE;

// What is known of a stretch of signal. Stretches can be added together.
class Stretch {
  count = 0; min = Infinity; max = -Infinity; sum = 0; ends = 0; still = 0;
  opens = 0; firstOpen = 0; lastOpen = 0; closes = 0; firstClose = 0; lastClose = 0;
  // Samples that were listened to for rises, the rises, and the times between them.
  judged = 0; rises = 0;
  readonly gaps = new Int32Array(BINS); readonly lengths = new Float64Array(BINS);

  clear(): void {
    this.count = this.sum = this.ends = this.still = this.opens = this.closes = this.judged = this.rises = 0;
    this.min = Infinity; this.max = -Infinity;
    this.gaps.fill(0); this.lengths.fill(0);
  }
  // `later` must come after this one.
  add(later: Stretch): void {
    if (later.opens) { if (!this.opens) this.firstOpen = later.firstOpen; this.lastOpen = later.lastOpen; }
    if (later.closes) { if (!this.closes) this.firstClose = later.firstClose; this.lastClose = later.lastClose; }
    this.count += later.count; this.sum += later.sum; this.ends += later.ends; this.still += later.still;
    this.opens += later.opens; this.closes += later.closes; this.judged += later.judged; this.rises += later.rises;
    this.min = Math.min(this.min, later.min); this.max = Math.max(this.max, later.max);
    for (let bin = 0; bin < BINS; bin++) { this.gaps[bin] += later.gaps[bin]; this.lengths[bin] += later.lengths[bin]; }
  }
}

// Reads a signal sample by sample into a stretch.
class Reader {
  // The level a wave is heard to rise through, and how tall it is: 0 until that is known.
  mean = 0; range = 0;
  private at = 0; private last = NaN; private high = false; private below = false; private rose = -1;

  read(v: number, into: Stretch): void {
    into.count++; into.sum += v;
    if (v < into.min) into.min = v;
    if (v > into.max) into.max = v;
    if ((v < 0.5 && v > -0.5) || (v < 10.5 && v > 9.5)) into.ends++;
    if (Math.abs(v - this.last) < 1e-6) into.still++;
    if (this.at === 0) this.high = v > 5;
    else if (v > 5 !== this.high) {
      this.high = !this.high;
      if (this.high) { if (!into.opens++) into.firstOpen = this.at; into.lastOpen = this.at; }
      else { if (!into.closes++) into.firstClose = this.at; into.lastClose = this.at; }
    }
    if (this.range > 0) {
      into.judged++;
      // It must first go a little below the level: a wave's own wiggles do not count.
      if (v < this.mean - this.range * 0.05) this.below = true;
      else if (this.below && v >= this.mean) {
        this.below = false; into.rises++;
        if (this.rose >= 0) {
          const gap = this.at - this.rose, bin = Math.min(BINS - 1, Math.round(Math.log2(gap) * PER_OCTAVE));
          into.gaps[bin]++; into.lengths[bin] += gap;
        }
        this.rose = this.at;
      }
    }
    this.last = v; this.at++;
  }
  listenFor(stretch: Stretch): void { this.mean = stretch.sum / stretch.count; this.range = stretch.max - stretch.min; }
}

function conclude(all: Stretch, rate: number): Facts {
  if (all.count === 0 || (all.max <= 0.01 && all.min >= -0.01)) return [NOTHING, 0, 0];
  const mean = all.sum / all.count;
  if (all.max - all.min < 0.02) return mean >= 9 ? [HELD, 0, 0] : [STEADY, mean, 0];
  if (all.ends > all.count * 0.98 && all.max > 9 && all.min < 1) {
    // From one opening to the next, or one closing to the next: a slow gate may open only once in this time.
    const byOpen = all.opens >= all.closes, edges = byOpen ? all.opens : all.closes;
    const often = edges > 1 ? (edges - 1) * rate / (byOpen ? all.lastOpen - all.firstOpen : all.lastClose - all.firstClose) : 0;
    if (often <= 20) return [GATE, often, 0];
  }
  let total = 0;
  for (let bin = 0; bin < BINS; bin++) total += all.gaps[bin];
  if (total > 4 && all.rises > 20 * all.judged / rate) {
    let sum = 0, low = -1, middle = -1, high = -1;
    for (let bin = 0; bin < BINS && high < 0; bin++) {
      sum += all.gaps[bin];
      if (low < 0 && sum >= total * 0.2) low = bin;
      if (middle < 0 && sum >= total * 0.5) middle = bin;
      if (sum >= total * 0.8) high = bin;
    }
    const length = 2 ** (middle / PER_OCTAVE);
    if (2 ** (high / PER_OCTAVE) - 2 ** (low / PER_OCTAVE) > length * 0.6) return [HISS, 0, 0];
    // Those within a fiftieth of the middle one, and the one sample that any of them may be out.
    const near = Math.ceil(Math.log2(1.02 + 1 / length) * PER_OCTAVE);
    let count = 0, lengths = 0;
    for (let bin = Math.max(0, middle - near); bin <= Math.min(BINS - 1, middle + near); bin++) { count += all.gaps[bin]; lengths += all.lengths[bin]; }
    return [SOUND, rate * count / lengths, 0];
  }
  if (all.still > all.count * 0.95) return [TUNE, 0, 0];
  return [SLOW, all.min, all.max];
}

export function measure(samples: Float32Array, rate: number): Facts {
  const reader = new Reader(), stretch = new Stretch();
  for (let i = 0; i < samples.length; i++) { const v = samples[i]; stretch.count++; stretch.sum += v; stretch.min = Math.min(stretch.min, v); stretch.max = Math.max(stretch.max, v); }
  if (samples.length) reader.listenFor(stretch);
  stretch.clear();
  for (let i = 0; i < samples.length; i++) reader.read(samples[i], stretch);
  return conclude(stretch, rate);
}

const round = (value: number, places: number) => String(Number(value.toFixed(places)) || 0);

export function say(kind: number, a: number, b: number): string {
  switch (kind) {
    case GATE:
      if (a < 0.75) return 'A gate, opening now and then.';
      return `A gate, opening about ${Math.round(a) === 1 ? 'once' : `${Math.round(a)} times`} a second.`;
    case HELD: return 'A gate, held open.';
    case STEADY: return `A steady ${round(a, 2)} volts.${Math.abs(a) <= 5 ? ` As a pitch, that is ${noteName(a)}.` : ''}`;
    case SOUND: return `A sound, at about ${Math.round(a)} Hz, close to ${noteName(Math.log2(a / 261.6256))}.`;
    case HISS: return 'A sound with no clear note in it, like hiss.';
    case TUNE: return 'A tune: the voltage steps between notes.';
    case SLOW: return `A slow movement, between ${round(a, 1)} and ${round(b, 1)} volts.`;
    default: return 'Nothing yet. Plug in a cable that is doing something.';
  }
}

export const describeSignal = (samples: Float32Array, rate: number): string => say(...measure(samples, rate));

// What a signal has been for the last two seconds, brought up to date every half second. It runs in
// the audio thread, so the work is spread over the samples as they come and nothing is made anew.
export class Listener {
  private readonly stretches = [new Stretch(), new Stretch(), new Stretch(), new Stretch()];
  private readonly all = new Stretch();
  private readonly reader = new Reader();
  private readonly rate: number;
  private readonly size: number;
  private now = 0;
  private known: Facts = [NOTHING, 0, 0];
  constructor(sampleRate: number) { this.rate = sampleRate; this.size = Math.round(sampleRate / 2); }

  push(value: number): void {
    const stretch = this.stretches[this.now];
    this.reader.read(value, stretch);
    // To begin with, a twentieth of a second is enough to go by.
    if (this.reader.range === 0 && stretch.count * 10 === this.size) this.reader.listenFor(stretch);
    if (stretch.count < this.size) return;
    this.all.clear();
    for (let n = 1; n <= 4; n++) { const part = this.stretches[(this.now + n) % 4]; if (part.count) this.all.add(part); }
    this.known = conclude(this.all, this.rate);
    this.reader.listenFor(this.all);
    this.now = (this.now + 1) % 4;
    this.stretches[this.now].clear();
  }
  facts(): Facts { return this.known; }
}
