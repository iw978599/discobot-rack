import { circuit, floor, scales, staves, stripes, waves } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const TUNES: Record<string, Plate> = {
  'random-tunes': {
    ground: '#5e548e', ink: '#fdf3ff', art: [staves('#e0b1cb', 0.5, '#ffd6a5'), floor('#3a3360')],
    turns: ['bias', 'jitter', 'length', 'spread', 'middle', 'steps', 'scale'], gives: [['down', 'tune1', 'Low 1'], ['flipped', 'drift']],
  },
  parrot: {
    ground: '#2a9d4a', ink: '#fffbe0', art: [scales('#ffe066', 17, 0.45), floor('#146b2e', 12)], layout: 'under',
    turns: ['wander'], gives: [['up', 'pitch'], ['down', 'pitch'], ['shut', 'gate']],
  },
  'tidal-shapes': {
    ground: '#0f4c5c', ink: '#e6fbff', art: [waves('#9bd8e6', 13, 12, 92, 0.5, 26, 17), floor('#08303b', 14)],
    turns: ['speed', 'slope', 'shape', 'smooth'], gives: [['flipped', 'one', 'Flip 1'], ['rising', 'one', 'Rise 1']],
  },
  logic: {
    ground: '#14213d', ink: '#fff2d6', art: [circuit(4, '#fca311', 24, 0.6), floor('#0a1122')],
    gives: [['shut', 'and', 'Not both'], ['shut', 'or', 'Neither']],
  },
  switch: {
    ground: '#c44536', ink: '#fff1e6', art: [stripes('#f3a683', 40, 16, 0, 0.3), floor('#7c2418')],
    turns: ['at'], gives: [['flipped', 'out']],
  },
};
