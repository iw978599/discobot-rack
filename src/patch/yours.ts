import { MADE, type MadeData } from './made.ts';
import { safeName, type Shelf } from './files.ts';
import { readModule } from './sanitize.ts';
import type { PatchModule } from './types.ts';

// The modules a player has made and kept: in this browser, and as files. Discobot shares this storage,
// and every key must start as the others here do.
const KEY = 'discobot-rack:modules', KIND = 'discobot-rack-module', MOST = 1_000_000;
interface Kept { id: string; changed: number; module: unknown }
const own = (value: unknown): PatchModule | null => { const module = readModule(value); return module?.type === MADE ? module : null; };
const bare = ({ type, knobs, data }: PatchModule) => ({ id: 'mine', type, row: 0, knobs, data });
export const nameOfMade = (module: PatchModule) => (module.data as MadeData).name;

export class Yours {
  private readonly storage: Shelf;
  constructor(storage: Shelf) { this.storage = storage; }
  private kept(): Kept[] {
    try {
      const list = JSON.parse(this.storage.getItem(KEY) ?? '[]');
      return Array.isArray(list) ? list.filter((entry): entry is Kept => typeof entry?.id === 'string' && typeof entry.changed === 'number') : [];
    } catch { return []; }
  }
  private write(list: Kept[]): boolean { try { this.storage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }
  // The newest first.
  list(): Array<{ id: string; module: PatchModule }> {
    return this.kept().sort((a, b) => b.changed - a.changed).flatMap(entry => { const module = own(entry.module); return module ? [{ id: entry.id, module }] : []; });
  }
  // In place of any kept under its name. False when the browser will not.
  keep(module: PatchModule, now = Date.now()): boolean {
    const all = this.kept(), name = nameOfMade(module), old = this.list().find(entry => nameOfMade(entry.module) === name)?.id;
    return this.write([...all.filter(entry => entry.id !== old), { id: old ?? crypto.randomUUID(), changed: now, module: bare(module) }]);
  }
  remove(id: string): void { this.write(this.kept().filter(entry => entry.id !== id)); }
}

export const madeFile = (module: PatchModule): string => JSON.stringify({ kind: KIND, version: 1, module: bare(module) }, null, 1);
export const madeFileName = (module: PatchModule): string => `${safeName(nameOfMade(module))}.module.json`;
// Null for a file that is not a module, which may yet be a rack.
export function readMadeFile(text: string): PatchModule | null {
  if (text.length > MOST) return null;
  try { const file = JSON.parse(text); return file?.kind === KIND && file.version === 1 ? own(file.module) : null; } catch { return null; }
}
