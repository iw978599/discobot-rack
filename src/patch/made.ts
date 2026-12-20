import { MODULES } from '../modules/index.ts';
import type { JackDef, KnobDef, ModuleDef } from '../engine/types.ts';
import type { JackRef, Patch, PatchCable, PatchModule } from './types.ts';

// A module the player has made out of others. In the rack it is one module of the type `made`, whose
// data holds the modules inside, the cables between them, and what of them is on its front. It is all
// there is to it: nothing here is code, and a rack that is shared takes it along.
//
// The engine never hears of it. It is given the patch unfolded, with what is inside laid out as if it
// stood in the rack, so that it sounds the same and costs the same.

export const MADE = 'made';
export interface KnobRef { module: string; knob: string }
export interface MadeData {
  name: string;
  // Whose screen is shown.
  screen: string;
  // `row` is kept for when it is unpacked. A knob on the front has its value in the rack's module.
  modules: PatchModule[]; cables: PatchCable[];
  knobs: KnobRef[];
  // One jack on the front may feed several inside.
  inputs: JackRef[][]; outputs: JackRef[];
}

const plain = (type: string): ModuleDef | undefined => (Object.hasOwn(MODULES, type) ? MODULES[type] : undefined);
export const knobKey = (ref: KnobRef) => `${ref.module}.${ref.knob}`;
export const jackKeyOf = (ref: JackRef) => `${ref.module}.${ref.jack}`;

// Of two with one label, the second is given a number.
function told<T extends { label: string }>(list: T[]): T[] {
  const used = new Set<string>();
  return list.map(entry => {
    let label = entry.label;
    for (let n = 2; used.has(label); n++) label = `${entry.label} ${n}`;
    used.add(label);
    return label === entry.label ? entry : { ...entry, label };
  });
}
const listed = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

// The module inside whose screen is shown.
export const screenOf = (data: MadeData): PatchModule => data.modules.find(module => module.id === data.screen) ?? data.modules[0];

const defs = new WeakMap<object, ModuleDef>();
// What such a module is, worked out from what is in it. `data` has been through readModule.
export function madeDef(data: MadeData): ModuleDef {
  const ready = defs.get(data);
  if (ready) return ready;
  const inside = new Map(data.modules.map(module => [module.id, module])), defFor = (id: string) => { const module = inside.get(id); return module && plain(module.type); };
  const knobs = data.knobs.flatMap((ref): KnobDef[] => {
    const def = defFor(ref.module), knob = def?.knobs.find(entry => entry.id === ref.knob);
    return def && knob ? [{ ...knob, id: knobKey(ref), default: inside.get(ref.module)!.knobs[ref.knob] ?? knob.default, help: `On the ${def.name} inside. ${knob.help}` }] : [];
  });
  const jack = (ref: JackRef, side: 'inputs' | 'outputs'): JackDef[] => {
    const def = defFor(ref.module), found = def?.[side].find(entry => entry.id === ref.jack);
    return def && found ? [{ ...found, id: jackKeyOf(ref), help: `${side === 'inputs' ? 'Goes to' : 'Comes from'} the ${def.name} inside. ${found.help}` }] : [];
  };
  const inputs = told(data.inputs.flatMap(refs => jack(refs[0], 'inputs'))), outputs = told(data.outputs.flatMap(ref => jack(ref, 'outputs')));
  const names = [...new Set(data.modules.map(module => plain(module.type)?.name ?? module.type))], screen = screenOf(data), seen = plain(screen.type);
  const def: ModuleDef = {
    type: MADE, name: data.name, job: 'ours', width: Math.max(200, 24 + knobs.length * 58, 24 + (inputs.length + outputs.length) * 50),
    help: `Made in this rack from ${listed(names)}.`, tryThis: 'Open it up, from its menu, to see or change what is inside.',
    knobs: told(knobs), inputs, outputs, data,
    create: () => { throw new Error('What is inside is run, and not this.'); },
    draw: (c, w, h, s) => {
      const turned = Object.fromEntries(data.knobs.filter(ref => ref.module === screen.id).map(ref => [ref.knob, s.knobs[knobKey(ref)]]));
      seen?.draw(c, w, h, { ...s, knobs: { ...screen.knobs, ...turned }, data: screen.data ?? seen.data });
    },
  };
  defs.set(data, def);
  return def;
}

// Where the screen and the lamps of each made module come from, once unfolded.
export interface Front { screen: string; outputs: Array<[module: string, output: number]> }
export const insideId = (outer: string, inner: string) => `${outer}/${inner}`;

export function unfold(patch: Patch): { patch: Patch; fronts: Map<string, Front> } {
  const fronts = new Map<string, Front>();
  if (!patch.modules.some(module => module.type === MADE)) return { patch, fronts };
  const modules: PatchModule[] = [], cables: PatchCable[] = [], into = new Map<string, JackRef[]>(), outOf = new Map<string, JackRef>();
  for (const module of patch.modules) {
    if (module.type !== MADE) { modules.push(module); continue; }
    const data = module.data as MadeData, at = (ref: JackRef): JackRef => ({ module: insideId(module.id, ref.module), jack: ref.jack });
    for (const inner of data.modules) {
      const turned = data.knobs.filter(ref => ref.module === inner.id && Number.isFinite(module.knobs[knobKey(ref)]));
      modules.push({ ...inner, id: insideId(module.id, inner.id), row: module.row, knobs: { ...inner.knobs, ...Object.fromEntries(turned.map(ref => [ref.knob, module.knobs[knobKey(ref)]])) } });
    }
    for (const cable of data.cables) cables.push({ id: insideId(module.id, cable.id), from: at(cable.from), to: at(cable.to) });
    for (const refs of data.inputs) into.set(JSON.stringify([module.id, jackKeyOf(refs[0])]), refs.map(at));
    for (const ref of data.outputs) outOf.set(JSON.stringify([module.id, jackKeyOf(ref)]), at(ref));
    fronts.set(module.id, {
      screen: insideId(module.id, data.screen),
      outputs: madeDef(data).outputs.map(jack => { const ref = data.outputs.find(entry => jackKeyOf(entry) === jack.id)!; return [insideId(module.id, ref.module), plain(data.modules.find(inner => inner.id === ref.module)!.type)!.outputs.findIndex(entry => entry.id === ref.jack)]; }),
    });
  }
  for (const cable of patch.cables) {
    const from = fronts.has(cable.from.module) ? outOf.get(JSON.stringify([cable.from.module, cable.from.jack])) : cable.from;
    const to = fronts.has(cable.to.module) ? into.get(JSON.stringify([cable.to.module, cable.to.jack])) : [cable.to];
    // The first keeps the cable's own name, by which it is listened to.
    if (from) to?.forEach((ref, n) => cables.push({ id: n ? `${cable.id}/${n}` : cable.id, from, to: ref }));
  }
  return { patch: { ...patch, modules, cables }, fronts };
}

// How many modules the engine would have for these.
export const weightOf = (modules: PatchModule[]): number => modules.reduce((sum, module) => sum + (module.type === MADE ? (module.data as MadeData).modules.length : 1), 0);
export const portsNeeded = (patch: Patch): string[] => [...new Set(unfold(patch).patch.modules.flatMap(module => plain(module.type)?.port ?? []))];
