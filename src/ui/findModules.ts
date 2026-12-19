import type { Job, ModuleDef } from '../engine/types.ts';

export const JOBS: Array<[Job, string]> = [
  ['make', 'Makes sound'], ['shape', 'Shapes sound'], ['space', 'Adds space'], ['move', 'Moves things'],
  ['time', 'Keeps time'], ['notes', 'Helps with notes'], ['connect', 'Connects and shows'], ['ours', 'Ours'],
];

// Those whose words have every word typed, with the ones named by it first.
export function findModules(defs: ModuleDef[], typed: string): ModuleDef[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return defs;
  const named = (def: ModuleDef) => words.every(word => def.name.toLowerCase().includes(word));
  return defs
    .filter(def => { const all = `${def.name} ${def.help} ${def.tryThis}`.toLowerCase(); return words.every(word => all.includes(word)); })
    .sort((a, b) => Number(named(b)) - Number(named(a)));
}
