// Copied from Croon (github.com/iw978599/discobot-croon, GPL-3.0), src/voice/tract.ts.
// A throat, a mouth and a nose as a row of short tubes, each as wide as the flesh leaves it. Sound runs along them both ways
// and part of it turns back wherever the width changes (Kelly and Lochbaum's model of 1962). Everything a voice does to
// make one vowel another is in those widths.

export const RATE = 44100;
// Sound crosses one tube in half a sample: about four millimetres. A man's is some 44 of them, a child's 32.
export const LONGEST = 54, NOSE = 28;
// Where along the way, from the voice box to the lips, the nose branches off.
export const BRANCH = 0.4;

export class Tract {
  count: number;
  readonly wide = new Float64Array(LONGEST).fill(1.5);
  // how far the way to the nose is open, 0 to 1
  velum = 0;
  lips = 0; nostrils = 0;
  private r = new Float64Array(LONGEST); private l = new Float64Array(LONGEST); private jr = new Float64Array(LONGEST + 1); private jl = new Float64Array(LONGEST + 1);
  private k = new Float64Array(LONGEST + 1); private k0 = new Float64Array(LONGEST + 1);
  private nr = new Float64Array(NOSE); private nl = new Float64Array(NOSE); private njr = new Float64Array(NOSE + 1); private njl = new Float64Array(NOSE + 1); private nk = new Float64Array(NOSE + 1); private nArea = new Float64Array(NOSE);
  private branch = 17; private three = [0, 0, 0]; private three0 = [0, 0, 0]; private lipLow = 0; private noseLow = 0;
  constructor(count = 44) {
    this.count = count; this.branch = Math.round(count * BRANCH);
    for (let at = 0; at < NOSE; at++) { const x = at / NOSE, d = x < 0.5 ? 0.5 + 1.5 * x * 2 : 0.6 + 1.4 * (2 - 2 * x); this.nArea[at] = Math.min(1.9, d) ** 2; }
    for (let at = 1; at < NOSE; at++) this.nk[at] = (this.nArea[at - 1] - this.nArea[at]) / (this.nArea[at - 1] + this.nArea[at]);
    this.shaped(); this.k0.set(this.k); this.three0 = [...this.three];
  }
  resize(count: number) { this.count = count; this.branch = Math.round(count * BRANCH); }
  // To be called after `wide` or `velum` has been changed: the new shape is reached over the next stretch of samples.
  shaped(): void {
    this.k0.set(this.k); for (let n = 0; n < 3; n++) this.three0[n] = this.three[n];
    const { count, wide } = this; let before = wide[0] ** 2;
    for (let at = 1; at < count; at++) { const area = wide[at] ** 2; this.k[at] = before + area > 1e-9 ? (before - area) / (before + area) : 0.999; before = area; }
    const a = wide[this.branch - 1] ** 2, b = wide[this.branch] ** 2, c = (this.velum * 1.1) ** 2 + 1e-6, sum = a + b + c;
    this.three[0] = (2 * a - sum) / sum; this.three[1] = (2 * b - sum) / sum; this.three[2] = (2 * c - sum) / sum;
  }
  clear(): void { for (const each of [this.r, this.l, this.jr, this.jl, this.nr, this.nl, this.njr, this.njl]) each.fill(0); this.lipLow = this.noseLow = 0; }

  // Half a sample. `glottis` comes in at the bottom; `hiss` is let in just past tube `at`; `part` is how far the new shape has been reached.
  step(glottis: number, hiss: number, at: number, part: number): void {
    const { count, r, l, jr, jl, k, k0, branch } = this;
    if (hiss) { r[at] += hiss * 0.5; l[at] += hiss * 0.5; }
    jr[0] = l[0] * 0.9 + glottis;
    // What leaves the lips goes; the low part is turned back more than the high.
    this.lipLow += (r[count - 1] - this.lipLow) * 0.8; jl[count] = this.lipLow * -0.975;
    for (let n = 1; n < count; n++) { const turn = k0[n] + (k[n] - k0[n]) * part, w = turn * (r[n - 1] + l[n]); jr[n] = r[n - 1] - w; jl[n] = l[n] + w; }
    const [a0, b0, c0] = this.three0, [a1, b1, c1] = this.three, ka = a0 + (a1 - a0) * part, kb = b0 + (b1 - b0) * part, kc = c0 + (c1 - c0) * part, up = r[branch - 1], down = l[branch], nose = this.nl[0];
    jl[branch] = ka * up + (1 + ka) * (nose + down); jr[branch] = kb * down + (1 + kb) * (up + nose); this.njr[0] = kc * nose + (1 + kc) * (up + down);
    for (let n = 0; n < count; n++) { r[n] = jr[n] * 0.9994; l[n] = jl[n + 1] * 0.9994; }
    this.lips = r[count - 1];
    if (this.velum > 0.001 || this.noseLow > 1e-7 || this.noseLow < -1e-7) {
      const { nr, nl, njr, njl, nk } = this; this.noseLow += (nr[NOSE - 1] - this.noseLow) * 0.6; njl[NOSE] = this.noseLow * -0.85;
      for (let n = 1; n < NOSE; n++) { const w = nk[n] * (nr[n - 1] + nl[n]); njr[n] = nr[n - 1] - w; njl[n] = nl[n] + w; }
      for (let n = 0; n < NOSE; n++) { nr[n] = njr[n] * 0.994; nl[n] = njl[n + 1] * 0.994; }
      this.nostrils = nr[NOSE - 1];
    } else this.nostrils = 0;
  }
}

// Widths along the whole way from a few of them, smoothly, for a tract of any length. `points` are evenly spaced.
export function spread(points: ArrayLike<number>, count: number, into: Float64Array): void {
  const last = points.length - 1;
  for (let at = 0; at < count; at++) {
    const x = at / (count - 1) * last, n = Math.min(last - 1, Math.floor(x)), t = x - n, a = points[Math.max(0, n - 1)], b = points[n], c = points[n + 1], d = points[Math.min(last, n + 2)];
    into[at] = Math.max(0.05, b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
  }
}
