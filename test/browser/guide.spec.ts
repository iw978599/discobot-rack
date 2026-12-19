import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('./'); });
const tour = '.tour';

test('the tour is offered once, and can be turned down', async ({ page }) => {
  await expect(page.getByText('New here?')).toBeVisible();
  await page.getByRole('button', { name: 'No thanks' }).click();
  await expect(page.getByText('New here?')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.mod')).toHaveCount(6);
  await expect(page.getByText('New here?')).toHaveCount(0);
});

test('the tour goes through the rack, which can be used meanwhile', async ({ page }) => {
  await page.getByRole('button', { name: 'Take the tour', exact: true }).click();
  for (let n = 0; n < 20; n++) {
    const box = (await page.locator(tour).boundingBox())!;
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 1000).toBe(true);
    if (await page.locator(tour).getByText('Filter', { exact: true }).count()) {
      const value = page.getByRole('textbox', { name: 'Filter Cutoff value' });
      await page.getByRole('slider', { name: 'Filter Cutoff' }).press('ArrowUp');
      await expect(value).not.toHaveValue('600 Hz');
    }
    const next = page.locator(tour).getByRole('button', { name: 'Next' });
    if (!await next.count()) break;
    await next.click();
  }
  await page.locator(tour).getByRole('button', { name: 'Done' }).click();
  await expect(page.locator(tour)).toHaveCount(0);
  await expect(page.getByText('New here?')).toHaveCount(0);
});

test('Help opens from its button, starts the tour, and Escape leaves it', async ({ page }) => {
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Help' });
  await expect(help).toContainText('Unplug one');
  await help.getByRole('button', { name: 'Take the tour', exact: true }).click();
  await expect(help).toHaveCount(0);
  await expect(page.locator(tour)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator(tour)).toHaveCount(0);
});
