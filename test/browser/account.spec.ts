import { expect, test, type Page } from '@playwright/test';

// Discobot's server is played by this file: the built page is given this address in playwright.config.ts.
const SERVER = 'http://127.0.0.1:8787';
// A page's service worker would make its requests where they cannot be answered from here.
test.use({ serviceWorkers: 'block' });

interface Row { id: string; name: string; revision: number; updatedAt: number; deleted: boolean; rack: unknown }
async function serve(page: Page) {
  const rows: Row[] = [], members: string[] = [];
  await page.route(`${SERVER}/**`, async route => {
    const request = route.request(), path = new URL(request.url()).pathname, method = request.method();
    const answer = (status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
    if (method === 'OPTIONS') return answer(200, {});
    const body = method === 'GET' ? {} : request.postDataJSON();
    if (path === '/signin') return body.password === 'correct horse' ? answer(200, { token: 't', user: { username: 'Ann', owner: false, createdAt: 1 } }) : answer(401, { error: 'Wrong username or password.' });
    if (request.headers().authorization !== 'Bearer t') return answer(401, { error: 'Sign in first.' });
    if (path === '/racks') return answer(200, { racks: rows.map(({ rack: _rack, ...row }) => row) });
    if (path === '/shared-racks') return answer(200, { racks: [] });
    const [, , id, action] = path.split('/'), row = rows.find(entry => entry.id === id);
    if (method === 'PUT') {
      if ((row?.revision ?? 0) !== body.baseRevision) return answer(409, { error: 'It was changed.', revision: row?.revision ?? 0 });
      if (!row) rows.push({ id, name: body.name, revision: 1, updatedAt: 1, deleted: false, rack: body.rack }); else Object.assign(row, { name: body.name, rack: body.rack, revision: row.revision + 1 });
      return answer(200, { revision: (row?.revision ?? 1) });
    }
    if (action === 'share') { members.push(body.username); return answer(200, { ok: true }); }
    if (action === 'sharing') return answer(200, { members });
    if (action === 'delete') { row!.deleted = true; return answer(200, { ok: true }); }
    return row && method === 'GET' ? answer(200, { ...row }) : answer(200, { ok: true });
  });
  return rows;
}
async function pick(page: Page, item: string) {
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}
async function signIn(page: Page, password = 'correct horse') {
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Discobot account' });
  await dialog.getByLabel('Username').fill('Ann');
  await dialog.getByLabel('Password').fill(password);
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function saveAs(page: Page, name: string) {
  await pick(page, 'Save as');
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(`Saved ${name} to your account.`);
}
const cutoff = (page: Page) => page.getByRole('textbox', { name: 'Filter Cutoff value' });
async function setCutoff(page: Page, text: string) { await cutoff(page).fill(text); await cutoff(page).press('Enter'); }

test('a wrong password says so, and a right one signs in for the studio too', async ({ page }) => {
  await serve(page);
  await page.goto('./');
  await signIn(page, 'nope');
  await expect(page.getByRole('alert')).toContainText('Wrong username or password.');
  await page.getByLabel('Password').fill('correct horse');
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Account: Ann' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('discobot_session_v1')!).user.username)).toBe('Ann');
  await page.getByRole('button', { name: 'Account: Ann' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('discobot_session_v1'))).toBeNull();
});

test('a rack is saved to the account, saved again without asking, and opened', async ({ page }) => {
  const rows = await serve(page);
  await page.goto('./');
  await signIn(page);
  await setCutoff(page, '2000');
  await saveAs(page, 'Bright');
  await setCutoff(page, '3000');
  await pick(page, 'Save');
  await expect.poll(() => rows.map(row => row.revision)).toEqual([2]);
  await pick(page, 'New rack');
  await pick(page, 'Open');
  await page.getByRole('region', { name: 'In your account' }).getByRole('button', { name: 'Bright', exact: true }).click();
  await expect(cutoff(page)).toHaveValue('3 kHz');
});

test('a rack changed somewhere else is not replaced without asking', async ({ page }) => {
  const rows = await serve(page);
  await page.goto('./');
  await signIn(page);
  await saveAs(page, 'Bright');
  rows[0].revision = 7;
  await pick(page, 'Save');
  const dialog = page.getByRole('dialog', { name: 'Changed somewhere else' });
  await expect(dialog).toBeVisible();
  expect(rows[0].revision).toBe(7);
  await dialog.getByRole('button', { name: 'Save mine as a copy' }).click();
  await expect.poll(() => rows.length).toBe(2);
  expect(rows[0].revision).toBe(7);
});

test('a rack is shared and deleted from Open', async ({ page }) => {
  const rows = await serve(page);
  await page.goto('./');
  await signIn(page);
  await saveAs(page, 'Bright');
  await pick(page, 'Open');
  await page.getByRole('button', { name: 'Share Bright' }).click();
  await page.getByLabel('Their Discobot username').fill('bob');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Shared with' })).toContainText('bob');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Delete Bright', exact: true }).click();
  expect(rows[0].deleted).toBe(false);
  await page.getByRole('button', { name: 'Delete Bright for good' }).click();
  await expect(page.getByRole('region', { name: 'In your account' })).toContainText('Nothing yet.');
});
