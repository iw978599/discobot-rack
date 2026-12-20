import { arches, beams, bricks, diamonds, floor, stars, sun } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const SPACES: Record<string, Plate> = {
  // The same thing again, and again, further off.
  delay: {
    ground: '#1f4e79', ink: '#e3f2fd', art: [diamonds('#5fa8d3', 26, 0.3), floor('#12304d')], glass: 'ticket',
    turns: ['time', 'repeats', 'mix'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  'tape-echo': {
    ground: '#a47148', ink: '#fff5e4', art: [bricks('#f5d7a1', 0.28), floor('#6f4518')],
    turns: ['repeats', 'wow', 'mix'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // A cathedral with its windows lit.
  reverb: {
    ground: '#3c2a6b', ink: '#f1e9ff', art: [arches('#b79ced', 7, 0.6, 17), floor('#251848')], glass: 'arch',
    turns: ['size', 'damp', 'mix'], gives: [['follow', 'left'], ['loud', 'left']],
  },
  chorus: {
    ground: '#1b998b', ink: '#f2fffb', art: [beams('#7ae7d6', 0.2, 230, 18, 0.2), beams('#d9fff8', 0.8, 230, 18, 0.16), floor('#0f5f57')], glass: 'leaf',
    turns: ['rate', 'depth', 'mix'], gives: [['follow', 'left']],
  },
  phaser: {
    ground: '#5f0f40', ink: '#ffe6f2', art: [stars(9, '#ffc2e2', 60), sun('#fb8b24', 0.5, 236, 70, 0.25), floor('#3b0827', 12)], glass: 'port',
    turns: ['rate', 'depth', 'edge', 'mix'], gives: [['follow', 'left']],
  },
};
