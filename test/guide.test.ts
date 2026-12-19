import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { clearCables, removeModule } from '../src/patch/ops.ts';
import { HELP, TOUR, tourSteps } from '../src/ui/guide.ts';

const titles = (steps: Array<{ title: string }>) => steps.map(step => step.title);

test('on the opening rack the tour has every step, following the sound from note to speaker', () => {
  const steps = tourSteps(openingPatch());
  assert.deepEqual(steps, TOUR);
  const order = steps.flatMap(step => (step.module ? [step.module] : []));
  assert.deepEqual(order, ['sequencer', 'oscillator', 'filter', 'envelope', 'amplifier', 'output']);
});

test('the tour leaves out what is not in the rack, and still makes sense when it is empty', () => {
  assert.ok(!titles(tourSteps(removeModule(openingPatch(), 'm3'))).includes('Filter'));
  assert.ok(!titles(tourSteps(clearCables(openingPatch()))).includes('Cables'));
  const empty = tourSteps({ ...openingPatch(), modules: [], cables: [] });
  assert.ok(empty.length >= 3 && empty.every(step => !step.module));
});

test('the tour speaks only of modules and knobs there are', () => {
  for (const step of TOUR) {
    assert.ok(step.title && step.text.length > 20);
    if (!step.module) continue;
    const def = MODULES[step.module];
    assert.equal(step.title, def.name);
    if (step.knob) assert.ok(def.knobs.some(knob => knob.id === step.knob) && step.text.includes(def.knobs.find(knob => knob.id === step.knob)!.label));
  }
});

test('Help says how to unplug one cable, and covers each thing a newcomer needs', () => {
  const all = HELP.map(part => `${part.title} ${part.lines.map(line => line.join(' ')).join(' ')}`).join(' ');
  for (const words of ['Unplug one', 'Undo', 'Space', 'A to K', 'Export file', 'Pitch', 'Gate', 'middle']) assert.ok(all.includes(words), words);
});
