import { expect, test, type Page } from '@playwright/test';

const names = (page: Page) => page.locator('.mod-name').allTextContents();
const knob = (page: Page, module: string, name: string) => page.getByRole('slider', { name: `${module} ${name}`, exact: true });
// The brightest the Output's screen has any of its line away from the middle.
const heard = (page: Page) => page.locator('.mod[data-type="output"] canvas').evaluate((canvas: HTMLCanvasElement) => {
  const { width, height } = canvas, data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  let far = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x += 4) if (data[(y * width + x) * 4] > 150) far = Math.max(far, Math.abs(y - height / 2));
  return far;
});

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('opens with the six basic modules', async ({ page }) => {
  await expect(page.locator('.mod-name')).toHaveText(['Sequencer', 'Oscillator', 'Filter', 'Envelope', 'Amplifier', 'Output']);
});

test('the space bar plays after a button was clicked, and presses one reached by Tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator('.add-item').first().click();
  await expect(page.locator('.mod')).toHaveCount(7);
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(page.locator('.mod')).toHaveCount(7);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(page.locator('.mod')).toHaveCount(8);
});

test('Play makes sound, and Stop ends it', async ({ page }) => {
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => heard(page)).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('the space bar plays and stops, but not while typing', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Filter Cutoff value' }).click();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
});

test('a knob turns by drag, keys and typing, and Undo puts it back', async ({ page }) => {
  const cutoff = knob(page, 'Filter', 'Cutoff'), value = page.getByRole('textbox', { name: 'Filter Cutoff value' });
  await expect(value).toHaveValue('600 Hz');
  const box = (await cutoff.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 40, { steps: 8 });
  await page.mouse.up();
  await expect(value).toHaveValue(/kHz/);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(value).toHaveValue('600 Hz');
  await cutoff.press('ArrowUp');
  await expect(value).not.toHaveValue('600 Hz');
  await page.keyboard.press('Control+z');
  await expect(value).toHaveValue('600 Hz');
  await value.fill('1.5k');
  await value.press('Enter');
  await expect(value).toHaveValue('1.5 kHz');
});

test('the wheel turns a knob the pointer rests on', async ({ page }) => {
  const value = page.getByRole('textbox', { name: 'Filter Cutoff value' });
  await knob(page, 'Filter', 'Cutoff').hover();
  await expect(page.locator('[data-wheel="ready"]')).toHaveCount(1);
  await page.mouse.wheel(0, -100);
  await expect(value).not.toHaveValue('600 Hz');
});

test('a removed module comes back with Undo, cables and all', async ({ page }) => {
  await expect(page.locator('.cable')).toHaveCount(7);
  await page.getByRole('button', { name: 'Filter menu' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.locator('.mod[data-type="filter"]')).toHaveCount(0);
  await expect(page.locator('.cable')).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await names(page)).toContain('Filter');
  await expect(page.locator('.cable')).toHaveCount(7);
});

test('a module moves with Alt and the arrow keys, and by dragging its name', async ({ page }) => {
  await page.getByRole('button', { name: /^Sequencer, move/ }).press('Alt+ArrowRight');
  expect(await names(page)).toEqual(['Oscillator', 'Sequencer', 'Filter', 'Envelope', 'Amplifier', 'Output']);
  await page.getByRole('button', { name: /^Sequencer, move/ }).press('Alt+ArrowDown');
  await expect(page.locator('.row')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^Sequencer, move/ })).toBeFocused();
  const name = (await page.getByRole('button', { name: /^Sequencer, move/ }).boundingBox())!, first = (await page.locator('.mod').first().boundingBox())!;
  await page.mouse.move(name.x + 20, name.y + 10);
  await page.mouse.down();
  await page.mouse.move(first.x + 5, first.y + 60, { steps: 10 });
  await page.mouse.up();
  expect((await names(page))[0]).toBe('Sequencer');
});

test('a sequencer step is raised by key and silenced by click', async ({ page }) => {
  const step = page.getByRole('slider', { name: 'Sequencer step 1' });
  await expect(step).toHaveAttribute('aria-valuetext', 'C4');
  await step.press('ArrowUp');
  await expect(step).toHaveAttribute('aria-valuetext', 'C#4');
  await step.click();
  await expect(step).toHaveAttribute('aria-valuetext', 'C#4, off');
});
