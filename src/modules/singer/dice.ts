// Copied from Croon (github.com/iw978599/discobot-croon, GPL-3.0), src/voice/dice.ts.
// Chance that comes out the same every time it is started from the same number.
export function dice(seed: number) { let state = seed >>> 0 || 1; return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
