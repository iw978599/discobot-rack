import { MAX_CABLES, MAX_MODULES, readModule } from '../patch/sanitize.ts';
import { weightOf } from '../patch/made.ts';
import { closeRows, defOf, removeModule, setData, setKnob, setName, setTempo, setVolume } from '../patch/ops.ts';
import type { JackRef, Patch, PatchCable, PatchModule } from '../patch/types.ts';

// What an edit did, in pieces small enough that two people's edits at once can both be kept. Each says
// what something is now, and not how it changed, so that doing one twice is the same as doing it once.
export type Change =
  | { k: 'add'; module: PatchModule }
  | { k: 'remove'; id: string }
  // Every module in its order, with its row.
  | { k: 'layout'; order: Array<[string, number]> }
  | { k: 'knob'; id: string; knob: string; value: number }
  | { k: 'data'; id: string; data: unknown }
  | { k: 'plug'; cable: PatchCable }
  | { k: 'unplug'; id: string }
  | { k: 'set'; key: 'tempo' | 'volume' | 'name'; value: number | string };

const MOST = 5000;
const sameJack = (a: JackRef, b: JackRef) => a.module === b.module && a.jack === b.jack;
const sameCable = (a: PatchCable, b: PatchCable) => sameJack(a.from, b.from) && sameJack(a.to, b.to);

function layOut(patch: Patch, order: Array<[string, number]>): Patch {
  const there = new Map(patch.modules.map(module => [module.id, module])), placed = new Set<string>(), list: PatchModule[] = [];
  for (const [id, row] of order) {
    const module = there.get(id);
    if (!module || placed.has(id)) continue;
    placed.add(id);
    list.push(module.row === row ? module : { ...module, row });
  }
  // One that the sender had not heard of stays beside its neighbour.
  patch.modules.forEach((module, at) => {
    if (placed.has(module.id)) return;
    const before = at > 0 ? list.findIndex(other => other.id === patch.modules[at - 1].id) : -1;
    list.splice(before + 1, 0, module);
  });
  return { ...patch, modules: closeRows(list) };
}

function plug(patch: Patch, cable: PatchCable): Patch {
  const jack = (ref: JackRef, side: 'inputs' | 'outputs') => {
    const module = patch.modules.find(entry => entry.id === ref.module), def = defOf(module);
    return Boolean(module && (!def || def[side].some(entry => entry.id === ref.jack)));
  };
  if (!jack(cable.from, 'outputs') || !jack(cable.to, 'inputs')) return patch;
  const cables = patch.cables.filter(other => other.id !== cable.id && !sameJack(other.to, cable.to));
  return cables.length >= MAX_CABLES ? patch : { ...patch, cables: [...cables, cable] };
}

function apply(patch: Patch, change: Change): Patch {
  switch (change.k) {
    case 'add': return weightOf([...patch.modules, change.module]) > MAX_MODULES || patch.modules.some(module => module.id === change.module.id) ? patch : { ...patch, modules: closeRows([...patch.modules, change.module]) };
    case 'remove': return removeModule(patch, change.id);
    case 'layout': return layOut(patch, change.order);
    case 'knob': return setKnob(patch, change.id, change.knob, change.value);
    case 'data': return setData(patch, change.id, change.data);
    case 'plug': return plug(patch, change.cable);
    case 'unplug': return patch.cables.some(cable => cable.id === change.id) ? { ...patch, cables: patch.cables.filter(cable => cable.id !== change.id) } : patch;
    case 'set': return change.key === 'name' ? setName(patch, String(change.value)) : (change.key === 'tempo' ? setTempo : setVolume)(patch, Number(change.value));
  }
}
export const applyChanges = (patch: Patch, changes: Change[]): Patch => changes.reduce(apply, patch);

export function changesBetween(before: Patch, after: Patch): Change[] {
  const changes: Change[] = [];
  let now = before;
  const add = (change: Change) => { changes.push(change); now = apply(now, change); };
  const was = new Map(before.modules.map(module => [module.id, module])), is = new Map(after.modules.map(module => [module.id, module]));
  for (const module of before.modules) if (is.get(module.id)?.type !== module.type) add({ k: 'remove', id: module.id });
  for (const module of after.modules) {
    const old = was.get(module.id);
    if (old === module) continue;
    if (old?.type !== module.type) { add({ k: 'add', module }); continue; }
    for (const [knob, value] of Object.entries(module.knobs)) if (old.knobs[knob] !== value) add({ k: 'knob', id: module.id, knob, value });
    if (old.data !== module.data && JSON.stringify(old.data) !== JSON.stringify(module.data)) add({ k: 'data', id: module.id, data: module.data });
  }
  const order = (patch: Patch) => patch.modules.map((module): [string, number] => [module.id, module.row]);
  if (now.modules !== after.modules && JSON.stringify(order(now)) !== JSON.stringify(order(after))) add({ k: 'layout', order: order(after) });
  if (now.cables !== after.cables) {
    const wanted = new Map(after.cables.map(cable => [cable.id, cable]));
    for (const cable of now.cables) { const kept = wanted.get(cable.id); if (!kept || !sameCable(kept, cable)) add({ k: 'unplug', id: cable.id }); }
    const there = new Set(now.cables.map(cable => cable.id));
    for (const cable of after.cables) if (!there.has(cable.id)) add({ k: 'plug', cable });
  }
  for (const key of ['tempo', 'volume', 'name'] as const) if (before[key] !== after[key]) add({ k: 'set', key, value: after[key] });
  return changes;
}

// What one change is about, where a later one about the same thing makes it needless.
const about = (change: Change) => change.k === 'knob' ? `knob ${change.id} ${change.knob}` : change.k === 'data' ? `data ${change.id}` : change.k === 'set' ? `set ${change.key}` : null;
export function together(first: Change[], then: Change[]): Change[] {
  const list = [...first];
  for (const change of then) {
    const what = about(change);
    // Back as far as something was added, removed or moved.
    if (what !== null) for (let at = list.length - 1; at >= 0 && about(list[at]) !== null; at--) if (about(list[at]) === what) { list.splice(at, 1); break; }
    list.push(change);
  }
  return list;
}

// The modules that changes are about, to be pointed out.
export const modulesOf = (changes: Change[]): string[] => [...new Set(changes.flatMap(change =>
  change.k === 'knob' || change.k === 'data' ? [change.id] : change.k === 'add' ? [change.module.id] : change.k === 'plug' ? [change.cable.from.module, change.cable.to.module] : []))];

type Loose = Record<string, unknown>;
const object = (value: unknown): Loose | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Loose : null);
const word = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 60;
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const jackRef = (value: unknown): JackRef | null => { const ref = object(value); return ref && word(ref.module) && word(ref.jack) ? { module: ref.module, jack: ref.jack } : null; };

function readChange(value: unknown): Change | null {
  const given = object(value);
  if (!given) return null;
  const { k, id } = given;
  if (k === 'add') { const module = readModule(given.module); return module && { k, module }; }
  if (k === 'layout') {
    if (!Array.isArray(given.order)) return null;
    return { k, order: given.order.slice(0, MAX_MODULES).flatMap((entry): Array<[string, number]> => Array.isArray(entry) && word(entry[0]) && Number.isInteger(entry[1]) && entry[1] >= 0 && entry[1] <= 1000 ? [[entry[0], entry[1]]] : []) };
  }
  if (k === 'plug') { const cable = object(given.cable), from = jackRef(cable?.from), to = jackRef(cable?.to); return cable && word(cable.id) && from && to ? { k, cable: { id: cable.id, from, to } } : null; }
  if (k === 'set') return ((given.key === 'tempo' || given.key === 'volume') && number(given.value)) || (given.key === 'name' && typeof given.value === 'string') ? { k, key: given.key as 'name', value: given.value as string } : null;
  if (!word(id)) return null;
  if (k === 'remove' || k === 'unplug') return { k, id };
  if (k === 'knob') return word(given.knob) && number(given.value) ? { k, id, knob: given.knob, value: given.value } : null;
  return k === 'data' ? { k, id, data: given.data } : null;
}
// From someone else's browser, and so checked as a file would be.
export const readChanges = (value: unknown): Change[] => Array.isArray(value) ? value.slice(0, MOST).flatMap(entry => readChange(entry) ?? []) : [];
