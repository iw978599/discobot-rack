import { beams, diamonds, floor, ripples, spiral, stripes } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const BLENDS: Record<string, Plate> = {
  'ring-mod': {
    ground: '#665687', ink: '#fbf5ff', art: [ripples('#e3c6ff', 0.1, 110, 18, 18, 0.55), ripples('#ffd6e8', 0.9, 110, 18, 18, 0.55), floor('#43375e')], glass: 'port',
    turns: ['rate', 'mix'], gives: [['follow', 'out']],
  },
  blender: {
    ground: '#ef6f4c', ink: '#2c0c04', art: [spiral('#ffd3b8', 0.5, 120, 11, 17, 0.75), floor('#f79d65')],
    turns: ['way', 'a', 'b'], gives: [['follow', 'out']],
  },
  // From one shore to the other.
  panner: {
    ground: '#e9c46a', ink: '#2d2305', art: [beams('#fff2c2', 0, 130, 16, 0.4), beams('#f4a261', 1, 130, 16, 0.4), floor('#d9a93f')], glass: 'leaf',
    turns: ['amount'], gives: [['follow', 'left']],
  },
  compressor: {
    ground: '#3f4a54', ink: '#eef4f8', art: [stripes('#f2c14e', 34, 12, 34, 0.35), floor('#262e35')], layout: 'under',
    turns: ['level', 'squeeze', 'release', 'makeup'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  crossfader: {
    ground: '#146c94', ink: '#f0fbff', art: [diamonds('#afd3e2', 30, 0.28), floor('#0b425c')],
    gives: [['follow', 'out']],
  },
};
