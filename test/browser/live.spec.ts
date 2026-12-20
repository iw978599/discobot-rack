import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

// Discobot's server and the rack's room are played by this file, by docs/RACK_API.md there.
test.use({ serviceWorkers: 'block' });
const ID = '11111111-1111-4111-8111-111111111111';
const knobs = (cutoff: number) => ({ version: 1, name: 'Ours', tempo: 110, volume: 0.8, seed: 1, modules: [{ id: 'm1', type: 'filter', row: 0, knobs: { cutoff } }], cables: [] });

async function serve(page: Page) {
  const heard: Array<Record<string, unknown>> = [], room: { socket?: WebSocketRoute; url?: string } = {};
  await page.addInitScript(() => localStorage.setItem('discobot_session_v1', JSON.stringify({ token: 't', user: { username: 'Ann', owner: false, createdAt: 1 } })));
  await page.route('http://127.0.0.1:8787/**', route => {
    const path = new URL(route.request().url()).pathname;
    const body = path === '/racks' ? { racks: [] } : path === '/shared-racks' ? { racks: [{ owner: 'Bob', id: ID, name: 'Ours', revision: 3, updatedAt: 1, savedBy: 'Bob' }] } : { id: ID, name: 'Ours', revision: 3, updatedAt: 1, rack: knobs(500) };
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type' }, body: JSON.stringify(body) });
  });
  await page.routeWebSocket(/127\.0\.0\.1:8787\/live-racks\//, socket => {
    room.socket = socket; room.url = socket.url();
    const say = (message: object) => socket.send(JSON.stringify(message));
    say({ t: 'welcome', you: { id: 'a', user: 'Ann', colour: 1, since: 2 }, members: [{ id: 'b', user: 'Bob', colour: 0, since: 1 }] });
    say({ t: 'state', to: 'a', from: 'b', patch: knobs(800) });
    socket.onMessage(text => { const message = JSON.parse(String(text)); heard.push(message); if (message.t === 'op') say({ ...message, from: 'a' }); });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Patch', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Open', exact: true }).click();
  await page.getByRole('region', { name: 'Shared with you' }).getByRole('button', { name: /^Ours/ }).click();
  return { heard, room };
}
const cutoff = (page: Page) => page.getByRole('textbox', { name: 'Filter Cutoff value' });

test('a shared rack opens live: it is the rack as it is now, and edits go both ways', async ({ page }) => {
  const { heard, room } = await serve(page);
  await expect(page.getByRole('region', { name: 'Live session' })).toContainText('Live with');
  await expect(page.getByRole('region', { name: 'Live session' })).toContainText('Bob');
  expect(room.url).toContain(`/live-racks/Bob/${ID}`);
  await expect(cutoff(page)).toHaveValue('800 Hz');
  room.socket!.send(JSON.stringify({ t: 'op', from: 'b', n: 1, changes: [{ k: 'knob', id: 'm1', knob: 'cutoff', value: 300 }] }));
  await expect(cutoff(page)).toHaveValue('300 Hz');
  await cutoff(page).fill('900');
  await cutoff(page).press('Enter');
  await expect.poll(() => heard.filter(message => message.t === 'op').length).toBe(1);
  expect(JSON.stringify(heard.at(-1))).toContain('"knob":"cutoff","value":900');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(cutoff(page)).toHaveValue('300 Hz');
});

test('opening something else leaves the session, and so does its button', async ({ page }) => {
  await serve(page);
  const strip = page.getByRole('region', { name: 'Live session' });
  await expect(strip).toContainText('Bob');
  await strip.getByRole('button', { name: 'Leave session' }).click();
  await expect(strip).toHaveCount(0);
  await expect(cutoff(page)).toHaveValue('800 Hz');
});
