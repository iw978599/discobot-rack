import { PatchLibrary, type Shelf } from '../patch/files.ts';
import { openingPatch } from '../patch/opening.ts';
import { Yours } from '../patch/yours.ts';

// A browser with storage turned off throws at the very mention of it.
export function shelf(): Shelf {
  try { return window.localStorage; } catch {
    const no = () => { throw new Error('This browser keeps nothing.'); };
    return { getItem: no, setItem: no, removeItem: no };
  }
}
export const library = new PatchLibrary(shelf());
export const yours = new Yours(shelf());

// The rack the page opens with: the one that was there last time, or the basic voice.
export const opening = () => library.loadCurrent() ?? openingPatch();

// Whether the tour has been offered in this browser. One that keeps nothing is not asked every time:
// it is told no.
const OFFERED = 'discobot-rack:tour-offered';
export function wasOffered(): boolean { try { return window.localStorage.getItem(OFFERED) !== null; } catch { return true; } }
export function noteOffered(): void { try { window.localStorage.setItem(OFFERED, '1'); } catch { /* asked again next time */ } }
