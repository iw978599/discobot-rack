import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.beforeEach(async ({ page }) => { await page.goto('./'); });
async function pick(page: Page, item: string) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}
async function makeVoice(page: Page, name = 'Night choir') {
  await pick(page, 'Make a module');
  for (const type of ['Oscillator', 'Filter', 'Envelope', 'Amplifier']) await page.getByRole('button', { name: `Pick ${type}`, exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
}
const own = (page: Page) => page.locator('.rack .mod[data-type="made"]');
async function menu(page: Page, item: string) {
  await own(page).getByRole('button', { name: 'Night choir menu' }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

test('modules are made into one, which is cabled and played like any other', async ({ page }) => {
  await makeVoice(page);
  const dialog = page.getByRole('dialog', { name: 'Make a module' }), knobs = dialog.locator('.make-panel .knob');
  const before = await knobs.count();
  await dialog.getByRole('group', { name: 'Filter' }).getByRole('checkbox', { name: 'Cutoff' }).setChecked(false);
  await expect(knobs).toHaveCount(before - 1);
  await dialog.getByRole('group', { name: 'Filter' }).getByRole('checkbox', { name: 'Cutoff' }).setChecked(true);
  await dialog.getByRole('button', { name: 'Make it' }).click();
  await expect(page.locator('.rack .mod')).toHaveCount(3);
  await expect(page.locator('.cable')).toHaveCount(3);
  await expect(own(page)).toContainText('Night choir');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => own(page).locator('.lamp').evaluateAll(lamps => Math.max(...lamps.map(lamp => Number((lamp as HTMLElement).style.getPropertyValue('--lit')) || 0)))).toBeGreaterThan(0.1);
  const cutoff = page.getByRole('textbox', { name: 'Night choir Cutoff value' });
  await cutoff.fill('900');
  await cutoff.press('Enter');
  await page.reload();
  await expect(cutoff).toHaveValue('900 Hz');
  await menu(page, 'Unpack');
  await expect(page.locator('.rack .mod')).toHaveCount(6);
  await expect(page.locator('.cable')).toHaveCount(7);
  await expect(page.getByRole('textbox', { name: 'Filter Cutoff value' })).toHaveValue('900 Hz');
});

test('one is opened up, added to and made again', async ({ page }) => {
  await makeVoice(page);
  await page.getByRole('button', { name: 'Make it' }).click();
  await menu(page, 'Open it up');
  const bar = page.getByRole('region', { name: 'Make a module' });
  await expect(bar).toContainText('Night choir is open');
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator('.add-item[data-type="drive"]').click();
  await page.locator('.add-head').getByRole('button', { name: 'Close' }).click();
  await bar.getByRole('button', { name: 'Make it again' }).click();
  await expect(bar).toContainText('5 modules picked');
  await bar.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Night choir');
  await page.getByRole('button', { name: 'Make it', exact: true }).click();
  await expect(page.locator('.rack .mod')).toHaveCount(3);
});

test('one that is kept is in the library, and goes to a file and back', async ({ page }) => {
  await makeVoice(page);
  await page.getByRole('button', { name: 'Make it' }).click();
  await menu(page, 'Keep in Yours');
  const download = page.waitForEvent('download');
  await menu(page, 'Save as file');
  const file = await (await download).path();
  await pick(page, 'Empty rack');
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator('.add-item[data-type="made"]').click();
  await expect(own(page)).toHaveCount(1);
  await page.locator('input[type="file"]').setInputFiles({ name: 'a.module.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await expect(own(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Night choir from Yours' }).click();
  await expect(page.locator('.add-item[data-type="made"]')).toHaveCount(0);
  await expect(own(page)).toHaveCount(2);
});

test('a box dragged around modules picks them, and Escape gives up', async ({ page }) => {
  await pick(page, 'Make a module');
  await expect(page.getByRole('button', { name: 'Pick Output', exact: true })).toBeDisabled();
  const from = (await page.locator('.mod[data-type="oscillator"]').boundingBox())!, to = (await page.locator('.mod[data-type="filter"]').boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 60);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('region', { name: 'Make a module' })).toContainText('2 modules picked: Oscillator, Filter.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Make a module' })).toHaveCount(0);
  await expect(page.locator('.mod')).toHaveCount(6);
});
