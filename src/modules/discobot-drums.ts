import { GATE_VOLTS, type JackDef, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, GREY, dot } from './draw.ts';
import { LISTENED } from './discobot-lane.ts';

const DRUMS: Array<[id: string, label: string, name: string]> = [
  ['kick', 'Kick', 'kick'], ['snare', 'Snare', 'snare'], ['clap', 'Clap', 'clap'], ['closedHH', 'Cl hat', 'closed hat'],
  ['openHH', 'Op hat', 'open hat'], ['snare2', 'Lo tom', 'low tom'], ['ride', 'Hi tom', 'high tom'], ['crash', 'Cym', 'cymbal'],
];

export const discobotDrums: ModuleDef = {
  type: 'discobot-drums', name: 'Discobot Drums', job: 'connect', width: 440,
  help: "Gives a pulse each time one of Discobot Studio's drums is hit. The drums go on playing as they are.",
  tryThis: 'Try the kick into an envelope that moves a filter, so the whole rack pumps with the beat.',
  knobs: [],
  inputs: [],
  outputs: [
    ...DRUMS.map(([id, label, name]): JackDef => ({ id, label, signal: 'gate', help: `A pulse each time the ${name} is hit.` })),
    { id: 'velocity', label: 'Vel', signal: 'move', help: 'How hard the last drum was hit, from 0 to 10 volts.' },
  ],
  create: ({ sampleRate }) => {
    const left = new Int32Array(DRUMS.length), glow = new Float64Array(DRUMS.length), long = Math.round(sampleRate * 0.01), fade = Math.exp(-1 / (0.15 * sampleRate));
    let velocity = GATE_VOLTS, link = 0;
    return {
      message(value) {
        const given = value as { type: string; drum: string; velocity: number; link: number };
        if (given.type === 'link') link = given.link;
        if (given.type !== 'hit') return;
        const at = DRUMS.findIndex(([id]) => id === given.drum);
        if (at < 0) return;
        left[at] = long; glow[at] = 1; velocity = given.velocity * GATE_VOLTS;
      },
      process(_inputs, outputs) {
        for (let n = 0; n < DRUMS.length; n++) {
          // Shut for its first sample, so that a hit close on another is still a new one.
          outputs[n] = left[n] > 0 && left[n] < long ? GATE_VOLTS : 0;
          if (left[n] > 0) left[n]--;
          glow[n] *= fade;
        }
        outputs[DRUMS.length] = velocity;
      },
      view(target) { target.set(glow); target[DRUMS.length] = link; return DRUMS.length + 1; },
    };
  },
  draw(c, w, h, s) {
    const on = s.view[DRUMS.length] === LISTENED, each = (w - 20) / DRUMS.length;
    c.font = "600 12px 'Barlow Condensed', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    DRUMS.forEach(([, label], n) => {
      const lit = s.view[n] ?? 0, x = 10 + each * (n + 0.5);
      dot(c, x, h / 2 - 12, 15, on ? DIM : GREY);
      c.globalAlpha = Math.min(1, lit); dot(c, x, h / 2 - 12, 15 + lit * 4, AMBER); c.globalAlpha = 1;
      c.fillStyle = on ? AMBER : DIM; c.fillText(label.toUpperCase(), x, h / 2 + 24);
    });
    if (!on) { c.fillStyle = DIM; c.fillText('NOT CONNECTED: ADD THIS RACK TO DISCOBOT AS A GUEST', w / 2, h - 12); }
  },
};
