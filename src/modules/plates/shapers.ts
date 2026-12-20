import { flames, floor, grid, ridges, scales, zigzag } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const SHAPERS: Record<string, Plate> = {
  ladder: {
    ground: '#23395b', ink: '#e8f1ff', art: [grid('#8db1e0', 26, 0.3), ridges(['#2f5283', '#1c3558', '#122440'], 130, 40, 60, 3), floor('#0e1c33')],
    turns: ['peak', 'amount'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // A mouth.
  vowel: {
    ground: '#e07a8b', ink: '#3a0d18', art: [scales('#fbd1d8', 20, 0.5), floor('#c65b70')], glass: 'port',
    turns: ['size', 'clear'], gives: [['follow', 'out']],
  },
  drive: {
    ground: '#2b2b2b', ink: '#ffd9b0', art: [flames(['#7a1f0a', '#c8401a', '#f08a24'], 150), floor('#170d08')],
    turns: ['amount', 'tone'], gives: [['follow', 'out']],
  },
  // The steps that a smooth line is made into.
  crusher: {
    ground: '#1e5128', ink: '#e6ffe0', art: [grid('#6fdc6f', 13, 0.35), floor('#0e2c15')],
    turns: ['bits', 'rate', 'mix'], gives: [['follow', 'out']],
  },
  wavefolder: {
    ground: '#b5446e', ink: '#fff0f6', art: [zigzag('#ffc2d9', 10, 22, 34, 0.5, 5), floor('#7a2747')], glass: 'ticket',
    turns: ['offset'], gives: [['follow', 'out']],
  },
};
