import test from 'node:test';
import assert from 'node:assert/strict';
import { Collector } from '../src/audio/collect.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { GuestLink, type LinkRack, type LinkSound } from '../src/guest/GuestLink.ts';
import { MODULES } from '../src/modules/index.ts';
import { playLane, wantedSources } from '../src/patch/lanes.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { addModule, connect, setKnob } from '../src/patch/ops.ts';
import type { Patch } from '../src/patch/types.ts';
import { RATE, edges, frequencyOf, peak, rms } from './helpers.ts';

const empty = (): Patch => ({ ...openingPatch(), modules: [], cables: [], volume: 1 });
// Runs an engine and keeps what it gives: the speakers, and what goes back to each lane.
function render(engine: RackEngine, seconds: number) {
  const frames = Math.round(seconds * RATE / 128) * 128, left = new Float32Array(frames), right = new Float32Array(frames), lanes: Record<string, Float32Array> = {};
  for (let at = 0; at < frames; at += 128) {
    engine.process(left.subarray(at, at + 128), right.subarray(at, at + 128));
    for (const lane of engine.returns) (lanes[lane.source] ??= new Float32Array(frames)).set(lane.left.subarray(0, 128), at);
  }
  return { left, right, lanes };
}
// A patch whose speakers carry one jack's volts, a fifth of them.
function listenTo(type: string, jack: string, knobs: Record<string, number> = {}) {
  let { patch, id } = addModule(empty(), type);
  for (const [knob, value] of Object.entries(knobs)) patch = setKnob(patch, id, knob, value);
  const out = addModule(patch, 'output');
  patch = setKnob(connect(out.patch, { module: id, jack }, { module: out.id, jack: 'left' }), out.id, 'volume', 1);
  const engine = new RackEngine(MODULES);
  engine.setPatch(patch);
  return engine;
}
const volts = (a: Float32Array) => a.map(v => v * 5);

test('synced, the first beat falls on its own sample', () => {
  const engine = listenTo('clock', 'out');
  engine.setSync({ bpm: 120, frame: 9600, beat: 0 });
  engine.setRun('playing');
  const at = edges(volts(render(engine, 2).left));
  assert.deepEqual(at.map(t => Math.round(t * 1000)), [200, 700, 1200, 1700]);
});

test('joining part way through picks up the beat', () => {
  const engine = listenTo('clock', 'out');
  engine.setSync({ bpm: 120, frame: -12000, beat: 4 });
  engine.setRun('playing');
  assert.deepEqual(edges(volts(render(engine, 1).left)).map(t => Math.round(t * 1000)), [250, 750]);
});

test('a new tempo waits for its beat, and the count goes on', () => {
  const engine = listenTo('clock', 'out');
  engine.setSync({ bpm: 120, frame: 0, beat: 0 });
  engine.setRun('playing');
  const first = render(engine, 0.6).left;
  engine.setSync({ bpm: 60, frame: 48000, beat: 2 });
  const all = Float32Array.from([...first, ...render(engine, 2.6).left]);
  assert.deepEqual(edges(volts(all)).map(t => Math.round(t * 100)), [0, 50, 100, 200, 300]);
});

test('clocks that drift apart never play a step twice', () => {
  const engine = listenTo('clock', 'out', { speed: 4 });
  engine.setSync({ bpm: 120, frame: 0, beat: 0 });
  engine.setRun('playing');
  const parts: number[] = [];
  // Each second the two clocks are found to be 2 ms apart, one way and then the other.
  for (let n = 0; n < 6; n++) { parts.push(...render(engine, 1).left); engine.setSync({ bpm: 120, frame: n % 2 ? 0 : 96, beat: 0 }); }
  const times = edges(volts(Float32Array.from(parts)));
  assert.equal(times.length, 48);
  for (let n = 1; n < times.length; n++) assert.ok(Math.abs(times[n] - times[n - 1] - 0.125) < 0.004, `${times[n] - times[n - 1]}`);
});

const on = (frame: number, id: number, note: number, velocity = 1) => ({ kind: 'on' as const, source: 'synth:1', frame, id, volts: (note - 60) / 12, velocity });
const off = (frame: number, id: number) => ({ kind: 'off' as const, source: 'synth:1', frame, id });

test("a lane's notes play on their own samples, and only for their own lane", () => {
  for (const [lane, count] of [[0, 2], [1, 0]]) {
    const engine = listenTo('discobot-lane', 'gate', { lane });
    engine.setRun('live');
    for (const event of [on(4800, 1, 60), off(9600, 1), on(24000, 2, 72), off(28800, 2)]) engine.event(event);
    const gate = volts(render(engine, 1).left);
    assert.deepEqual(edges(gate).map(t => Math.round(t * 1000)), [100, 500].slice(0, count));
    if (count) assert.ok(peak(gate.slice(9700, 23900)) < 0.01);
  }
});

test('a chord plays its highest note, a step straight after a step starts afresh, and letting go returns to what is held', () => {
  const engine = listenTo('discobot-lane', 'pitch');
  engine.setRun('live');
  for (const event of [on(4800, 1, 72), on(4800, 2, 60), on(4800, 3, 67), off(24000, 1), off(24000, 3)]) engine.event(event);
  const pitch = volts(render(engine, 0.8).left);
  assert.ok(Math.abs(pitch[12000] - 1) < 0.01 && Math.abs(pitch[30000]) < 0.01);
  const gates = listenTo('discobot-lane', 'gate');
  gates.setRun('live');
  for (const event of [on(4800, 1, 60), off(9600, 1), on(9600, 2, 62), off(14400, 2)]) gates.event(event);
  assert.equal(edges(volts(render(gates, 0.5).left)).length, 2);
});

test('a stop lets go and drops what has not begun, for one lane or for all', () => {
  for (const [source, count] of [['synth:1', 1], [null, 1], ['synth:2', 2]] as const) {
    const engine = listenTo('discobot-lane', 'gate');
    engine.setRun('live');
    for (const event of [on(4800, 1, 60), off(40000, 1), on(24000, 2, 62), off(28800, 2)]) engine.event(event);
    engine.stopNotes(source, 14400);
    const gate = volts(render(engine, 1).left);
    assert.equal(edges(gate).length, count);
    if (count === 1) assert.ok(peak(gate.slice(14500)) < 0.01);
  }
});

test('drum hits come out of their own jacks', () => {
  const engine = listenTo('discobot-drums', 'snare');
  engine.setRun('live');
  for (const [frame, drum] of [[4800, 'kick'], [9600, 'snare'], [14400, 'snare'], [19200, 'perc1']] as const) engine.event({ kind: 'drum', source: 'drums', frame, id: frame, drum, velocity: 0.5 });
  assert.deepEqual(edges(volts(render(engine, 0.5).left)).map(t => Math.round(t * 1000)), [200, 300]);
});

const playing = () => playLane(openingPatch(), 1);

test('"Play With" cables the lane in place of the sequencer, and the sound back to it', () => {
  const patch = playing(), lane = patch.modules.find(module => module.type === 'discobot-lane')!;
  const ends = patch.cables.map(cable => `${cable.from.module}.${cable.from.jack}>${cable.to.module}.${cable.to.jack}`);
  for (const end of [`${lane.id}.pitch>m2.pitch`, `${lane.id}.gate>m4.gate`, `m5.out>${lane.id}.left`]) assert.ok(ends.includes(end), end);
  assert.equal(patch.cables.length, 7);
  assert.ok(!ends.some(end => end.startsWith('m1.') || end.includes('>m6.')));
  assert.deepEqual(wantedSources(patch), [{ id: 'synth:1', mode: 'play' }]);
  // Asked again it is as it was; another lane is added and left for the player to cable.
  assert.equal(playLane(patch, 1), patch);
  const two = playLane(patch, 3);
  assert.equal(two.cables.length, 7);
  assert.deepEqual(wantedSources(two), [{ id: 'synth:1', mode: 'play' }, { id: 'synth:3', mode: 'play' }]);
  const listening = setKnob(patch, lane.id, 'mode', 1);
  assert.deepEqual(wantedSources(listening), [{ id: 'synth:1', mode: 'listen' }]);
  assert.deepEqual(wantedSources(playLane(listening, 1)), [{ id: 'synth:1', mode: 'play' }]);
  assert.deepEqual(wantedSources(addModule(empty(), 'discobot-drums').patch), [{ id: 'drums', mode: 'listen' }]);
});

test('a lane that is played gets its sound back, and the speakers do not', () => {
  const engine = new RackEngine(MODULES);
  engine.setPatch(playing());
  engine.setHeld({ 'synth:1': 'play' });
  engine.setRun('live');
  for (const event of [on(4800, 1, 69), off(40000, 1)]) engine.event(event);
  const { left, lanes } = render(engine, 1);
  assert.equal(peak(left), 0);
  assert.ok(rms(lanes['synth:1']) > 0.02 && peak(lanes['synth:1']) <= 1);
  assert.ok(Math.abs(frequencyOf(lanes['synth:1'].slice(15000, 38000)) - 440) < 2);
});

test('a lane that is not given to the rack is heard with the rest', () => {
  const engine = new RackEngine(MODULES);
  engine.setPatch(playing());
  engine.setRun('live');
  for (const event of [on(4800, 1, 69), off(40000, 1)]) engine.event(event);
  const { left, lanes } = render(engine, 1);
  assert.ok(rms(left) > 0.02);
  assert.deepEqual(lanes, {});
});

test('sound is gathered into blocks with the frame each starts on, and a change of lanes starts a new one', () => {
  const collector = new Collector(1024), a = new Float32Array(128).fill(0.5), lane = { source: 'synth:1', left: a, right: a };
  const blocks = [];
  for (let n = 0; n < 12; n++) { const block = collector.push(n * 128, a, a, n < 10 ? [] : [lane]); if (block) blocks.push(block); }
  assert.deepEqual(blocks.map(block => [block.frame, block.sounds.map(sound => [sound.source, sound.left.length])]), [[0, [[null, 1024]]], [1024, [[null, 256]]]]);
  for (let n = 12; n < 18; n++) { const block = collector.push(n * 128, a, a, [lane]); if (block) blocks.push(block); }
  assert.deepEqual([blocks[2].frame, blocks[2].sounds.map(sound => sound.source)], [1280, [null, 'synth:1']]);
});

// ---- the protocol, with a stand-in for Discobot

function linked() {
  let patch = openingPatch();
  const sent: Array<Record<string, any>> = [], calls: Array<[string, ...unknown[]]> = [];
  const note = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); };
  const rack: LinkRack = { patch: () => patch, load: next => { patch = next; calls.push(['load']); link.patchChanged(); }, edit: change => { patch = change(patch); link.patchChanged(); }, say: note('say') };
  const sound: LinkSound = { setLatency: note('latency'), follow: note('follow'), stream: note('stream'), setHeld: note('held'), notes: note('notes'), stopNotes: note('stop') };
  const link = new GuestLink(message => { sent.push(message); }, rack, sound);
  const say = (message: object) => link.receive({ discobotGuest: 1, ...message });
  return { link, sent, calls, say, rack, last: (type: string) => sent.filter(message => message.type === type).at(-1), called: (name: string) => calls.filter(call => call[0] === name) };
}

test('it says it is ready, and what it can do', () => {
  const { link, sent } = linked();
  link.begin();
  assert.deepEqual(sent, [{ discobotGuest: 1, type: 'ready', name: 'Discobot Rack', features: ['transport', 'state', 'audio', 'notes'] }]);
  assert.equal(link.linked, false);
});

test('it follows the transport, the latency and the sound being asked for', () => {
  const { link, say, called } = linked();
  say({ type: 'hello', host: 'discobot', latencyMs: 120 });
  assert.equal(link.linked, true);
  say({ type: 'audio', on: true });
  say({ type: 'transport', playing: true, bpm: 93, anchorWall: 5000, anchorBeat: 0 });
  assert.equal(link.bpm, 93);
  say({ type: 'transport', playing: false });
  assert.deepEqual(called('latency'), [['latency', 120]]);
  assert.deepEqual(called('stream'), [['stream', true]]);
  assert.deepEqual(called('follow'), [['follow', { bpm: 93, anchorWall: 5000, anchorBeat: 0 }], ['follow', null]]);
});

test('its settings are the patch: handed over, taken back, and refused when they make no sense', () => {
  const { say, rack, last, called } = linked();
  say({ type: 'hello', latencyMs: 120 });
  say({ type: 'getState', id: 'ask:1' });
  assert.deepEqual(last('state'), { discobotGuest: 1, type: 'state', id: 'ask:1', state: openingPatch() });
  say({ type: 'setState', state: JSON.parse(JSON.stringify(openingPatch())) });
  assert.equal(called('load').length, 0, 'the same patch changes nothing');
  say({ type: 'setState', state: setKnob(openingPatch(), 'm3', 'cutoff', 999) });
  assert.equal(rack.patch().modules[2].knobs.cutoff, 999);
  for (const state of [null, 'x', { version: 9, modules: [], cables: [] }]) say({ type: 'setState', state });
  assert.equal(called('load').length, 1);
});

test('a patch too large for Discobot is not sent, and the player is told once', () => {
  const { say, rack, last, called } = linked();
  say({ type: 'hello', latencyMs: 120 });
  rack.edit(patch => ({ ...patch, modules: [...patch.modules, { id: 'big', type: 'mystery', row: 0, knobs: {}, data: 'x'.repeat(100_000) }] }));
  say({ type: 'getState', id: 'a' }); say({ type: 'getState', id: 'b' });
  assert.equal(last('state'), undefined);
  assert.equal(called('say').length, 1);
});

test('an edit is told of once the hand has stopped, and settings that came from Discobot are not', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { say, sent, rack } = linked(), told = () => sent.filter(message => message.type === 'stateChanged').length;
  rack.edit(patch => setKnob(patch, 'm3', 'cutoff', 100));
  t.mock.timers.tick(2000);
  assert.equal(told(), 0, 'nothing is said before Discobot has spoken');
  say({ type: 'hello', latencyMs: 120 });
  for (let n = 0; n < 10; n++) { rack.edit(patch => setKnob(patch, 'm3', 'cutoff', 200 + n)); t.mock.timers.tick(100); }
  assert.equal(told(), 0);
  t.mock.timers.tick(2000);
  assert.equal(told(), 1);
  say({ type: 'setState', state: openingPatch() });
  t.mock.timers.tick(2000);
  assert.equal(told(), 1);
});

const SOURCES = [{ id: 'synth:1', name: 'Synth 1 · Generic', kind: 'synth' }, { id: 'drums', name: 'Drums', kind: 'drums' }];

test('it asks for the lanes its patch has modules for, and takes what it is given', () => {
  const { link, say, sent, last, called, rack } = linked(), asks = () => sent.filter(message => message.type === 'selectNotes').length;
  say({ type: 'hello', latencyMs: 120 });
  say({ type: 'sources', sources: SOURCES });
  assert.equal(asks(), 0, 'it wants nothing');
  say({ type: 'offerNotes', source: 'synth:1' });
  assert.deepEqual(last('selectNotes')!.sources, [{ id: 'synth:1', mode: 'play' }]);
  say({ type: 'notesSelected', sources: [{ id: 'synth:1', mode: 'play' }] });
  assert.deepEqual(called('held').at(-1), ['held', { 'synth:1': 'play' }, []]);
  // Taken back in Discobot, it is not asked for again until something changes.
  say({ type: 'notesSelected', sources: [] });
  rack.edit(patch => setKnob(patch, 'm3', 'cutoff', 1000));
  assert.equal(asks(), 1);
  assert.deepEqual(link.refused(), ['synth:1']);
  say({ type: 'sources', sources: [...SOURCES] });
  assert.equal(asks(), 2);
});

test('settings for another scene bring their own lanes', () => {
  const { say, last, rack } = linked(), withLane = playLane(openingPatch(), 2);
  say({ type: 'hello', latencyMs: 120 });
  say({ type: 'setState', state: withLane });
  assert.deepEqual(last('selectNotes')!.sources, [{ id: 'synth:2', mode: 'play' }]);
  say({ type: 'setState', state: openingPatch() });
  assert.deepEqual(last('selectNotes')!.sources, []);
  assert.equal(rack.patch().modules.length, 6);
});

test('notes are passed on as they are, and nonsense is dropped', () => {
  const { say, called } = linked();
  say({ type: 'hello', latencyMs: 120 });
  say({ type: 'notes', source: 'synth:1', events: [
    { kind: 'note', id: 1, note: 60, velocity: 0.8, wall: 100, durationMs: 50 }, { kind: 'on', id: 2, note: 61, velocity: 1, wall: 100 }, { kind: 'off', id: 2, wall: 200 },
    null, { kind: 'note' }, { kind: 'on', id: 3, note: NaN, velocity: 1, wall: 1 }, { kind: 'on', id: 4, note: 900, velocity: 1, wall: 1 }, { kind: 'boom', id: 5, wall: 1 },
  ] });
  say({ type: 'notes', source: 'drums', events: [{ kind: 'drum', id: 6, drum: 'kick', velocity: 1, wall: 5 }] });
  assert.deepEqual(called('notes').map(call => (call[2] as Array<{ id: number }>).map(event => event.id)), [[1, 2, 2], [6]]);
  say({ type: 'notesStop', source: null, wall: 900 }); say({ type: 'notesStop', source: 'synth:1', wall: NaN });
  assert.deepEqual(called('stop'), [['stop', null, 900]]);
});

test('messages that are not for it are ignored', () => {
  const { link, calls, sent } = linked();
  for (const message of [null, 7, 'x', [], {}, { type: 'hello' }, { discobotGuest: 2, type: 'hello' }, { discobotGuest: 1, type: 'dance' }, { discobotGuest: 1, type: 'transport', playing: true, bpm: 'fast' }, { discobotGuest: 1, type: 'sources', sources: 'x' }]) link.receive(message);
  assert.equal(link.linked, false);
  assert.deepEqual([calls, sent], [[], []]);
});
