import { cogs, confetti, floor, grid, peaks, ripples, waves } from '../motifs.ts';
import type { Plate } from '../plates.ts';

export const VOICES: Record<string, Plate> = {
  // Squared paper.
  formula: {
    ground: '#dfe8d8', ink: '#1d3326', art: [grid('#5f8f78', 16, 0.4), floor('#b9cdb4')], layout: 'under',
    gives: [['follow', 'left'], ['loud', 'left']],
  },
  // Warm, and open wide.
  singer: {
    ground: '#ffc23c', ink: '#4a0c24', art: [ripples('#ff6b5e', 0.5, 120, 18, 14, 0.5), floor('#e08a1e')], layout: 'under',
    turns: ['size', 'effort', 'breath'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  'super-saw': {
    ground: '#d62839', ink: '#fff0e8', art: [peaks(['#e8505b', '#b91f32', '#93152a'], 60, 46, 46), floor('#6e0f20')],
    turns: ['octave', 'crowd'],
  },
  wavetable: {
    ground: '#2d6a6a', ink: '#eafff6', art: [waves('#8ee3c8', 13, 10, 52, 0.45, 20, 17), floor('#184141')], glass: 'leaf',
    turns: ['octave', 'set'],
  },
  // One wheel driving another.
  'fm-pair': {
    ground: '#c9702b', ink: '#fff6e6', art: [cogs('#ffd89b', [[0.12, 200, 44], [0.9, 60, 56], [0.62, 214, 30]], 0.5), floor('#7f3f11')], glass: 'port',
    turns: ['octave', 'ratio'],
  },
  'many-voices': {
    ground: '#3d348b', ink: '#f5f1ff', art: [confetti(21, ['#f7b801', '#f18701', '#f35b04', '#9d8df1', '#e6e0ff'], 80, 0.65), floor('#241d5c', 10)], wide: 392,
    turns: ['voice', 'octave', 'harmonics', 'decay'], gives: [['follow', 'out'], ['loud', 'out']],
  },
  // A drop in still water.
  resonator: {
    ground: '#0b6e8a', ink: '#e8fbff', art: [ripples('#8fe3f7', 0.22, 120, 20, 22, 0.6), ripples('#d6f7ff', 0.8, 60, 20, 16, 0.4), floor('#064557')],
    turns: ['kind', 'shape', 'ring', 'place'], gives: [['follow', 'left'], ['loud', 'left']],
  },
};
