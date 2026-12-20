import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('./'); });
async function pick(page: Page, item: string) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}
// How far the worst cable end is from the nearest jack.
const astray = (page: Page) => page.evaluate(() => {
  const middle = (element: Element) => { const box = element.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; };
  const jacks = [...document.querySelectorAll('.rack [data-jack] i')].map(middle);
  return Math.max(...[...document.querySelectorAll('.cable circle')].map(middle).map(([x, y]) => Math.min(...jacks.map(jack => Math.hypot(jack[0] - x, jack[1] - y)))));
});
const order = (page: Page) => page.locator('.rack .mod').evaluateAll(list => list.map(element => (element as HTMLElement).dataset.type));

test('a rack in a muddle is put in order, and Undo brings the muddle back', async ({ page }) => {
  const output = page.getByRole('button', { name: 'Output, move with Alt and the arrow keys' });
  await output.focus();
  for (let n = 0; n < 5; n++) await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(async () => (await order(page))[0]).toBe('output');
  const muddle = await order(page);
  await pick(page, 'Tidy up');
  await expect(page.getByRole('status').first()).toContainText('Tidied');
  const tidied = await order(page);
  expect(tidied.at(-1)).toBe('output');
  expect(tidied.indexOf('oscillator')).toBeLessThan(tidied.indexOf('filter'));
  await expect(page.locator('.cable')).toHaveCount(7);
  await expect.poll(() => astray(page)).toBeLessThan(2);
  await pick(page, 'Tidy up');
  await expect(page.getByRole('status').first()).toContainText('tidy already');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await order(page)).toEqual(muddle);
});

test('in a busy rack, pointing at a module leaves only its own cables bright', async ({ page }) => {
  await pick(page, 'Sample patches');
  await page.getByRole('listitem', { name: 'Little band', exact: true }).getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('.mod[data-type="mixer"]')).toHaveCount(1);
  // The button that was clicked may have been over a module.
  await page.mouse.move(700, 50);
  await expect(page.locator('.cable-dim')).toHaveCount(0);
  await page.locator('.mod[data-type="kick"] .mod-name').hover();
  const bright = page.locator('.cable:not(.cable-dim)');
  await expect(bright).toHaveCount(2);
  await page.mouse.move(700, 50);
  await expect(page.locator('.cable-dim')).toHaveCount(0);
});
