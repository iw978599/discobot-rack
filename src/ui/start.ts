import { PatchLibrary, type Shelf } from '../patch/files.ts';
import { openingPatch } from '../patch/opening.ts';

// A browser with storage turned off throws at the very mention of it.
function shelf(): Shelf {
  try { return window.localStorage; } catch {
    const no = () => { throw new Error('This browser keeps nothing.'); };
    return { getItem: no, setItem: no, removeItem: no };
  }
}
export const library = new PatchLibrary(shelf());

// The rack the page opens with: the one that was there last time, or the basic voice.
export const opening = () => library.loadCurrent() ?? openingPatch();
