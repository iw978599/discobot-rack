import { RackEngine } from '../engine/RackEngine.ts';
import { MODULES } from '../modules/index.ts';
import type { Patch } from '../patch/types.ts';

// A rack's sound for a number of bars, made by the same engine that plays it, as fast as it will go.

export const EXPORT_RATE = 48000;
const CHUNK = 4800, SHORT_FADE = 240;
// What rings on is followed until it has been quiet for a moment. What never ends is faded out.
const QUIET = 0.001, QUIET_FOR = 0.3, RING_MOST = 6, LONG_FADE = 2;

export interface RenderOptions {
  bars: number; ringOut: boolean;
  // Told how much is done, from 0 to 1. Answering false calls it off.
  onProgress?: (share: number) => boolean | void;
}
export interface Rendered { left: Float32Array; right: Float32Array; silent: boolean }

// A bar is four beats.
export const framesFor = (bars: number, bpm: number) => Math.round(bars * 4 * 60 / bpm * EXPORT_RATE);

export function renderRack(patch: Patch, { bars, ringOut, onProgress }: RenderOptions): Rendered {
  const engine = new RackEngine(MODULES, EXPORT_RATE), music = framesFor(bars, patch.tempo), most = music + (ringOut ? RING_MOST * EXPORT_RATE : 0);
  const left = new Float32Array(most), right = new Float32Array(most);
  engine.setPatch(patch);
  engine.setRun('playing');
  let end = 0, quiet = 0, loudest = 0, ended = false;
  while (end < most && !ended) {
    // The music stops exactly on its last sample; the sound goes on without it.
    if (end === music) engine.setRun('live');
    const until = Math.min(end + CHUNK, end < music ? music : most), l = left.subarray(end, until), r = right.subarray(end, until);
    engine.process(l, r);
    let far = 0;
    for (let n = 0; n < l.length; n++) far = Math.max(far, Math.abs(l[n]), Math.abs(r[n]));
    loudest = Math.max(loudest, far);
    end = until;
    if (end > music) {
      quiet = far < QUIET ? quiet + l.length : 0;
      ended = quiet >= QUIET_FOR * EXPORT_RATE;
    }
    if (onProgress?.(Math.min(1, end / most)) === false) throw new Error('The export was called off.');
  }
  const fade = ringOut && !ended ? LONG_FADE * EXPORT_RATE : SHORT_FADE;
  for (let n = 0; n < Math.min(fade, end); n++) { const gain = n / fade, at = end - 1 - n; left[at] *= gain; right[at] *= gain; }
  if (end < most) onProgress?.(1);
  return { left: left.slice(0, end), right: right.slice(0, end), silent: loudest < QUIET };
}
