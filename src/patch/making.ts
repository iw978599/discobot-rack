import { MADE, jackKeyOf, knobKey, type KnobRef, type MadeData } from './made.ts';
import { MADE_MOST, NOT_INSIDE } from './sanitize.ts';
import { closeRows, defOf, newId } from './ops.ts';
import type { JackRef, Patch, PatchCable, PatchModule } from './types.ts';

// Making one module out of several, and taking it apart again.

export const FRONT_KNOBS = 12, FRONT_JACKS = 8;
// What is chosen to be on the front. Everything is named as it is in the rack.
export interface Face { name: string; screen: string; knobs: KnobRef[]; inputs: JackRef[][]; outputs: JackRef[] }

// Those that stay outside are the way to the speakers and to Discobot, what is played by hand, and a
// module made before: one inside another is for later.
export const canGoInside = (module: PatchModule): boolean => !NOT_INSIDE.has(module.type) && Boolean(defOf(module));

const same = (a: JackRef, b: JackRef) => a.module === b.module && a.jack === b.jack;
export interface Jacks { inputs: Array<{ refs: JackRef[]; crossed: boolean }>; outputs: Array<{ ref: JackRef; crossed: boolean }> }
// Every jack there could be: one for each cable that crosses the edge, and the ones with nothing in them.
export function jacksFor(patch: Patch, ids: string[]): Jacks {
  const inside = new Set(ids), sources = new Map<string, JackRef[]>(), spare: JackRef[] = [], outputs: Jacks['outputs'] = [];
  for (const module of patch.modules) {
    if (!inside.has(module.id)) continue;
    const def = defOf(module);
    for (const { id: jack } of def?.inputs ?? []) {
      const ref = { module: module.id, jack }, cable = patch.cables.find(entry => same(entry.to, ref));
      if (!cable) spare.push(ref);
      else if (!inside.has(cable.from.module)) { const from = JSON.stringify(cable.from); sources.set(from, [...sources.get(from) ?? [], ref]); }
    }
    for (const { id: jack } of def?.outputs ?? []) {
      const ref = { module: module.id, jack };
      outputs.push({ ref, crossed: patch.cables.some(cable => same(cable.from, ref) && !inside.has(cable.to.module)) });
    }
  }
  return { inputs: [...[...sources.values()].map(refs => ({ refs, crossed: true })), ...spare.map(ref => ({ refs: [ref], crossed: false }))], outputs };
}

export function suggestFace(patch: Patch, ids: string[]): Face {
  const modules = patch.modules.filter(module => ids.includes(module.id)), jacks = jacksFor(patch, ids);
  // What has been turned is what matters, and after that what comes first on each panel.
  const knobs = modules.flatMap(module => (defOf(module)?.knobs ?? []).map((knob, at) => ({ module: module.id, knob: knob.id, turned: module.knobs[knob.id] !== knob.default, at })));
  const chosen = new Set([...knobs].sort((a, b) => Number(b.turned) - Number(a.turned) || a.at - b.at).slice(0, 6));
  // With no cable going out, it is what nothing else inside listens to that is wanted, and not every spare jack.
  const crossed = jacks.outputs.filter(jack => jack.crossed), last = jacks.outputs.filter(({ ref }) => !patch.cables.some(cable => cable.from.module === ref.module));
  // Its sound, if it has any, before what else it can say.
  const sounds = last.filter(({ ref }) => defOf(modules.find(module => module.id === ref.module))?.outputs.find(jack => jack.id === ref.jack)?.signal === 'sound'), free = sounds.length ? sounds : last;
  return {
    name: 'My module', screen: modules.at(-1)?.id ?? '', knobs: knobs.filter(knob => chosen.has(knob)).map(({ module, knob }) => ({ module, knob })),
    inputs: jacks.inputs.filter(jack => jack.crossed).map(jack => jack.refs).slice(0, FRONT_JACKS),
    outputs: (crossed.length ? crossed : free).map(jack => jack.ref).slice(0, FRONT_JACKS),
  };
}

// In place of the first of them. With nothing that can be made, the patch comes back with no id.
export function pack(patch: Patch, ids: string[], face: Face): { patch: Patch; id: string } {
  const picked = patch.modules.filter(module => ids.includes(module.id)), inside = new Set(picked.map(module => module.id));
  if (!picked.length || picked.length > MADE_MOST || !picked.every(canGoInside)) return { patch, id: '' };
  // Inside they are called a, b, c and so on, short enough to be part of other names.
  const called = new Map(picked.map((module, at) => [module.id, at < 26 ? String.fromCharCode(97 + at) : `n${at}`])), name = (id: string) => called.get(id)!;
  const own = (ref: JackRef): JackRef => ({ module: name(ref.module), jack: ref.jack });
  const unique = <T>(list: T[], key: (entry: T) => string) => list.filter((entry, at) => list.findIndex(other => key(other) === key(entry)) === at);
  const knobs = unique(face.knobs.filter(ref => inside.has(ref.module)), knobKey).slice(0, FRONT_KNOBS);
  const inputs = unique(face.inputs.map(refs => refs.filter(ref => inside.has(ref.module))).filter(refs => refs.length), refs => jackKeyOf(refs[0])).slice(0, FRONT_JACKS);
  const outputs = unique(face.outputs.filter(ref => inside.has(ref.module)), jackKeyOf).slice(0, FRONT_JACKS);
  const data: MadeData = {
    name: face.name.trim().slice(0, 24) || 'My module', screen: name(inside.has(face.screen) ? face.screen : picked[0].id),
    modules: closeRows(picked).map(module => ({ ...structuredClone(module), id: name(module.id) })),
    cables: patch.cables.filter(cable => inside.has(cable.from.module) && inside.has(cable.to.module)).map((cable, at) => ({ id: `c${at + 1}`, from: own(cable.from), to: own(cable.to) })),
    knobs: knobs.map(ref => ({ module: name(ref.module), knob: ref.knob })), inputs: inputs.map(refs => refs.map(own)), outputs: outputs.map(own),
  };
  const id = newId(patch.modules, 'm'), first = patch.modules.indexOf(picked[0]);
  const made: PatchModule = { id, type: MADE, row: picked[0].row, knobs: Object.fromEntries(knobs.map((ref, at) => [knobKey(data.knobs[at]), picked.find(module => module.id === ref.module)!.knobs[ref.knob]])), data };
  const cables = patch.cables.flatMap((cable): PatchCable[] => {
    const from = inside.has(cable.from.module), to = inside.has(cable.to.module);
    if (from && to) return [];
    if (from) return outputs.some(ref => same(ref, cable.from)) ? [{ ...cable, from: { module: id, jack: jackKeyOf(own(cable.from)) } }] : [];
    if (!to) return [cable];
    // Of several cables that came from one place to one jack, the first is left.
    const refs = inputs.find(entry => entry.some(ref => same(ref, cable.to)));
    return refs && same(refs[0], cable.to) ? [{ ...cable, to: { module: id, jack: jackKeyOf(own(refs[0])) } }] : [];
  });
  const rest = patch.modules.flatMap((module, at) => at === first ? [made] : inside.has(module.id) ? [] : [module]);
  return { patch: { ...patch, modules: closeRows(rest), cables }, id };
}

export function unpack(patch: Patch, id: string): { patch: Patch; ids: string[]; face: Face } {
  const at = patch.modules.findIndex(module => module.id === id), made = patch.modules[at];
  if (made?.type !== MADE) return { patch, ids: [], face: { name: '', screen: '', knobs: [], inputs: [], outputs: [] } };
  const data = made.data as MadeData, others = patch.modules.filter(module => module.id !== id), taken = [...others], called = new Map<string, string>();
  for (const inner of data.modules) { const fresh = newId(taken, 'm'); called.set(inner.id, fresh); taken.push({ ...inner, id: fresh }); }
  const out = (ref: JackRef): JackRef => ({ module: called.get(ref.module)!, jack: ref.jack });
  const inner = data.modules.map((module): PatchModule => ({
    ...structuredClone(module), id: called.get(module.id)!, row: made.row + module.row,
    knobs: { ...module.knobs, ...Object.fromEntries(data.knobs.filter(ref => ref.module === module.id).map(ref => [ref.knob, made.knobs[knobKey(ref)] ?? module.knobs[ref.knob]])) },
  }));
  const deep = Math.max(0, ...data.modules.map(module => module.row));
  const modules = [...patch.modules.slice(0, at), ...inner, ...patch.modules.slice(at + 1)].map(module => (!inner.includes(module) && module.row > made.row ? { ...module, row: module.row + deep } : module));
  const cables: PatchCable[] = [], plug = (from: JackRef, to: JackRef, kept?: string) => { cables.push({ id: kept ?? newId([...patch.cables, ...cables], 'c'), from, to }); };
  for (const cable of patch.cables) {
    const from = cable.from.module === id ? data.outputs.find(ref => jackKeyOf(ref) === cable.from.jack) : null;
    const to = cable.to.module === id ? data.inputs.find(refs => jackKeyOf(refs[0]) === cable.to.jack) : null;
    if (from === undefined || to === undefined) continue;
    const start = from ? out(from) : cable.from;
    if (to) to.forEach((ref, n) => plug(start, out(ref), n ? undefined : cable.id)); else plug(start, cable.to, cable.id);
  }
  for (const cable of data.cables) plug(out(cable.from), out(cable.to));
  return {
    patch: { ...patch, modules: closeRows(modules), cables }, ids: [...called.values()],
    face: { name: data.name, screen: called.get(data.screen)!, knobs: data.knobs.map(ref => ({ module: called.get(ref.module)!, knob: ref.knob })), inputs: data.inputs.map(refs => refs.map(out)), outputs: data.outputs.map(out) },
  };
}

// One kept in Yours, or from a file, put at the end of a row.
export function addMade(patch: Patch, made: PatchModule, row?: number): { patch: Patch; id: string } {
  const id = newId(patch.modules, 'm'), last = patch.modules.reduce((most, module) => Math.max(most, module.row), 0);
  return { patch: { ...patch, modules: closeRows([...patch.modules, { ...structuredClone(made), id, row: row ?? last }]) }, id };
}
