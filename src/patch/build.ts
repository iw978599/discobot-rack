import { positionOf, showKnob } from '../ui/knobText.ts';
import type { ModuleDef } from '../engine/types.ts';
import { addModule, connect, defOf, setData, setKnob } from './ops.ts';
import type { Patch } from './types.ts';

// A sample patch is written as the steps that build it, and is whatever they make: so its tutorial can
// never say one thing and the patch be another. Each step can be done by hand or done for you.

export type Action =
  // `name` is what the other actions call the module. It is also its id, unless it was added by hand.
  | { kind: 'add'; name: string; type: string; row: number; called?: string }
  | { kind: 'plug'; from: [name: string, jack: string]; to: [name: string, jack: string] }
  | { kind: 'turn'; name: string; knob: string; value: number }
  // A sequencer's notes, in semitones from C4; null is a silent step.
  | { kind: 'notes'; name: string; notes: Array<number | null> }
  // What is written in a Formula.
  | { kind: 'write'; name: string; text: string };
export interface BuildStep { title: string; why: string; actions: Action[] }
export interface Sample { id: string; name: string; about: string; tempo: number; steps: BuildStep[] }

const jackOf = (text: string): [string, string] => { const cut = text.lastIndexOf('.'); return [text.slice(0, cut), text.slice(cut + 1)]; };
export const add = (name: string, type: string, row = 0, called?: string): Action => ({ kind: 'add', name, type, row, ...(called ? { called } : {}) });
export const plug = (from: string, to: string): Action => ({ kind: 'plug', from: jackOf(from), to: jackOf(to) });
export const turn = (knob: string, value: number): Action => { const [name, id] = jackOf(knob); return { kind: 'turn', name, knob: id, value }; };
export const notes = (name: string, list: Array<number | null>): Action => ({ kind: 'notes', name, notes: list });
export const write = (name: string, text: string): Action => ({ kind: 'write', name, text });

export const emptyFor = (sample: Sample): Patch => ({ version: 1, name: sample.name, tempo: sample.tempo, volume: 0.8, seed: 1, modules: [], cables: [] });

type Add = Extract<Action, { kind: 'add' }>;
const adds = (sample: Sample, until = sample.steps.length - 1): Add[] => sample.steps.slice(0, until + 1).flatMap(step => step.actions).filter((action): action is Add => action.kind === 'add');

// Which module in the rack each name means: the one put there for it, or else the first of its kind
// that is not already another's, which is one the player added.
export function bind(patch: Patch, sample: Sample, until: number): Map<string, string> {
  const found = new Map<string, string>(), taken = new Set<string>(), wanted = adds(sample, until);
  for (const { name, type } of wanted) if (patch.modules.some(module => module.id === name && module.type === type)) { found.set(name, name); taken.add(name); }
  for (const { name, type } of wanted) {
    if (found.has(name)) continue;
    const module = patch.modules.find(entry => entry.type === type && !taken.has(entry.id));
    if (module) { found.set(name, module.id); taken.add(module.id); }
  }
  return found;
}

const sequence = (list: Array<number | null>) => ({ steps: list.map((note, at) => ({ volts: (note ?? list.slice(0, at).findLast(before => before !== null) ?? 0) / 12, on: note !== null })) });

function isDone(patch: Patch, names: Map<string, string>, action: Action): boolean {
  if (action.kind === 'add') return names.has(action.name);
  if (action.kind === 'plug') {
    const from = names.get(action.from[0]), to = names.get(action.to[0]);
    return patch.cables.some(cable => cable.from.module === from && cable.from.jack === action.from[1] && cable.to.module === to && cable.to.jack === action.to[1]);
  }
  const module = patch.modules.find(entry => entry.id === names.get(action.name));
  if (!module) return false;
  if (action.kind === 'notes') return JSON.stringify(module.data) === JSON.stringify(defOf(module)!.checkData!(sequence(action.notes)));
  // Spaces and capitals are the player's own business.
  if (action.kind === 'write') { const bare = (text: unknown) => String(text).toLowerCase().replace(/[^\S\n]+/g, '').trim(); return bare((module.data as { text?: string } | undefined)?.text) === bare(action.text); }
  const knob = defOf(module)!.knobs.find(entry => entry.id === action.knob)!, value = module.knobs[action.knob];
  // By hand, near enough is right: ears would not know. One that counts must be exact.
  return knob.options || knob.step >= 1 && !knob.curve && knob.max - knob.min <= 20 ? value === action.value : Math.abs(positionOf(knob, value) - positionOf(knob, action.value)) <= 0.04;
}

export interface Part { action: Action; words: string; done: boolean }
export function progress(patch: Patch, sample: Sample, at: number): Part[] {
  const names = bind(patch, sample, at);
  return sample.steps[at].actions.map(action => ({ action, words: wordsFor(sample, action), done: isDone(patch, names, action) }));
}

// Does what is left of a step.
export function perform(patch: Patch, sample: Sample, at: number): Patch {
  let next = patch;
  for (const action of sample.steps[at].actions) {
    const names = bind(next, sample, at);
    if (isDone(next, names, action)) continue;
    const id = (name: string) => names.get(name) ?? '';
    if (action.kind === 'add') {
      const added = addModule(next, action.type, action.row);
      // Its name is its id, unless the player has a module under that already.
      next = next.modules.some(module => module.id === action.name) ? added.patch
        : { ...added.patch, modules: added.patch.modules.map(module => (module.id === added.id ? { ...module, id: action.name } : module)) };
    } else if (action.kind === 'plug') next = connect(next, { module: id(action.from[0]), jack: action.from[1] }, { module: id(action.to[0]), jack: action.to[1] });
    else if (action.kind === 'turn') next = setKnob(next, id(action.name), action.knob, action.value);
    else next = setData(next, id(action.name), action.kind === 'write' ? { text: action.text } : sequence(action.notes));
  }
  return next;
}

// Each module on the row it asks for, or, where that has grown too wide to see, on a new one under it.
const WIDEST = 1255;
export function fitRows(sample: Sample): Sample {
  const asked = adds(sample), put = new Map<string, number>();
  let next = 0;
  for (const row of [...new Set(asked.map(action => action.row))].sort((a, b) => a - b)) {
    let used = 0, at = next++;
    for (const action of asked.filter(entry => entry.row === row)) {
      const wide = (defOf(action)?.width ?? 200) + 3;
      if (used && used + wide > WIDEST) { at = next++; used = 0; }
      put.set(action.name, at);
      used += wide;
    }
  }
  return { ...sample, steps: sample.steps.map(step => ({ ...step, actions: step.actions.map(action => (action.kind === 'add' ? { ...action, row: put.get(action.name)! } : action)) })) };
}

export const samplePatch = (sample: Sample): Patch => sample.steps.reduce((patch, _step, at) => perform(patch, sample, at), emptyFor(sample));

// What an action is, in the words on the panels. Two modules of a kind are told apart by what they are for.
function defFor(sample: Sample, name: string): { def: ModuleDef; called: string } {
  const made = adds(sample).find(action => action.name === name)!, def = defOf(made)!;
  return { def, called: made.called ? `${made.called} ${def.name}` : def.name };
}
export function wordsFor(sample: Sample, action: Action): string {
  if (action.kind === 'add') {
    const { def, called } = defFor(sample, action.name), an = /^([AEIO]|LFO)/i.test(called) ? 'an' : 'a';
    return action.called ? `Add ${/^[AEIO]/i.test(def.name) || def.name === 'LFO' ? 'an' : 'a'} ${def.name}, for the ${action.called.toLowerCase()}.` : `Add ${an} ${called}.`;
  }
  if (action.kind === 'plug') {
    const from = defFor(sample, action.from[0]), to = defFor(sample, action.to[0]);
    return `Plug ${from.called} ${from.def.outputs.find(jack => jack.id === action.from[1])!.label} into ${to.called} ${to.def.inputs.find(jack => jack.id === action.to[1])!.label}.`;
  }
  const { def, called } = defFor(sample, action.name);
  if (action.kind === 'notes') return `Put the tune in the ${called}.`;
  if (action.kind === 'write') return `Put this in the ${called}: ${action.text.replace(/\n/g, ' ⏎ ')}.`;
  const knob = def.knobs.find(entry => entry.id === action.knob)!;
  return `${knob.options ? 'Set' : 'Turn'} ${called} ${knob.label} to ${showKnob(knob, action.value)}.`;
}
