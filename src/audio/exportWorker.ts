import type { Patch } from '../patch/types.ts';
import { givePort } from '../modules/port.ts';
import { EXPORT_RATE, renderRack } from './render.ts';
import { encodeWav, toPcm } from './wav.ts';

// Renders a rack away from the page, which stays in use meanwhile.

export interface ExportRequest { patch: Patch; bars: number; ringOut: boolean; ports: Array<[string, WebAssembly.Module]> }
export type ExportAnswer = { type: 'progress'; share: number } | { type: 'done'; wav: ArrayBuffer; silent: boolean };

const answer = (message: ExportAnswer, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);
self.onmessage = ({ data }: MessageEvent<ExportRequest>) => {
  for (const [name, module] of data.ports) givePort(name, module);
  let told = 0;
  const { left, right, silent } = renderRack(data.patch, {
    bars: data.bars, ringOut: data.ringOut,
    onProgress: share => { if (share - told >= 0.02 || share === 1) { told = share; answer({ type: 'progress', share }); } },
  });
  const wav = encodeWav([toPcm(left, right)], EXPORT_RATE);
  answer({ type: 'done', wav, silent }, [wav]);
};
