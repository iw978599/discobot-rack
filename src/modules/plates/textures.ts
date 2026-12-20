import { bubbles, circuit, cogs, dots, floor, rays, ridges, stripes, sun } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const TEXTURES: Record<string, Plate> = {
  flanger: {
    ground: '#2a6f97', ink: '#eefaff', art: [stripes('#a9d6e5', 18, 6, 90, 0.35), stripes('#61a5c2', 26, 8, -70, 0.3), floor('#14425e')], glass: 'ticket',
    turns: ['rate', 'depth', 'edge', 'mix'], gives: [['follow', 'left']],
  },
  'grain-cloud': {
    ground: '#8e9aaf', ink: '#1c2230', art: [bubbles(31, '#ffffff', 70, 0.5), dots('#ffffff', 22, 2, 0.35), floor('#b8c0d0', 14)], wide: 560,
    turns: ['size', 'density', 'texture', 'feedback', 'reverb', 'mix'], gives: [['follow', 'left'], ['loud', 'left']],
  },
  'struck-objects': {
    ground: '#7f5539', ink: '#fff3e2', art: [rays('#e6ccb2', 0.84, 60, 54, 0.22), cogs('#ddb892', [[0.1, 70, 40], [0.5, 214, 46]], 0.4), floor('#4c2f1c')], wide: 560,
    turns: ['bow', 'blow', 'strike', 'hardness', 'shape', 'bright', 'ring', 'space'], gives: [['follow', 'left'], ['loud', 'left']],
  },
  // An evening sky with the birds going home.
  flock: {
    ground: '#f08a5d', ink: '#32101f', art: [sun('#ffe0a3', 0.74, 120, 46, 0.35), ridges(['#f7a072', '#f9b384', '#fbc79d'], 168, 24, 40, 5), floor('#f3a985')], layout: 'under',
    turns: ['spread', 'speed'],
  },
  coral: {
    ground: '#ff8c7a', ink: '#3b0f14', art: [circuit(17, '#fff0e0', 30, 0.7), bubbles(8, '#ffe1d6', 20, 0.6), floor('#ffb3a1')],
    turns: ['feed', 'decay', 'growth', 'smooth'],
  },
};
