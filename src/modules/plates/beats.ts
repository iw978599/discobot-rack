import { cogs, dots, echoes, floor, grid, ripples } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const BEATS: Record<string, Plate> = {
  clock: {
    ground: '#264653', ink: '#f7f3dc', art: [cogs('#e9c46a', [[0.14, 70, 42], [0.86, 190, 52], [0.78, 40, 24]], 0.45), floor('#142a33')], glass: 'port',
    turns: ['speed', 'swing'], gives: [['half', 'out'], ['shut', 'out']],
  },
  'trigger-grid': {
    ground: '#3a5a40', ink: '#f1f7e7', art: [grid('#a3d9a5', 24, 0.35), floor('#1f3524')],
    gives: [['half', 'row1', 'Half 1'], ['shut', 'row1', 'Not 1']],
  },
  euclid: {
    ground: '#6a994e', ink: '#fbffe9', art: [ripples('#d8f3a0', 0.5, 102, 22, 12, 0.6), floor('#386641')], glass: 'port',
    turns: ['steps', 'hits', 'turn'], gives: [['half', 'out'], ['shut', 'out']],
  },
  divider: {
    ground: '#1d7874', ink: '#eafffd', art: [echoes('#9ff0e6', 9, 0.8), floor('#0d4744')],
    gives: [['half', 'by8', '/16'], ['shut', 'by2', 'Not 2']],
  },
  // Heads or tails.
  chance: {
    ground: '#f6bd60', ink: '#33210a', art: [dots('#b5651d', 26, 6, 0.35), floor('#f9d08b')], glass: 'ticket',
    gives: [['half', 'yes', 'Half yes']],
  },
};
