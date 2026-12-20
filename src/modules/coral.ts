import { Noise, fastExp2, fastTanh } from '../engine/dsp.ts';
import { C4_HZ, type ModuleDef } from '../engine/types.ts';
import { AMBER, GLOW } from './draw.ts';
import { Edge, amount } from './parts.ts';

// Reaction and diffusion (the Gray-Scott equations) round a ring of cells: one chemical feeds
// another, which spreads and eats it, and spots grow, split and die. The ring is played as one wave.
const CELLS = 96, SMOOTH_EVERY = 3;
const HILL = Float64Array.from({ length: CELLS }, (_, n) => Math.sin(Math.PI * (n + 0.5) / CELLS) ** 2);

export const coral: ModuleDef = {
  type: 'coral', name: 'Coral', job: 'ours', width: 270,
  help: 'Grows its own waveform, the way coral grows patterns. The tone goes on changing while you hold a note.',
  tryThis: 'Try a long, held note, and a pulse into Reseed for a new growth.',
  knobs: [
    amount('feed', 'Feed', 'How much there is to eat. It decides whether spots spread, split or shrink.', 0.5),
    amount('decay', 'Decay', 'How quickly the growth dies back.', 0.4),
    amount('growth', 'Growth', 'How fast all this happens.', 0.4),
    amount('smooth', 'Smooth', 'Rounds the pattern off, for a softer tone.', 0.3),
  ],
  inputs: [
    { id: 'pitch', label: 'Pitch', signal: 'pitch', does: 'Tells Coral which note to sound.', help: 'Which note to play.' },
    { id: 'reseed', label: 'Reseed', signal: 'gate', does: 'Starts a new growth with each pulse.', help: 'A pulse here clears the pattern and plants a new one.' },
  ],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'The pattern, played as a wave.' }],
  create: ({ seed, sampleRate }) => {
    const random = new Noise(seed), reseed = new Edge();
    let u = new Float64Array(CELLS).fill(1), v = new Float64Array(CELLS), u2 = new Float64Array(CELLS), v2 = new Float64Array(CELLS);
    const wave = new Float64Array(CELLS), shown = new Float64Array(CELLS);
    let phase = 0, wait = 0, round = 0, nibble = 900, age = 0;
    const somewhere = () => Math.floor((random.next() + 1) / 2 * (CELLS - 0.001));
    function plant() {
      for (let spot = 0; spot < 3; spot++) {
        const at = somewhere();
        for (let n = 0; n < 7; n++) { u[(at + n) % CELLS] = 0.5; v[(at + n) % CELLS] = 0.28 + random.next() * 0.05; }
      }
    }
    function grow(feed: number, decay: number) {
      age++;
      // The food is never quite even, round the ring or from one moment to the next, so it cannot settle.
      const f = 0.032 + feed * 0.02, k = 0.0575 + decay * 0.005, tide = 0.0025 * Math.sin(age * 0.0017);
      let most = 0;
      for (let n = 0; n < CELLS; n++) {
        const l = n === 0 ? CELLS - 1 : n - 1, r = n + 1 === CELLS ? 0 : n + 1, eaten = u[n] * v[n] * v[n], here = f + tide * (HILL[n] - 0.5);
        u2[n] = u[n] + 0.16 * (u[l] + u[r] - 2 * u[n]) - eaten + here * (1 - u[n]);
        v2[n] = v[n] + 0.08 * (v[l] + v[r] - 2 * v[n]) + eaten - (here + k) * v[n];
        if (v2[n] > most) most = v2[n];
      }
      [u, u2] = [u2, u]; [v, v2] = [v2, v];
      if (most < 0.06 || !(most < 10)) { if (!(most < 10)) { u.fill(1); v.fill(0); } plant(); }
      // Now and then something takes a bite, and the gap grows over.
      if (--nibble <= 0) {
        nibble = 700 + Math.round(random.next() * 400);
        const at = somewhere();
        for (let n = 0; n < 12; n++) { u[(at + n) % CELLS] = 1; v[(at + n) % CELLS] = 0; }
      }
    }
    // The pattern under a hill, so that once round is plainly one wave, and always as loud.
    function shape(smooth: number) {
      let mean = 0, power = 0;
      for (let n = 0; n < CELLS; n++) wave[n] = v[n] * HILL[n];
      for (let pass = 1 + Math.round(smooth * 10); pass > 0; pass--) {
        let before = wave[CELLS - 1];
        const first = wave[0];
        for (let n = 0; n < CELLS; n++) { const now = wave[n]; wave[n] = (before + 2 * now + (n + 1 === CELLS ? first : wave[n + 1])) / 4; before = now; }
      }
      for (let n = 0; n < CELLS; n++) mean += wave[n] / CELLS;
      for (let n = 0; n < CELLS; n++) { wave[n] -= mean; power += wave[n] * wave[n] / CELLS; }
      const gain = power > 1e-9 ? 0.45 / Math.sqrt(power) : 0;
      for (let n = 0; n < CELLS; n++) shown[n] += (wave[n] * gain - shown[n]) * 0.2;
    }
    plant();
    for (let n = 0; n < 60; n++) { grow(0.5, 0.4); shape(0.3); }
    return {
      process(inputs, outputs, knobs) {
        if (reseed.rose(inputs[1])) { u.fill(1); v.fill(0); plant(); }
        if (--wait <= 0) {
          wait = Math.round(420 * 0.025 ** knobs[2]);
          grow(knobs[0], knobs[1]);
          if (++round % SMOOTH_EVERY === 0) shape(knobs[3]);
        }
        const at = phase * CELLS, cell = Math.floor(at), a = shown[cell], b = shown[cell + 1 === CELLS ? 0 : cell + 1];
        outputs[0] = 5 * fastTanh(a + (b - a) * (at - cell));
        phase += Math.min(0.45, C4_HZ * fastExp2(inputs[0]) / sampleRate);
        if (phase >= 1) phase -= 1;
      },
      view(target) { for (let n = 0; n < CELLS; n++) target[n] = v[n]; return CELLS; },
    };
  },
  draw(c, w, h, s) {
    const many = s.view.length || CELLS, tall = (n: number) => h - 8 - Math.min(1, (s.view[n] ?? (0.15 + 0.1 * Math.sin(n / 4))) * 2.4) * (h - 18);
    c.beginPath(); c.moveTo(0, h);
    for (let n = 0; n < many; n++) c.lineTo(n / (many - 1) * w, tall(n));
    c.lineTo(w, h); c.fillStyle = GLOW; c.fill();
    c.beginPath();
    for (let n = 0; n < many; n++) if (n) c.lineTo(n / (many - 1) * w, tall(n)); else c.moveTo(0, tall(0));
    c.strokeStyle = AMBER; c.lineWidth = 2.5; c.stroke();
  },
};
