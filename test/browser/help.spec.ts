import { expect, test, type Page } from '@playwright/test';

const tip = (page: Page) => page.getByRole('tooltip');
const names = (page: Page) => page.locator('.mod-name').allTextContents();

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('pointing at each module says what it does', async ({ page }) => {
  for (const [type, words] of [['sequencer', 'loop of eight notes'], ['oscillator', 'raw tone'], ['filter', 'bright part'], ['envelope', 'rise, fall, hold, fade'], ['amplifier', 'up and down'], ['output', 'your speakers']]) {
    await page.locator(`.mod[data-type="${type}"] .mod-name`).hover();
    await expect(tip(page)).toContainText(words);
    await page.mouse.move(2, 900);
    await expect(tip(page)).toHaveCount(0);
  }
});

test('a knob and a jack have help of their own, which does not cover them', async ({ page }) => {
  for (const [target, words] of [[page.getByRole('slider', { name: 'Filter Cutoff' }), 'above this pitch'], [page.getByRole('button', { name: 'Filter Move, input' }), 'Moves the cutoff']] as const) {
    await target.hover();
    await expect(tip(page)).toContainText(words);
    const a = (await target.boundingBox())!, b = (await tip(page).boundingBox())!;
    expect(b.y >= a.y + a.height || b.y + b.height <= a.y || b.x >= a.x + a.width || b.x + b.width <= a.x).toBe(true);
  }
});

test('help comes with the keyboard too, and Escape puts it away', async ({ page }) => {
  await page.getByRole('slider', { name: 'Filter Cutoff' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(tip(page)).toContainText('above this pitch');
  await page.keyboard.press('Escape');
  await expect(tip(page)).toHaveCount(0);
});

test('the question mark opens everything about a module', async ({ page }) => {
  await page.getByRole('button', { name: 'About Filter' }).click();
  const about = page.getByRole('dialog', { name: 'Filter' });
  for (const words of ['bright part', 'Try turning Cutoff', 'Peak', 'The sound to filter.']) await expect(about).toContainText(words);
  await about.hover();
  await page.waitForTimeout(700);
  await expect(tip(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(about).toHaveCount(0);
});

test('a module is found by what it does and added to the rack', async ({ page }) => {
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  const search = page.getByRole('searchbox');
  await expect(search).toBeFocused();
  expect(await page.locator('.add-item').count()).toBeGreaterThan(50);
  await search.fill('echo');
  await page.locator('.add-item', { hasText: 'Delay' }).click();
  expect(await names(page)).toContain('Delay');
  await expect(page.locator('.mod[data-type="delay"]')).toBeInViewport();
  await expect(page.locator('.cable')).toHaveCount(7);
  await search.fill('zzz');
  await expect(page.getByText('No module matches')).toBeVisible();
});

test('the computer keyboard plays a Keyboard, and losing the window lets go', async ({ page }) => {
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator('.add-item', { hasText: 'Keyboard' }).first().click();
  await page.keyboard.press('Escape');
  const keys = page.locator('.keys');
  await page.keyboard.down('a');
  await expect(keys).toHaveAttribute('data-held', '1');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(keys).toHaveAttribute('data-held', '0');
  await page.keyboard.up('a');
});
