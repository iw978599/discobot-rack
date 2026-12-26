import type { JackDef } from '../engine/types.ts';
import { MADE, jackKeyOf, knobKey, weightOf, type KnobRef, type MadeData } from './made.ts';
import { TEMPO_MAX, TEMPO_MIN, closeRows, defOf } from './ops.ts';
import type { JackRef, Patch, PatchCable, PatchModule } from './types.ts';

// Makes a rack out of anything: a file, or what this browser kept. What can be put right is, and
// what cannot be a rack at all is refused with a reason that can be shown.

export const MAX_MODULES = 200, MAX_CABLES = 800;
// A module made of others holds so many at most, and none of these.
export const MADE_MOST = 16;
export const NOT_INSIDE = new Set(['output', 'discobot-lane', 'discobot-drums', 'keyboard', 'midi-in', 'midi-out', 'note', MADE]);
const MAX_TEXT = 2_000_000;

export type ReadResult = { ok: true; patch: Patch; missing: string[] } | { ok: false; reason: string };

// The types this version of the rack does not have, inside made modules too.
export const missingFrom = (modules: PatchModule[]): string[] => [...new Set(modules.flatMap(module => (module.type === MADE ? (module.data as MadeData).modules : [module])).filter(module => !defOf(module)).map(module => module.type))];

type Loose = Record<string, unknown>;
const object = (value: unknown): Loose | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Loose : null);
const number = (value: unknown, min: number, max: number, fallback: number) =>
  (typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback);
const name = (value: unknown) => (typeof value === 'string' && value.length > 0 && value.length <= 60 ? value : null);
const refuse = (reason: string): ReadResult => ({ ok: false, reason });

export function readModule(value: unknown): PatchModule | null {
  const given = object(value), id = name(given?.id), type = name(given?.type);
  if (!given || !id || !type) return null;
  const made = type === MADE ? readMade(given.data) : undefined;
  if (made === null) return null;
  const row = Math.round(number(given.row, 0, 1000, 0)), knobs = object(given.knobs) ?? {}, def = defOf({ type, data: made });
  if (!def) {
    // Not one of ours, perhaps from another version: kept as it came, so that version still has it.
    const kept = Object.entries(knobs).filter((entry): entry is [string, number] => Number.isFinite(entry[1])).slice(0, 100);
    return { id, type, row, knobs: Object.fromEntries(kept), ...(given.data !== undefined ? { data: given.data } : {}) };
  }
  return {
    id, type, row,
    knobs: Object.fromEntries(def.knobs.map(knob => [knob.id, number(Object.hasOwn(knobs, knob.id) ? knobs[knob.id] : undefined, knob.min, knob.max, knob.default)])),
    ...(made ? { data: made } : def.checkData ? { data: def.checkData(given.data) } : {}),
  };
}

function readJack(value: unknown, side: 'inputs' | 'outputs', modules: Map<string, PatchModule>): JackRef | null {
  const ref = object(value), module = modules.get(name(ref?.module) ?? ''), id = name(ref?.jack);
  if (!module || !id) return null;
  const def = defOf(module);
  return !def || def[side].some((entry: JackDef) => entry.id === id) ? { module: module.id, jack: id } : null;
}
function readCables(given: unknown[], modules: Map<string, PatchModule>): PatchCable[] {
  const cables: PatchCable[] = [], taken = new Set<string>(), ids = new Set<string>();
  for (const entry of given) {
    const cable = object(entry), id = name(cable?.id), from = readJack(cable?.from, 'outputs', modules), to = readJack(cable?.to, 'inputs', modules);
    if (!id || !from || !to) continue;
    const input = JSON.stringify([to.module, to.jack]);
    if (taken.has(input) || ids.has(id)) continue;
    taken.add(input); ids.add(id);
    cables.push({ id, from, to });
  }
  return cables;
}

// What is in a module the player has made. Null if nothing can be made of it.
function readMade(value: unknown): MadeData | null {
  const given = object(value);
  if (!given || !Array.isArray(given.modules) || given.modules.length > MADE_MOST) return null;
  const modules = new Map<string, PatchModule>();
  for (const entry of given.modules) {
    if (NOT_INSIDE.has(String(object(entry)?.type))) return null;
    const module = readModule(entry);
    // Its name becomes part of others.
    if (module && /^[\w-]{1,16}$/.test(module.id) && !modules.has(module.id)) modules.set(module.id, module);
  }
  const [first] = modules.values();
  if (!first) return null;
  const list = (entries: unknown) => (Array.isArray(entries) ? entries.slice(0, 100) : []), unique = <T>(entries: T[], key: (entry: T) => string) => entries.filter((entry, at) => entries.findIndex(other => key(other) === key(entry)) === at);
  const knobs = list(given.knobs).flatMap((entry): KnobRef[] => { const ref = object(entry), module = modules.get(name(ref?.module) ?? ''), knob = name(ref?.knob); return module && knob && defOf(module)?.knobs.some(known => known.id === knob) ? [{ module: module.id, knob }] : []; });
  const known = (ref: JackRef | null): ref is JackRef => ref !== null && Boolean(defOf(modules.get(ref.module)));
  const inputs = list(given.inputs).map(refs => list(refs).slice(0, MADE_MOST).map(ref => readJack(ref, 'inputs', modules)).filter(known)).filter(refs => refs.length > 0);
  const outputs = list(given.outputs).map(ref => readJack(ref, 'outputs', modules)).filter(known);
  return {
    name: (typeof given.name === 'string' ? given.name.trim().slice(0, 24) : '') || 'My module', screen: modules.has(name(given.screen) ?? '') ? String(given.screen) : first.id,
    modules: closeRows([...modules.values()]), cables: readCables(list(given.cables), modules),
    knobs: unique(knobs, knobKey).slice(0, 12), inputs: unique(inputs, refs => jackKeyOf(refs[0])).slice(0, 8), outputs: unique(outputs, jackKeyOf).slice(0, 8),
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
  if (weightOf([...modules.values()]) > MAX_MODULES) return refuse('This patch is too large.');
  const cables = readCables(given.cables, modules);
  const list = closeRows([...modules.values()]);
  return {
    ok: true,
    patch: {
      version: 1, name: name(given.name) ?? 'My rack',
      tempo: number(given.tempo, TEMPO_MIN, TEMPO_MAX, 110), volume: number(given.volume, 0, 1, 0.8),
      seed: Math.round(number(given.seed, 1, 0xffffffff, 1)), modules: list, cables,
    },
    missing: missingFrom(list),
  };
}
