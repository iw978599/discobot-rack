import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, readViews, type ToWorklet } from '../src/audio/messages.ts';
import { RackEngine } from '../src/engine/RackEngine.ts';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';

function playing() {
  const receiver = { engine: new RackEngine(MODULES), visible: [] as string[] };
  // As the browser carries them: copied.
  const say = (message: ToWorklet) => handle(receiver, structuredClone(message));
  say({ type: 'patch', patch: openingPatch() });
  say({ type: 'run', run: 'playing' });
  return { receiver, say, run: (frames: number) => { const block = new Float32Array(frames); receiver.engine.process(block, block); } };
}

test('a patch crosses to the audio thread and its views come back, for what is on screen only', () => {
  const { receiver, say, run } = playing();
  say({ type: 'visible', modules: ['m1', 'm6', 'gone'] });
  run(24000);
  const sent = readViews(receiver);
  assert.ok(sent.type === 'views');
  assert.deepEqual(Object.keys(sent.views), ['m1', 'm6']);
  assert.ok(sent.views.m6.some(v => Math.abs(v) > 0.1));
  assert.equal(sent.cable, null);
});

test('a watched cable comes back with what it carries', () => {
  const { receiver, say, run } = playing();
  say({ type: 'watch', cable: 'c2' });
  run(96000);
  const sent = readViews(receiver);
  assert.ok(sent.type === 'views' && sent.cable);
  assert.equal(sent.cable.values.length, 512);
  assert.equal(sent.cable.facts[0], 1);
});

test('a message it does not know is ignored', () => {
  const { receiver, run } = playing();
  for (const message of [{ type: 'explode' }, {}, null, undefined]) handle(receiver, message as unknown as ToWorklet);
  run(128);
});
