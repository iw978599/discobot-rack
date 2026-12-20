import type { Face, KnobPlace, ModuleDef } from '../engine/types.ts';
import { enrich, type Extras } from './extras.ts';
import { beams, dots, floor, ridges, ripples, stripes, waves, type Motif } from './motifs.ts';
import { DRUMS } from './plates/drums.ts';
import { SPACES } from './plates/spaces.ts';
import { VOICES } from './plates/voices.ts';
import { SHAPERS } from './plates/shapers.ts';
import { BLENDS } from './plates/blends.ts';
import { TEXTURES } from './plates/textures.ts';
import { TUNES } from './plates/tunes.ts';
import { MOVERS } from './plates/movers.ts';
import { BEATS } from './plates/beats.ts';
import { NOTES } from './plates/notes.ts';
import { TOOLS } from './plates/tools.ts';
import { STUDIO } from './plates/studio.ts';

// The faces of the modules that have not been drawn by hand: a colour, a picture, the window their
// screen is seen through, and the jacks they have been given (extras.ts). Where everything goes is
// worked out from how many knobs and jacks there are, and test/faces.test.ts checks that it fits.

type Layout = 'under' | 'sides' | 'big' | 'desk' | 'bare';
export interface Plate extends Extras {
  ground: string; ink: string; art: Motif[];
  layout?: Layout;
  // The corners of the window: a plain sheet of glass, an arch, a porthole, a leaf or a ticket.
  glass?: 'sheet' | 'arch' | 'port' | 'leaf' | 'ticket';
  wide?: number;
}

const JACK = 41, TOP = 38, LOW = 226;
const CORNERS = { sheet: '7px', arch: '70px 70px 7px 7px', port: '46%', leaf: '46px 7px', ticket: '22px' };

function layOut(def: ModuleDef, plate: Plate): { wide: number; knobs: Record<string, KnobPlace>; window: NonNullable<Face['window']> } {
  const { knobs } = def, count = knobs.length, jacks = 16 + JACK * Math.max(def.inputs.length, def.outputs.length);
  const least = Math.max(plate.wide ?? def.width, jacks);
  const layout = plate.layout ?? (!count ? 'bare' : count === 1 && least >= 250 ? 'big' : (count === 2 || count === 4) && least >= 236 ? 'sides' : 'under');
  const wide = Math.max(least, layout === 'under' || layout === 'desk' ? 16 + count * 49 : layout === 'sides' ? 214 : layout === 'big' ? 190 : 0);
  const places: Record<string, KnobPlace> = {}, across = (n: number, many: number) => Math.round(8 + (wide - 16) / many * (n + 0.5)), shape = CORNERS[plate.glass ?? 'sheet'];
  if (layout === 'sides') {
    knobs.forEach((knob, n) => { places[knob.id] = { x: n % 2 ? wide - 32 : 32, y: count <= 2 ? 130 : n < 2 ? 74 : 184, r: 15 }; });
    return { wide, knobs: places, window: { x: 62, y: TOP, w: wide - 124, h: LOW - TOP, shape } };
  }
  if (layout === 'big') {
    places[knobs[0].id] = { x: 54, y: 124, r: 31 };
    return { wide, knobs: places, window: { x: 102, y: TOP, w: wide - 114, h: LOW - TOP, shape } };
  }
  if (layout === 'desk') {
    knobs.forEach((knob, n) => { places[knob.id] = { x: across(n, count), top: 126, travel: 86 }; });
    return { wide, knobs: places, window: { x: 12, y: TOP, w: wide - 24, h: 62, shape } };
  }
  const r = count === 1 ? 20 : 15, y = count === 1 ? 191 : 197;
  knobs.forEach((knob, n) => { places[knob.id] = { x: across(n, count), y, r }; });
  return { wide, knobs: places, window: { x: 12, y: TOP, w: wide - 24, h: (count ? y - r - 14 : LOW) - TOP, shape } };
}

export const PLATES: Record<string, Plate> = {
  // 1
  sequencer: {
    ground: '#2f7d4f', ink: '#f2f5d8', art: [stripes('#8fd07a', 30, 13, 70, 0.22), floor('#174a30', 10)], layout: 'under',
    turns: ['steps', 'length'], gives: [['down', 'pitch'], ['up', 'pitch'], ['half', 'gate'], ['shut', 'gate']],
  },
  amplifier: {
    ground: '#d9822b', ink: '#2a1606', art: [beams('#fff1c9', 0.5, 150, 14, 0.28), floor('#b8651a', 14)], glass: 'arch',
    turns: ['level'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  mixer: {
    ground: '#40456b', ink: '#eef0ff', art: [waves('#8f98e0', 12, 7, 60, 0.35), floor('#272b49')], layout: 'desk',
    turns: ['level1', 'level2', 'level3', 'level4'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  output: {
    ground: '#1d1f22', ink: '#ffcf66', art: [ripples('#ffb000', 0.5, 108, 15, 16, 0.55), floor('#101113')], glass: 'port',
    gives: [['follow', 'left'], ['loud', 'left']],
  },
  lfo: {
    ground: '#e8d9b5', ink: '#33260f', art: [dots('#c98b3a', 18, 2.6, 0.35), ridges(['#d8a75a', '#c98b3a', '#b87430'], 150, 26, 34, 2), floor('#e8d9b5d0')], layout: 'under',
    turns: ['rate', 'shape'], gives: [['flipped', 'out'], ['rising', 'out']],
  },
  ...DRUMS,
  ...SPACES,
  ...VOICES,
  ...SHAPERS,
  ...BLENDS,
  ...TEXTURES,
  ...TUNES,
  ...MOVERS,
  ...BEATS,
  ...NOTES,
  ...TOOLS,
  ...STUDIO,
};

// A module with its face and its extra jacks, if it has been given them.
export function dress(def: ModuleDef): ModuleDef {
  const plate = Object.hasOwn(PLATES, def.type) ? PLATES[def.type] : undefined;
  if (!plate || def.face) return def;
  const full = enrich(def, plate), { wide, knobs, window } = layOut(full, plate);
  return { ...full, width: wide, face: { ground: plate.ground, ink: plate.ink, art: plate.art.map(motif => motif(wide)).join(''), knobs, window } };
}
