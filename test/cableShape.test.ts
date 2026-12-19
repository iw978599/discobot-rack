import test from 'node:test';
import assert from 'node:assert/strict';
import { cablePath, canConnect, endsOf, jackEnd, jackKey, type JackEnd } from '../src/ui/cableShape.ts';

const out: JackEnd = { module: 'm1', direction: 'out', jack: 'gate' }, into: JackEnd = { module: 'm2', direction: 'in', jack: 'gate' };

test('a cable starts and ends at its jacks and hangs below both', () => {
  const numbers = cablePath({ x: 10, y: 20 }, { x: 200, y: 90 }).match(/-?[\d.]+/g)!.map(Number);
  assert.deepEqual([numbers.slice(0, 2), numbers.slice(-2)], [[10, 20], [200, 90]]);
  assert.ok(numbers[3] > 90 && numbers[5] > 90);
});

test('a cable joins one output to one input, whichever comes first', () => {
  assert.ok(canConnect(out, into) && canConnect(into, out));
  assert.ok(!canConnect(out, { ...out, jack: 'pitch' }) && !canConnect(into, { ...into, jack: 'reset' }));
  for (const ends of [endsOf(out, into), endsOf(into, out)]) assert.deepEqual(ends, { from: { module: 'm1', jack: 'gate' }, to: { module: 'm2', jack: 'gate' } });
  assert.equal(endsOf(out, out), null);
});

test('a module may be plugged into itself', () => assert.ok(canConnect(out, { ...into, module: 'm1' })));

test('a jack can be found again from its key, whatever its module is called', () => {
  for (const end of [out, into, { module: 'a:in:b', direction: 'out', jack: 'x' } as JackEnd]) assert.deepEqual(jackEnd(jackKey(end)), end);
  assert.equal(jackEnd('nonsense'), null);
});
