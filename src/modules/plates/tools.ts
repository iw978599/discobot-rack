import { beams, bubbles, floor, grid, leaves, rays, stars, stripes } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const TOOLS: Record<string, Plate> = {
  // A green tube in a steel case.
  scope: {
    ground: '#5c677d', ink: '#f3f7ff', art: [grid('#9fb0cc', 30, 0.35), floor('#33415c')], layout: 'under',
    turns: ['time', 'height'], gives: [['follow', 'a'], ['loud', 'a']],
  },
  tuner: {
    ground: '#1b4332', ink: '#d8f3dc', art: [rays('#74c69d', 0.5, 226, 60, 0.35), floor('#0b2419')], glass: 'arch',
    gives: [['follow', 'in'], ['loud', 'in']],
  },
  note: {
    ground: '#ffe066', ink: '#332b00', art: [stripes('#fff3b0', 26, 10, 120, 0.5), leaves(6, ['#f6c945', '#ffec99'], 12, 0.6)],
  },
  translator: {
    ground: '#457b9d', ink: '#f1faee', art: [bubbles(14, '#f1faee', 22, 0.45), floor('#274c66')], glass: 'ticket',
    gives: [['flipped', 'same'], ['rising', 'same']],
  },
  'discobot-lane': {
    ground: '#111213', ink: '#ffb000', art: [beams('#ffb000', 0.5, 102, 20, 0.14), stars(22, '#ffd98a', 40), floor('#000')], layout: 'under',
    gives: [['down', 'pitch'], ['shut', 'gate'], ['follow', 'left']],
  },
};
