import { diamonds, floor, waves, zigzag } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const STUDIO: Record<string, Plate> = {
  'discobot-drums': {
    ground: '#111213', ink: '#ffb000', art: [diamonds('#ffb000', 24, 0.16), waves('#ffb000', 5, 6, 70, 0.3, 170, 14), zigzag('#ff7a1a', 2, 14, 28, 0.35, 3), floor('#000')],
    gives: [['half', 'kick', 'Half kick']],
  },
};
