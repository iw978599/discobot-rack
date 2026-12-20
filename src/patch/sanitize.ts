import type { JackDef } from '../engine/types.ts';
import { TEMPO_MAX, TEMPO_MIN, closeRows, defOf } from './ops.ts';
import type { JackRef, Patch, PatchCable, PatchModule } from './types.ts';

// Makes a rack out of anything: a file, or what this browser kept. What can be put right is, and
// what cannot be a rack at all is refused with a reason that can be shown.

export const MAX_MODULES = 200, MAX_CABLES = 800;
const MAX_TEXT = 2_000_000;

export type ReadResult = { ok: true; patch: Patch; missing: string[] } | { ok: false; reason: string };

type Loose = Record<string, unknown>;
const object = (value: unknown): Loose | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Loose : null);
const number = (value: unknown, min: number, max: number, fallback: number) =>
  (typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback);
const name = (value: unknown) => (typeof value === 'string' && value.length > 0 && value.length <= 60 ? value : null);
const refuse = (reason: string): ReadResult => ({ ok: false, reason });

export function readModule(value: unknown): PatchModule | null {
  const given = object(value), id = name(given?.id), type = name(given?.type);
  if (!given || !id || !type) return null;
  const row = Math.round(number(given.row, 0, 1000, 0)), knobs = object(given.knobs) ?? {}, def = defOf(type);
  if (!def) {
    // Not one of ours, perhaps from another version: kept as it came, so that version still has it.
    const kept = Object.entries(knobs).filter((entry): entry is [string, number] => Number.isFinite(entry[1])).slice(0, 100);
    return { id, type, row, knobs: Object.fromEntries(kept), ...(given.data !== undefined ? { data: given.data } : {}) };
  }
  return {
    id, type, row,
    knobs: Object.fromEntries(def.knobs.map(knob => [knob.id, number(Object.hasOwn(knobs, knob.id) ? knobs[knob.id] : undefined, knob.min, knob.max, knob.default)])),
    ...(def.checkData ? { data: def.checkData(given.data) } : {}),
  };
}

export function readPatch(value: unknown): ReadResult {
  const given = object(value);
  if (!given || !Array.isArray(given.modules) || !Array.isArray(given.cables) || typeof given.version !== 'number') return refuse('This is not a rack patch.');
  if (given.version > 1) return refuse('This patch was made by a newer version of the rack.');
  let text: string;
  try { text = JSON.stringify(given); } catch { return refuse('This is not a rack patch.'); }
  if (text.length > MAX_TEXT || given.modules.length > MAX_MODULES || given.cables.length > MAX_CABLES) return refuse('This patch is too large.');

  const modules = new Map<string, PatchModule>();
  for (const entry of given.modules) {
    const module = readModule(entry);
    if (module && !modules.has(module.id)) modules.set(module.id, module);
  }
  const jack = (value: unknown, side: 'inputs' | 'outputs'): JackRef | null => {
    const ref = object(value), module = modules.get(name(ref?.module) ?? ''), id = name(ref?.jack);
    if (!module || !id) return null;
    const def = defOf(module.type);
    return !def || def[side].some((entry: JackDef) => entry.id === id) ? { module: module.id, jack: id } : null;
  };
  const cables: PatchCable[] = [], taken = new Set<string>();
  for (const entry of given.cables) {
    const cable = object(entry), id = name(cable?.id), from = jack(cable?.from, 'outputs'), to = jack(cable?.to, 'inputs');
    if (!id || !from || !to) continue;
    const input = JSON.stringify([to.module, to.jack]);
    if (taken.has(input) || cables.some(other => other.id === id)) continue;
    taken.add(input);
    cables.push({ id, from, to });
  }
  const list = closeRows([...modules.values()]);
  return {
    ok: true,
    patch: {
      version: 1, name: name(given.name) ?? 'My rack',
      tempo: number(given.tempo, TEMPO_MIN, TEMPO_MAX, 110), volume: number(given.volume, 0, 1, 0.8),
      seed: Math.round(number(given.seed, 1, 0xffffffff, 1)), modules: list, cables,
    },
    missing: [...new Set(list.filter(module => !defOf(module.type)).map(module => module.type))],
  };
}
