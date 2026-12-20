import { addModule, connect, disconnect, setKnob } from './ops.ts';
import type { Patch, PatchModule } from './types.ts';

// What a patch has to do with Discobot's lanes and drums.

export interface Hold { id: string; mode: 'play' | 'listen' }
// By its Lane knob, 0 for Synth 1. Discobot calls that lane synth:1.
export const laneId = (knob: number) => `synth:${Math.round(knob) + 1}`;

// The lanes and drums the patch has modules for. A lane that one module plays and another hears is played.
export function wantedSources(patch: Patch): Hold[] {
  const wanted = new Map<string, Hold['mode']>();
  for (const { type, knobs } of patch.modules) {
    if (type === 'discobot-drums') wanted.set('drums', 'listen');
    if (type !== 'discobot-lane') continue;
    const id = laneId(knobs.lane ?? 0);
    if (Math.round(knobs.mode ?? 0) === 0) wanted.set(id, 'play'); else if (!wanted.has(id)) wanted.set(id, 'listen');
  }
  return [...wanted].map(([id, mode]) => ({ id, mode }));
}

// "Play With" was chosen on a lane in Discobot. The rack's first lane takes the place of whatever was
// giving the notes, and of the Output, so that it sounds at once; after that only the player can know
// what a lane is for, and the module is left to be cabled.
export function playLane(patch: Patch, lane: number): Patch {
  const lanes = patch.modules.filter(module => module.type === 'discobot-lane'), knob = lane - 1;
  const there = lanes.find(module => Math.round(module.knobs.lane ?? 0) === knob);
  if (there) return setKnob(patch, there.id, 'mode', 0);
  const { patch: added, id } = addModule(patch, 'discobot-lane');
  let next = setKnob(added, id, 'lane', knob);
  if (lanes.length) return next;
  const has = (type: string) => (module: PatchModule) => module.type === type;
  const player = patch.modules.find(module => (module.type === 'sequencer' || module.type === 'keyboard') && patch.cables.some(cable => cable.from.module === module.id)), output = patch.modules.find(has('output'));
  for (const cable of patch.cables) {
    if (player && cable.from.module === player.id && (cable.from.jack === 'pitch' || cable.from.jack === 'gate')) next = connect(next, { module: id, jack: cable.from.jack }, cable.to);
    if (output && cable.to.module === output.id) next = connect(disconnect(next, cable.id), cable.from, { module: id, jack: cable.to.jack });
  }
  return next;
}
