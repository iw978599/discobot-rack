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

export function measure(samples: Float32Array, rate: number): Facts {
  const count = samples.length, seconds = count / rate;
  let min = Infinity, max = -Infinity, sum = 0;
  for (let i = 0; i < count; i++) { const v = samples[i]; if (v < min) min = v; if (v > max) max = v; sum += v; }
  if (count === 0 || (max <= 0.01 && min >= -0.01)) return [NOTHING, 0, 0];
  const range = max - min, mean = sum / count;
  if (range < 0.02) return mean >= 9 ? [HELD, 0, 0] : [STEADY, mean, 0];

  let atEnds = 0, still = 0, high = samples[0] > 5;
  const opens: number[] = [], closes: number[] = [];
  // Rising crossings of the mean, which must first go a little below it: a wave's own wiggles do not count.
  const gaps: number[] = [];
  let below = false, crossed = -1, crossings = 0;
  for (let i = 0; i < count; i++) {
    const v = samples[i];
    if (Math.abs(v) < 0.5 || Math.abs(v - 10) < 0.5) atEnds++;
    if (v > 5 !== high) { high = !high; (high ? opens : closes).push(i); }
    if (i > 0 && Math.abs(v - samples[i - 1]) < 1e-6) still++;
    if (v < mean - range * 0.05) below = true;
    else if (below && v >= mean) {
      below = false; crossings++;
      if (crossed >= 0 && gaps.length < 20000) gaps.push(i - crossed);
      crossed = i;
    }
  }
  if (atEnds > count * 0.98 && max > 9 && min < 1) {
    // From one opening to the next, or one closing to the next: a slow gate may open only once in this time.
    const edges = opens.length >= closes.length ? opens : closes;
    const often = edges.length > 1 ? (edges.length - 1) * rate / (edges[edges.length - 1] - edges[0]) : 0;
    if (often <= 20) return [GATE, often, 0];
  }
  if (crossings > 20 * seconds && gaps.length > 4) {
    gaps.sort((a, b) => a - b);
    const middle = gaps[gaps.length >> 1];
    const odd = gaps[Math.floor(gaps.length * 0.8)] - gaps[Math.floor(gaps.length * 0.2)];
    if (odd > middle * 0.6) return [HISS, 0, 0];
    const alike = gaps.filter(gap => Math.abs(gap - middle) <= 1 + middle * 0.02);
    return [SOUND, rate / (alike.reduce((total, gap) => total + gap, 0) / alike.length), 0];
  }
  if (still > count * 0.95) return [TUNE, 0, 0];
  return [SLOW, min, max];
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

// The last two seconds of a signal, measured twice a second.
export class Listener {
  private readonly ring: Float32Array;
  private readonly sampleRate: number;
  private at = 0;
  private filled = 0;
  private since = 0;
  private known: Facts = [NOTHING, 0, 0];
  constructor(sampleRate: number) { this.sampleRate = sampleRate; this.ring = new Float32Array(sampleRate * 2); }
  push(value: number): void {
    this.ring[this.at] = value;
    if (++this.at === this.ring.length) this.at = 0;
    if (this.filled < this.ring.length) this.filled++;
    this.since++;
  }
  facts(): Facts {
    if (this.since >= this.sampleRate / 2) {
      this.since = 0;
      const samples = new Float32Array(this.filled), start = (this.at - this.filled + this.ring.length) % this.ring.length;
      for (let i = 0; i < this.filled; i++) samples[i] = this.ring[(start + i) % this.ring.length];
      this.known = measure(samples, this.sampleRate);
    }
    return this.known;
  }
}
