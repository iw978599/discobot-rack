import type { JackDef } from '../engine/types.ts';
import { clamp } from './parts.ts';

// What the three drums share. Their voices are adapted from Discobot's (engine/src/drums/DrumCore.ts).
export const TRIGGER: JackDef = { id: 'trigger', label: 'Trigger', signal: 'gate', does: 'Hits the drum with each pulse.', help: 'Hits the drum each time a pulse arrives.' };
export const ACCENT: JackDef = { id: 'accent', label: 'Accent', signal: 'move', does: 'Sets how hard each hit of the drum is.', help: 'How hard each hit is, from 0 to 10 volts. Empty, every hit is full.' };
export const decayRate = (seconds: number, sampleRate: number) => Math.exp(-1 / (Math.max(0.0005, seconds) * sampleRate));
export const accentOf = (volts: number, connected: number) => (connected ? clamp(volts / 10, 0, 1) : 1);
export const SILENT = 0.00002;
