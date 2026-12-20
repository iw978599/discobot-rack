import { closeRows, defOf } from './ops.ts';
import type { Patch, PatchCable, PatchModule } from './types.ts';

// Puts a rack in an order that can be read: what several voices share, then each voice by itself from
// left to right, then the mix and the Output. Only places change, so it sounds the same.

const GAP = 3, ROW = 442, BACK = 2500, PASSES = 6, LARGE = 80, REACH = 5;
const widthOf = (module: PatchModule) => (defOf(module)?.width ?? 200) + GAP;

// A cable with its ends as places across their modules, from the left of each.
interface Wire { from: string; to: string; out: number; in: number; input: number; sound: boolean }
function wiresOf(patch: Patch): Wire[] {
  const modules = new Map(patch.modules.map(module => [module.id, module]));
  const key = (cable: PatchCable) => JSON.stringify([cable.from.module, cable.from.jack, cable.to.module, cable.to.jack]);
  return patch.cables.map(cable => ({ cable, key: key(cable) })).sort((a, b) => (a.key < b.key ? -1 : 1)).flatMap(({ cable }): Wire[] => {
    const a = modules.get(cable.from.module), b = modules.get(cable.to.module);
    if (!a || !b) return [];
    const from = defOf(a), to = defOf(b), output = from?.outputs.findIndex(jack => jack.id === cable.from.jack) ?? -1, input = to?.inputs.findIndex(jack => jack.id === cable.to.jack) ?? -1;
    // Jacks are spread evenly along the bottom, inputs first.
    // On a face each has the whole width.
    const across = (at: number, many: number, wide: number) => (at < 0 ? wide / 2 : (at + 0.5) / many * wide);
    const first = from?.face ? 0 : from?.inputs.length ?? 0;
    return [{
      from: a.id, to: b.id, input: Math.max(0, input), sound: from?.outputs[output]?.signal === 'sound',
      out: across(output < 0 ? -1 : first + output, first + (from?.outputs.length ?? 0), widthOf(a)),
      in: across(input, (to?.inputs.length ?? 0) + (to?.face ? 0 : to?.outputs.length ?? 0), widthOf(b)),
    }];
  });
}

type Places = Map<string, { x: number; row: number }>;
// How far the cables go between them. `reading` also counts against one that goes back, to the left or up
// a row, by more than any shortening is worth.
function lengthOf(wires: Wire[], places: Places, reading: boolean): number {
  let sum = 0;
  for (const wire of wires) {
    const a = places.get(wire.from), b = places.get(wire.to);
    if (!a || !b) continue;
    const across = b.x + wire.in - a.x - wire.out, down = (b.row - a.row) * ROW;
    sum += Math.hypot(across, down);
    if (reading && wire.from !== wire.to) if (b.row < a.row || (b.row === a.row && b.x < a.x)) sum += BACK;
  }
  return sum;
}
function placesIn(rows: string[][], widths: Map<string, number>): Places {
  const places: Places = new Map();
  rows.forEach((row, at) => { let x = 0; for (const id of row) { places.set(id, { x, row: at }); x += widths.get(id)!; } });
  return places;
}
const rowsOf = (modules: PatchModule[]) => { const rows: string[][] = []; for (const { id, row } of modules) (rows[row] ??= []).push(id); return rows.filter(Boolean); };
export const cableLength = (patch: Patch): number => lengthOf(wiresOf(patch), placesIn(rowsOf(patch.modules), new Map(patch.modules.map(module => [module.id, widthOf(module)]))), false);

// The modules that are cabled together, in the groups they are to stand in.
function groupsOf(ids: string[], wires: Wire[], isEnd: (id: string) => boolean): string[][] {
  const into = new Map(ids.map(id => [id, [] as Wire[]])), outOf = new Map(ids.map(id => [id, [] as Wire[]]));
  for (const wire of wires) if (wire.from !== wire.to && into.has(wire.to)) { into.get(wire.to)!.push(wire); outOf.get(wire.from)!.push(wire); }
  for (const list of into.values()) list.sort((a, b) => a.input - b.input);
  const before = (start: string[], stop: Set<string>) => {
    const found = new Set<string>(), next = [...start];
    while (next.length) { const id = next.pop()!; if (found.has(id) || stop.has(id)) continue; found.add(id); for (const wire of into.get(id)!) next.push(wire.from); }
    return found;
  };
  const named = ids.filter(id => isEnd(id) && into.get(id)!.length), last = ids.filter(id => !outOf.get(id)!.length), ends = named.length ? named : last.length ? last : ids.slice(-1);

  // Back from the Output for as long as there is only one sound coming in. Where several meet, each is a voice.
  const trunk: string[] = [];
  let voices: string[] = [];
  if (ends.length > 1) voices = ends;
  else for (let at: string | undefined = ends[0]; at !== undefined;) {
    trunk.unshift(at);
    const sounds: string[] = [...new Set(into.get(at)!.filter(wire => wire.sound && !trunk.includes(wire.from)).map(wire => wire.from))];
    if (sounds.length > 1) voices = sounds;
    at = sounds.length === 1 ? sounds[0] : undefined;
  }
  const stop = new Set(trunk), behind = voices.map(id => before([id], stop)), home = new Map<string, number>();
  // -1 is what voices share, and the number after the last voice is the mix.
  for (const id of ids) { const users = behind.flatMap((set, at) => (set.has(id) ? [at] : [])); if (users.length) home.set(id, users.length > 1 ? -1 : users[0]); }
  for (const id of before(trunk, new Set())) if (!home.has(id)) home.set(id, voices.length);
  // What only listens, such as a Scope, goes with what it listens to.
  for (let more = true; more;) { more = false; for (const id of ids) if (!home.has(id)) { const near = into.get(id)!.find(wire => home.has(wire.from)); if (near) { home.set(id, home.get(near.from)!); more = true; } } }
  const groups = Array.from({ length: voices.length + 2 }, (_, at) => ids.filter(id => (home.get(id) ?? voices.length) === at - 1));

  // Within one, each module comes after all that feeds it, and next to it if it can.
  return groups.filter(group => group.length).map(group => {
    const own = new Set(group), seen = new Set<string>(), order: string[] = [];
    const visit = (start: string) => {
      const stack: Array<{ id: string; at: number }> = [{ id: start, at: 0 }];
      if (seen.has(start)) return;
      seen.add(start);
      while (stack.length) {
        const top = stack[stack.length - 1], wire = into.get(top.id)![top.at++];
        if (!wire) { order.push(top.id); stack.pop(); } else if (own.has(wire.from) && !seen.has(wire.from)) { seen.add(wire.from); stack.push({ id: wire.from, at: 0 }); }
      }
    };
    for (const id of group) if (!outOf.get(id)!.some(wire => own.has(wire.to))) visit(id);
    group.forEach(visit);
    return order;
  });
}

// One group after another, on the same row while there is room. One that has to be broken starts a row.
function packed(groups: string[][], widths: Map<string, number>, room: number): string[][] {
  const rows: string[][] = [[]];
  let used = 0;
  for (const group of groups) {
    const wide = group.reduce((sum, id) => sum + widths.get(id)!, 0);
    if (used && used + wide > room) { rows.push([]); used = 0; }
    for (const id of group) {
      const own = widths.get(id)!;
      if (used && used + own > room) { rows.push([]); used = 0; }
      rows[rows.length - 1].push(id);
      used += own;
    }
  }
  return rows;
}

export function tidy(patch: Patch, room: number): Patch {
  if (!patch.modules.length) return patch;
  // By name, so that where things are now makes no difference to where they go.
  const modules = [...patch.modules].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })), byId = new Map(modules.map(module => [module.id, module]));
  const widths = new Map(modules.map(module => [module.id, widthOf(module)])), wires = wiresOf(patch);
  const isEnd = (id: string) => { const { type } = byId.get(id)!; return type === 'output' || type === 'discobot-lane'; };

  const joined = new Map(modules.map(module => [module.id, module.id]));
  const rootOf = (id: string): string => { let at = id; while (joined.get(at) !== at) at = joined.get(at)!; joined.set(id, at); return at; };
  for (const wire of wires) joined.set(rootOf(wire.from), rootOf(wire.to));
  const parts = new Map<string, string[]>();
  for (const { id } of modules) { const root = rootOf(id); parts.set(root, [...parts.get(root) ?? [], id]); }
  // What can be heard first, then the rest by size, and what is plugged into nothing at the end.
  const weight = (ids: string[]) => (ids.length < 2 ? 0 : ids.some(isEnd) ? 1000 : 1) + ids.length;
  const groups: string[][] = [], spans: Array<[start: number, end: number]> = [];
  for (const ids of [...parts.values()].sort((a, b) => weight(b) - weight(a))) {
    const own = ids.length < 2 ? [ids] : groupsOf(ids, wires, isEnd);
    // The voices of one part may change places. The mix stays after them.
    if (own.length > 2) spans.push([groups.length, groups.length + own.length - 1]);
    groups.push(...own);
  }

  // Then voices change places, and modules within a voice, for as long as that makes the cables shorter.
  const measure = () => lengthOf(wires, placesIn(packed(groups, widths, room), widths), true);
  let best = measure();
  // A very large rack is gone over fewer times, since each time takes far longer.
  const passes = modules.length > LARGE ? 2 : PASSES;
  for (let pass = 0, better = true; pass < passes && better; pass++) {
    better = false;
    const settle = <T>(list: T[], entry: T, low: number, high: number) => {
      const from = list.indexOf(entry), put = (at: number) => { list.splice(list.indexOf(entry), 1); list.splice(at, 0, entry); };
      let to = from;
      for (let at = Math.max(low, from - REACH); at <= Math.min(high, from + REACH); at++) {
        if (at === from) continue;
        put(at);
        const length = measure();
        if (length < best - 0.5) { best = length; to = at; better = true; }
      }
      put(to);
    };
    for (const [start, end] of spans) for (const group of groups.slice(start, end)) settle(groups, group, start, end - 1);
    for (const group of groups) for (const id of [...group]) settle(group, id, 0, group.length - 1);
  }
  const next = closeRows(packed(groups, widths, room).flatMap((row, at) => row.map(id => { const module = byId.get(id)!; return module.row === at ? module : { ...module, row: at }; })));
  return next.every((module, at) => module === patch.modules[at]) ? patch : { ...patch, modules: next };
}
