// What a new module starts as. Kept apart from new-module.mjs, which writes it, so that it can be tested.

export const JOBS = ['make', 'shape', 'space', 'move', 'time', 'notes', 'connect', 'ours'];
const camel = type => type.replace(/-(\w)/g, (_all, letter) => letter.toUpperCase());

export function scaffold({ type, name, job }, index) {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(type ?? '')) throw new Error('The type is lower case words joined by dashes, such as tape-echo.');
  if (!name?.trim()) throw new Error('Give the name that is on its panel, such as "Tape Echo".');
  if (!JOBS.includes(job)) throw new Error(`The job is one of ${JOBS.join(', ')}.`);
  if (new RegExp(`from './${type}\\.ts'`).test(index)) throw new Error(`There is a module called ${type} already.`);
  const id = /^(switch|new|delete|default|function|class|return|import|export|case|void|with|in|if|do|for|var|let|try|this|null|true|false|enum|else|while|break|catch|throw|super|const|yield|typeof|static|package|private|public|interface|protected|implements|continue|debugger|finally|extends|instanceof)$/.test(type) ? `${type}Module` : camel(type);
  const text = value => JSON.stringify(value);

  const module = `import type { ModuleDef } from '../engine/types.ts';
import { trace } from './draw.ts';
import { Trace, amount } from './parts.ts';

export const ${id}: ModuleDef = {
  type: ${text(type)}, name: ${text(name.trim())}, job: ${text(job)}, width: 180,
  help: 'TODO: what it is and what it does, in a sentence or two, with no jargon.',
  tryThis: 'TODO: one thing to try.',
  knobs: [amount('amount', 'Amount', 'TODO: what turning it does.', 0.5)],
  inputs: [{ id: 'in', label: 'In', signal: 'sound', does: 'TODO: what a cable into it makes happen.', help: 'TODO: what to plug in here.' }],
  outputs: [{ id: 'out', label: 'Out', signal: 'sound', help: 'TODO: what comes out, and where to plug it.' }],
  create: () => {
    const seen = new Trace(128, 8);
    return {
      // Called for every sample, in volts. It must not allocate.
      process(inputs, outputs, knobs) {
        outputs[0] = inputs[0] * knobs[0];
        seen.push(outputs[0]);
      },
      view: target => seen.view(target),
    };
  },
  draw: (c, w, h, s) => trace(c, w, h, s.view),
};
`;
  const test = `import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { peak, renderModule, sine } from './helpers.ts';

// test/modules.test.ts checks what every module must do. This is for what only this one does.

test('${type}: its words are written', () => {
  assert.doesNotMatch(JSON.stringify(MODULES[${text(type)}]), /TODO/);
});

test('${type}: does its one job', () => {
  const { out } = renderModule(${text(type)}, { seconds: 1, inputs: { in: sine(220) } });
  assert.ok(peak(out) > 0);
  assert.fail('TODO: pin down what it does, in numbers');
});
`;
  // Beside the others in the list, at the end of its kind's line.
  const lines = index.split('\n'), start = lines.findIndex(line => line.startsWith('const LIST')), end = lines.findIndex((line, at) => at > start && line.startsWith(']'));
  const first = lines.findIndex(line => line.startsWith('const LIST'));
  if (start < 0 || end < 0) throw new Error('The list in src/modules/index.ts is not as it was.');
  const row = start + 1 + Math.min(JOBS.indexOf(job), end - start - 2);
  lines[row] = lines[row].replace(/,?\s*$/, `, ${id},`);
  lines.splice(first, 0, `import { ${id} } from './${type}.ts';`, '');
  // The blank line before the list is not doubled.
  if (lines[first - 1] === '') lines.splice(first - 1, 1);
  return { id, files: { [`src/modules/${type}.ts`]: module, [`test/${type}.module.test.ts`]: test, 'src/modules/index.ts': lines.join('\n') } };
}
