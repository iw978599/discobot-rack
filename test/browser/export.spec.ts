import { expect, test, type Download, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.beforeEach(async ({ page }) => { await page.goto('./'); });
async function open(page: Page) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Export audio' }).click();
  return page.getByRole('dialog', { name: 'Export audio' });
}
async function wavOf(download: Download) {
  const file = readFileSync(await download.path());
  let peak = 0;
  for (let at = 44; at + 1 < file.length; at += 2) peak = Math.max(peak, Math.abs(file.readInt16LE(at)));
  return { word: file.toString('latin1', 0, 4), rate: file.readUInt32LE(24), seconds: file.readUInt32LE(40) / 4 / file.readUInt32LE(24), peak: peak / 32767 };
}

test('some bars are exported as a WAV of the right length, with sound in it', async ({ page }) => {
  const dialog = await open(page), download = page.waitForEvent('download');
  await dialog.getByRole('radio', { name: '2', exact: true }).check();
  await dialog.getByRole('checkbox', { name: 'Let the end ring out' }).uncheck();
  await dialog.getByRole('button', { name: 'Export WAV' }).click();
  const file = await download, wav = await wavOf(file);
  expect(file.suggestedFilename()).toBe('My rack.wav');
  expect([wav.word, wav.rate]).toEqual(['RIFF', 48000]);
  expect(wav.seconds).toBeCloseTo(2 * 4 * 60 / 110, 2);
  expect(wav.peak).toBeGreaterThan(0.05);
  await expect(dialog.getByRole('status')).toContainText('My rack.wav is in your downloads.');
});

test('a rack with nothing in it says it came out silent', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear cables' }).click();
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Export WAV' }).click();
  await expect(dialog.getByRole('status')).toContainText('That came out silent');
});

test('what is heard is recorded, and stopping downloads it', async ({ page }) => {
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  const light = page.getByRole('button', { name: 'Stop recording' });
  await expect(light).toHaveText('0:02');
  const download = page.waitForEvent('download');
  await light.click();
  const wav = await wavOf(await download);
  expect(wav.seconds).toBeGreaterThan(1.5);
  expect(wav.peak).toBeGreaterThan(0.05);
  await expect(light).toHaveCount(0);
});
