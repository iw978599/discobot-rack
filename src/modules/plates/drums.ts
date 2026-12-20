import { confetti, flames, floor, rain, rays, ripples, zigzag } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const DRUMS: Record<string, Plate> = {
  // A ball of fire, and the ground it shakes.
  kick: {
    ground: '#b3261e', ink: '#ffe9d6', art: [ripples('#ff8a5c', 0.5, 100, 17, 14, 0.7), flames(['#e8542a', '#f28c28', '#f9c74f'], 70), floor('#6b120e')], glass: 'port',
    turns: ['tune', 'decay', 'punch'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // Wires, and the crack of them.
  snare: {
    ground: '#e4572e', ink: '#2a0d05', art: [zigzag('#ffd166', 9, 16, 22, 0.7, 4), floor('#f08a4b')], glass: 'ticket',
    turns: ['tune', 'snap', 'decay'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // Two discs of brass in the light.
  hat: {
    ground: '#f2b632', ink: '#2e2003', art: [rays('#fff3b8', 0.5, 102, 48, 0.4), floor('#d99a1c')], glass: 'arch',
    turns: ['tone', 'decay'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  clap: {
    ground: '#8c2f6b', ink: '#ffe3f3', art: [confetti(11, ['#ffd166', '#ff8fab', '#7bdff2', '#fff']), floor('#5b1b45', 8)], glass: 'leaf',
    turns: ['tone', 'decay'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // Weather, seen from indoors.
  noise: {
    ground: '#4a6572', ink: '#edf6f9', art: [rain(5, '#cfe8ef', 80, 12, 0.55), floor('#2c3f48')],
    turns: ['colour'],
  },
};
