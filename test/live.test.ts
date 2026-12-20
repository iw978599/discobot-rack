import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, changesBetween, readChanges } from '../src/live/changes.ts';
import { LiveSession, type LiveDeps } from '../src/live/LiveSession.ts';
import { samplePatch } from '../src/patch/build.ts';
import { SAMPLES } from '../src/patch/samples.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, clearCables, connect, disconnect, duplicateModule, moveModule, removeModule, setData, setKnob, setName, setTempo, setVolume, withIds } from '../src/patch/ops.ts';
import type { Patch } from '../src/patch/types.ts';

// Cables have no order that is heard or seen.
const plain = (patch: Patch) => ({ ...patch, cables: [...patch.cables].sort((a, b) => a.id.localeCompare(b.id)) });
const alike = (a: Patch, b: Patch, why?: string) => assert.deepEqual(plain(a), plain(b), why);
const cutoff = (patch: Patch) => patch.modules.find(module => module.id === 'm3')!.knobs.cutoff;

const EDITS: Record<string, (patch: Patch) => Patch> = {
  'a knob': patch => setKnob(patch, 'm3', 'cutoff', 900),
  'a module added': patch => addModule(patch, 'reverb').patch,
  'a module added on a row of its own': patch => addModule(patch, 'reverb', 1).patch,
  'a module removed, with its cables': patch => removeModule(patch, 'm3'),
  'a module copied beside itself': patch => duplicateModule(patch, 'm2').patch,
  'a module moved along': patch => moveModule(patch, 'm1', 0, 3),
  'a module moved to a new row': patch => moveModule(patch, 'm2', 1, 0),
  'a cable removed': patch => disconnect(patch, patch.cables[0].id),
  'every cable removed': clearCables,
  'a cable in place of another': patch => connect(patch, { module: 'm2', jack: 'out' }, { module: 'm6', jack: 'left' }),
  'the tempo, volume and name': patch => setName(setVolume(setTempo(patch, 90), 0.3), 'Other'),
  'a whole other rack': () => ({ ...samplePatch(SAMPLES[1]), seed: openingPatch().seed }),
};

test('what an edit did is told in changes that do it again, and undo it', () => {
  for (const [name, edit] of Object.entries(EDITS)) {
    const before = openingPatch(), after = edit(before);
    assert.notEqual(after, before, name);
    alike(applyChanges(before, readChanges(JSON.parse(JSON.stringify(changesBetween(before, after))))), after, name);
    alike(applyChanges(after, changesBetween(after, before)), before, `${name}, undone`);
  }
});

test('a turned knob is one small change', () => {
  const before = openingPatch();
  assert.deepEqual(changesBetween(before, setKnob(before, 'm3', 'cutoff', 900)), [{ k: 'knob', id: 'm3', knob: 'cutoff', value: 900 }]);
  assert.deepEqual(changesBetween(before, before), []);
});

test("what a module keeps beside its knobs is sent too", () => {
  const { patch: before, id } = addModule(openingPatch(), 'note'), after = setData(before, id, { ...(before.modules.at(-1)!.data as object), text: 'hello' });
  assert.notEqual(after, before);
  alike(applyChanges(before, changesBetween(before, after)), after);
});

test('a change to something that has gone does nothing, and nonsense is dropped', () => {
  const patch = removeModule(openingPatch(), 'm3');
  alike(applyChanges(patch, [{ k: 'knob', id: 'm3', knob: 'cutoff', value: 5 }, { k: 'unplug', id: 'c99' }, { k: 'remove', id: 'm99' }]), patch);
  assert.deepEqual(readChanges('x'), []);
  const odd = [null, 7, { k: 'boom' }, { k: 'knob', id: 5 }, { k: 'add', module: {} }, { k: 'layout', order: 'x' }, { k: 'plug', cable: { id: 'c1' } }, { k: 'set', key: 'seed', value: 4 }, { k: 'set', key: '__proto__', value: 1 }];
  assert.deepEqual(readChanges(odd), []);
  const wild = applyChanges(openingPatch(), readChanges([{ k: 'knob', id: 'm3', knob: 'cutoff', value: 1e12 }, { k: 'set', key: 'tempo', value: -4 }, { k: 'plug', cable: { id: 'c50', from: { module: 'm3', jack: 'nope' }, to: { module: 'm6', jack: 'left' } } }]));
  assert.ok(cutoff(wild) <= 20_000 && wild.tempo === 20 && !wild.cables.some(cable => cable.id === 'c50'));
});

test('a rack cannot be grown past what one may hold', () => {
  const module = openingPatch().modules[1];
  const grown = applyChanges(openingPatch(), Array.from({ length: 400 }, (_, n) => ({ k: 'add' as const, module: { ...module, id: `x${n}` } })));
  assert.equal(grown.modules.length, 200);
});

// The room, by the rules in Discobot's server/src/live.ts. What it says is delivered when `settle` is called.
interface Peer { id: string; user: string; colour: number; since: number; hear(text: string): void; shut(): void }
function makeRoom() {
  const peers: Peer[] = [], post: Array<() => void> = [], heard: Array<Record<string, unknown>> = [];
  let count = 0;
  const say = (peer: Peer, message: object) => { const text = JSON.stringify(message); post.push(() => peer.hear(text)); };
  const shown = ({ id, user, colour, since }: Peer) => ({ id, user, colour, since });
  const leave = (peer: Peer) => { const at = peers.indexOf(peer); if (at < 0) return; peers.splice(at, 1); for (const other of peers) say(other, { t: 'leave', id: peer.id }); };
  return {
    peers, heard,
    settle: () => { for (let n = 0; post.length; n++) { assert.ok(n < 5000, 'it never settles'); post.shift()!(); } },
    join(user: string, was: string | undefined, hear: (text: string) => void, shut: () => void) {
      const old = peers.find(entry => entry.id === was && entry.user === user);
      if (old) leave(old);
      const peer: Peer = { id: `p${++count}`, user, colour: count - 1, since: count, hear, shut }, others = [...peers];
      peers.push(peer);
      say(peer, { t: 'welcome', you: shown(peer), members: others.map(shown) });
      for (const other of others) say(other, { t: 'join', member: shown(peer) });
      if (others.length) say(others[0], { t: 'send-state', to: peer.id });
      return {
        peer,
        close: () => leave(peer),
        send: (text: string) => {
          if (!peers.includes(peer)) return;
          const message = JSON.parse(text); heard.push(message);
          assert.ok(['op', 'replace', 'state', 'presence', 'transport'].includes(message.t), `the room does not pass on ${message.t}`);
          const out = { ...message, from: peer.id };
          if (message.t === 'op' || message.t === 'replace') for (const other of peers) say(other, out);
          else if (message.t === 'state') { const to = peers.find(other => other.id === message.to); if (to && to !== peer) say(to, out); }
          else for (const other of peers) if (other !== peer) say(other, out);
        },
      };
    },
    drop(user: string) { const peer = peers.find(entry => entry.user === user)!; leave(peer); peer.shut(); },
  };
}
type Room = ReturnType<typeof makeRoom>;
function person(room: Room, user: string, patch: Patch = openingPatch()) {
  const waits: Array<{ run: () => void; ms: number }> = [], saved: number[] = [], touched: string[][] = [], asked: Array<string | undefined> = [];
  let refuse = false;
  const me = {
    patch, waits, saved, touched, asked, shows: 0,
    refuse: (on: boolean) => { refuse = on; },
    // What was put off is done now: what was waiting to be sent, or another try at connecting.
    wait: () => { for (const { run } of waits.splice(0)) run(); },
    edit: (change: (patch: Patch) => Patch, run?: string) => { const before = me.patch, after = withIds(session.tag, () => change(before)); if (after !== before) { me.patch = after; session.edited(before, after, run); } },
  };
  const deps: LiveDeps = {
    open: (was, hear, shut) => { asked.push(was); if (refuse) { waits.push({ run: shut, ms: 0 }); return { send: () => {}, close: () => {} }; } return room.join(user, was, hear, shut); },
    later: (run, ms) => { const wait = { run, ms }; waits.push(wait); return () => { const at = waits.indexOf(wait); if (at >= 0) waits.splice(at, 1); }; },
    patch: () => me.patch, show: next => { me.patch = next; me.shows++; },
    touched: ids => { touched.push(ids); }, saved: revision => { saved.push(revision); }, changed: () => {},
  };
  const session = new LiveSession(deps);
  session.begin();
  return Object.assign(me, { session });
}
const both = (room: Room, people: Array<ReturnType<typeof person>>) => { for (let n = 0; n < 4; n++) { for (const one of people) one.wait(); room.settle(); } };
function pair() {
  const room = makeRoom(), ann = person(room, 'Ann');
  room.settle();
  ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 1234));
  both(room, [ann]);
  const bob = person(room, 'Bob');
  room.settle();
  return { room, ann, bob };
}

test('whoever is first has their own copy, and whoever joins gets it as it is now', () => {
  const { ann, bob } = pair();
  assert.deepEqual([ann.session.state, bob.session.state], ['live', 'live']);
  assert.equal(cutoff(bob.patch), 1234);
  assert.deepEqual([ann.session.others.map(other => other.user), bob.session.others.map(other => other.user)], [['Bob'], ['Ann']]);
});

test("an edit reaches the others, who see which module it was, and is not shown again to whoever made it", () => {
  const { room, ann, bob } = pair(), shows = ann.shows;
  ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 700));
  both(room, [ann, bob]);
  assert.equal(cutoff(bob.patch), 700);
  assert.deepEqual(bob.touched.at(-1), ['m3']);
  assert.equal(ann.shows, shows);
  assert.equal(ann.touched.length, 0);
});

test('a drag is sent as a few changes, and not one for every step of it', () => {
  const { room, ann, bob } = pair(), before = room.heard.length;
  for (let n = 1; n <= 50; n++) ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 500 + n), 'cutoff');
  both(room, [ann, bob]);
  assert.equal(room.heard.length - before, 1);
  assert.equal(cutoff(bob.patch), 550);
});

test('edits made at the same moment end the same for everyone', () => {
  const { room, ann, bob } = pair();
  ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 100)); bob.edit(patch => setKnob(patch, 'm3', 'cutoff', 200));
  ann.edit(patch => addModule(patch, 'reverb').patch); bob.edit(patch => addModule(patch, 'delay').patch);
  ann.edit(patch => removeModule(patch, 'm2')); bob.edit(patch => setKnob(patch, 'm2', 'octave', 1));
  ann.edit(patch => moveModule(patch, 'm1', 0, 4)); bob.edit(patch => duplicateModule(patch, 'm3').patch);
  both(room, [ann, bob]);
  assert.deepEqual(plain(ann.patch), plain(bob.patch));
  assert.deepEqual(['reverb', 'delay'].map(type => ann.patch.modules.filter(module => module.type === type).length), [1, 1], 'both were kept, under ids of their own');
  assert.ok(!ann.patch.modules.some(module => module.id === 'm2'));
});

test('many edits at random, by three people, end the same for everyone', () => {
  const room = makeRoom();
  let seed = 7;
  const chance = (most: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * most); };
  const people = ['Ann', 'Bob', 'Cat'].map(user => { const one = person(room, user); room.settle(); return one; });
  const kinds = ['lfo', 'delay', 'reverb', 'oscillator'];
  for (let n = 0; n < 400; n++) {
    const one = people[chance(3)], modules = one.patch.modules, pick = modules[chance(modules.length)]?.id ?? '';
    const what = chance(8);
    if (what < 3) one.edit(patch => setKnob(patch, 'm3', 'cutoff', 100 + chance(5000)), 'cutoff');
    else if (what === 3 && modules.length < 30) one.edit(patch => addModule(patch, kinds[chance(4)], chance(3)).patch);
    else if (what === 4 && modules.length > 4) one.edit(patch => removeModule(patch, pick));
    else if (what === 5) one.edit(patch => moveModule(patch, pick, chance(3), chance(5)));
    else if (what === 6) { if (chance(2)) one.session.undo(); else one.session.redo(); }
    else one.edit(patch => disconnect(patch, patch.cables[0]?.id ?? ''));
    if (chance(4) === 0) one.wait();
    if (chance(6) === 0) room.settle();
  }
  both(room, people);
  alike(people[0].patch, people[1].patch);
  alike(people[0].patch, people[2].patch);
});

test("undo takes back your own edit, and leaves the other person's", () => {
  const { room, ann, bob } = pair();
  ann.edit(patch => removeModule(patch, 'm2'));
  both(room, [ann, bob]);
  bob.edit(patch => setKnob(patch, 'm3', 'cutoff', 4000));
  both(room, [ann, bob]);
  assert.ok(ann.session.canUndo && !ann.session.canRedo);
  ann.session.undo();
  both(room, [ann, bob]);
  assert.ok(bob.patch.modules.some(module => module.id === 'm2'));
  assert.equal(cutoff(bob.patch), 4000);
  ann.session.redo();
  both(room, [ann, bob]);
  assert.ok(!bob.patch.modules.some(module => module.id === 'm2'));
  alike(ann.patch, bob.patch);
});

test('a drag is undone as one', () => {
  const { room, ann } = pair();
  for (let n = 1; n <= 9; n++) ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 500 + n), 'cutoff');
  ann.session.undo();
  both(room, [ann]);
  assert.equal(cutoff(ann.patch), 1234);
});

test('a lost connection is made again as the same person, with what was done meanwhile', () => {
  const { room, ann, bob } = pair(), was = bob.session.me!.id;
  room.drop('Bob');
  assert.equal(bob.session.state, 'lost');
  bob.edit(patch => setKnob(patch, 'm2', 'octave', 1));
  ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 3000));
  both(room, [ann, bob]);
  assert.equal(bob.asked.at(-1), was);
  assert.equal(bob.session.state, 'live');
  alike(ann.patch, bob.patch);
  assert.equal(cutoff(bob.patch), 3000);
  assert.equal(bob.patch.modules.find(module => module.id === 'm2')!.knobs.octave, 1);
});

test('one that cannot be made is tried less and less often, and stops when left', () => {
  const room = makeRoom(), ann = person(room, 'Ann');
  room.settle();
  ann.refuse(true);
  room.drop('Ann');
  const waits: number[] = [];
  for (let n = 0; n < 12; n++) { const tries = ann.waits.filter(wait => wait.ms >= 1000); if (tries.length) waits.push(tries[0].ms); ann.wait(); }
  assert.ok(waits.length >= 4 && waits.every((ms, at) => at === 0 || ms >= waits[at - 1]) && waits.at(-1)! <= 30_000, String(waits));
  ann.session.end();
  ann.wait(); ann.wait();
  assert.equal(ann.waits.length, 0);
  assert.equal(ann.session.state, 'over');
});

test('if the one who was to send the rack leaves first, your own copy is it', () => {
  const room = makeRoom(), ann = person(room, 'Ann');
  room.settle();
  const bob = person(room, 'Bob', setKnob(openingPatch(), 'm3', 'cutoff', 42));
  ann.session.end();
  room.settle();
  assert.equal(bob.session.state, 'live');
  assert.equal(cutoff(bob.patch), 42);
});

test('a rack saved by one is known to be the newest by all', () => {
  const { room, ann, bob } = pair();
  ann.session.tellSaved(9);
  room.settle();
  assert.deepEqual([bob.saved, ann.saved], [[9], []]);
});

test('what makes no sense is not shown, and breaks nothing', () => {
  const { room, ann, bob } = pair(), stranger = room.join('Eve', undefined, () => {}, () => {});
  const before = bob.patch;
  for (const odd of [{ t: 'op' }, { t: 'op', n: 1, changes: 'x' }, { t: 'replace', patch: 5 }, { t: 'state', to: bob.session.me!.id, patch: {} }, { t: 'presence', saved: 'x' }, { t: 'transport', kind: 'play' }]) stranger.send(JSON.stringify(odd));
  room.settle();
  alike(bob.patch, before);
  ann.edit(patch => setKnob(patch, 'm3', 'cutoff', 77));
  both(room, [ann, bob]);
  assert.equal(cutoff(bob.patch), 77);
});
