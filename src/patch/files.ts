import { readPatch, type ReadResult } from './sanitize.ts';
import type { Patch } from './types.ts';

// Racks kept in this browser, and as files. Discobot is at the same address and so shares this
// storage: every key must start as these do.
const CURRENT = 'discobot-rack:current', PATCHES = 'discobot-rack:patches';
const MAX_FILE = 4_000_000;

export type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
interface Kept { id: string; name: string; changed: number; patch: unknown }

export class PatchLibrary {
  private readonly storage: Shelf;
  constructor(storage: Shelf) { this.storage = storage; }

  private read(key: string): unknown { try { return JSON.parse(this.storage.getItem(key) ?? 'null'); } catch { return null; } }
  // False when the browser will not: it is full, or storage is turned off.
  private write(key: string, value: unknown): boolean { try { this.storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
  private kept(): Kept[] {
    const list = this.read(PATCHES);
    return Array.isArray(list) ? list.filter((entry): entry is Kept => typeof entry?.id === 'string' && typeof entry.name === 'string' && typeof entry.changed === 'number') : [];
  }

  loadCurrent(): Patch | null { const result = readPatch(this.read(CURRENT)); return result.ok ? result.patch : null; }
  saveCurrent(patch: Patch): boolean { return this.write(CURRENT, patch); }

  list(): Array<{ id: string; name: string; changed: number }> {
    return this.kept().map(({ id, name, changed }) => ({ id, name, changed })).sort((a, b) => b.changed - a.changed);
  }
  // Under the patch's own name, in place of any already kept under it. Null when the browser will not.
  save(patch: Patch, now = Date.now()): string | null {
    const all = this.kept(), id = all.find(entry => entry.name === patch.name)?.id ?? `p${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    return this.write(PATCHES, [...all.filter(entry => entry.id !== id), { id, name: patch.name, changed: now, patch }]) ? id : null;
  }
  // Whether a rack came from, or was saved to, the patch kept under its name.
  hasHome(patch: Patch, home: string | null): boolean { return home !== null && this.list().some(entry => entry.id === home && entry.name === patch.name); }
  open(id: string): ReadResult { return readPatch(this.kept().find(entry => entry.id === id)?.patch); }
  remove(id: string): void { const all = this.kept(); if (all.some(entry => entry.id === id)) this.write(PATCHES, all.filter(entry => entry.id !== id)); }
}

// Which kept patch each rack came from. It goes with the rack through its edits, and back with it through Undo.
export class Homes<Home = string> {
  private homes = new WeakMap<Patch, Home | null>();
  of(patch: Patch): Home | null { return this.homes.get(patch) ?? null; }
  set(patch: Patch, home: Home | null): void { this.homes.set(patch, home); }
  follow(before: Patch, after: Patch): void { if (!this.homes.has(after)) this.homes.set(after, this.of(before)); }
}

export function readText(text: string): ReadResult {
  if (text.length > MAX_FILE) return { ok: false, reason: 'This patch is too large.' };
  let value: unknown = null;
  try { value = JSON.parse(text); } catch { /* refused below, as anything else that is not a rack */ }
  return readPatch(value);
}

// A patch's name as a file may have it.
export function safeName(name: string): string {
  const safe = name.replace(/[^\p{L}\p{N} _.-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '');
  return safe || 'My rack';
}
export const fileName = (name: string) => `${safeName(name)}.rack.json`;
