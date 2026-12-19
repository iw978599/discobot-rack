import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const cutoff = (page: Page) => page.getByRole('textbox', { name: 'Filter Cutoff value' });
async function setCutoff(page: Page, text: string) { await cutoff(page).fill(text); await cutoff(page).press('Enter'); }
async function pick(page: Page, item: string) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('the rack is there again after a reload', async ({ page }) => {
  await setCutoff(page, '1234');
  await page.reload();
  await expect(cutoff(page)).toHaveValue('1.23 kHz');
});

test('a patch is saved under a name and opened again, and opening can be undone', async ({ page }) => {
  await setCutoff(page, '2000');
  await pick(page, 'Save as');
  await page.getByRole('textbox', { name: 'Name' }).fill('Bright');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await pick(page, 'New rack');
  await expect(cutoff(page)).toHaveValue('600 Hz');
  await pick(page, 'Open');
  await page.getByRole('button', { name: 'Bright', exact: true }).click();
  await expect(cutoff(page)).toHaveValue('2 kHz');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cutoff(page)).toHaveValue('600 Hz');
});

test('Save asks for a name before it would replace another rack', async ({ page }) => {
  await pick(page, 'Save');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved My rack.');
  await setCutoff(page, '900');
  await pick(page, 'Save');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await pick(page, 'New rack');
  await pick(page, 'Save');
  await expect(page.getByRole('dialog')).toContainText('This replaces the patch already saved as My rack.');
});

test('a rack goes out to a file and comes back the same', async ({ page }) => {
  await setCutoff(page, '3000');
  const download = page.waitForEvent('download');
  await pick(page, 'Export file');
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, 'utf8')).modules).toHaveLength(6);
  await pick(page, 'Empty rack');
  await expect(page.locator('.mod')).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({ name: 'a.rack.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await expect(cutoff(page)).toHaveValue('3 kHz');
  await expect(page.locator('.cable')).toHaveCount(7);
});

test('a file that is not a rack is refused with the reason, and nothing changes', async ({ page }) => {
  await setCutoff(page, '700');
  await page.locator('input[type="file"]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('status')).toContainText('This is not a rack patch.');
  await expect(cutoff(page)).toHaveValue('700 Hz');
});

test('a browser that will not save says so, and the rack still works', async ({ page }) => {
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await setCutoff(page, '800');
  await expect(page.getByRole('status')).toContainText('This browser is not saving your rack. Use Export file to keep it.');
  await expect(cutoff(page)).toHaveValue('800 Hz');
});
