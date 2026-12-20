import { expect, test, type Page } from '@playwright/test';

// The modules whose sound code is compiled, and fetched when one is first used.

// Requests a page's service worker makes cannot be stopped from here.
test.use({ serviceWorkers: 'block' });
async function emptyRack(page: Page) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Empty rack', exact: true }).click();
}
async function add(page: Page, type: string) {
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator(`.add-item[data-type="${type}"]`).click();
  await page.locator('.add-head').getByRole('button', { name: 'Close' }).click();
  return page.locator(`.mod[data-type="${type}"]`);
}
const brightest = (page: Page, type: string) => page.locator(`.mod[data-type="${type}"] .lamp`).evaluateAll(lamps => Math.max(...lamps.map(lamp => Number((lamp as HTMLElement).style.getPropertyValue('--lit')) || 0)));

test('a module is fetched when it is first added, and sounds in the audio thread', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', request => { if (request.url().endsWith('.wasm')) asked.push(request.url()); });
  await page.goto('./');
  await emptyRack(page);
  expect(asked).toEqual([]);
  await add(page, 'many-voices');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => brightest(page, 'many-voices')).toBeGreaterThan(0.2);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain('voices');
  // One added while it plays is fetched and sounds too.
  await add(page, 'tidal-shapes');
  await expect.poll(() => brightest(page, 'tidal-shapes')).toBeGreaterThan(0.2);
  expect(asked).toHaveLength(2);
});

test('one that cannot be fetched is silent and says so, and is tried again', async ({ page }) => {
  await page.route('**/*.wasm', route => route.abort());
  await page.goto('./');
  await emptyRack(page);
  await add(page, 'many-voices');
  await expect(page.getByRole('status')).toContainText('could not be loaded');
  await page.unroute('**/*.wasm');
  await page.getByRole('textbox', { name: 'Many Voices Decay value' }).fill('60');
  await page.getByRole('textbox', { name: 'Many Voices Decay value' }).press('Enter');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => brightest(page, 'many-voices')).toBeGreaterThan(0.2);
});
