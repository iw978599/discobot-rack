import { arches, confetti, floor, peaks, ridges, steps } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const MOVERS: Record<string, Plate> = {
  'quick-envelope': {
    ground: '#f4a259', ink: '#301704', art: [peaks(['#f6b679', '#e8873a', '#cf6a1c'], 90, 40, 90), floor('#f7c08a')],
    turns: ['rise', 'fall'], gives: [['under', 'out'], ['rising', 'out']],
  },
  random: {
    ground: '#d4a5d9', ink: '#2c0f33', art: [confetti(3, ['#7b2d8b', '#ffffff', '#f7b538', '#3d84a8'], 60, 0.6), floor('#e3c1e6')], glass: 'leaf',
    turns: ['rate'], gives: [['flipped', 'smooth'], ['shut', 'maybe', 'Not']],
  },
  'sample-hold': {
    ground: '#a3b18a', ink: '#1b2411', art: [steps('#588157', 9, 0.4), floor('#c3cfad')], wide: 248,
    turns: ['glide'], gives: [['flipped', 'out'], ['rising', 'out']],
  },
  // A slow hill.
  slew: {
    ground: '#cad2c5', ink: '#1f2b26', art: [ridges(['#a7b8a8', '#84a98c', '#5f8571'], 120, 38, 54, 2), floor('#dfe5dc')],
    turns: ['up', 'down'], gives: [['flipped', 'out'], ['rising', 'out']],
  },
  attenuator: {
    ground: '#e5e0d8', ink: '#2a2521', art: [arches('#b8a99a', 8, 0.6, 13), floor('#d3cbbf')], wide: 204,
    turns: ['amount', 'offset'], gives: [['flipped', 'out'], ['rising', 'out']],
  },
};
