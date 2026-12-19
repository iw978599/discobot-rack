import { expect, test, type Page } from '@playwright/test';

const jack = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cables = (page: Page) => page.locator('.cable');
async function middle(page: Page, name: string) {
  const box = (await jack(page, name).locator('i').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function drag(page: Page, from: string, to: { x: number; y: number }) {
  const start = await middle(page, from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => { await page.goto('./'); await expect(cables(page)).toHaveCount(7); });

test('a cable is plugged in by dragging, from either end', async ({ page }) => {
  await drag(page, 'Envelope Out, output', await middle(page, 'Oscillator Shape, input'));
  await expect(cables(page)).toHaveCount(8);
  await drag(page, 'Output Right, input', await middle(page, 'Filter Out, output'));
  await expect(cables(page)).toHaveCount(9);
});

test('a cable is plugged in by two clicks, and Escape puts it down', async ({ page }) => {
  await jack(page, 'Envelope Out, output').click();
  await expect(page.locator('.cable-loose')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.cable-loose')).toHaveCount(0);
  await jack(page, 'Envelope Out, output').click();
  await jack(page, 'Oscillator Shape, input').click();
  await expect(cables(page)).toHaveCount(8);
});

test('a cable is plugged in and out from the keyboard', async ({ page }) => {
  await jack(page, 'Envelope Out, output').press('Enter');
  await jack(page, 'Oscillator Shape, input').press('Enter');
  await expect(cables(page)).toHaveCount(8);
  await jack(page, 'Oscillator Shape, input').press('Delete');
  await expect(cables(page)).toHaveCount(7);
});

test('an input takes one cable, and the new one replaces the old', async ({ page }) => {
  await drag(page, 'Sequencer Gate, output', await middle(page, 'Amplifier Move, input'));
  await expect(cables(page)).toHaveCount(7);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cables(page)).toHaveCount(7);
});

test('a cable is lifted out of an input: dropped on nothing it is gone, on another input it moves, in one step', async ({ page }) => {
  await drag(page, 'Amplifier Move, input', { x: 20, y: 800 });
  await expect(cables(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cables(page)).toHaveCount(7);
  await drag(page, 'Amplifier Move, input', await middle(page, 'Oscillator Shape, input'));
  await expect(cables(page)).toHaveCount(7);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});

test('Clear cables can be undone', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear cables' }).click();
  await expect(cables(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cables(page)).toHaveCount(7);
});

test('one cable is unplugged by clicking it, and Escape leaves it in', async ({ page }) => {
  const a = await middle(page, 'Sequencer Gate, output'), b = await middle(page, 'Envelope Gate, input');
  const click = () => page.mouse.click((a.x + b.x) / 2, a.y + (38 + (b.x - a.x) * 0.085) * 0.75);
  await click();
  await expect(page.getByRole('dialog', { name: 'Cable' })).toContainText('Sequencer Gate to Envelope Gate');
  await page.keyboard.press('Escape');
  await expect(cables(page)).toHaveCount(7);
  await click();
  await page.getByRole('button', { name: 'Unplug', exact: true }).click();
  await expect(cables(page)).toHaveCount(6);
  await expect(page.locator('.cable-tip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cables(page)).toHaveCount(7);
});

test('a double click unplugs a cable, and one Undo puts it back', async ({ page }) => {
  const a = await middle(page, 'Sequencer Gate, output'), b = await middle(page, 'Envelope Gate, input');
  await page.mouse.dblclick((a.x + b.x) / 2, a.y + (38 + (b.x - a.x) * 0.085) * 0.75);
  await expect(cables(page)).toHaveCount(6);
  await expect(page.locator('.cable-tip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cables(page)).toHaveCount(7);
});

test('pointing at a cable says what it carries', async ({ page }) => {
  const a = await middle(page, 'Sequencer Gate, output'), b = await middle(page, 'Envelope Gate, input');
  // The lowest point of a cubic is three quarters of the way to its control points.
  const point = { x: (a.x + b.x) / 2, y: a.y + (38 + (b.x - a.x) * 0.085) * 0.75 };
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.cable-tip')).toContainText('Sequencer Gate to Envelope Gate');
  await expect(page.locator('.cable-tip')).toContainText('rise and fall with each note');
  await expect(page.locator('.cable-tip')).toContainText('Press Play');
  await page.keyboard.press('Space');
  await expect(page.locator('.cable-tip')).toContainText(/A gate, opening about \d times a second/);
});
