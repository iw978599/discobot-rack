import { fastExp2 } from '../engine/dsp.ts';
import { GATE_VOLTS, type DrawState, type ModuleDef } from '../engine/types.ts';
import { WHITE, dot, line } from './draw.ts';
import { curve, stroke } from './faces.ts';
import { Approach, Edge, clamp } from './parts.ts';

const time = (id: string, label: string, help: string, min: number, max: number, value: number) =>
  ({ id, label, help, min, max, default: value, step: 1, curve: 'exp' as const, unit: 'ms' });

const WIDE = 246, TOP = 64, TRAVEL = 136;
const art = Array.from({ length: 9 }, (_, n) => stroke(curve(x => 86 + n * 17 - 13 * Math.sin(x / 44 + n * 0.5) * Math.sin(x / WIDE * Math.PI), 0, WIDE), '#b5522b', 1.3, 0.2 + n * 0.06)).join('');

// The shape the knobs make, from 0 to 1 across, and where in it the Envelope is now.
function shapeOf(s: DrawState): { level: (x: number) => number; now: { x: number; level: number } | null } {
  const k = s.knobs, size = (ms: number, most: number) => most * Math.min(1, Math.log10(1 + ms / 10) / 2.7);
  const a = 0.02 + size(k.attack, 0.26), d = a + 0.03 + size(k.decay, 0.24), r = 0.96 - size(k.release, 0.3);
  const level = (x: number) => (x < a ? x / a : x < d ? 1 - (1 - k.sustain) * (x - a) / (d - a) : x < r ? k.sustain : k.sustain * Math.max(0, 1 - (x - r) / (0.97 - r)));
  const [now = 0, stage = 0] = s.view, v = now / 10;
  if (!stage) return { level, now: null };
  const x = stage === 1 ? a * v : stage === 2 ? (v - k.sustain < 0.01 ? (d + r) / 2 : d - (d - a) * (v - k.sustain) / Math.max(0.01, 1 - k.sustain))
    : r + (0.97 - r) * (1 - Math.min(1, v / Math.max(0.01, k.sustain)));
  return { level, now: { x, level: v } };
}

export const envelope: ModuleDef = {
  type: 'envelope', name: 'Envelope', job: 'move', width: WIDE,
  help: 'Draws a shape each time a note starts: rise, fall, hold, fade. It makes no sound; it moves other modules.',
  tryThis: 'Try a long Attack to make notes swell. Then plug End into Again, and it goes round by itself.',
  knobs: [
    time('attack', 'Attack', 'How long it takes to rise when a note starts.', 1, 4000, 5),
    time('decay', 'Decay', 'How long it takes to fall from the top to the Sustain level.', 5, 4000, 250),
    { id: 'sustain', label: 'Sustain', help: 'The level it holds for as long as the note lasts.', min: 0, max: 1, default: 0.4, step: 0.01 },
    time('release', 'Release', 'How long it takes to fade once the note ends.', 5, 8000, 300),
  ],
  inputs: [
    { id: 'gate', label: 'Gate', signal: 'gate', does: "Starts the Envelope's rise and fall with each note.", help: 'Starts the shape when it opens and lets go when it closes.' },
    { id: 'again', label: 'Again', signal: 'gate', does: 'Starts the shape over, for rolls and stutters.', help: 'Starts it over without letting go of the note. With no note held, it rises once and fades.' },
    { id: 'attack', label: 'Attack', signal: 'move', does: 'Makes the rise slower or quicker.', help: 'Twice as slow at 5 volts, and twice as quick at -5.' },
    { id: 'decay', label: 'Decay', signal: 'move', does: 'Makes the fall longer or shorter.', help: 'Twice as long at 5 volts, and half as long at -5.' },
    { id: 'loud', label: 'Loud', signal: 'move', does: 'Plays each note harder or softer.', help: 'How high the next note rises. With nothing here it is all the way, 10 volts.' },
  ],
  outputs: [
    { id: 'out', label: 'Out', signal: 'move', help: 'The shape, from 0 to 10 volts. Plug it into a Move input.' },
    { id: 'flipped', label: 'Flipped', signal: 'move', help: 'The same shape upside down, to push one sound out of the way of another.' },
    { id: 'top', label: 'Top', signal: 'gate', help: 'A pulse when it reaches the top.' },
    { id: 'end', label: 'End', signal: 'gate', help: 'A pulse when it has faded away. Plug it into Again and it goes round for ever.' },
  ],
  create: ({ sampleRate }) => {
    const gate = new Edge(), again = new Edge(), decay = new Approach(sampleRate), release = new Approach(sampleRate), pulse = Math.round(sampleRate * 0.01);
    let level = 0, rising = false, stage = 0, alone = false, loud = 1, top = 0, end = 0, high = false;
    const slower = (ms: number, volts: number) => (volts === 0 ? ms : ms * fastExp2(clamp(volts, -10, 10) / 5));
    return {
      process(inputs, outputs, knobs, connected) {
        const held = inputs[0] > 1, over = again.rose(inputs[1]);
        if (gate.rose(inputs[0]) || over) {
          rising = true;
          // With no note to hold it open, it rises to the top by itself and then lets go.
          alone = !held;
          loud = connected[4] ? clamp(inputs[4] / 10, 0, 1) : 1;
        }
        if (held) alone = false;
        if (!held && !alone) { rising = false; level += (0 - level) * release.at(knobs[3]); stage = level > 0.01 ? 3 : 0; }
        else if (rising) {
          stage = 1;
          level += 10 / Math.max(1, slower(knobs[0], inputs[2]) / 1000 * sampleRate);
          if (level >= 10) { level = 10; rising = alone = false; top = pulse; }
        } else { stage = 2; level += (knobs[2] * 10 - level) * decay.at(slower(knobs[1], inputs[3])); }
        if (level > 1) high = true;
        if (high && stage !== 2 && !rising && level < 0.05) { high = false; end = pulse; }
        outputs[0] = level * loud;
        outputs[1] = 10 - level * loud;
        outputs[2] = top > 0 ? GATE_VOLTS : 0;
        outputs[3] = end > 0 ? GATE_VOLTS : 0;
        if (top > 0) top--;
        if (end > 0) end--;
      },
      view(target) { target[0] = level; target[1] = stage; return 2; },
    };
  },
  draw(c, w, h, s) {
    const { level, now } = shapeOf(s);
    line(c, w, h, x => level(x) * 1.9 - 0.95);
    if (now) dot(c, now.x * w, h / 2 - (now.level * 1.9 - 0.95) * (h / 2 - 6), 5, WHITE);
  },
  face: {
    ground: '#e9dcc0', ink: '#2a2118', art,
    knobs: Object.fromEntries(['attack', 'decay', 'sustain', 'release'].map((id, n) => [id, { x: 39 + n * 56, top: TOP, travel: TRAVEL }])),
    // The shape itself, filled in, with a light where it is now.
    live: {
      x: 4, y: 50, w: WIDE - 8, h: 168,
      draw(c, w, h, s) {
        const { level, now } = shapeOf(s), y = (v: number) => h - 8 - v * (h - 24);
        c.beginPath(); c.moveTo(0, y(0));
        for (let x = 0; x <= w; x += 2) c.lineTo(x, y(level(x / w)));
        c.lineTo(w, y(0)); c.closePath();
        c.fillStyle = '#d9662fd8'; c.fill(); c.strokeStyle = '#7d2d12'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
        if (now) { dot(c, now.x * w, y(now.level), 7, '#7d2d12'); dot(c, now.x * w, y(now.level), 5, '#fff'); }
      },
    },
  },
};
