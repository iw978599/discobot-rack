import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });
test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('every control of the top bar is on the screen, and the page itself does not scroll sideways', async ({ page }) => {
  for (const button of await page.locator('.top button, .top input').all()) {
    const box = await button.boundingBox();
    if (box) expect(box.x >= 0 && box.x + box.width <= 390, `${await button.textContent()} ends at ${box.x + box.width}`).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('what a cable carries is told on the screen, not past its edge', async ({ page }) => {
  await page.locator('.cable-hit').first().dispatchEvent('click', { clientX: 380, clientY: 480 });
  const box = (await page.getByRole('dialog', { name: 'Cable' }).boundingBox())!;
  expect(box.x >= 0 && box.x + box.width <= 390).toBe(true);
});

test('a knob turns under a finger', async ({ page }) => {
  const knob = page.getByRole('slider', { name: 'Sequencer Length' }), box = (await knob.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  const client = await page.context().newCDPSession(page), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) => client.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await touch('touchStart', y);
  for (let n = 1; n <= 8; n++) await touch('touchMove', y - n * 8);
  await touch('touchEnd');
  expect(Number(await knob.getAttribute('aria-valuenow'))).toBeGreaterThan(70);
});

for (const width of [720, 1240]) test(`the top bar fits at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  const ends = await page.locator('.top > *').evaluateAll(list => list.map(element => element.getBoundingClientRect().right));
  expect(Math.max(...ends)).toBeLessThanOrEqual(width);
});

test('two taps plug in a cable', async ({ page }) => {
  await page.getByRole('button', { name: 'Oscillator Out, output' }).tap();
  await expect(page.locator('.cable-loose')).toHaveCount(1);
  await page.getByRole('button', { name: 'Output Right, input' }).tap();
  await expect(page.locator('.cable')).toHaveCount(8);
});

test('what is not on the bar is in its menu', async ({ page }) => {
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  await page.getByRole('menuitem', { name: 'Clear cables' }).tap();
  await expect(page.locator('.cable')).toHaveCount(0);
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  await page.getByRole('menuitem', { name: 'Undo', exact: true }).tap();
  await expect(page.locator('.cable')).toHaveCount(7);
});

test('the menu is over the cables', async ({ page }) => {
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  // Cables are not felt by the pointer, so it is their place from the back that is checked.
  const order = await page.evaluate(() => [document.querySelector('.top')!, document.querySelector('.cables-seen')!].map(element => Number(getComputedStyle(element).zIndex)));
  expect(order[0]).toBeGreaterThan(order[1]);
});

test("a module's help opens by touch", async ({ page }) => {
  await page.getByRole('button', { name: 'About Sequencer' }).tap();
  await expect(page.getByRole('dialog', { name: 'Sequencer' })).toContainText('How long each step lasts');
});
