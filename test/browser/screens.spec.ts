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

test('a Formula is chosen, written and put right, and is kept', async ({ page }) => {
  const formula = await add(page, 'formula'), box = formula.getByRole('textbox', { name: 'Formula', exact: true }), said = formula.getByRole('status');
  await formula.getByRole('combobox', { name: 'Formulas to start from' }).selectOption('Bell');
  await expect(box).toHaveValue(/decay\(3\)/);
  await box.fill('tone = saw(f)\nlow(tone, 900');
  await expect(said).toHaveText('Line 2: A ")" is missing at the end.');
  await box.press('End'); await page.keyboard.type(')');
  await expect(said).toHaveText('');
  await expect(formula.getByRole('combobox', { name: 'Formulas to start from' })).toHaveValue('-1');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Formula', exact: true })).toHaveValue('tone = saw(f)\nlow(tone, 900)');
});

test('a Singer is given words, says them as the dictionary does, and keeps them', async ({ page }) => {
  const singer = await add(page, 'singer'), box = singer.getByRole('textbox', { name: 'Words to sing' });
  await box.fill('machine dreaming');
  // The dictionary is fetched when it is first needed, and only then.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('discobot-rack:current') ?? '')).toContain('M.AX SH.IY.N D.R.IY M.IH.NG');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Words to sing' })).toHaveValue('machine dreaming');
});

test('MIDI Out sends the tune to what is chosen, ends its notes at Stop, and remembers', async ({ page }) => {
  await page.addInitScript(() => {
    const sent: number[][] = []; Object.assign(window, { sent });
    const output = { id: 'o1', name: 'Pretend synth', state: 'connected', send: (bytes: number[]) => { sent.push([...bytes]); }, clear() {} };
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => ({ inputs: new Map(), outputs: new Map([['o1', output]]), onstatechange: null }) });
    const patch = JSON.parse(localStorage.getItem('discobot-rack:current') ?? 'null');
    if (patch && !patch.modules.some((module: { type: string }) => module.type === 'midi-out')) {
      patch.modules.push({ id: 'out', type: 'midi-out', row: 1, knobs: { channel: 3 } });
      patch.cables.push(...['pitch', 'gate'].map(jack => ({ id: `to-${jack}`, from: { module: patch.modules.find((module: { type: string }) => module.type === 'sequencer').id, jack }, to: { module: 'out', jack } })));
      localStorage.setItem('discobot-rack:current', JSON.stringify(patch));
    }
  });
  await add(page, 'note');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('discobot-rack:current'))).toContain('"note"');
  await page.reload();
  const midi = page.locator('.mod[data-type="midi-out"]');
  await midi.getByRole('button', { name: 'Connect' }).click();
  await midi.getByRole('combobox', { name: 'Send MIDI to' }).selectOption('Pretend synth');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const sent = () => page.evaluate(() => (window as unknown as { sent: number[][] }).sent);
  await expect.poll(async () => (await sent()).filter(([status]) => status === 0x92).length, { timeout: 15_000 }).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.waitForTimeout(300);
  const all = await sent(), ringing = new Set<number>();
  for (const [status, note] of all) if (status === 0x92) ringing.add(note); else if (status === 0x82) ringing.delete(note);
  expect([...ringing]).toEqual([]);
  await page.waitForTimeout(300); expect((await sent()).length).toBe(all.length);
  await page.reload();
  await midi.getByRole('button', { name: 'Connect' }).click();
  await expect(midi.getByRole('combobox', { name: 'Send MIDI to' })).toHaveValue('o1');
});

test('MIDI In asks before it listens', async ({ page }) => {
  const midi = await add(page, 'midi-in');
  await expect(midi.getByRole('button', { name: 'Connect' })).toBeVisible();
});
