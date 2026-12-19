import type { JackDef } from '../engine/types.ts';
import { clamp } from './parts.ts';

// What the three drums share. Their voices are adapted from Discobot's (engine/src/drums/DrumCore.ts).
export const TRIGGER: JackDef = { id: 'trigger', label: 'Trigger', signal: 'gate', help: 'Hits the drum each time a pulse arrives.' };
export const ACCENT: JackDef = { id: 'accent', label: 'Accent', signal: 'move', help: 'How hard each hit is, from 0 to 10 volts. Empty, every hit is full.' };
export const decayRate = (seconds: number, sampleRate: number) => Math.exp(-1 / (Math.max(0.0005, seconds) * sampleRate));
export const accentOf = (volts: number, connected: number) => (connected ? clamp(volts / 10, 0, 1) : 1);
export const SILENT = 0.00002;
