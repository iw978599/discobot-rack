import { expect, test, type Page } from '@playwright/test';

// The modules whose screens are touched.

test.beforeEach(async ({ page }) => { await page.goto('./'); });
async function add(page: Page, type: string) {
  await page.getByRole('button', { name: 'Add module', exact: true }).click();
  await page.locator(`.add-item[data-type="${type}"]`).click();
  await page.locator('.add-head').getByRole('button', { name: 'Close' }).click();
  return page.locator(`.mod[data-type="${type}"]`);
}

test('a Trigger Grid step is lit by click and by key, and Undo puts it out', async ({ page }) => {
  const grid = await add(page, 'trigger-grid'), step = grid.getByRole('button', { name: 'Row 4 step 2', exact: true });
  await expect(step).toHaveAttribute('aria-pressed', 'false');
  await step.click();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(step).toHaveAttribute('aria-pressed', 'false');
  await grid.getByRole('button', { name: 'Row 1 step 1', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(grid.getByRole('button', { name: 'Row 1 step 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('a note to self is written in, without playing the rack, and is kept', async ({ page }) => {
  const box = (await add(page, 'note')).getByRole('textbox', { name: 'Note to self' });
  await expect(page.locator('.mod[data-type="note"] canvas')).toBeHidden();
  await box.click();
  await page.keyboard.type('turn this up slowly');
  await expect(box).toHaveValue('turn this up slowly');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Note to self' })).toHaveValue('turn this up slowly');
});

test('a Formula is chosen, written and put right, and is kept', async ({ page }, info) => {
  const formula = await add(page, 'formula'), box = formula.getByRole('textbox', { name: 'Formula', exact: true }), said = formula.getByRole('status');
  await formula.getByRole('combobox', { name: 'Formulas to start from' }).selectOption('Bell');
  await expect(box).toHaveValue(/decay\(3\)/);
  await formula.screenshot({ path: info.outputPath(`${info.project.name}-formula.png`) });
  await box.fill('tone = saw(f)\nlow(tone, 900');
  await expect(said).toHaveText('Line 2: A ")" is missing at the end.');
  await box.press('End'); await page.keyboard.type(')');
  await expect(said).toHaveText('');
  await expect(formula.getByRole('combobox', { name: 'Formulas to start from' })).toHaveValue('-1');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Formula', exact: true })).toHaveValue('tone = saw(f)\nlow(tone, 900)');
});

test('MIDI In asks before it listens', async ({ page }) => {
  const midi = await add(page, 'midi-in');
  await expect(midi.getByRole('button', { name: 'Connect' })).toBeVisible();
});
