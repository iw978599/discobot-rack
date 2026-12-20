import { MODULES } from '../modules/index.ts';
import type { ModuleDef } from '../engine/types.ts';
import { MADE, madeDef, type MadeData } from './made.ts';
import type { JackRef, Patch, PatchModule } from './types.ts';

// Every edit there is. Each takes a patch and returns a new one, or the same one when nothing
// changes, so the caller can tell.

export const TEMPO_MIN = 20, TEMPO_MAX = 400;

// What a module is. One the player has made is worked out from what is in it.
export function defOf(module: { type: string; data?: unknown } | undefined): ModuleDef | undefined {
  if (!module) return undefined;
  return module.type === MADE ? madeDef(module.data as MadeData) : Object.hasOwn(MODULES, module.type) ? MODULES[module.type] : undefined;
}

// In a live session two people add things at once, so each one's ids have an ending of their own.
let ending = '';
export function withIds<T>(tag: string, work: () => T): T { ending = tag && `-${tag}`; try { return work(); } finally { ending = ''; } }

export function newId(taken: Array<{ id: string }>, letter: string): string {
  let most = 0;
  for (const { id } of taken) { const n = new RegExp(`^${letter}(\\d{1,9})(?:-|$)`).exec(id); if (n) most = Math.max(most, Number(n[1])); }
  return `${letter}${most + 1}${ending}`;
}

// Rows are numbered from 0 with none left out.
export function closeRows(modules: PatchModule[]): PatchModule[] {
  const rows = [...new Set(modules.map(module => module.row))].sort((a, b) => a - b);
  return modules.map(module => (rows[module.row] === module.row ? module : { ...module, row: rows.indexOf(module.row) }));
}

const edit = (patch: Patch, id: string, change: (module: PatchModule) => PatchModule): Patch =>
  ({ ...patch, modules: patch.modules.map(module => (module.id === id ? change(module) : module)) });
const find = (patch: Patch, id: string) => patch.modules.find(module => module.id === id);

export function addModule(patch: Patch, type: string, row?: number): { patch: Patch; id: string } {
  const def = defOf({ type });
  if (!def) return { patch, id: '' };
  const last = patch.modules.reduce((most, module) => Math.max(most, module.row), 0), id = newId(patch.modules, 'm');
  const knobs = Object.fromEntries(def.knobs.map(knob => [knob.id, knob.default]));
  const module: PatchModule = { id, type, row: row ?? last, knobs, ...(def.data !== undefined ? { data: def.data } : {}) };
  return { patch: { ...patch, modules: closeRows([...patch.modules, module]) }, id };
}

export function removeModule(patch: Patch, id: string): Patch {
  if (!find(patch, id)) return patch;
  return {
    ...patch, modules: closeRows(patch.modules.filter(module => module.id !== id)),
    cables: patch.cables.filter(cable => cable.from.module !== id && cable.to.module !== id),
  };
}

export function duplicateModule(patch: Patch, id: string): { patch: Patch; id: string } {
  const at = patch.modules.findIndex(module => module.id === id);
  if (at < 0) return { patch, id: '' };
  const copy = { ...structuredClone(patch.modules[at]), id: newId(patch.modules, 'm') };
  return { patch: { ...patch, modules: patch.modules.toSpliced(at + 1, 0, copy) }, id: copy.id };
}

// Puts a module at a place in a row, counted without the module itself. A row past the last is a new one.
export function moveModule(patch: Patch, id: string, row: number, index: number): Patch {
  const module = find(patch, id);
  if (!module) return patch;
  const others = patch.modules.filter(other => other.id !== id), inRow = others.filter(other => other.row === row);
  const before = inRow[Math.max(0, index)], moved = { ...module, row };
  const modules = closeRows(before ? others.toSpliced(others.indexOf(before), 0, moved) : [...others, moved]);
  return JSON.stringify(modules) === JSON.stringify(patch.modules) ? patch : { ...patch, modules };
}

export function setKnob(patch: Patch, id: string, knob: string, value: number): Patch {
  const module = find(patch, id), def = defOf(module)?.knobs.find(entry => entry.id === knob);
  if (!module || !def || !Number.isFinite(value)) return patch;
  const set = Math.max(def.min, Math.min(def.max, value));
  return module.knobs[knob] === set ? patch : edit(patch, id, old => ({ ...old, knobs: { ...old.knobs, [knob]: set } }));
}

export function setData(patch: Patch, id: string, data: unknown): Patch {
  const module = find(patch, id), def = defOf(module);
  if (!def?.checkData) return patch;
  const safe = def.checkData(data);
  return JSON.stringify(safe) === JSON.stringify(module!.data) ? patch : edit(patch, id, old => ({ ...old, data: safe }));
}

const hasJack = (patch: Patch, ref: JackRef, side: 'inputs' | 'outputs') => {
  const module = find(patch, ref.module);
  return Boolean(defOf(module)?.[side].some(jack => jack.id === ref.jack));
};
const same = (a: JackRef, b: JackRef) => a.module === b.module && a.jack === b.jack;

export function connect(patch: Patch, from: JackRef, to: JackRef): Patch {
  if (!hasJack(patch, from, 'outputs') || !hasJack(patch, to, 'inputs')) return patch;
  if (patch.cables.some(cable => same(cable.from, from) && same(cable.to, to))) return patch;
  const cables = patch.cables.filter(cable => !same(cable.to, to));
  return { ...patch, cables: [...cables, { id: newId(patch.cables, 'c'), from: { ...from }, to: { ...to } }] };
}

export function disconnect(patch: Patch, cableId: string): Patch {
  const cables = patch.cables.filter(cable => cable.id !== cableId);
  return cables.length === patch.cables.length ? patch : { ...patch, cables };
}

export const clearCables = (patch: Patch): Patch => (patch.cables.length ? { ...patch, cables: [] } : patch);

const setNumber = (patch: Patch, key: 'tempo' | 'volume', value: number, min: number, max: number): Patch => {
  if (!Number.isFinite(value)) return patch;
  const set = Math.max(min, Math.min(max, value));
  return patch[key] === set ? patch : { ...patch, [key]: set };
};
export const setTempo = (patch: Patch, bpm: number) => setNumber(patch, 'tempo', bpm, TEMPO_MIN, TEMPO_MAX);
export const setVolume = (patch: Patch, volume: number) => setNumber(patch, 'volume', volume, 0, 1);
export const setName = (patch: Patch, name: string): Patch => {
  const set = name.trim().slice(0, 60) || 'My rack';
  return set === patch.name ? patch : { ...patch, name: set };
};
