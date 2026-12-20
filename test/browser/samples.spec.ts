import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('./'); });
async function samples(page: Page) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sample patches' }).click();
  return page.getByRole('dialog', { name: 'Sample patches' });
}
const row = (page: Page, name: string) => page.getByRole('listitem', { name, exact: true });

test('a sample is opened, and Undo brings back the rack there was', async ({ page }) => {
  await samples(page);
  await row(page, 'Random garden').getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('.mod[data-type="quantizer"]')).toHaveCount(1);
  await expect(page.getByRole('spinbutton', { name: 'Tempo' })).toHaveValue('96');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.mod')).toHaveCount(6);
});

test('a sample is built step by step, by hand where the player likes', async ({ page }) => {
  await samples(page);
  await row(page, 'First voice').getByRole('button', { name: 'Build it' }).click();
  const card = page.getByRole('dialog', { name: 'Build First voice' });
  await expect(page.locator('.mod')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  // The first module by hand, and the rest of the step for us.
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator('.add-item[data-type="oscillator"]').click();
  await expect(card.locator('li.done')).toHaveText(/Add an Oscillator/);
  await page.locator('.add-head').getByRole('button', { name: 'Close' }).click();
  await card.getByRole('button', { name: 'Do it for me' }).click();
  await expect(page.locator('.mod')).toHaveCount(2);
  for (let n = 0; n < 4; n++) {
    await card.getByRole('button', { name: 'Next' }).click();
    // It is put in its place just before each frame is drawn, and may be measured between its new words and that.
    await expect.poll(async () => { const box = (await card.boundingBox())!; return box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 1000; }).toBe(true);
    await card.getByRole('button', { name: 'Do it for me' }).click();
  }
  await expect(card).toContainText('That is the whole patch');
  await expect(page.locator('.mod')).toHaveCount(6);
  await card.getByRole('button', { name: 'Finish' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.mod')).toHaveCount(6);
});

test('Back takes a step away again', async ({ page }) => {
  await samples(page);
  await row(page, 'The sea').getByRole('button', { name: 'Build it' }).click();
  const card = page.getByRole('dialog', { name: 'Build The sea' });
  await card.getByRole('button', { name: 'Do it for me' }).click();
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Do it for me' }).click();
  await expect(page.locator('.mod')).toHaveCount(3);
  await card.getByRole('button', { name: 'Back' }).click();
  await expect(card).toContainText('step 1 of');
  await expect(page.locator('.mod')).toHaveCount(0);
});
