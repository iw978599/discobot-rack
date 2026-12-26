import { circuit, floor, peaks, spiral, staves, steps } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const NOTES: Record<string, Plate> = {
  keyboard: {
    ground: '#22223b', ink: '#f2e9e4', art: [staves('#c9ada7', 0.4, '#f2c57c'), floor('#131325')], layout: 'under',
    turns: ['octave', 'glide'], gives: [['up', 'pitch'], ['down', 'pitch'], ['shut', 'gate']],
  },
  'midi-in': {
    ground: '#355070', ink: '#f4f8ff', art: [circuit(12, '#eaac8b', 20, 0.6), floor('#1f3148')], layout: 'under',
    gives: [['down', 'pitch'], ['shut', 'gate']],
  },
  'midi-out': {
    ground: '#7a4e2d', ink: '#fff4e4', art: [circuit(12, '#f2c57c', 20, 0.6), floor('#452a16')], layout: 'under',
  },
  quantizer: {
    ground: '#b56576', ink: '#fff3f0', art: [steps('#eaac8b', 10, 0.45), floor('#7a3b4c')], glass: 'sheet',
    turns: ['root', 'scale'], gives: [['up', 'pitch'], ['down', 'pitch']],
  },
  transpose: {
    ground: '#6d597a', ink: '#fff4f8', art: [peaks(['#8a7199', '#584766', '#43354f'], 70, 48, 60), floor('#2f2439')],
    turns: ['octave'], gives: [['up', 'pitch'], ['down', 'pitch']],
  },
  arpeggiator: {
    ground: '#e56b6f', ink: '#2f0b10', art: [spiral('#ffd9c7', 0.14, 130, 9, 17, 0.7), spiral('#ffe9df', 0.88, 90, 7, 16, 0.6), floor('#f08f8c')], layout: 'under',
    turns: ['chord', 'pattern', 'octaves'], gives: [['up', 'pitch'], ['down', 'pitch'], ['half', 'gate']],
  },
};
