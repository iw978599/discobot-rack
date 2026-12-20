import { safeName } from '../patch/files.ts';

// 16 bit samples, left and right in turn. Adapted from Discobot's ui/src/services/wavExport.ts.
export function toPcm(left: Float32Array, right: Float32Array, frames = left.length): Int16Array {
  const pcm = new Int16Array(frames * 2);
  const whole = (value: number) => Math.round(Math.max(-1, Math.min(1, value === value ? value : 0)) * 32767);
  for (let n = 0; n < frames; n++) { pcm[n * 2] = whole(left[n]); pcm[n * 2 + 1] = whole(right[n]); }
  return pcm;
}

export function encodeWav(parts: Int16Array[], sampleRate: number): ArrayBuffer {
  const size = parts.reduce((sum, part) => sum + part.byteLength, 0), buffer = new ArrayBuffer(44 + size), view = new DataView(buffer);
  const text = (at: number, words: string) => { for (let n = 0; n < words.length; n++) view.setUint8(at + n, words.charCodeAt(n)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + size, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, size, true);
  let at = 44;
  for (const part of parts) for (let n = 0; n < part.length; n++, at += 2) view.setInt16(at, part[n], true);
  return buffer;
}

export const wavName = (name: string) => `${safeName(name)}.wav`;
